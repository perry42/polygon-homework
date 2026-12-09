namespace MapApp.Api.Infrastructure;

/// <summary>Registers the one explicit CORS policy the API contract allows.</summary>
public static class CorsExtensions
{
    public const string PolicyName = "ClientDevOrigin";

    /// <summary>The Vite dev server. No wildcard: only this exact origin may call the API from a browser.</summary>
    public const string AllowedOrigin = "http://localhost:5173";

    public static IServiceCollection AddMapAppCors(this IServiceCollection services) =>
        services.AddCors(options => options.AddPolicy(PolicyName, policy => policy
            .WithOrigins(AllowedOrigin)
            .WithMethods("GET", "POST", "DELETE")
            .WithHeaders("Content-Type")
            .WithExposedHeaders("ETag")));
}
