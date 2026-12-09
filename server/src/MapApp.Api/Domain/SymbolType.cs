using System.Text.Json;
using System.Text.Json.Serialization;

namespace MapApp.Api.Domain;

/// <summary>
/// The kind of symbol an object is drawn with. Serialised as the lowercase strings
/// <c>"marker"</c> and <c>"jeep"</c> on the wire and in MongoDB.
/// </summary>
[JsonConverter(typeof(SymbolTypeJsonConverter))]
public enum SymbolType
{
    Marker,
    Jeep,
}

/// <summary>
/// Writes <see cref="SymbolType"/> in camelCase and rejects numeric values, so the wire format
/// stays the lowercase string enum the API contract promises.
/// </summary>
public sealed class SymbolTypeJsonConverter : JsonStringEnumConverter<SymbolType>
{
    public SymbolTypeJsonConverter()
        : base(JsonNamingPolicy.CamelCase, allowIntegerValues: false)
    {
    }
}
