using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Serializers;

namespace MapApp.Api.Data;

/// <summary>
/// Stores an enum as its lowercase name (<c>"jeep"</c>) so documents match the API contract;
/// the driver's built-in string enum serializer would write <c>"Jeep"</c>.
/// </summary>
public sealed class LowerCaseEnumSerializer<TEnum> : SerializerBase<TEnum>
    where TEnum : struct, Enum
{
    public override TEnum Deserialize(BsonDeserializationContext context, BsonDeserializationArgs args) =>
        Enum.Parse<TEnum>(context.Reader.ReadString(), ignoreCase: true);

    public override void Serialize(BsonSerializationContext context, BsonSerializationArgs args, TEnum value) =>
        context.Writer.WriteString(value.ToString().ToLowerInvariant());
}
