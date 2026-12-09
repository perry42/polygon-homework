using MapApp.Api.Versioning;
using Microsoft.Extensions.Options;
using MongoDB.Driver;

namespace MapApp.Api.Data;

/// <summary>Dependency-injection wiring for the MongoDB persistence layer.</summary>
public static class PersistenceExtensions
{
    /// <summary>
    /// Registers the thread-safe, long-lived pieces (client, database gateway, version holder) as
    /// singletons and the per-request repository as scoped.
    /// </summary>
    public static IServiceCollection AddMongoPersistence(this IServiceCollection services, IConfiguration configuration)
    {
        MongoMappings.Register();

        services.AddOptions<MongoDbOptions>()
            .Bind(configuration.GetSection(MongoDbOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton<IMongoClient>(provider =>
        {
            var options = provider.GetRequiredService<IOptions<MongoDbOptions>>().Value;
            var settings = MongoClientSettings.FromConnectionString(options.ConnectionString);
            settings.ServerSelectionTimeout = MongoDbOptions.ServerSelectionTimeout;
            return new MongoClient(settings);
        });
        services.AddSingleton<MapAppDatabase>();
        services.AddSingleton<MongoInitializer>();
        services.AddSingleton<IMapStateStore, MongoMapStateStore>();
        services.AddSingleton<IVersionHolder, VersionHolder>();
        services.AddScoped<IMapFeatureRepository, MapFeatureRepository>();

        return services;
    }

    /// <summary>Prepares MongoDB (schema, index, state document) and loads the version into memory.</summary>
    public static async Task InitializePersistenceAsync(this IServiceProvider services, CancellationToken cancellationToken)
    {
        await services.GetRequiredService<MongoInitializer>().InitializeAsync(cancellationToken);
        await services.GetRequiredService<IVersionHolder>().InitializeAsync(cancellationToken);
    }
}
