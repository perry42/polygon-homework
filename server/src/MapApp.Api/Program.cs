using MapApp.Api.Data;
using MapApp.Api.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddMongoPersistence(builder.Configuration);
builder.Services.AddMapAppCors();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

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

app.UseExceptionHandler();
app.UseCors(CorsExtensions.PolicyName);

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

await app.RunAsync();
return 0;
