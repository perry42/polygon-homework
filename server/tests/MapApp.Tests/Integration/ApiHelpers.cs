using System.Globalization;
using System.Text;
using System.Text.Json;

namespace MapApp.Tests.Integration;

/// <summary>Small helpers so the API tests read as requests and assertions.</summary>
internal static class ApiHelpers
{
    public const string TriangleBody = """
        [{ "name": null, "vertices": [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]], "altitude": null }]
        """;

    public static StringContent Json(string body) => new(body, Encoding.UTF8, "application/json");

    public static async Task<JsonElement> ReadJsonAsync(this HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    public static string Version(this HttpResponseMessage response) =>
        response.Headers.ETag!.Tag.Trim('"');

    public static async Task<(HttpResponseMessage Response, JsonElement Body)> PostAsync(HttpClient client, string path, string body)
    {
        var response = await client.PostAsync(path, Json(body));
        return (response, await response.ReadJsonAsync());
    }

    public static async Task<JsonElement> GetMapAsync(HttpClient client)
    {
        var response = await client.GetAsync("/api/map");
        response.EnsureSuccessStatusCode();
        return await response.ReadJsonAsync();
    }

    public static HttpRequestMessage ConditionalGet(string ifNoneMatch)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/map");
        request.Headers.TryAddWithoutValidation("If-None-Match", ifNoneMatch);
        return request;
    }

    public static string ObjectsBody(params (string Symbol, double Lat, double Lon)[] items) =>
        "[" + string.Join(",", items.Select(i => string.Create(
            CultureInfo.InvariantCulture, $$"""{ "symbolType": "{{i.Symbol}}", "position": [{{i.Lat}}, {{i.Lon}}] }"""))) + "]";
}
