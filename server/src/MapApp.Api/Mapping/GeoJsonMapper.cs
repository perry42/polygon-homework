using MapApp.Api.Domain;
using MapApp.Api.Dtos;

namespace MapApp.Api.Mapping;

/// <summary>
/// Converts between the client's DTOs (<c>[lat, lon]</c>, open rings) and the stored GeoJSON
/// entities (<c>[lon, lat]</c>, closed counter-clockwise rings, computed bbox and centroid).
/// It is the only place that knows about both coordinate orders, which is what makes the
/// lat/lon swap easy to test and hard to get wrong elsewhere.
/// </summary>
public static class GeoJsonMapper
{
    /// <summary>
    /// Converts wire vertices to an open ring: swaps <c>[lat, lon]</c> to X/Y order and drops
    /// the closing point when the first and last vertices are equal.
    /// </summary>
    public static IReadOnlyList<GeoPoint> ToOpenRing(IReadOnlyList<double[]> vertices)
    {
        var ring = vertices.Select(v => new GeoPoint(Lon: v[1], Lat: v[0])).ToList();
        if (ring.Count > 1 && ring[0] == ring[^1])
        {
            ring.RemoveAt(ring.Count - 1);
        }

        return ring;
    }

    /// <summary>Trims the name and turns empty or whitespace-only input into null.</summary>
    public static string? NormalizeName(string? name)
    {
        var trimmed = name?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    /// <summary>Builds a polygon entity: closed counter-clockwise ring, bbox and centroid.</summary>
    public static PolygonFeature ToEntity(CreatePolygonDto dto, DateTime nowUtc)
    {
        var vertices = dto.Vertices ?? throw new ArgumentException("Vertices are required.", nameof(dto));
        var ring = ToOpenRing(vertices).ToList();
        if (PlanarGeometry.SignedArea(ring) < 0)
        {
            ring.Reverse();
        }

        var (min, max) = PlanarGeometry.Bounds(ring);
        var centroid = PlanarGeometry.Centroid(ring);
        var closed = ring.Append(ring[0]).Select(p => new[] { p.Lon, p.Lat }).ToArray();

        return new PolygonFeature
        {
            Name = NormalizeName(dto.Name),
            Geometry = new PolygonGeometry { Coordinates = [closed] },
            Bbox = [min.Lon, min.Lat, max.Lon, max.Lat],
            Centroid = new PointGeometry { Coordinates = [centroid.Lon, centroid.Lat] },
            Altitude = dto.Altitude,
            CreatedAt = nowUtc,
            UpdatedAt = nowUtc,
        };
    }

    /// <summary>Builds an object entity: GeoJSON point, degenerate bbox and the symbol type.</summary>
    public static ObjectFeature ToEntity(CreateObjectDto dto, DateTime nowUtc)
    {
        var position = dto.Position ?? throw new ArgumentException("Position is required.", nameof(dto));
        var symbolType = dto.SymbolType ?? throw new ArgumentException("SymbolType is required.", nameof(dto));
        double lon = position[1], lat = position[0];

        return new ObjectFeature
        {
            Name = NormalizeName(dto.Name),
            Geometry = new PointGeometry { Coordinates = [lon, lat] },
            Bbox = [lon, lat, lon, lat],
            Altitude = dto.Altitude,
            Properties = new FeatureProperties { SymbolType = symbolType },
            CreatedAt = nowUtc,
            UpdatedAt = nowUtc,
        };
    }

    /// <summary>Converts a stored polygon back to the client shape (open ring, <c>[lat, lon]</c>).</summary>
    public static PolygonDto ToDto(PolygonFeature feature)
    {
        var ring = feature.Geometry.Coordinates[0];
        var vertices = ring.Take(ring.Length - 1).Select(SwapToLatLon).ToArray();
        var bbox = feature.Bbox;

        return new PolygonDto(
            feature.Id!,
            feature.Name,
            vertices,
            SwapToLatLon(feature.Centroid.Coordinates),
            [[bbox[1], bbox[0]], [bbox[3], bbox[2]]],
            feature.Altitude,
            feature.CreatedAt,
            feature.UpdatedAt);
    }

    /// <summary>Converts a stored object back to the client shape.</summary>
    public static ObjectDto ToDto(ObjectFeature feature) => new(
        feature.Id!,
        feature.Name,
        feature.SymbolType,
        SwapToLatLon(feature.Geometry.Coordinates),
        feature.Altitude,
        feature.CreatedAt,
        feature.UpdatedAt);

    private static double[] SwapToLatLon(double[] lonLat) => [lonLat[1], lonLat[0]];
}
