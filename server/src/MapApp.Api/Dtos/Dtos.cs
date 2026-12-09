using System.ComponentModel.DataAnnotations;
using MapApp.Api.Domain;

namespace MapApp.Api.Dtos;

/// <summary>Request item for creating a polygon. Coordinates are <c>[lat, lon]</c>.</summary>
public sealed record CreatePolygonDto
{
    public string? Name { get; init; }

    /// <summary>Ring vertices as <c>[lat, lon]</c> pairs; the closing point is optional.</summary>
    [Required]
    public double[][]? Vertices { get; init; }

    public double? Altitude { get; init; }
}

/// <summary>Request item for creating an object. Position is <c>[lat, lon]</c>.</summary>
public sealed record CreateObjectDto
{
    public string? Name { get; init; }

    [Required]
    public SymbolType? SymbolType { get; init; }

    [Required]
    public double[]? Position { get; init; }

    public double? Altitude { get; init; }
}

/// <summary>A polygon as the client sees it: open ring of <c>[lat, lon]</c> vertices.</summary>
public sealed record PolygonDto(
    string Id,
    string? Name,
    double[][] Vertices,
    double[] Centroid,
    double[][] Bbox,
    double? Altitude,
    DateTime CreatedAt,
    DateTime UpdatedAt);

/// <summary>An object as the client sees it: position as <c>[lat, lon]</c>.</summary>
public sealed record ObjectDto(
    string Id,
    string? Name,
    SymbolType SymbolType,
    double[] Position,
    double? Altitude,
    DateTime CreatedAt,
    DateTime UpdatedAt);

/// <summary>Combined read model returned by <c>GET /api/map</c>.</summary>
public sealed record MapDto(string Version, IReadOnlyList<PolygonDto> Polygons, IReadOnlyList<ObjectDto> Objects);

/// <summary>Response of a polygon bulk create.</summary>
public sealed record CreatedPolygonsDto(string Version, IReadOnlyList<PolygonDto> Items);

/// <summary>Response of an object bulk create.</summary>
public sealed record CreatedObjectsDto(string Version, IReadOnlyList<ObjectDto> Items);
