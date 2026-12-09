namespace MapApp.Api.Infrastructure;

/// <summary>Registers the one explicit CORS policy the API contract allows.</summary>
public static class CorsExtensions
{
    public const string PolicyName = "ClientDevOrigin";

    public const string ConfigurationKey = "Cors:AllowedOrigins";

    /// <summary>The Vite dev server; used when no origin is configured.</summary>
    public const string DefaultOrigin = "http://localhost:5173";

    /// <summary>
    /// Allows only the configured origins (default: the Vite dev server). No wildcard: only exact
    /// origins may call the API from a browser.
    /// </summary>
    public static IServiceCollection AddMapAppCors(this IServiceCollection services, IConfiguration? configuration = null)
    {
        var origins = configuration?.GetSection(ConfigurationKey).Get<string[]>() is { Length: > 0 } configured
            ? configured
            : [DefaultOrigin];

        return services.AddCors(options => options.AddPolicy(PolicyName, policy => policy
            .WithOrigins(origins)
            .WithMethods("GET", "POST", "DELETE")
            .WithHeaders("Content-Type")
            .WithExposedHeaders("ETag")));
    }
}
