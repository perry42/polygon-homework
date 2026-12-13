using MapApp.Api.Data;
using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Services;
using MapApp.Api.Versioning;
using Microsoft.Extensions.Logging.Abstractions;

namespace MapApp.Tests.Unit;

public class MapFeatureServiceTests
{
    private sealed class FakeRepository : IMapFeatureRepository
    {
        public List<string> Inserted { get; } = [];

        public List<string> Undone { get; } = [];

        public Task InsertManyAsync(IReadOnlyCollection<MapFeature> features, CancellationToken cancellationToken)
        {
            foreach (var feature in features)
            {
                feature.Id = Guid.NewGuid().ToString("N")[..24];
                Inserted.Add(feature.Id);
            }

            return Task.CompletedTask;
        }

        public Task DeleteByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken cancellationToken)
        {
            Undone.AddRange(ids);
            return Task.CompletedTask;
        }

        public Task<IReadOnlyList<PolygonFeature>> GetPolygonsAsync(CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<IReadOnlyList<ObjectFeature>> GetObjectsAsync(CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<bool> DeleteAsync(string id, FeatureType type, CancellationToken cancellationToken) => Task.FromResult(true);

        public Task<long> DeleteAllPolygonsAsync(CancellationToken cancellationToken) => Task.FromResult(1L);
    }

    private sealed class FlakyBoardVersion : IBoardVersion
    {
        private int _failuresLeft;

        public FlakyBoardVersion(int failures)
        {
            _failuresLeft = failures;
        }

        public int Attempts { get; private set; }

        public int Reads { get; private set; }

        public Task<string> GetCurrentAsync(CancellationToken cancellationToken)
        {
            Reads++;
            return Task.FromResult("current");
        }

        public Task<string> RotateAsync(CancellationToken cancellationToken)
        {
            Attempts++;
            return _failuresLeft-- > 0 ? throw new IOException("mongo down") : Task.FromResult("new-version");
        }
    }

    private static readonly CreateObjectDto[] OneObject = [new() { SymbolType = SymbolType.Jeep, Position = [1, 1] }];

    private static MapFeatureService Service(FakeRepository repository, FlakyBoardVersion version) =>
        new(repository, version, NullLogger<MapFeatureService>.Instance);

    [Fact]
    public async Task Create_WhenFirstRotationFails_RetriesOnceAndKeepsTheData()
    {
        var repository = new FakeRepository();
        var version = new FlakyBoardVersion(failures: 1);

        var created = await Service(repository, version).CreateObjectsAsync(OneObject, CancellationToken.None);

        Assert.Equal("new-version", created.Version);
        Assert.Equal(2, version.Attempts);
        Assert.Empty(repository.Undone);
    }

    [Fact]
    public async Task Create_WhenRotationFailsTwice_UndoesTheInsertSoTheETagCannotGoStale()
    {
        var repository = new FakeRepository();
        var version = new FlakyBoardVersion(failures: 2);

        await Assert.ThrowsAsync<IOException>(() => Service(repository, version).CreateObjectsAsync(OneObject, CancellationToken.None));

        Assert.Equal(repository.Inserted, repository.Undone);
        Assert.Single(repository.Undone);
    }

    [Fact]
    public async Task Delete_WhenFirstRotationFails_RetriesOnce()
    {
        var version = new FlakyBoardVersion(failures: 1);

        var result = await Service(new FakeRepository(), version).DeleteAsync("abc", FeatureType.Object, CancellationToken.None);

        Assert.NotNull(result?.Version);
        Assert.Equal(2, version.Attempts);
    }

    [Fact]
    public async Task Delete_ReturnsTheVersionItProduced_WithoutReadingAgain()
    {
        var version = new FlakyBoardVersion(failures: 0);

        var result = await Service(new FakeRepository(), version).DeleteAsync("abc", FeatureType.Object, CancellationToken.None);

        Assert.Equal("new-version", result?.Version);
        Assert.Equal(0, version.Reads);
    }

    [Fact]
    public async Task Delete_WhenRotationFailsTwice_StillSucceedsWithoutAVersion()
    {
        var version = new FlakyBoardVersion(failures: 2);

        var result = await Service(new FakeRepository(), version).DeleteAsync("abc", FeatureType.Object, CancellationToken.None);

        Assert.NotNull(result);
        Assert.Null(result.Version);
        Assert.Equal(2, version.Attempts);
    }

    [Fact]
    public async Task DeleteAllPolygons_WhenRotationFailsTwice_StillSucceeds()
    {
        var version = new FlakyBoardVersion(failures: 2);

        var result = await Service(new FakeRepository(), version).DeleteAllPolygonsAsync(CancellationToken.None);

        Assert.Null(result.Version);
        Assert.Equal(2, version.Attempts);
    }
}
