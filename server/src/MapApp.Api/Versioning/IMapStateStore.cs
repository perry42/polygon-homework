namespace MapApp.Api.Versioning;

/// <summary>
/// Durable home of the board version (the <c>mapState</c> document). Kept behind an interface so
/// <see cref="VersionHolder"/> can be unit tested without MongoDB.
/// </summary>
public interface IMapStateStore
{
    /// <summary>Returns the persisted version, creating one if the state document does not exist yet.</summary>
    Task<string> GetOrCreateVersionAsync(CancellationToken cancellationToken);

    /// <summary>Persists a new version.</summary>
    Task SaveVersionAsync(string version, CancellationToken cancellationToken);
}
