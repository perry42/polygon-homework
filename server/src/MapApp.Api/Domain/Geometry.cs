namespace MapApp.Api.Domain;

/// <summary>
/// A GeoJSON <c>Point</c>. Coordinates are <c>[lon, lat]</c>, as GeoJSON and MongoDB's
/// <c>2dsphere</c> index require.
/// </summary>
public sealed class PointGeometry
{
    public string Type { get; set; } = "Point";

    public double[] Coordinates { get; set; } = [];
}

/// <summary>
/// A GeoJSON <c>Polygon</c> with a single closed exterior ring of <c>[lon, lat]</c> positions
/// (the first position is repeated as the last one).
/// </summary>
public sealed class PolygonGeometry
{
    public string Type { get; set; } = "Polygon";

    public double[][][] Coordinates { get; set; } = [];
}
