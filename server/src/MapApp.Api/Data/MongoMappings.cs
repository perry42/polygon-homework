using MapApp.Api.Domain;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Conventions;
using MongoDB.Bson.Serialization.IdGenerators;
using MongoDB.Bson.Serialization.Serializers;

namespace MapApp.Api.Data;

/// <summary>
/// Describes how the plain domain classes map to BSON, in code rather than with attributes, so the
/// domain and the service layer never reference MongoDB types. Polymorphism uses a scalar
/// <c>featureType</c> discriminator (<c>"polygon"</c> / <c>"object"</c>) in one collection.
/// </summary>
public static class MongoMappings
{
    public const string DiscriminatorField = "featureType";
    public const string PolygonDiscriminator = "polygon";
    public const string ObjectDiscriminator = "object";

    private static readonly object Gate = new();
    private static bool _registered;

    /// <summary>Registers the mappings once per process; safe to call repeatedly.</summary>
    public static void Register()
    {
        lock (Gate)
        {
            if (_registered)
            {
                return;
            }

            ConventionRegistry.Register(
                "MapAppConventions",
                new ConventionPack { new CamelCaseElementNameConvention(), new IgnoreExtraElementsConvention(true) },
                type => type.Namespace?.StartsWith("MapApp.Api", StringComparison.Ordinal) == true);

            BsonSerializer.RegisterDiscriminatorConvention(
                typeof(MapFeature), new ScalarDiscriminatorConvention(DiscriminatorField));

            BsonClassMap.RegisterClassMap<MapFeature>(map =>
            {
                map.AutoMap();
                map.SetIsRootClass(true);
                map.MapIdMember(f => f.Id)
                    .SetSerializer(new StringSerializer(BsonType.ObjectId))
                    .SetIdGenerator(StringObjectIdGenerator.Instance);
            });

            BsonClassMap.RegisterClassMap<PolygonFeature>(map =>
            {
                map.AutoMap();
                map.SetDiscriminator(PolygonDiscriminator);
                map.SetDiscriminatorIsRequired(true);
            });

            BsonClassMap.RegisterClassMap<ObjectFeature>(map =>
            {
                map.AutoMap();
                map.SetDiscriminator(ObjectDiscriminator);
                map.SetDiscriminatorIsRequired(true);
            });

            BsonClassMap.RegisterClassMap<FeatureProperties>(map =>
            {
                map.AutoMap();
                map.GetMemberMap(p => p.SymbolType)
                    .SetSerializer(new NullableSerializer<SymbolType>(new LowerCaseEnumSerializer<SymbolType>()))
                    .SetIgnoreIfNull(true);
            });

            _registered = true;
        }
    }
}
