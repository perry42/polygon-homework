namespace MapApp.Api.Data;

/// <summary>The single <c>mapState</c> document holding the durable board version.</summary>
public sealed class MapState
{
    public const string SingletonId = "map";

    public string Id { get; set; } = SingletonId;

    public string Version { get; set; } = string.Empty;

    public DateTime UpdatedAt { get; set; }
}
