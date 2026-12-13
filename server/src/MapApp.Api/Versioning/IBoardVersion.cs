namespace MapApp.Api.Versioning;

/// <summary>
/// The board version: a counter stored in MongoDB that grows by one on every change. Every API
/// instance reads and bumps the same stored value, so they all agree on freshness. Callers treat it
/// as an opaque string (its decimal form), which is also the <c>ETag</c> value.
/// </summary>
public interface IBoardVersion
{
    /// <summary>Reads the stored version with one primary-key lookup.</summary>
    Task<string> GetCurrentAsync(CancellationToken cancellationToken);

    /// <summary>Atomically increments the stored version and returns the new value.</summary>
    Task<string> RotateAsync(CancellationToken cancellationToken);
}
