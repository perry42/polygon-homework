using MapApp.Api.Data;
using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Mapping;
using MapApp.Api.Validation;
using MapApp.Api.Versioning;

namespace MapApp.Api.Services;

/// <summary>Outcome of a delete; <see cref="Version"/> is null when no version was produced.</summary>
public sealed record DeleteResult(string? Version);

/// <summary>
/// Business layer between the controllers and the repository. It validates, converts DTOs to
/// GeoJSON entities, persists, and bumps the board version. A single service is enough here: a
/// facade over it would only forward calls.
/// </summary>
public sealed class MapFeatureService
{
    private readonly IMapFeatureRepository _repository;
    private readonly IBoardVersion _boardVersion;
    private readonly ILogger<MapFeatureService> _logger;

    public MapFeatureService(IMapFeatureRepository repository, IBoardVersion boardVersion, ILogger<MapFeatureService> logger)
    {
        _repository = repository;
        _boardVersion = boardVersion;
        _logger = logger;
    }

    /// <summary>The current board version, read from MongoDB (one primary-key lookup).</summary>
    public Task<string> GetCurrentVersionAsync(CancellationToken cancellationToken) => _boardVersion.GetCurrentAsync(cancellationToken);

    /// <summary>
    /// Reads the whole board. The version is captured before the data: a read racing a mutation may
    /// return newer data under an older version (one extra refresh for the client), but never older
    /// data under a newer version.
    /// </summary>
    public async Task<MapDto> GetMapAsync(CancellationToken cancellationToken)
    {
        var version = await _boardVersion.GetCurrentAsync(cancellationToken);
        var polygons = await _repository.GetPolygonsAsync(cancellationToken);
        var objects = await _repository.GetObjectsAsync(cancellationToken);

        return new MapDto(
            version,
            polygons.Select(GeoJsonMapper.ToDto).ToList(),
            objects.Select(GeoJsonMapper.ToDto).ToList());
    }

    /// <summary>Creates polygons atomically: if any item is invalid nothing is saved.</summary>
    /// <exception cref="RequestValidationException">An item violates a domain rule.</exception>
    public async Task<CreatedPolygonsDto> CreatePolygonsAsync(IReadOnlyList<CreatePolygonDto>? items, CancellationToken cancellationToken)
    {
        var errors = FeatureValidator.ValidatePolygons(items);
        if (errors.Count > 0)
        {
            throw new RequestValidationException(errors);
        }

        var now = DateTime.UtcNow;
        var entities = items!.Select(item => GeoJsonMapper.ToEntity(item, now)).ToList();
        var version = await PersistAsync(entities, cancellationToken);

        return new CreatedPolygonsDto(version, entities.Select(GeoJsonMapper.ToDto).ToList());
    }

    /// <summary>Creates objects atomically: if any item is invalid nothing is saved.</summary>
    /// <exception cref="RequestValidationException">An item violates a domain rule.</exception>
    public async Task<CreatedObjectsDto> CreateObjectsAsync(IReadOnlyList<CreateObjectDto>? items, CancellationToken cancellationToken)
    {
        var errors = FeatureValidator.ValidateObjects(items);
        if (errors.Count > 0)
        {
            throw new RequestValidationException(errors);
        }

        var now = DateTime.UtcNow;
        var entities = items!.Select(item => GeoJsonMapper.ToEntity(item, now)).ToList();
        var version = await PersistAsync(entities, cancellationToken);

        return new CreatedObjectsDto(version, entities.Select(GeoJsonMapper.ToDto).ToList());
    }

    /// <summary>
    /// Deletes one feature of the given type. Returns null when nothing matched (the version is kept);
    /// otherwise the version this delete produced, or a result with a null version if it could not be bumped.
    /// </summary>
    public async Task<DeleteResult?> DeleteAsync(string id, FeatureType type, CancellationToken cancellationToken)
    {
        if (!await _repository.DeleteAsync(id, type, cancellationToken))
        {
            return null;
        }

        return new DeleteResult(await RotateAfterDeleteAsync());
    }

    /// <summary>
    /// Deletes all polygons. The version changes only if at least one was removed; the result carries
    /// the new version (the unchanged one when nothing was removed), or null when the bump failed.
    /// </summary>
    public async Task<DeleteResult> DeleteAllPolygonsAsync(CancellationToken cancellationToken)
    {
        if (await _repository.DeleteAllPolygonsAsync(cancellationToken) == 0)
        {
            return new DeleteResult(await _boardVersion.GetCurrentAsync(cancellationToken));
        }

        return new DeleteResult(await RotateAfterDeleteAsync());
    }

    /// <summary>Data first, version second. If the bump fails after a retry, the insert is undone so clients cannot keep a stale ETag.</summary>
    private async Task<string> PersistAsync(IReadOnlyList<MapFeature> entities, CancellationToken cancellationToken)
    {
        await _repository.InsertManyAsync(entities, cancellationToken);
        try
        {
            return await RotateVersionAsync();
        }
        catch
        {
            await UndoInsertAsync(entities);
            throw;
        }
    }

    /// <summary>Retries the bump once. Ignores request cancellation: the data is already written.</summary>
    private async Task<string> RotateVersionAsync()
    {
        try
        {
            return await _boardVersion.RotateAsync(CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Version rotation failed; retrying once.");
            return await _boardVersion.RotateAsync(CancellationToken.None);
        }
    }

    /// <summary>A delete cannot be undone, so a failed bump is logged (returns null) instead of failing the request.</summary>
    private async Task<string?> RotateAfterDeleteAsync()
    {
        try
        {
            return await RotateVersionAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Version rotation failed after a delete; the version was not bumped.");
            return null;
        }
    }

    private async Task UndoInsertAsync(IReadOnlyList<MapFeature> entities)
    {
        try
        {
            await _repository.DeleteByIdsAsync(entities.Select(e => e.Id!).ToList(), CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Could not undo an insert after the version rotation failed.");
        }
    }
}
