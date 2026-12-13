using MapApp.Api.Domain;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>
/// Idempotent startup bootstrap: makes sure the collection, its <c>$jsonSchema</c> validator and the
/// <c>2dsphere</c> index exist and that the <c>mapState</c> version is a counter. Every step is safe to repeat, so restarts and concurrent instances
/// neither fail nor duplicate anything.
/// </summary>
public sealed class MongoInitializer
{
    private static readonly BsonDocument FeatureSchema = new("$jsonSchema", new BsonDocument
    {
        { "bsonType", "object" },
        { "required", new BsonArray { "featureType", "geometry", "bbox", "createdAt", "updatedAt" } },
        {
            "properties", new BsonDocument
            {
                { "featureType", new BsonDocument { { "enum", new BsonArray { "polygon", "object" } } } },
                {
                    "geometry", new BsonDocument
                    {
                        { "bsonType", "object" },
                        { "required", new BsonArray { "type", "coordinates" } },
                        { "properties", new BsonDocument { { "type", new BsonDocument { { "enum", new BsonArray { "Polygon", "Point" } } } } } },
                    }
                },
                { "bbox", new BsonDocument { { "bsonType", "array" }, { "minItems", 4 }, { "maxItems", 4 } } },
                { "createdAt", new BsonDocument { { "bsonType", "date" } } },
                { "updatedAt", new BsonDocument { { "bsonType", "date" } } },
            }
        },
    });

    private readonly MapAppDatabase _database;
    private readonly ILogger<MongoInitializer> _logger;

    public MongoInitializer(MapAppDatabase database, ILogger<MongoInitializer> logger)
    {
        _database = database;
        _logger = logger;
    }

    /// <summary>Creates or updates the collection, validator and index. The first call also proves MongoDB is reachable.</summary>
    public async Task InitializeAsync(CancellationToken cancellationToken)
    {
        await EnsureFeaturesCollectionAsync(cancellationToken);
        await EnsureGeoIndexAsync(cancellationToken);
        await EnsureStateDocumentAsync(cancellationToken);
        _logger.LogInformation("MongoDB database {Database} is ready.", _database.Database.DatabaseNamespace.DatabaseName);
    }

    private async Task EnsureFeaturesCollectionAsync(CancellationToken cancellationToken)
    {
        var name = MapAppDatabase.FeaturesCollectionName;
        var existing = await _database.Database.ListCollectionNamesAsync(
            new ListCollectionNamesOptions { Filter = new BsonDocument("name", name) }, cancellationToken);

        var command = new BsonDocument
        {
            { await existing.AnyAsync(cancellationToken) ? "collMod" : "create", name },
            { "validator", FeatureSchema },
            { "validationLevel", "strict" },
            { "validationAction", "error" },
        };

        await _database.Database.RunCommandAsync<BsonDocument>(command, cancellationToken: cancellationToken);
    }

    private Task EnsureGeoIndexAsync(CancellationToken cancellationToken)
    {
        var keys = Builders<MapFeature>.IndexKeys.Geo2DSphere("geometry");
        return _database.Features.Indexes.CreateOneAsync(new CreateIndexModel<MapFeature>(keys), cancellationToken: cancellationToken);
    }

    /// <summary>
    /// Makes sure <c>mapState</c> holds a numeric version. A legacy document whose version is a string
    /// (the old Guid form) is reset to 1, and a missing one is created with 1. Both updates match on
    /// state, so running them from several instances at once changes nothing the second time.
    /// </summary>
    private async Task EnsureStateDocumentAsync(CancellationToken cancellationToken)
    {
        var state = _database.Database.GetCollection<BsonDocument>(MapAppDatabase.StateCollectionName);
        var seed = new BsonDocument { { "version", 1L }, { "updatedAt", DateTime.UtcNow } };

        var legacy = new BsonDocument { { "_id", MapState.SingletonId }, { "version", new BsonDocument("$type", "string") } };
        await state.UpdateOneAsync(legacy, new BsonDocument("$set", seed), cancellationToken: cancellationToken);

        try
        {
            await state.UpdateOneAsync(
                new BsonDocument("_id", MapState.SingletonId),
                new BsonDocument("$setOnInsert", seed),
                new UpdateOptions { IsUpsert = true },
                cancellationToken);
        }
        catch (MongoWriteException ex) when (ex.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            _logger.LogDebug("mapState was created by another instance at the same moment.");
        }
    }
}
