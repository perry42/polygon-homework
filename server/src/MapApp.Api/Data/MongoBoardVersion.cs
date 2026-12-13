using System.Globalization;
using MapApp.Api.Versioning;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>
/// <see cref="IBoardVersion"/> backed by the <c>mapState</c> document. It holds no state of its own,
/// so any number of instances (or restarts) stay consistent.
/// </summary>
public sealed class MongoBoardVersion : IBoardVersion
{
    private readonly MapAppDatabase _database;

    public MongoBoardVersion(MapAppDatabase database)
    {
        _database = database;
    }

    public async Task<string> GetCurrentAsync(CancellationToken cancellationToken)
    {
        var version = await _database.State
            .Find(s => s.Id == MapState.SingletonId)
            .Project(s => s.Version)
            .FirstOrDefaultAsync(cancellationToken);

        return Format(version);
    }

    /// <summary>One <c>$inc</c> in a single <c>findOneAndUpdate</c>: atomic, so concurrent callers always get distinct values.</summary>
    public async Task<string> RotateAsync(CancellationToken cancellationToken)
    {
        var update = Builders<MapState>.Update
            .Inc(s => s.Version, 1L)
            .Set(s => s.UpdatedAt, DateTime.UtcNow);

        var state = await _database.State.FindOneAndUpdateAsync(
            s => s.Id == MapState.SingletonId,
            update,
            new FindOneAndUpdateOptions<MapState> { IsUpsert = true, ReturnDocument = ReturnDocument.After },
            cancellationToken);

        return Format(state.Version);
    }

    private static string Format(long version) => version.ToString(CultureInfo.InvariantCulture);
}
