using System.Text.Json;
using MapApp.Api.Data;
using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Infrastructure;
using MapApp.Api.Mapping;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Tests.Integration;

/// <summary>
/// Proves the contract section 5 backstop: when a polygon slips past the validator and the
/// <c>2dsphere</c> index rejects it (Mongo error 16755), the handler answers 400, never 500.
/// The exception is produced by the real server, so the driver's exception shapes are exercised for real.
/// </summary>
[Trait("Category", "Integration")]
public class GeoKeyBackstopTests : IClassFixture<MongoFixture>
{
    private readonly MongoFixture _fixture;

    public GeoKeyBackstopTests(MongoFixture fixture)
    {
        _fixture = fixture;
    }

    private static PolygonFeature SelfIntersectingPolygon() => GeoJsonMapper.ToEntity(
        new CreatePolygonDto { Vertices = [[0, 0], [10, 10], [10, 0], [0, 10]] }, DateTime.UtcNow);

    private IMapFeatureRepository Repository() =>
        _fixture.Services.CreateScope().ServiceProvider.GetRequiredService<IMapFeatureRepository>();

    private static async Task<(int Status, JsonElement Body)> HandleAsync(Exception exception)
    {
        var context = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        context.Response.Body = new MemoryStream();

        await new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance)
            .TryHandleAsync(context, exception, CancellationToken.None);

        context.Response.Body.Position = 0;
        return (context.Response.StatusCode, await JsonSerializer.DeserializeAsync<JsonElement>(context.Response.Body));
    }

    private static void AssertGeometryRejectedAs400((int Status, JsonElement Body) result)
    {
        Assert.Equal(400, result.Status);
        Assert.Equal("One or more validation errors occurred.", result.Body.GetProperty("title").GetString());
        Assert.Equal("The polygon geometry is not valid.", result.Body.GetProperty("errors").GetProperty("vertices")[0].GetString());
        Assert.DoesNotContain("16755", result.Body.GetRawText());
        Assert.DoesNotContain("Loop", result.Body.GetRawText());
    }

    [Fact]
    public async Task InvalidGeometry_InsertedInBulk_IsMappedTo400()
    {
        var ex = await Record.ExceptionAsync(() => Repository().InsertManyAsync([SelfIntersectingPolygon()], CancellationToken.None));

        Assert.NotNull(ex);
        AssertGeometryRejectedAs400(await HandleAsync(ex));
    }

    [Fact]
    public async Task InvalidGeometry_InsertedSingly_IsMappedTo400()
    {
        var ex = await Record.ExceptionAsync(() =>
            _fixture.Services.GetRequiredService<MapAppDatabase>().Features.InsertOneAsync(SelfIntersectingPolygon()));

        Assert.IsAssignableFrom<MongoWriteException>(ex);
        AssertGeometryRejectedAs400(await HandleAsync(ex!));
    }

    [Fact]
    public async Task OtherMongoWriteFailure_StaysA500()
    {
        var raw = _fixture.Database.GetCollection<BsonDocument>(MapAppDatabase.FeaturesCollectionName);

        var ex = await Record.ExceptionAsync(() => raw.InsertOneAsync(new BsonDocument("featureType", "x")));
        var (status, body) = await HandleAsync(ex!);

        Assert.Equal(500, status);
        Assert.Equal("An unexpected error occurred.", body.GetProperty("title").GetString());
    }

    [Fact]
    public async Task TwoDSphereIndex_AcceptsSmallPolygonsInEitherRingOrientation()
    {
        var collection = _fixture.Database.GetCollection<BsonDocument>("orientationProbe");
        await collection.Indexes.CreateOneAsync(new CreateIndexModel<BsonDocument>(Builders<BsonDocument>.IndexKeys.Geo2DSphere("geometry")));

        BsonDocument Square(string name, params double[][] ring) => new()
        {
            ["name"] = name,
            ["geometry"] = new BsonDocument { ["type"] = "Polygon", ["coordinates"] = new BsonArray { new BsonArray(ring.Select(p => new BsonArray(p))) } },
        };

        try
        {
            await collection.InsertManyAsync(
            [
                Square("ccw", [0, 0], [1, 0], [1, 1], [0, 1], [0, 0]),
                Square("cw", [0, 0], [0, 1], [1, 1], [1, 0], [0, 0]),
            ]);

            var inside = Builders<BsonDocument>.Filter.GeoIntersects("geometry", new MongoDB.Driver.GeoJsonObjectModel.GeoJsonPoint<MongoDB.Driver.GeoJsonObjectModel.GeoJson2DGeographicCoordinates>(new(0.5, 0.5)));
            var names = (await collection.Find(inside).ToListAsync()).Select(d => d["name"].AsString).Order().ToList();

            Assert.Equal(["ccw", "cw"], names);
        }
        finally
        {
            await _fixture.Database.DropCollectionAsync("orientationProbe");
        }
    }
}
