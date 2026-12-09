using MapApp.Api.Data;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MongoDB.Driver;

namespace MapApp.Tests.Integration;

/// <summary>
/// Builds the real persistence stack against the local compose MongoDB in a throwaway database
/// (<c>mapapp_tests_&lt;guid&gt;</c>) that is dropped afterwards. Start Mongo first: <c>docker compose up -d mongo</c>.
/// </summary>
public sealed class MongoFixture : IAsyncLifetime
{
    private readonly string _databaseName = $"mapapp_tests_{Guid.NewGuid():N}";
    private ServiceProvider _provider = null!;

    public IServiceProvider Services => _provider;

    public IMongoDatabase Database => _provider.GetRequiredService<MapAppDatabase>().Database;

    public async Task InitializeAsync()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MongoDb:ConnectionString"] = Environment.GetEnvironmentVariable("MongoDb__ConnectionString") ?? "mongodb://localhost:27017",
                ["MongoDb:Database"] = _databaseName,
            })
            .Build();

        _provider = new ServiceCollection()
            .AddLogging(logging => logging.AddDebug())
            .AddMongoPersistence(configuration)
            .BuildServiceProvider();

        await _provider.InitializePersistenceAsync(CancellationToken.None);
    }

    public async Task DisposeAsync()
    {
        await _provider.GetRequiredService<IMongoClient>().DropDatabaseAsync(_databaseName);
        await _provider.DisposeAsync();
    }
}
