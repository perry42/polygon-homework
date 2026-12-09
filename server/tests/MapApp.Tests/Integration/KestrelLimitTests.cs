using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using MongoDB.Driver;
using static MapApp.Tests.Integration.ApiHelpers;

namespace MapApp.Tests.Integration;

/// <summary>
/// The 2 MB body limit lives in Kestrel, which the in-memory test server does not have. This test
/// therefore launches the real built application as a child process on a free port and posts an
/// oversize body to it.
/// </summary>
[Trait("Category", "Integration")]
public sealed class KestrelLimitTests
{
    [Fact]
    public async Task PostBodyOver2MegabytesIsRejectedWith413ProblemDetails()
    {
        var port = FreePort();
        var database = $"mapapp_tests_{Guid.NewGuid():N}";
        var dll = Path.Combine(AppContext.BaseDirectory, "MapApp.Api.dll");
        var startInfo = new ProcessStartInfo("dotnet", $"\"{dll}\"")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        startInfo.Environment["Urls"] = $"http://localhost:{port}";
        startInfo.Environment["ASPNETCORE_ENVIRONMENT"] = "Production";
        startInfo.Environment["MongoDb__Database"] = database;
        startInfo.Environment[ApiFactory.ConnectionStringVariable] = ApiFactory.ConnectionString;

        using var process = Process.Start(startInfo)!;
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri($"http://localhost:{port}") };
            await WaitUntilReadyAsync(client, process);

            var padding = new string('a', (int)(2.5 * 1024 * 1024));
            var response = await client.PostAsync("/api/objects", Json($$"""[{ "name": "{{padding}}", "symbolType": "jeep", "position": [1, 1] }]"""));
            var body = await response.ReadJsonAsync();

            Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            Assert.Equal(413, body.GetProperty("status").GetInt32());
        }
        finally
        {
            process.Kill(entireProcessTree: true);
            await process.WaitForExitAsync();
            await new MongoClient(ApiFactory.ConnectionString).DropDatabaseAsync(database);
        }
    }

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    private static async Task WaitUntilReadyAsync(HttpClient client, Process process)
    {
        var deadline = DateTime.UtcNow.AddSeconds(30);
        while (DateTime.UtcNow < deadline)
        {
            if (process.HasExited)
            {
                throw new InvalidOperationException($"Server exited early: {await process.StandardOutput.ReadToEndAsync()}{await process.StandardError.ReadToEndAsync()}");
            }

            try
            {
                if ((await client.GetAsync("/api/map")).IsSuccessStatusCode)
                {
                    return;
                }
            }
            catch (HttpRequestException)
            {
            }

            await Task.Delay(200);
        }

        throw new TimeoutException("The server did not become ready within 30 seconds.");
    }
}
