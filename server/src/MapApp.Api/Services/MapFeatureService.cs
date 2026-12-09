using MapApp.Api.Data;
using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Mapping;
using MapApp.Api.Validation;
using MapApp.Api.Versioning;

namespace MapApp.Api.Services;

/// <summary>
/// Business layer between the controllers and the repository. It validates, converts DTOs to
/// GeoJSON entities, persists, and bumps the board version. A single service is enough here: a
/// facade over it would only forward calls.
/// </summary>
public sealed class MapFeatureService
{
    private readonly IMapFeatureRepository _repository;
    private readonly IVersionHolder _versionHolder;

    public MapFeatureService(IMapFeatureRepository repository, IVersionHolder versionHolder)
    {
        _repository = repository;
        _versionHolder = versionHolder;
    }

    /// <summary>The current board version, served from memory (no database access).</summary>
    public string CurrentVersion => _versionHolder.Current;

    /// <summary>
    /// Reads the whole board. The version is captured before the data: a read racing a mutation may
    /// return newer data under an older version (one extra refresh for the client), but never older
    /// data under a newer version.
    /// </summary>
    public async Task<MapDto> GetMapAsync(CancellationToken cancellationToken)
    {
        var version = _versionHolder.Current;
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

    /// <summary>Deletes one feature of the given type. Returns false (and keeps the version) when nothing matched.</summary>
    public async Task<bool> DeleteAsync(string id, FeatureType type, CancellationToken cancellationToken)
    {
        if (!await _repository.DeleteAsync(id, type, cancellationToken))
        {
            return false;
        }

        await _versionHolder.RotateAsync(cancellationToken);
        return true;
    }

    /// <summary>Deletes all polygons. The version changes only if at least one was removed.</summary>
    public async Task DeleteAllPolygonsAsync(CancellationToken cancellationToken)
    {
        if (await _repository.DeleteAllPolygonsAsync(cancellationToken) > 0)
        {
            await _versionHolder.RotateAsync(cancellationToken);
        }
    }

    /// <summary>Writes the features first and rotates the version second, so a new version never precedes its data.</summary>
    private async Task<string> PersistAsync(IReadOnlyList<MapFeature> entities, CancellationToken cancellationToken)
    {
        await _repository.InsertManyAsync(entities, cancellationToken);
        return await _versionHolder.RotateAsync(cancellationToken);
    }
}
