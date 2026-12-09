namespace MapApp.Api.Domain;

/// <summary>
/// Discriminates the two kinds of feature stored in the single <c>mapFeatures</c> collection.
/// </summary>
public enum FeatureType
{
    Polygon,
    Object,
}
