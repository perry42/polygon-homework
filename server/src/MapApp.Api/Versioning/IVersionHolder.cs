namespace MapApp.Api.Versioning;

/// <summary>
/// In-memory mirror of the board version. Reads are lock-free so a <c>304</c> can be answered
/// without touching MongoDB.
/// </summary>
public interface IVersionHolder
{
    /// <summary>The current version: 32 lowercase hex characters (a Guid without dashes).</summary>
    string Current { get; }

    /// <summary>Loads the persisted version into memory. Call once at startup.</summary>
    Task InitializeAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Generates a new version, persists it, and only then publishes it in memory, so a client can
    /// never observe a new version before it is durable. Returns the new version.
    /// </summary>
    Task<string> RotateAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Publishes a new version in memory only, without persisting it. A last resort for when data has
    /// already changed but the version cannot be stored: clients still see the change at once, and the
    /// next successful <see cref="RotateAsync"/> persists a fresh version. Returns the new version.
    /// </summary>
    Task<string> PublishUnpersistedAsync();
}
