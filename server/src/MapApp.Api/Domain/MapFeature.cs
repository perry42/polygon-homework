namespace MapApp.Api.Domain;

/// <summary>
/// Free-form GeoJSON <c>properties</c> bag. Only objects carry a <see cref="SymbolType"/>;
/// polygons store an empty bag.
/// </summary>
public sealed class FeatureProperties
{
    public SymbolType? SymbolType { get; set; }
}

/// <summary>
/// Persistence model shared by polygons and objects. The storage form is GeoJSON
/// (<c>[lon, lat]</c>); conversion to and from the client's <c>[lat, lon]</c> DTOs is
/// done only by <c>GeoJsonMapper</c>.
/// </summary>
public abstract class MapFeature
{
    /// <summary>Hex ObjectId, generated on insert.</summary>
    public string? Id { get; set; }

    public string? Name { get; set; }

    /// <summary>Bounding box <c>[minLon, minLat, maxLon, maxLat]</c>.</summary>
    public double[] Bbox { get; set; } = [];

    /// <summary>Optional height in metres. Reserved: always null in v1 but stored explicitly.</summary>
    public double? Altitude { get; set; }

    public FeatureProperties Properties { get; set; } = new();

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }
}

/// <summary>A user-drawn area stored as a GeoJSON <c>Polygon</c>.</summary>
public sealed class PolygonFeature : MapFeature
{
    public PolygonGeometry Geometry { get; set; } = new();

    /// <summary>Server-computed centroid, stored so the Map Data table needs no client maths.</summary>
    public PointGeometry Centroid { get; set; } = new();
}

/// <summary>A marker or jeep placed on the map, stored as a GeoJSON <c>Point</c>.</summary>
public sealed class ObjectFeature : MapFeature
{
    public PointGeometry Geometry { get; set; } = new();

    /// <summary>The symbol this object is drawn with. Read-only view of <see cref="MapFeature.Properties"/>.</summary>
    public SymbolType SymbolType =>
        Properties.SymbolType ?? throw new InvalidOperationException("Stored object has no symbolType.");
}
