using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Validation;

namespace MapApp.Tests.Unit;

public class FeatureValidatorTests
{
    private static readonly double[][] Triangle = [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]];

    private static IReadOnlyDictionary<string, string[]> Validate(params double[][] vertices) =>
        FeatureValidator.ValidatePolygons([new CreatePolygonDto { Vertices = vertices }]);

    private static CreateObjectDto Marker(double lat = 31.77, double lon = 35.21) =>
        new() { SymbolType = SymbolType.Marker, Position = [lat, lon] };

    private static double[][] Circle(int count) =>
        Enumerable.Range(0, count)
            .Select(i => new[] { 10 + Math.Sin(2 * Math.PI * i / count), 20 + Math.Cos(2 * Math.PI * i / count) })
            .ToArray();

    [Fact]
    public void Triangle_IsAccepted() => Assert.Empty(Validate(Triangle));

    [Fact]
    public void ConcaveLShape_IsAccepted() =>
        Assert.Empty(Validate([0, 0], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0]));

    [Fact]
    public void Bowtie_IsRejectedNamingTheCrossingEdges()
    {
        var errors = Validate([0, 0], [2, 2], [2, 0], [0, 2]);

        var message = Assert.Single(errors["[0].vertices"]);
        Assert.Contains("edges 1 and 3", message);
    }

    [Fact]
    public void FivePointStarDrawnThroughItsOwnEdges_IsRejected()
    {
        var points = Enumerable.Range(0, 5)
            .Select(i => new[] { Math.Sin(2 * Math.PI * i / 5), Math.Cos(2 * Math.PI * i / 5) })
            .ToArray();
        double[][] star = [points[0], points[2], points[4], points[1], points[3]];

        var errors = Validate(star);

        Assert.Contains("cross", Assert.Single(errors["[0].vertices"]));
    }

    [Fact]
    public void LastEdgeCrossingAnEarlierEdge_IsRejectedNamingBothEdges()
    {
        var errors = Validate([0, 0], [10, 0], [10, 10], [20, 10], [20, 5]);

        Assert.Contains("edges 2 and 5", Assert.Single(errors["[0].vertices"]));
    }

    [Fact]
    public void ClosedInput_IsValidatedWithoutItsDuplicateClosingPoint() =>
        Assert.Empty(Validate([32.08, 34.78], [32.09, 34.80], [32.07, 34.81], [32.08, 34.78]));

    [Theory]
    [InlineData(90.0001, 0)]
    [InlineData(-90.0001, 0)]
    [InlineData(0, -180.0001)]
    [InlineData(0, 180.0001)]
    [InlineData(double.NaN, 0)]
    [InlineData(0, double.PositiveInfinity)]
    public void OutOfRangeOrNonFiniteVertex_IsRejected(double lat, double lon)
    {
        var errors = Validate([lat, lon], [1, 1], [2, 0]);

        Assert.Contains("[0].vertices[0]", errors.Keys);
    }

    [Fact]
    public void BoundaryCoordinates_AreAccepted() =>
        Assert.Empty(Validate([90, 180], [89, 179], [89, 180]));

    [Fact]
    public void VertexWithWrongArity_IsRejected() =>
        Assert.Contains("[0].vertices[1]", Validate([0, 0], [1, 2, 3], [2, 0]).Keys);

    [Fact]
    public void TwoVertices_AreRejected() =>
        Assert.Contains("at least 3", Assert.Single(Validate([0, 0], [1, 1])["[0].vertices"]));

    [Fact]
    public void ThreeVerticesWithOnlyTwoDistinct_AreRejected() =>
        Assert.Contains("distinct", Assert.Single(Validate([0, 0], [0, 0], [1, 1])["[0].vertices"]));

    [Fact]
    public void FiveHundredVertices_AreAccepted() => Assert.Empty(Validate(Circle(500)));

    [Fact]
    public void FiveHundredAndOneVertices_AreRejected() =>
        Assert.Contains("at most 500", Assert.Single(Validate(Circle(501))["[0].vertices"]));

    [Fact]
    public void MissingVertices_AreRejected() =>
        Assert.Contains("[0].vertices", FeatureValidator.ValidatePolygons([new CreatePolygonDto()]).Keys);

    [Fact]
    public void Polygons_HundredItemsAccepted_HundredAndOneRejected_EmptyRejected()
    {
        var item = new CreatePolygonDto { Vertices = Triangle };

        Assert.Empty(FeatureValidator.ValidatePolygons(Enumerable.Repeat(item, 100).ToList()));
        Assert.Contains("$", FeatureValidator.ValidatePolygons(Enumerable.Repeat(item, 101).ToList()).Keys);
        Assert.Contains("$", FeatureValidator.ValidatePolygons([]).Keys);
        Assert.Contains("$", FeatureValidator.ValidatePolygons(null).Keys);
    }

    [Fact]
    public void Objects_HundredItemsAccepted_HundredAndOneRejected_EmptyRejected()
    {
        Assert.Empty(FeatureValidator.ValidateObjects(Enumerable.Repeat(Marker(), 100).ToList()));
        Assert.Contains("$", FeatureValidator.ValidateObjects(Enumerable.Repeat(Marker(), 101).ToList()).Keys);
        Assert.Contains("$", FeatureValidator.ValidateObjects([]).Keys);
    }

    [Fact]
    public void NameOf100Characters_IsAccepted_101IsRejected()
    {
        var ok = new CreatePolygonDto { Name = new string('a', 100), Vertices = Triangle };
        var tooLong = new CreatePolygonDto { Name = new string('a', 101), Vertices = Triangle };

        Assert.Empty(FeatureValidator.ValidatePolygons([ok]));
        Assert.Contains("[0].name", FeatureValidator.ValidatePolygons([tooLong]).Keys);
    }

    [Fact]
    public void UnknownSymbolType_IsRejected()
    {
        var item = new CreateObjectDto { SymbolType = (SymbolType)99, Position = [1, 1] };

        Assert.Contains("[0].symbolType", FeatureValidator.ValidateObjects([item]).Keys);
    }

    [Fact]
    public void MissingSymbolType_IsRejected() =>
        Assert.Contains("[0].symbolType", FeatureValidator.ValidateObjects([new CreateObjectDto { Position = [1, 1] }]).Keys);

    [Theory]
    [InlineData(90.0001, 0)]
    [InlineData(0, -180.0001)]
    [InlineData(double.NaN, 0)]
    public void ObjectPositionOutOfRange_IsRejected(double lat, double lon) =>
        Assert.Contains("[0].position", FeatureValidator.ValidateObjects([Marker(lat, lon)]).Keys);

    [Fact]
    public void ObjectPositionOnBoundary_IsAccepted() =>
        Assert.Empty(FeatureValidator.ValidateObjects([Marker(90, 180), Marker(-90, -180)]));

    [Theory]
    [InlineData(-500.1)]
    [InlineData(100000.1)]
    [InlineData(double.NaN)]
    public void AltitudeOutOfRange_IsRejected(double altitude)
    {
        var item = new CreateObjectDto { SymbolType = SymbolType.Jeep, Position = [1, 1], Altitude = altitude };

        Assert.Contains("[0].altitude", FeatureValidator.ValidateObjects([item]).Keys);
    }

    [Fact]
    public void ErrorsAreKeyedByItemIndex()
    {
        var errors = FeatureValidator.ValidateObjects([Marker(), Marker(91, 0)]);

        Assert.Equal(["[1].position"], errors.Keys);
    }

    [Fact]
    public void CollinearVertices_AreRejectedAsHavingNoArea()
    {
        var errors = Validate([[0, 0], [1, 1], [2, 2]]);

        Assert.Contains("no area", Assert.Single(Assert.Single(errors).Value));
    }

    [Fact]
    public void ThinButRealSliver_IsAccepted()
    {
        Assert.Empty(Validate([[0, 0], [0, 1], [0.0001, 0.5]]));
    }

    [Fact]
    public void ClosedRingOf501Points_IsAcceptedBecauseTheClosingPointIsDropped()
    {
        var ring = Circle(500).Append(Circle(500)[0]).ToArray();

        Assert.Empty(Validate(ring));
    }

    [Fact]
    public void HugeVertexArray_IsRejectedWithASingleErrorBeforeAnyPerVertexWork()
    {
        var vertices = Enumerable.Range(0, 5000).Select(_ => new[] { double.NaN, double.NaN }).ToArray();

        var errors = Validate(vertices);

        var message = Assert.Single(Assert.Single(errors).Value);
        Assert.Contains("at most 500", message);
    }

    [Fact]
    public void ReportedErrors_AreCappedSoTheResponseCannotAmplifyTheRequest()
    {
        var items = Enumerable.Range(0, 100).Select(_ => Marker(999, 999)).ToList();

        var errors = FeatureValidator.ValidateObjects(items);

        Assert.Equal(FeatureValidator.MaxReportedErrors, errors.Values.Sum(messages => messages.Length));
    }

    [Fact]
    public void ReportedErrors_AreCappedWithinASinglePolygon()
    {
        var vertices = Enumerable.Range(0, 400).Select(_ => new[] { 999.0, 999.0 }).ToArray();

        var errors = Validate(vertices);

        Assert.Equal(FeatureValidator.MaxReportedErrors, errors.Count);
    }
}
