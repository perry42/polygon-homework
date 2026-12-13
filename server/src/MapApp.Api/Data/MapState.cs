namespace MapApp.Api.Data;

/// <summary>The single <c>mapState</c> document holding the board version counter.</summary>
public sealed class MapState
{
    public const string SingletonId = "map";

    public string Id { get; set; } = SingletonId;

    public long Version { get; set; }

    public DateTime UpdatedAt { get; set; }
}
