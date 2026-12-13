using MapApp.Api.Data;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Driver;

namespace MapApp.Tests.Integration;

/// <summary>
/// The shared, MongoDB-stored board version against a real database. Each "replica" below has its
/// own client, database gateway and version object, so they share nothing but the stored document.
/// </summary>
[Trait("Category", "Integration")]
public sealed class BoardVersionIntegrationTests : IAsyncLifetime
{
    private readonly string _databaseName = $"mapapp_tests_{Guid.NewGuid():N}";
    private readonly List<MongoClient> _clients = [];

    private IMongoCollection<BsonDocument> RawState =>
        new MongoClient(ApiFactory.ConnectionString).GetDatabase(_databaseName).GetCollection<BsonDocument>(MapAppDatabase.StateCollectionName);

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync()
    {
        await new MongoClient(ApiFactory.ConnectionString).DropDatabaseAsync(_databaseName);
        _clients.ForEach(client => client.Dispose());
    }

    private MapAppDatabase NewReplicaDatabase()
    {
        var client = new MongoClient(ApiFactory.ConnectionString);
        _clients.Add(client);
        return new MapAppDatabase(client, Options.Create(new MongoDbOptions { ConnectionString = ApiFactory.ConnectionString, Database = _databaseName }));
    }

    private static Task StartAsync(MapAppDatabase database) =>
        new MongoInitializer(database, NullLogger<MongoInitializer>.Instance).InitializeAsync(CancellationToken.None);

    [Fact]
    public async Task Startup_CreatesTheStateDocumentWithVersionOne()
    {
        var database = NewReplicaDatabase();
        await StartAsync(database);

        Assert.Equal("1", await new MongoBoardVersion(database).GetCurrentAsync(CancellationToken.None));
        Assert.True((await RawState.Find(new BsonDocument("_id", "map")).SingleAsync())["version"].IsInt64);
    }

    [Fact]
    public async Task Startup_IsRepeatableAndDoesNotResetAnExistingCounter()
    {
        var database = NewReplicaDatabase();
        await StartAsync(database);
        var version = new MongoBoardVersion(database);
        await version.RotateAsync(CancellationToken.None);

        await StartAsync(database);

        Assert.Equal("2", await version.GetCurrentAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Startup_ConvertsALegacyGuidVersionToTheNumericCounter()
    {
        await RawState.InsertOneAsync(new BsonDocument { { "_id", "map" }, { "version", "0123456789abcdef0123456789abcdef" } });
        var database = NewReplicaDatabase();

        await StartAsync(database);
        await StartAsync(database);

        var stored = await RawState.Find(new BsonDocument("_id", "map")).SingleAsync();
        Assert.True(stored["version"].IsInt64);
        Assert.Equal(1L, stored["version"].AsInt64);
        Assert.Equal("2", await new MongoBoardVersion(database).RotateAsync(CancellationToken.None));
    }

    [Fact]
    public async Task ConcurrentStartupFromSeveralReplicas_LeavesOneDocumentWithVersionOne()
    {
        var replicas = Enumerable.Range(0, 5).Select(_ => NewReplicaDatabase()).ToList();

        await Task.WhenAll(replicas.Select(replica => Task.Run(() => StartAsync(replica))));

        var documents = await RawState.Find(FilterDefinition<BsonDocument>.Empty).ToListAsync();
        Assert.Equal(1L, Assert.Single(documents)["version"].AsInt64);
    }

    [Fact]
    public async Task TwoReplicas_SeeTheSameVersionAfterOneOfThemRotates()
    {
        var first = NewReplicaDatabase();
        var second = NewReplicaDatabase();
        await StartAsync(first);
        await StartAsync(second);
        var versionA = new MongoBoardVersion(first);
        var versionB = new MongoBoardVersion(second);
        var before = await versionB.GetCurrentAsync(CancellationToken.None);

        var rotated = await versionA.RotateAsync(CancellationToken.None);

        Assert.NotEqual(before, rotated);
        Assert.Equal(rotated, await versionB.GetCurrentAsync(CancellationToken.None));
    }

    [Fact]
    public async Task HundredConcurrentRotations_ReturnDistinctValuesAndAdvanceByExactlyHundred()
    {
        var database = NewReplicaDatabase();
        await StartAsync(database);
        var version = new MongoBoardVersion(database);

        var results = await Task.WhenAll(
            Enumerable.Range(0, 100).Select(_ => Task.Run(() => version.RotateAsync(CancellationToken.None))));

        var numbers = results.Select(long.Parse).Order().ToList();
        Assert.Equal(Enumerable.Range(2, 100).Select(n => (long)n), numbers);
        Assert.Equal("101", await version.GetCurrentAsync(CancellationToken.None));
    }

    [Fact]
    public async Task SequentialRotations_StrictlyIncrease()
    {
        var database = NewReplicaDatabase();
        await StartAsync(database);
        var version = new MongoBoardVersion(database);

        var values = new List<long>();
        for (var i = 0; i < 10; i++)
        {
            values.Add(long.Parse(await version.RotateAsync(CancellationToken.None)));
        }

        Assert.Equal(values.Order(), values);
        Assert.Equal(10, values.Distinct().Count());
    }
}
