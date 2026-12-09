namespace MapApp.Api.Mapping;

/// <summary>A position in GeoJSON order (longitude is X, latitude is Y).</summary>
public readonly record struct GeoPoint(double Lon, double Lat);
