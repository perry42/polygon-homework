using MapApp.Api.Data;
using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Mapping;
using MapApp.Api.Versioning;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Tests.Integration;

[Trait("Category", "Integration")]
public class PersistenceIntegrationTests : IClassFixture<MongoFixture>
{
    private readonly MongoFixture _fixture;

    public PersistenceIntegrationTests(MongoFixture fixture)
    {
        _fixture = fixture;
    }

    private static PolygonFeature NewPolygon() => GeoJsonMapper.ToEntity(
        new CreatePolygonDto { Vertices = [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]] }, DateTime.UtcNow);

    private static ObjectFeature NewObject(SymbolType symbol = SymbolType.Jeep) => GeoJsonMapper.ToEntity(
        new CreateObjectDto { SymbolType = symbol, Position = [31.77, 35.21] }, DateTime.UtcNow);

    private IMapFeatureRepository Repository() =>
        _fixture.Services.CreateScope().ServiceProvider.GetRequiredService<IMapFeatureRepository>();

    [Fact]
    public async Task Initialization_CreatesGeoIndexAndValidator_AndIsRepeatable()
    {
        await _fixture.Services.GetRequiredService<MongoInitializer>().InitializeAsync(CancellationToken.None);

        var collection = _fixture.Database.GetCollection<BsonDocument>(MapAppDatabase.FeaturesCollectionName);
        var indexes = await (await collection.Indexes.ListAsync()).ToListAsync();
        Assert.Single(indexes, i => i["key"].AsBsonDocument.Contains("geometry") && i["key"]["geometry"] == "2dsphere");

        var info = await (await _fixture.Database.ListCollectionsAsync(
            new ListCollectionsOptions { Filter = new BsonDocument("name", MapAppDatabase.FeaturesCollectionName) })).SingleAsync();
        Assert.True(info["options"].AsBsonDocument.Contains("validator"));

        await Assert.ThrowsAsync<MongoWriteException>(() =>
            collection.InsertOneAsync(new BsonDocument("featureType", "x")));
    }

    [Fact]
    public async Task MapState_IsCreatedOnce_AndHolderMatchesIt()
    {
        var state = _fixture.Database.GetCollection<BsonDocument>(MapAppDatabase.StateCollectionName);
        var document = await state.Find(new BsonDocument("_id", "map")).SingleAsync();

        Assert.Matches("^[0-9a-f]{32}$", document["version"].AsString);
        Assert.Equal(document["version"].AsString, _fixture.Services.GetRequiredService<IVersionHolder>().Current);
    }

    [Fact]
    public async Task RotateAsync_PersistsBeforePublishing()
    {
        var holder = _fixture.Services.GetRequiredService<IVersionHolder>();

        var next = await holder.RotateAsync(CancellationToken.None);

        var state = _fixture.Database.GetCollection<BsonDocument>(MapAppDatabase.StateCollectionName);
        Assert.Equal(next, (await state.Find(new BsonDocument("_id", "map")).SingleAsync())["version"].AsString);
        Assert.Equal(next, holder.Current);
    }

    [Fact]
    public async Task InsertedFeatures_AreStoredAsValidGeoJson()
    {
        var repository = Repository();
        var polygon = NewPolygon();
        var obj = NewObject();
        await repository.InsertManyAsync([polygon, obj], CancellationToken.None);

        var raw = _fixture.Database.GetCollection<BsonDocument>(MapAppDatabase.FeaturesCollectionName);
        var storedPolygon = await raw.Find(new BsonDocument("_id", ObjectId.Parse(polygon.Id))).SingleAsync();
        var storedObject = await raw.Find(new BsonDocument("_id", ObjectId.Parse(obj.Id))).SingleAsync();

        Assert.Equal("polygon", storedPolygon["featureType"].AsString);
        Assert.Equal("Polygon", storedPolygon["geometry"]["type"].AsString);
        var ring = storedPolygon["geometry"]["coordinates"][0].AsBsonArray;
        Assert.Equal(4, ring.Count);
        Assert.Equal(ring[0], ring[3]);
        Assert.InRange(ring[0][0].AsDouble, 34, 35);
        Assert.Equal(4, storedPolygon["bbox"].AsBsonArray.Count);
        Assert.Equal("Point", storedPolygon["centroid"]["type"].AsString);
        Assert.True(storedPolygon["altitude"].IsBsonNull);
        Assert.True(storedPolygon["properties"].AsBsonDocument.ElementCount == 0);
        Assert.True(storedPolygon["createdAt"].IsValidDateTime);

        Assert.Equal("object", storedObject["featureType"].AsString);
        Assert.Equal("Point", storedObject["geometry"]["type"].AsString);
        Assert.Equal(new BsonArray { 35.21, 31.77 }, storedObject["geometry"]["coordinates"]);
        Assert.Equal("jeep", storedObject["properties"]["symbolType"].AsString);
        Assert.False(storedObject.Contains("centroid"));
    }

    [Fact]
    public async Task Repository_RoundTrip_ListsDeletesByTypeAndKeepsOrder()
    {
        var repository = Repository();
        var polygons = new[] { NewPolygon(), NewPolygon() };
        var objects = new[] { NewObject(SymbolType.Marker), NewObject(SymbolType.Jeep) };
        await repository.InsertManyAsync([.. polygons, .. objects], CancellationToken.None);

        var listedPolygons = await repository.GetPolygonsAsync(CancellationToken.None);
        var listedObjects = await repository.GetObjectsAsync(CancellationToken.None);

        Assert.Equal(polygons.Select(p => p.Id), listedPolygons.Select(p => p.Id).Where(id => polygons.Any(p => p.Id == id)));
        Assert.Equal([SymbolType.Marker, SymbolType.Jeep], listedObjects.Where(o => objects.Any(x => x.Id == o.Id)).Select(o => o.SymbolType));

        Assert.False(await repository.DeleteAsync(objects[0].Id!, FeatureType.Polygon, CancellationToken.None));
        Assert.False(await repository.DeleteAsync("not-an-id", FeatureType.Polygon, CancellationToken.None));
        Assert.False(await repository.DeleteAsync(ObjectId.GenerateNewId().ToString(), FeatureType.Object, CancellationToken.None));
        Assert.True(await repository.DeleteAsync(objects[0].Id!, FeatureType.Object, CancellationToken.None));

        Assert.True(await repository.DeleteAllPolygonsAsync(CancellationToken.None) >= 2);
        Assert.Empty(await repository.GetPolygonsAsync(CancellationToken.None));
        Assert.Contains(await repository.GetObjectsAsync(CancellationToken.None), o => o.Id == objects[1].Id);
    }
}
