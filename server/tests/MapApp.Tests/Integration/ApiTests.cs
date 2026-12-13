using System.Net;
using System.Text.Json;
using MongoDB.Bson;
using MongoDB.Driver;
using static MapApp.Tests.Integration.ApiHelpers;

namespace MapApp.Tests.Integration;

/// <summary>
/// End-to-end tests of the REST API (Part B acceptance criteria) over the in-memory host and a real
/// MongoDB. Start Mongo first: <c>docker compose up -d mongo</c>. Tests in a class run sequentially
/// and each begins with an empty board.
/// </summary>
[Trait("Category", "Integration")]
public sealed class ApiTests : IClassFixture<ApiFactory>, IAsyncLifetime
{
    private readonly ApiFactory _factory;
    private readonly HttpClient _client;

    public ApiTests(ApiFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    public Task InitializeAsync() => _factory.ResetFeaturesAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    private async Task<string> CreatePolygonAsync()
    {
        var (response, body) = await PostAsync(_client, "/api/polygons", TriangleBody);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return body.GetProperty("items")[0].GetProperty("id").GetString()!;
    }

    private async Task<string> CreateObjectAsync(string symbol = "jeep")
    {
        var (response, body) = await PostAsync(_client, "/api/objects", ObjectsBody((symbol, 31.77, 35.21)));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return body.GetProperty("items")[0].GetProperty("id").GetString()!;
    }

    private async Task<(int Polygons, int Objects)> CountsAsync()
    {
        var map = await GetMapAsync(_client);
        return (map.GetProperty("polygons").GetArrayLength(), map.GetProperty("objects").GetArrayLength());
    }

    [Fact]
    public async Task PostPolygon_Returns201WithComputedFieldsAndETag()
    {
        var before = (await _client.GetAsync("/api/map")).Version();

        var (response, body) = await PostAsync(_client, "/api/polygons", TriangleBody);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var item = Assert.Single(body.GetProperty("items").EnumerateArray());
        var vertices = item.GetProperty("vertices").EnumerateArray()
            .Select(v => v.EnumerateArray().Select(n => n.GetDouble()).ToArray()).ToArray();
        Assert.Equivalent(new[] { new[] { 32.08, 34.78 }, [32.09, 34.80], [32.07, 34.81] }, vertices);
        Assert.Equal(24, item.GetProperty("id").GetString()!.Length);
        Assert.Equal(2, item.GetProperty("centroid").GetArrayLength());
        Assert.Equal(2, item.GetProperty("bbox").GetArrayLength());
        Assert.Equal(32.07, item.GetProperty("bbox")[0][0].GetDouble());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("altitude").ValueKind);
        Assert.True(item.TryGetProperty("createdAt", out _));
        Assert.True(item.TryGetProperty("updatedAt", out _));
        var version = body.GetProperty("version").GetString();
        Assert.NotEqual(before, version);
        Assert.Equal($"\"{version}\"", response.Headers.ETag!.Tag);
    }

    [Fact]
    public async Task PostObjects_ReturnsItemsInRequestOrder_AndMapReturnsSameSymbolTypes()
    {
        var (response, body) = await PostAsync(_client, "/api/objects",
            ObjectsBody(("marker", 31.1, 35.1), ("jeep", 31.2, 35.2), ("marker", 31.3, 35.3)));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = body.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(["marker", "jeep", "marker"], created.Select(i => i.GetProperty("symbolType").GetString()));
        Assert.Equal([31.1, 31.2, 31.3], created.Select(i => i.GetProperty("position")[0].GetDouble()));

        var map = await GetMapAsync(_client);
        var listed = map.GetProperty("objects").EnumerateArray().ToList();
        Assert.Equal(created.Select(i => i.GetProperty("id").GetString()), listed.Select(i => i.GetProperty("id").GetString()));
        Assert.Equal(["marker", "jeep", "marker"], listed.Select(i => i.GetProperty("symbolType").GetString()));
    }

    [Fact]
    public async Task StoredDocuments_AreValidGeoJson()
    {
        var polygonId = await CreatePolygonAsync();
        var objectId = await CreateObjectAsync("jeep");

        var polygon = await _factory.RawFeatures.Find(new BsonDocument("_id", ObjectId.Parse(polygonId))).SingleAsync();
        var obj = await _factory.RawFeatures.Find(new BsonDocument("_id", ObjectId.Parse(objectId))).SingleAsync();

        Assert.Equal("Polygon", polygon["geometry"]["type"].AsString);
        var ring = polygon["geometry"]["coordinates"][0].AsBsonArray;
        Assert.Equal(ring[0], ring[^1]);
        Assert.InRange(ring[0][0].AsDouble, 34, 35);
        Assert.Equal(4, polygon["bbox"].AsBsonArray.Count);
        Assert.Equal("Point", polygon["centroid"]["type"].AsString);
        Assert.True(polygon["altitude"].IsBsonNull);
        Assert.True(polygon["createdAt"].IsValidDateTime);
        Assert.Equal("Point", obj["geometry"]["type"].AsString);
        Assert.Equal(new BsonArray { 35.21, 31.77 }, obj["geometry"]["coordinates"]);
        Assert.Equal("jeep", obj["properties"]["symbolType"].AsString);
    }

    [Fact]
    public async Task GetMap_Returns200WithVersionAndNoCacheHeader()
    {
        await CreatePolygonAsync();
        await CreateObjectAsync();

        var response = await _client.GetAsync("/api/map");
        var body = await response.ReadJsonAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-cache", response.Headers.CacheControl!.ToString());
        Assert.Equal(response.Version(), body.GetProperty("version").GetString());
        Assert.Equal(1, body.GetProperty("polygons").GetArrayLength());
        Assert.Equal(1, body.GetProperty("objects").GetArrayLength());
    }

    [Theory]
    [InlineData("exact")]
    [InlineData("list")]
    [InlineData("weak")]
    [InlineData("star")]
    public async Task GetMap_WithMatchingIfNoneMatch_Returns304AfterReadingOnlyTheVersion(string form)
    {
        var version = (await _client.GetAsync("/api/map")).Version();
        var header = form switch
        {
            "exact" => $"\"{version}\"",
            "list" => $"\"other\", \"{version}\"",
            "weak" => $"W/\"{version}\"",
            _ => "*",
        };
        _factory.ClearCommands();

        var response = await _client.SendAsync(ConditionalGet(header));

        Assert.Equal(HttpStatusCode.NotModified, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsStringAsync());
        Assert.Equal($"\"{version}\"", response.Headers.ETag!.Tag);
        Assert.Equal(["find mapState"], _factory.Commands);
    }

    [Fact]
    public async Task GetMap_WithStaleIfNoneMatch_Returns200AndQueriesMongo()
    {
        _factory.ClearCommands();

        var response = await _client.SendAsync(ConditionalGet("\"0000\""));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("find mapFeatures", _factory.Commands);
    }

    [Fact]
    public async Task EveryMutation_ChangesTheVersion_SoOldETagGets200()
    {
        var v0 = (await _client.GetAsync("/api/map")).Version();
        var polygonId = await CreatePolygonAsync();
        var v1 = (await _client.GetAsync("/api/map")).Version();
        var objectId = await CreateObjectAsync();
        var v2 = (await _client.GetAsync("/api/map")).Version();
        await _client.DeleteAsync($"/api/polygons/{polygonId}");
        var v3 = (await _client.GetAsync("/api/map")).Version();
        await _client.DeleteAsync($"/api/objects/{objectId}");
        var v4 = (await _client.GetAsync("/api/map")).Version();

        Assert.Equal(5, new[] { v0, v1, v2, v3, v4 }.Distinct().Count());
        var stale = await _client.SendAsync(ConditionalGet($"\"{v3}\""));
        Assert.Equal(HttpStatusCode.OK, stale.StatusCode);
        Assert.Equal(v4, stale.Version());
    }

    [Fact]
    public async Task DeleteAllPolygons_OnEmptyBoard_Returns204AndKeepsTheVersion()
    {
        var before = (await _client.GetAsync("/api/map")).Version();

        var response = await _client.DeleteAsync("/api/polygons");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(before, response.Version());
        Assert.Equal(before, (await _client.GetAsync("/api/map")).Version());
    }

    [Fact]
    public async Task DeleteAllPolygons_RemovesPolygonsAndLeavesObjects()
    {
        await CreatePolygonAsync();
        await CreatePolygonAsync();
        await CreateObjectAsync();
        var before = (await _client.GetAsync("/api/map")).Version();

        var response = await _client.DeleteAsync("/api/polygons");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.NotEqual(before, response.Version());
        Assert.Equal((0, 1), await CountsAsync());
    }

    [Fact]
    public async Task DeletePolygonById_RemovesOnlyThatPolygon()
    {
        var keep = await CreatePolygonAsync();
        var remove = await CreatePolygonAsync();

        var response = await _client.DeleteAsync($"/api/polygons/{remove}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var map = await GetMapAsync(_client);
        Assert.Equal([keep], map.GetProperty("polygons").EnumerateArray().Select(p => p.GetProperty("id").GetString()));
    }

    [Fact]
    public async Task DeleteObjectById_RemovesOnlyThatObject()
    {
        var keep = await CreateObjectAsync("marker");
        var remove = await CreateObjectAsync("jeep");

        var response = await _client.DeleteAsync($"/api/objects/{remove}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var map = await GetMapAsync(_client);
        Assert.Equal([keep], map.GetProperty("objects").EnumerateArray().Select(p => p.GetProperty("id").GetString()));
    }

    [Fact]
    public async Task Delete_UnknownMalformedOrWrongTypeId_Returns404ProblemDetailsAndKeepsVersion()
    {
        var polygonId = await CreatePolygonAsync();
        var objectId = await CreateObjectAsync();
        var version = (await _client.GetAsync("/api/map")).Version();
        var unknown = ObjectId.GenerateNewId();

        string[] paths =
        [
            $"/api/polygons/{unknown}", "/api/polygons/not-an-id", $"/api/polygons/{objectId}",
            $"/api/objects/{unknown}", "/api/objects/not-an-id", $"/api/objects/{polygonId}",
        ];
        foreach (var path in paths)
        {
            var response = await _client.DeleteAsync(path);
            var body = await response.ReadJsonAsync();

            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            Assert.Equal("Not Found", body.GetProperty("title").GetString());
            Assert.False(body.TryGetProperty("errors", out _));
        }

        Assert.Equal(version, (await _client.GetAsync("/api/map")).Version());
        Assert.Equal((1, 1), await CountsAsync());
    }

    [Theory]
    [InlineData("/api/polygons", """[{ "vertices": [[0, 0], [1, 1]] }]""", "[0].vertices")]
    [InlineData("/api/polygons", """[{ "vertices": [[91, 0], [1, 1], [2, 0]] }]""", "[0].vertices[0]")]
    [InlineData("/api/polygons", """[{ "vertices": [[0, 181], [1, 1], [2, 0]] }]""", "[0].vertices[0]")]
    [InlineData("/api/polygons", """[{ "vertices": [[0, 0], [2, 2], [2, 0], [0, 2]] }]""", "[0].vertices")]
    [InlineData("/api/polygons", """[{ "name": "x", "vertices": [[0, 0], [0, 0], [1, 1]] }]""", "[0].vertices")]
    [InlineData("/api/polygons", """[{ "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "vertices": [[0, 0], [0, 1], [1, 1]] }]""", "[0].name")]
    [InlineData("/api/polygons", """[{ "altitude": 100001, "vertices": [[0, 0], [0, 1], [1, 1]] }]""", "[0].altitude")]
    [InlineData("/api/polygons", """[{ "name": "no vertices" }]""", "[0].vertices")]
    [InlineData("/api/polygons", "[]", "$")]
    [InlineData("/api/objects", "[]", "$")]
    [InlineData("/api/objects", """[{ "symbolType": "tank", "position": [1, 1] }]""", "[0].symbolType")]
    [InlineData("/api/objects", """[{ "position": [1, 1] }]""", "[0].symbolType")]
    [InlineData("/api/objects", """[{ "symbolType": "jeep", "position": [95, 1] }]""", "[0].position")]
    [InlineData("/api/objects", """[{ "symbolType": "jeep", "position": [1] }]""", "[0].position")]
    [InlineData("/api/objects", """[{ "symbolType": "jeep" }]""", "[0].position")]
    [InlineData("/api/objects", """[{ "symbolType": "jeep", "position": [1, 1], "altitude": -501 }]""", "[0].altitude")]
    [InlineData("/api/objects", """{ "not": "an array" }""", "$")]
    [InlineData("/api/objects", "{ broken json", "$")]
    public async Task InvalidInput_Returns400ProblemDetailsWithPathKeyedErrors_AndSavesNothing(string path, string body, string errorKey)
    {
        var before = (await _client.GetAsync("/api/map")).Version();

        var (response, problem) = await PostAsync(_client, path, body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(400, problem.GetProperty("status").GetInt32());
        Assert.True(problem.TryGetProperty("traceId", out _));
        Assert.True(
            problem.GetProperty("errors").TryGetProperty(errorKey, out var messages) && messages.GetArrayLength() > 0,
            $"Expected an error under '{errorKey}' but got: {problem.GetProperty("errors").GetRawText()}");
        Assert.DoesNotContain("MapApp.Api", problem.GetRawText());
        Assert.False(problem.GetProperty("errors").TryGetProperty("items", out _));
        Assert.Equal((0, 0), await CountsAsync());
        Assert.Equal(before, (await _client.GetAsync("/api/map")).Version());
    }

    [Fact]
    public async Task Bulk_WithOneBadItem_SavesNothing()
    {
        var body = """
            [{ "vertices": [[0, 0], [0, 1], [1, 1]] }, { "vertices": [[0, 0], [2, 2], [2, 0], [0, 2]] }]
            """;

        var (response, problem) = await PostAsync(_client, "/api/polygons", body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem.GetProperty("errors").TryGetProperty("[1].vertices", out _));
        Assert.Equal((0, 0), await CountsAsync());
    }

    [Fact]
    public async Task ValidationFailure_ProducesNoErrorLevelLogOrStackTrace()
    {
        var (response, _) = await PostAsync(_client, "/api/polygons", """[{ "vertices": [[0, 0], [2, 2], [2, 0], [0, 2]] }]""");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain(_factory.Logs.Entries, e => e.Level >= Microsoft.Extensions.Logging.LogLevel.Error);
        Assert.DoesNotContain(_factory.Logs.Entries, e => e.Category.Contains("ExceptionHandlerMiddleware") && e.Level > Microsoft.Extensions.Logging.LogLevel.None);
        Assert.DoesNotContain(_factory.Logs.Entries, e => e.Exception is not null);
    }

    [Fact]
    public async Task EmptyBody_Returns400WithRootPathError_AndNoParameterNameKey()
    {
        var response = await _client.PostAsync("/api/polygons", Json(string.Empty));
        var problem = await response.ReadJsonAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["$"], problem.GetProperty("errors").EnumerateObject().Select(p => p.Name));
    }

    [Fact]
    public async Task BatchWhereMongoRejectsTheSecondItem_Returns400AndLeavesNoPartialData()
    {
        var before = (await _client.GetAsync("/api/map")).Version();
        // Simple in the plane (passes our validator) but self-crossing on the sphere, so only the 2dsphere index rejects it.
        const string sphericalCrossing = """{ "vertices": [[52, 145], [-47, -150], [-60, -85], [-49, 23], [-56, -93]] }""";
        const string ok = """{ "vertices": [[0, 0], [0, 1], [1, 1]] }""";

        var (response, problem) = await PostAsync(_client, "/api/polygons", $"[{ok},{sphericalCrossing},{ok}]");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem.GetProperty("errors").TryGetProperty("vertices", out _));
        Assert.Equal((0, 0), await CountsAsync());
        Assert.Equal(0, await _factory.RawFeatures.CountDocumentsAsync(FilterDefinition<BsonDocument>.Empty));
        Assert.Equal(before, (await _client.GetAsync("/api/map")).Version());
    }

    [Fact]
    public async Task Bulk_OfMoreThan100Items_Returns400()
    {
        var items = string.Join(",", Enumerable.Repeat("""{ "vertices": [[0, 0], [0, 1], [1, 1]] }""", 101));

        var (response, _) = await PostAsync(_client, "/api/polygons", $"[{items}]");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal((0, 0), await CountsAsync());
    }

    [Fact]
    public async Task CollinearTriangle_IsRejectedAsHavingNoAreaAndNothingIsStored()
    {
        var body = """[{ "vertices": [[0, 0], [1, 1], [2, 2]] }]""";

        var (response, problem) = await PostAsync(_client, "/api/polygons", body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("no area", problem.GetRawText());
        var map = await GetMapAsync(_client);
        Assert.Equal(0, map.GetProperty("polygons").GetArrayLength());
    }

    [Fact]
    public async Task ClientSentServerOwnedFields_AreIgnored()
    {
        var body = """
            [{ "id": "aaaaaaaaaaaaaaaaaaaaaaaa", "centroid": [1, 1], "bbox": [[0, 0], [1, 1]], "createdAt": "2000-01-01T00:00:00Z",
               "unknownField": 1, "vertices": [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]] }]
            """;

        var (response, created) = await PostAsync(_client, "/api/polygons", body);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var item = created.GetProperty("items")[0];
        Assert.NotEqual("aaaaaaaaaaaaaaaaaaaaaaaa", item.GetProperty("id").GetString());
        Assert.NotEqual(1.0, item.GetProperty("centroid")[0].GetDouble());
        Assert.StartsWith("202", item.GetProperty("createdAt").GetString());
    }

    [Theory]
    [InlineData("/api/polygons")]
    [InlineData("/api/objects")]
    public async Task Post_WithNonJsonContentType_Returns415ProblemDetails(string path)
    {
        var response = await _client.PostAsync(path, new StringContent("[]", System.Text.Encoding.UTF8, "text/plain"));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task ParallelPosts_BothSucceedAndTheVersionChangesFromBothStartingVersions()
    {
        var start = (await _client.GetAsync("/api/map")).Version();

        var results = await Task.WhenAll(
            PostAsync(_client, "/api/polygons", TriangleBody),
            PostAsync(_client, "/api/objects", ObjectsBody(("marker", 1, 1))));

        Assert.All(results, r => Assert.Equal(HttpStatusCode.Created, r.Response.StatusCode));
        var final = (await _client.GetAsync("/api/map")).Version();
        Assert.NotEqual(start, final);
        Assert.All(results, r => Assert.NotEqual(start, r.Body.GetProperty("version").GetString()));
        Assert.Equal((1, 1), await CountsAsync());
    }
}
