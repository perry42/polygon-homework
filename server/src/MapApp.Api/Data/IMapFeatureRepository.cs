using MapApp.Api.Domain;

namespace MapApp.Api.Data;

/// <summary>
/// Persistence boundary for map features. Exposes only domain types so the service layer stays
/// independent of MongoDB.
/// </summary>
public interface IMapFeatureRepository
{
    /// <summary>
    /// Inserts all features as one all-or-nothing unit. MongoDB has no multi-document guarantee for a
    /// plain bulk insert, so on failure the ids already assigned are deleted again before the
    /// exception is rethrown.
    /// </summary>
    Task InsertManyAsync(IReadOnlyCollection<MapFeature> features, CancellationToken cancellationToken);

    /// <summary>Deletes the features with the given ids; used to undo a creation that could not be completed.</summary>
    Task DeleteByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken cancellationToken);

    /// <summary>All polygons ordered by creation time, then id.</summary>
    Task<IReadOnlyList<PolygonFeature>> GetPolygonsAsync(CancellationToken cancellationToken);

    /// <summary>All objects ordered by creation time, then id.</summary>
    Task<IReadOnlyList<ObjectFeature>> GetObjectsAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Deletes one feature of the given type. Returns false for a malformed id, an unknown id, or an
    /// id that belongs to the other feature type.
    /// </summary>
    Task<bool> DeleteAsync(string id, FeatureType type, CancellationToken cancellationToken);

    /// <summary>Deletes every polygon (objects are untouched) and returns how many were removed.</summary>
    Task<long> DeleteAllPolygonsAsync(CancellationToken cancellationToken);
}
