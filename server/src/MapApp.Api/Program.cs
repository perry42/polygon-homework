using MapApp.Api.Data;
using MapApp.Api.Infrastructure;
using MapApp.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
    kestrel.Limits.MaxRequestHeadersTotalSize = 16 * 1024;
    kestrel.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
    kestrel.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddMongoPersistence(builder.Configuration);
builder.Services.AddMapAppCors(builder.Configuration);
builder.Services.AddScoped<MapFeatureService>();
builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options => options.InvalidModelStateResponseFactory = ValidationResponseFactory.Create);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

if (builder.Environment.IsDevelopment())
{
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen();
}

var app = builder.Build();

try
{
    await app.Services.InitializePersistenceAsync(CancellationToken.None);
}
catch (Exception ex) when (ex is TimeoutException or MongoDB.Driver.MongoException)
{
    app.Logger.LogCritical(ex, "MongoDB is not reachable or could not be initialised. Start it with 'docker compose up -d mongo'.");
    return 1;
}

app.UseCors(CorsExtensions.PolicyName);
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapControllers();

await app.RunAsync();
return 0;

/// <summary>Makes the entry point visible to <c>WebApplicationFactory</c> in integration tests.</summary>
public partial class Program;
