using MapApp.Api.Versioning;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>MongoDB-backed <see cref="IMapStateStore"/> using the single <c>mapState</c> document.</summary>
public sealed class MongoMapStateStore : IMapStateStore
{
    private readonly MapAppDatabase _database;

    public MongoMapStateStore(MapAppDatabase database)
    {
        _database = database;
    }

    /// <summary>
    /// Atomic upsert with <c>$setOnInsert</c>: the first caller creates the document, every later
    /// caller (including a restart or a second instance) reads the existing version unchanged.
    /// </summary>
    public async Task<string> GetOrCreateVersionAsync(CancellationToken cancellationToken)
    {
        var update = Builders<MapState>.Update
            .SetOnInsert(s => s.Version, Guid.NewGuid().ToString("N"))
            .SetOnInsert(s => s.UpdatedAt, DateTime.UtcNow);

        var state = await _database.State.FindOneAndUpdateAsync(
            s => s.Id == MapState.SingletonId,
            update,
            new FindOneAndUpdateOptions<MapState> { IsUpsert = true, ReturnDocument = ReturnDocument.After },
            cancellationToken);

        return state.Version;
    }

    public Task SaveVersionAsync(string version, CancellationToken cancellationToken)
    {
        var update = Builders<MapState>.Update
            .Set(s => s.Version, version)
            .Set(s => s.UpdatedAt, DateTime.UtcNow);

        return _database.State.UpdateOneAsync(
            s => s.Id == MapState.SingletonId,
            update,
            new UpdateOptions { IsUpsert = true },
            cancellationToken);
    }
}
