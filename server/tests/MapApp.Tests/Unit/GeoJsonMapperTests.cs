using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Mapping;

namespace MapApp.Tests.Unit;

public class GeoJsonMapperTests
{
    private static readonly DateTime Now = new(2026, 12, 10, 9, 30, 0, DateTimeKind.Utc);

    private static CreatePolygonDto Polygon(params double[][] vertices) => new() { Vertices = vertices };

    private static readonly double[][] UnitSquareCcw = [[0, 0], [0, 1], [1, 1], [1, 0]];

    [Fact]
    public void ToEntity_Polygon_SwapsLatLonToLonLat()
    {
        var entity = GeoJsonMapper.ToEntity(Polygon([32.08, 34.78], [32.09, 34.80], [32.07, 34.81]), Now);

        Assert.All(entity.Geometry.Coordinates[0], position =>
        {
            Assert.InRange(position[0], 34, 35);
            Assert.InRange(position[1], 32, 33);
        });
    }

    [Fact]
    public void ToEntity_Polygon_ClosesTheRing()
    {
        var ring = GeoJsonMapper.ToEntity(Polygon(UnitSquareCcw), Now).Geometry.Coordinates[0];

        Assert.Equal(5, ring.Length);
        Assert.Equal(ring[0], ring[^1]);
    }

    [Fact]
    public void ToEntity_Polygon_AlreadyClosedInput_IsNotDuplicated()
    {
        double[][] closed = [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]];

        var ring = GeoJsonMapper.ToEntity(Polygon(closed), Now).Geometry.Coordinates[0];

        Assert.Equal(5, ring.Length);
    }

    [Fact]
    public void ToEntity_Polygon_ClockwiseInput_IsStoredCounterClockwise()
    {
        double[][] clockwise = [[0, 0], [1, 0], [1, 1], [0, 1]];

        var ring = GeoJsonMapper.ToEntity(Polygon(clockwise), Now).Geometry.Coordinates[0];

        var points = ring.Take(ring.Length - 1).Select(p => new GeoPoint(p[0], p[1])).ToList();
        Assert.True(PlanarGeometry.SignedArea(points) > 0);
    }

    [Fact]
    public void ToEntity_Polygon_CounterClockwiseInput_KeepsOrder()
    {
        var ring = GeoJsonMapper.ToEntity(Polygon(UnitSquareCcw), Now).Geometry.Coordinates[0];

        Assert.Equal([0.0, 0.0], ring[0]);
        Assert.Equal([1.0, 0.0], ring[1]);
    }

    [Fact]
    public void ToEntity_Polygon_ComputesBboxAsMinLonMinLatMaxLonMaxLat()
    {
        var entity = GeoJsonMapper.ToEntity(Polygon([32.08, 34.78], [32.09, 34.80], [32.07, 34.81]), Now);

        Assert.Equal([34.78, 32.07, 34.81, 32.09], entity.Bbox);
    }

    [Fact]
    public void ToEntity_Polygon_CentroidOfUnitSquareIsExact()
    {
        var entity = GeoJsonMapper.ToEntity(Polygon(UnitSquareCcw), Now);

        Assert.Equal([0.5, 0.5], entity.Centroid.Coordinates);
    }

    [Fact]
    public void ToEntity_Polygon_CollinearVertices_FallBackToBboxCentre()
    {
        var entity = GeoJsonMapper.ToEntity(Polygon([0, 0], [1, 2], [2, 4]), Now);

        Assert.Equal([2.0, 1.0], entity.Centroid.Coordinates);
    }

    [Fact]
    public void ToEntity_Polygon_SetsTimestampsAndNullAltitudeAndTrimsName()
    {
        var dto = new CreatePolygonDto { Name = "  Base  ", Vertices = UnitSquareCcw };

        var entity = GeoJsonMapper.ToEntity(dto, Now);

        Assert.Equal("Base", entity.Name);
        Assert.Null(entity.Altitude);
        Assert.Equal(Now, entity.CreatedAt);
        Assert.Equal(Now, entity.UpdatedAt);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void NormalizeName_EmptyOrWhitespace_BecomesNull(string? name) =>
        Assert.Null(GeoJsonMapper.NormalizeName(name));

    [Fact]
    public void ToEntity_Object_SwapsLatLonAndSetsDegenerateBbox()
    {
        var dto = new CreateObjectDto { SymbolType = SymbolType.Jeep, Position = [31.77, 35.21], Altitude = 120 };

        var entity = GeoJsonMapper.ToEntity(dto, Now);

        Assert.Equal([35.21, 31.77], entity.Geometry.Coordinates);
        Assert.Equal([35.21, 31.77, 35.21, 31.77], entity.Bbox);
        Assert.Equal(SymbolType.Jeep, entity.SymbolType);
        Assert.Equal(120, entity.Altitude);
    }

    [Fact]
    public void ToDto_Polygon_SwapsBackDropsClosingPointAndBuildsLeafletBbox()
    {
        var entity = GeoJsonMapper.ToEntity(Polygon([32.08, 34.78], [32.09, 34.80], [32.07, 34.81]), Now);
        entity.Id = "675800aa11bb22cc33dd44ee";

        var dto = GeoJsonMapper.ToDto(entity);

        Assert.Equal(3, dto.Vertices.Length);
        Assert.Equivalent(new[] { new[] { 32.08, 34.78 }, [32.09, 34.80], [32.07, 34.81] }, dto.Vertices);
        Assert.Equal([[32.07, 34.78], [32.09, 34.81]], dto.Bbox);
        Assert.Equal(entity.Centroid.Coordinates[1], dto.Centroid[0]);
        Assert.Equal(entity.Centroid.Coordinates[0], dto.Centroid[1]);
    }

    [Fact]
    public void ToDto_Object_SwapsBack()
    {
        var entity = GeoJsonMapper.ToEntity(
            new CreateObjectDto { SymbolType = SymbolType.Marker, Position = [31.77, 35.21] }, Now);
        entity.Id = "675800aa11bb22cc33dd44ef";

        var dto = GeoJsonMapper.ToDto(entity);

        Assert.Equal([31.77, 35.21], dto.Position);
        Assert.Equal(SymbolType.Marker, dto.SymbolType);
    }
}
