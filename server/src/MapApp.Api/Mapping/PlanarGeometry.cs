namespace MapApp.Api.Mapping;

/// <summary>
/// Planar computations over an open ring, treating longitude as X and latitude as Y.
/// At the scale of a map-drawing session the planar approximation is accurate enough, and it keeps
/// the maths pure and testable.
/// </summary>
public static class PlanarGeometry
{
    /// <summary>Below this absolute area a ring is treated as degenerate (collinear).</summary>
    public const double DegenerateAreaThreshold = 1e-12;

    /// <summary>Shoelace signed area: positive when the ring is counter-clockwise.</summary>
    public static double SignedArea(IReadOnlyList<GeoPoint> ring)
    {
        var origin = ring[0];
        var twiceArea = 0.0;
        for (var i = 0; i < ring.Count; i++)
        {
            var (ax, ay) = Relative(ring[i], origin);
            var (bx, by) = Relative(ring[(i + 1) % ring.Count], origin);
            twiceArea += (ax * by) - (bx * ay);
        }

        return twiceArea / 2;
    }

    /// <summary>
    /// Area-weighted centroid. Falls back to the bounding-box centre when the ring is degenerate,
    /// where the shoelace formula would divide by (almost) zero.
    /// </summary>
    public static GeoPoint Centroid(IReadOnlyList<GeoPoint> ring)
    {
        var area = SignedArea(ring);
        if (Math.Abs(area) < DegenerateAreaThreshold)
        {
            var (min, max) = Bounds(ring);
            return new GeoPoint((min.Lon + max.Lon) / 2, (min.Lat + max.Lat) / 2);
        }

        var origin = ring[0];
        double sumX = 0, sumY = 0;
        for (var i = 0; i < ring.Count; i++)
        {
            var (ax, ay) = Relative(ring[i], origin);
            var (bx, by) = Relative(ring[(i + 1) % ring.Count], origin);
            var cross = (ax * by) - (bx * ay);
            sumX += (ax + bx) * cross;
            sumY += (ay + by) * cross;
        }

        return new GeoPoint(origin.Lon + (sumX / (6 * area)), origin.Lat + (sumY / (6 * area)));
    }

    /// <summary>The south-west and north-east corners of the ring's bounding box.</summary>
    public static (GeoPoint Min, GeoPoint Max) Bounds(IReadOnlyList<GeoPoint> points)
    {
        double minLon = double.MaxValue, minLat = double.MaxValue, maxLon = double.MinValue, maxLat = double.MinValue;
        foreach (var p in points)
        {
            minLon = Math.Min(minLon, p.Lon);
            minLat = Math.Min(minLat, p.Lat);
            maxLon = Math.Max(maxLon, p.Lon);
            maxLat = Math.Max(maxLat, p.Lat);
        }

        return (new GeoPoint(minLon, minLat), new GeoPoint(maxLon, maxLat));
    }

    /// <summary>
    /// True when the closed segments a-b and c-d share at least one point, including touching
    /// endpoints and collinear overlap (both are invalid inside a simple polygon ring).
    /// </summary>
    public static bool SegmentsIntersect(GeoPoint a, GeoPoint b, GeoPoint c, GeoPoint d)
    {
        var o1 = Orientation(a, b, c);
        var o2 = Orientation(a, b, d);
        var o3 = Orientation(c, d, a);
        var o4 = Orientation(c, d, b);

        if (o1 != o2 && o3 != o4)
        {
            return true;
        }

        return (o1 == 0 && OnSegment(a, b, c))
            || (o2 == 0 && OnSegment(a, b, d))
            || (o3 == 0 && OnSegment(c, d, a))
            || (o4 == 0 && OnSegment(c, d, b));
    }

    private static (double X, double Y) Relative(GeoPoint p, GeoPoint origin) => (p.Lon - origin.Lon, p.Lat - origin.Lat);

    private static int Orientation(GeoPoint p, GeoPoint q, GeoPoint r) =>
        Math.Sign(((q.Lon - p.Lon) * (r.Lat - p.Lat)) - ((q.Lat - p.Lat) * (r.Lon - p.Lon)));

    private static bool OnSegment(GeoPoint a, GeoPoint b, GeoPoint p) =>
        p.Lon >= Math.Min(a.Lon, b.Lon) && p.Lon <= Math.Max(a.Lon, b.Lon)
        && p.Lat >= Math.Min(a.Lat, b.Lat) && p.Lat <= Math.Max(a.Lat, b.Lat);
}
