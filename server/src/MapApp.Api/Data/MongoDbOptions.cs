using System.ComponentModel.DataAnnotations;

namespace MapApp.Api.Data;

/// <summary>MongoDB settings bound from the <c>MongoDb</c> configuration section (env: <c>MongoDb__*</c>).</summary>
public sealed class MongoDbOptions
{
    public const string SectionName = "MongoDb";

    /// <summary>How long the driver waits to find a server before failing; also the startup budget.</summary>
    public static readonly TimeSpan ServerSelectionTimeout = TimeSpan.FromSeconds(10);

    [Required]
    public string ConnectionString { get; set; } = string.Empty;

    [Required]
    public string Database { get; set; } = string.Empty;
}
