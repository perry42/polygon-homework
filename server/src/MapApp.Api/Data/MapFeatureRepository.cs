using MapApp.Api.Domain;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>MongoDB implementation of <see cref="IMapFeatureRepository"/> over the polymorphic <c>mapFeatures</c> collection.</summary>
public sealed class MapFeatureRepository : IMapFeatureRepository
{
    private readonly MapAppDatabase _database;

    public MapFeatureRepository(MapAppDatabase database)
    {
        _database = database;
    }

    public Task InsertManyAsync(IReadOnlyCollection<MapFeature> features, CancellationToken cancellationToken) =>
        _database.Features.InsertManyAsync(features, cancellationToken: cancellationToken);

    public async Task<IReadOnlyList<PolygonFeature>> GetPolygonsAsync(CancellationToken cancellationToken)
    {
        var sort = Builders<PolygonFeature>.Sort.Ascending(f => f.CreatedAt).Ascending(f => f.Id);
        return await _database.Features.OfType<PolygonFeature>()
            .Find(FilterDefinition<PolygonFeature>.Empty)
            .Sort(sort)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ObjectFeature>> GetObjectsAsync(CancellationToken cancellationToken)
    {
        var sort = Builders<ObjectFeature>.Sort.Ascending(f => f.CreatedAt).Ascending(f => f.Id);
        return await _database.Features.OfType<ObjectFeature>()
            .Find(FilterDefinition<ObjectFeature>.Empty)
            .Sort(sort)
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> DeleteAsync(string id, FeatureType type, CancellationToken cancellationToken)
    {
        if (!ObjectId.TryParse(id, out _))
        {
            return false;
        }

        var filters = Builders<MapFeature>.Filter;
        var typeFilter = type == FeatureType.Polygon ? filters.OfType<PolygonFeature>() : filters.OfType<ObjectFeature>();
        var result = await _database.Features.DeleteOneAsync(
            filters.And(filters.Eq(f => f.Id, id), typeFilter), cancellationToken);

        return result.DeletedCount > 0;
    }

    public async Task<long> DeleteAllPolygonsAsync(CancellationToken cancellationToken)
    {
        var result = await _database.Features.DeleteManyAsync(
            Builders<MapFeature>.Filter.OfType<PolygonFeature>(), cancellationToken);

        return result.DeletedCount;
    }
}
