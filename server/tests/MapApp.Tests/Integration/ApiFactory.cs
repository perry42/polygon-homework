using System.Collections.Concurrent;
using MapApp.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Driver;
using MongoDB.Driver.Core.Configuration;

namespace MapApp.Tests.Integration;

/// <summary>
/// Hosts the real application (<c>Program</c>) in memory against the local compose MongoDB, using a
/// throwaway database <c>mapapp_tests_&lt;guid&gt;</c> that is dropped on dispose. The Mongo client is
/// replaced by one that records every command, so tests can prove which collections a request touched.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string ConnectionStringVariable = "MongoDb__ConnectionString";

    private readonly ConcurrentQueue<string> _commands = new();

    /// <summary>
    /// The throwaway database name. Set it to an existing name to start another instance over that
    /// database, which simulates a second API replica.
    /// </summary>
    public string DatabaseName { get; init; } = $"mapapp_tests_{Guid.NewGuid():N}";

    public CapturingLoggerProvider Logs { get; } = new();

    public static string ConnectionString =>
        Environment.GetEnvironmentVariable(ConnectionStringVariable) ?? "mongodb://localhost:27017";

    /// <summary>The Mongo commands issued since the last <see cref="ClearCommands"/>, as <c>command collection</c>.</summary>
    public IReadOnlyCollection<string> Commands => _commands.ToArray();

    public IMongoDatabase Database => Services.GetRequiredService<MapAppDatabase>().Database;

    public IMongoCollection<BsonDocument> RawFeatures => Database.GetCollection<BsonDocument>(MapAppDatabase.FeaturesCollectionName);

    public void ClearCommands() => _commands.Clear();

    /// <summary>Removes every feature so each test starts from an empty board (the version is left alone).</summary>
    public Task ResetFeaturesAsync() => RawFeatures.DeleteManyAsync(FilterDefinition<BsonDocument>.Empty);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("MongoDb:ConnectionString", ConnectionString);
        builder.UseSetting("MongoDb:Database", DatabaseName);
        builder.ConfigureLogging(logging => logging.AddProvider(Logs));
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<IMongoClient>(provider =>
            {
                var options = provider.GetRequiredService<IOptions<MongoDbOptions>>().Value;
                var settings = MongoClientSettings.FromConnectionString(options.ConnectionString);
                settings.ServerSelectionTimeout = MongoDbOptions.ServerSelectionTimeout;
                settings.ClusterConfigurator = cluster =>
                    cluster.Subscribe<MongoDB.Driver.Core.Events.CommandStartedEvent>(
                        e => _commands.Enqueue($"{e.CommandName} {e.Command.GetValue(e.CommandName, string.Empty)}"));
                return new MongoClient(settings);
            });
        });
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            new MongoClient(ConnectionString).DropDatabase(DatabaseName);
        }

        base.Dispose(disposing);
    }
}
