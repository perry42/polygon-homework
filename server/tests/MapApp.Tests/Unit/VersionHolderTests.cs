using System.Text.RegularExpressions;
using MapApp.Api.Versioning;

namespace MapApp.Tests.Unit;

public partial class VersionHolderTests
{
    [GeneratedRegex("^[0-9a-f]{32}$")]
    private static partial Regex ThirtyTwoHex();

    private sealed class FakeStore : IMapStateStore
    {
        private readonly Random _random = new(7);

        public string? Persisted { get; private set; } = "0123456789abcdef0123456789abcdef";

        public Task<string> GetOrCreateVersionAsync(CancellationToken cancellationToken) => Task.FromResult(Persisted!);

        public async Task SaveVersionAsync(string version, CancellationToken cancellationToken)
        {
            await Task.Delay(_random.Next(0, 3), cancellationToken);
            Persisted = version;
        }
    }

    [Fact]
    public async Task PublishUnpersistedAsync_ChangesTheVersionInMemoryWithoutTouchingTheStore()
    {
        var store = new FakeStore();
        var holder = new VersionHolder(store);
        await holder.InitializeAsync(CancellationToken.None);
        var persisted = store.Persisted;

        var next = await holder.PublishUnpersistedAsync();

        Assert.Equal(next, holder.Current);
        Assert.NotEqual(persisted, next);
        Assert.Matches(ThirtyTwoHex(), next);
        Assert.Equal(persisted, store.Persisted);
    }

    [Fact]
    public async Task Initialize_LoadsThePersistedVersion()
    {
        var store = new FakeStore();
        var holder = new VersionHolder(store);

        await holder.InitializeAsync(CancellationToken.None);

        Assert.Equal(store.Persisted, holder.Current);
    }

    [Fact]
    public async Task NewHolderOverSameStore_SeesTheSameVersion_SimulatingRestart()
    {
        var store = new FakeStore();
        var first = new VersionHolder(store);
        await first.InitializeAsync(CancellationToken.None);
        await first.RotateAsync(CancellationToken.None);

        var afterRestart = new VersionHolder(store);
        await afterRestart.InitializeAsync(CancellationToken.None);

        Assert.Equal(first.Current, afterRestart.Current);
    }

    [Fact]
    public async Task Rotate_ReturnsNewThirtyTwoHexVersionAndPersistsIt()
    {
        var store = new FakeStore();
        var holder = new VersionHolder(store);
        await holder.InitializeAsync(CancellationToken.None);
        var before = holder.Current;

        var next = await holder.RotateAsync(CancellationToken.None);

        Assert.NotEqual(before, next);
        Assert.Matches(ThirtyTwoHex(), next);
        Assert.Equal(next, holder.Current);
        Assert.Equal(next, store.Persisted);
    }

    [Fact]
    public async Task HundredConcurrentRotations_LeaveMemoryEqualToLastPersistedValue()
    {
        var store = new FakeStore();
        var holder = new VersionHolder(store);
        await holder.InitializeAsync(CancellationToken.None);

        var results = await Task.WhenAll(
            Enumerable.Range(0, 100).Select(_ => Task.Run(() => holder.RotateAsync(CancellationToken.None))));

        Assert.Equal(store.Persisted, holder.Current);
        Assert.Equal(100, results.Distinct().Count());
    }
}
