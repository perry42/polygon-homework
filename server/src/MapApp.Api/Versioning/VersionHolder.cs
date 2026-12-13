namespace MapApp.Api.Versioning;

/// <summary>
/// Singleton holder of the board version. Updates are serialised with a semaphore so that two
/// concurrent rotations cannot persist in one order and publish in the other (which would leave
/// memory and storage disagreeing). The field is <c>volatile</c> so readers need no lock.
/// </summary>
public sealed class VersionHolder : IVersionHolder
{
    private readonly IMapStateStore _store;
    private readonly SemaphoreSlim _writeGate = new(1, 1);
    private volatile string _current = string.Empty;

    public VersionHolder(IMapStateStore store)
    {
        _store = store;
    }

    public string Current => _current;

    public async Task InitializeAsync(CancellationToken cancellationToken)
    {
        _current = await _store.GetOrCreateVersionAsync(cancellationToken);
    }

    public async Task<string> RotateAsync(CancellationToken cancellationToken)
    {
        await _writeGate.WaitAsync(cancellationToken);
        try
        {
            var next = Guid.NewGuid().ToString("N");
            await _store.SaveVersionAsync(next, cancellationToken);
            _current = next;
            return next;
        }
        finally
        {
            _writeGate.Release();
        }
    }

    public async Task<string> PublishUnpersistedAsync()
    {
        await _writeGate.WaitAsync(CancellationToken.None);
        try
        {
            var next = Guid.NewGuid().ToString("N");
            _current = next;
            return next;
        }
        finally
        {
            _writeGate.Release();
        }
    }
}
