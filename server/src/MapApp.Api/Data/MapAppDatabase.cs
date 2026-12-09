using MapApp.Api.Domain;
using Microsoft.Extensions.Options;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>
/// Singleton gateway to the application's database. Collection handles are thread-safe and cheap,
/// so they are resolved once and shared by the scoped repository and the state store.
/// </summary>
public sealed class MapAppDatabase
{
    public const string FeaturesCollectionName = "mapFeatures";
    public const string StateCollectionName = "mapState";

    public MapAppDatabase(IMongoClient client, IOptions<MongoDbOptions> options)
    {
        Database = client.GetDatabase(options.Value.Database);
        Features = Database.GetCollection<MapFeature>(FeaturesCollectionName);
        State = Database.GetCollection<MapState>(StateCollectionName);
    }

    public IMongoDatabase Database { get; }

    public IMongoCollection<MapFeature> Features { get; }

    public IMongoCollection<MapState> State { get; }
}
