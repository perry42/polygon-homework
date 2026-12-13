using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Mapping;

namespace MapApp.Api.Validation;

/// <summary>
/// Domain validation for create requests (limits from the API contract, section 5). Pure and
/// allocation-light so it can be unit tested without a web host or database. Every method returns
/// messages keyed by JSON path; an empty result means the input is valid.
/// </summary>
public static class FeatureValidator
{
    public const int MaxBulkSize = 100;
    public const int MaxNameLength = 100;
    public const int MinVertices = 3;
    public const int MaxVertices = 500;
    public const double MinAltitude = -500;
    public const double MaxAltitude = 100_000;

    /// <summary>Upper bound on reported errors per request, so a 400 cannot be larger than the request that caused it.</summary>
    public const int MaxReportedErrors = 20;

    /// <summary>Validates a bulk polygon request.</summary>
    public static IReadOnlyDictionary<string, string[]> ValidatePolygons(IReadOnlyList<CreatePolygonDto>? items)
    {
        var errors = new ErrorCollector();
        if (!ValidateBulkSize(items, errors))
        {
            return errors.ToDictionary();
        }

        for (var i = 0; i < items!.Count && !errors.IsFull; i++)
        {
            var path = $"[{i}]";
            var item = items[i];
            if (item is null)
            {
                errors.Add(path, "Item must not be null.");
                continue;
            }

            ValidateName(item.Name, path, errors);
            ValidateAltitude(item.Altitude, path, errors);
            ValidateVertices(item.Vertices, path, errors);
        }

        return errors.ToDictionary();
    }

    /// <summary>Validates a bulk object request.</summary>
    public static IReadOnlyDictionary<string, string[]> ValidateObjects(IReadOnlyList<CreateObjectDto>? items)
    {
        var errors = new ErrorCollector();
        if (!ValidateBulkSize(items, errors))
        {
            return errors.ToDictionary();
        }

        for (var i = 0; i < items!.Count && !errors.IsFull; i++)
        {
            var path = $"[{i}]";
            var item = items[i];
            if (item is null)
            {
                errors.Add(path, "Item must not be null.");
                continue;
            }

            ValidateName(item.Name, path, errors);
            ValidateAltitude(item.Altitude, path, errors);

            if (item.SymbolType is not { } symbolType || !Enum.IsDefined(symbolType))
            {
                errors.Add($"{path}.symbolType", "Symbol type must be \"marker\" or \"jeep\".");
            }

            if (item.Position is null)
            {
                errors.Add($"{path}.position", "Position is required.");
            }
            else if (CoordinateError(item.Position) is { } positionError)
            {
                errors.Add($"{path}.position", positionError);
            }
        }

        return errors.ToDictionary();
    }

    private static bool ValidateBulkSize<T>(IReadOnlyList<T>? items, ErrorCollector errors)
    {
        if (items is null || items.Count == 0)
        {
            errors.Add("$", "At least one item is required.");
            return false;
        }

        if (items.Count > MaxBulkSize)
        {
            errors.Add("$", $"At most {MaxBulkSize} items can be sent in one request.");
            return false;
        }

        return true;
    }

    private static void ValidateName(string? name, string path, ErrorCollector errors)
    {
        if (name is not null && name.Trim().Length > MaxNameLength)
        {
            errors.Add($"{path}.name", $"Name must be at most {MaxNameLength} characters.");
        }
    }

    private static void ValidateAltitude(double? altitude, string path, ErrorCollector errors)
    {
        if (altitude is { } value && (!double.IsFinite(value) || value < MinAltitude || value > MaxAltitude))
        {
            errors.Add($"{path}.altitude", $"Altitude must be a number between {MinAltitude} and {MaxAltitude} metres.");
        }
    }

    private static void ValidateVertices(double[][]? vertices, string path, ErrorCollector errors)
    {
        var key = $"{path}.vertices";
        if (vertices is null)
        {
            errors.Add(key, "Vertices are required.");
            return;
        }

        if (vertices.Length > MaxVertices + 1)
        {
            errors.Add(key, $"A polygon can have at most {MaxVertices} vertices.");
            return;
        }

        var coordinatesValid = true;
        for (var j = 0; j < vertices.Length && !errors.IsFull; j++)
        {
            var error = vertices[j] is null ? "Vertex must be a [lat, lon] pair." : CoordinateError(vertices[j]);
            if (error is not null)
            {
                errors.Add($"{key}[{j}]", error);
                coordinatesValid = false;
            }
        }

        if (!coordinatesValid)
        {
            return;
        }

        var ring = GeoJsonMapper.ToOpenRing(vertices);
        if (ring.Count > MaxVertices)
        {
            errors.Add(key, $"A polygon can have at most {MaxVertices} vertices.");
        }
        else if (ring.Distinct().Count() < MinVertices)
        {
            errors.Add(key, $"A polygon needs at least {MinVertices} distinct vertices.");
        }
        else if (FindCrossingEdges(ring) is { } crossing)
        {
            errors.Add(key, $"Polygon edges {crossing.First + 1} and {crossing.Second + 1} cross each other; draw a polygon that does not intersect itself.");
        }
        else if (Math.Abs(PlanarGeometry.SignedArea(ring)) < PlanarGeometry.DegenerateAreaThreshold)
        {
            errors.Add(key, "The polygon has no area (all vertices lie on one line); spread the vertices out.");
        }
    }

    private static string? CoordinateError(double[] pair)
    {
        if (pair.Length != 2)
        {
            return "Coordinate must be a [lat, lon] pair.";
        }

        double lat = pair[0], lon = pair[1];
        if (!double.IsFinite(lat) || !double.IsFinite(lon))
        {
            return "Latitude and longitude must be finite numbers.";
        }

        if (lat is < -90 or > 90)
        {
            return "Latitude must be between -90 and 90.";
        }

        return lon is < -180 or > 180 ? "Longitude must be between -180 and 180." : null;
    }

    /// <summary>
    /// Brute-force O(n^2) test over every pair of non-adjacent edges; edge <c>i</c> joins vertex
    /// <c>i</c> to vertex <c>i+1</c> (wrapping). Fine for the 500-vertex limit and independent of
    /// MongoDB, which stays only as a backstop.
    /// </summary>
    private static (int First, int Second)? FindCrossingEdges(IReadOnlyList<GeoPoint> ring)
    {
        var n = ring.Count;
        for (var i = 0; i < n; i++)
        {
            for (var j = i + 2; j < n; j++)
            {
                if (i == 0 && j == n - 1)
                {
                    continue;
                }

                if (PlanarGeometry.SegmentsIntersect(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n]))
                {
                    return (i, j);
                }
            }
        }

        return null;
    }

    private sealed class ErrorCollector
    {
        private readonly Dictionary<string, List<string>> _errors = [];

        private int _count;

        public bool IsFull => _count >= MaxReportedErrors;

        public void Add(string key, string message)
        {
            if (IsFull)
            {
                return;
            }

            _count++;
            if (!_errors.TryGetValue(key, out var messages))
            {
                messages = [];
                _errors[key] = messages;
            }

            messages.Add(message);
        }

        public IReadOnlyDictionary<string, string[]> ToDictionary() =>
            _errors.ToDictionary(e => e.Key, e => e.Value.ToArray());
    }
}
