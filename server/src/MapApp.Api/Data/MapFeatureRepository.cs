using MapApp.Api.Domain;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>MongoDB implementation of <see cref="IMapFeatureRepository"/> over the polymorphic <c>mapFeatures</c> collection.</summary>
public sealed class MapFeatureRepository : IMapFeatureRepository
{
    private readonly MapAppDatabase _database;
    private readonly ILogger<MapFeatureRepository> _logger;

    public MapFeatureRepository(MapAppDatabase database, ILogger<MapFeatureRepository> logger)
    {
        _database = database;
        _logger = logger;
    }

    /// <summary>
    /// Ids are assigned before the write so that, if MongoDB rejects the batch halfway (the
    /// documents before the bad one are already stored), exactly those documents can be removed.
    /// The cleanup ignores the caller's cancellation token on purpose: a cancelled request must
    /// not leave a partial batch behind.
    /// </summary>
    public async Task InsertManyAsync(IReadOnlyCollection<MapFeature> features, CancellationToken cancellationToken)
    {
        foreach (var feature in features)
        {
            feature.Id ??= ObjectId.GenerateNewId().ToString();
        }

        try
        {
            await _database.Features.InsertManyAsync(features, cancellationToken: cancellationToken);
        }
        catch
        {
            try
            {
                await DeleteByIdsAsync(features.Select(f => f.Id!).ToList(), CancellationToken.None);
            }
            catch (Exception cleanupFailure)
            {
                _logger.LogError(cleanupFailure, "Could not remove the partially inserted batch.");
            }

            throw;
        }
    }

    public Task DeleteByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken cancellationToken) =>
        _database.Features.DeleteManyAsync(Builders<MapFeature>.Filter.In(f => f.Id, ids), cancellationToken);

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
