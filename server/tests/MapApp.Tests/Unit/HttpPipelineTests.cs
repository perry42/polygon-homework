using System.Net;
using System.Text.Json;
using MapApp.Api.Infrastructure;
using MapApp.Api.Validation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace MapApp.Tests.Unit;

/// <summary>
/// Drives the real CORS and exception-handler middleware over an in-memory HTTP server, using the
/// same registrations as Program.cs. No MongoDB and no controllers needed.
/// </summary>
public class HttpPipelineTests : IAsyncLifetime
{
    private IHost _host = null!;
    private HttpClient _client = null!;

    public async Task InitializeAsync()
    {
        _host = await new HostBuilder()
            .ConfigureWebHost(web => web
                .UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddRouting();
                    services.AddMapAppCors();
                    services.AddProblemDetails();
                    services.AddExceptionHandler<GlobalExceptionHandler>();
                })
                .Configure(app =>
                {
                    app.UseExceptionHandler();
                    app.UseCors(CorsExtensions.PolicyName);
                    app.UseRouting();
                    app.UseEndpoints(endpoints =>
                    {
                        endpoints.MapGet("/ok", () => "ok");
                        endpoints.MapGet("/boom", (Func<string>)(() => throw new InvalidOperationException("mongodb://user:pw@host secret")));
                        endpoints.MapGet("/invalid", (Func<string>)(() => throw new RequestValidationException(
                            new Dictionary<string, string[]> { ["[0].position"] = ["Latitude must be between -90 and 90."] })));
                    });
                }))
            .StartAsync();
        _client = _host.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        await _host.StopAsync();
        _host.Dispose();
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string origin, string? preflightMethod = null)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Add("Origin", origin);
        if (preflightMethod is not null)
        {
            request.Headers.Add("Access-Control-Request-Method", preflightMethod);
            request.Headers.Add("Access-Control-Request-Headers", "content-type");
        }

        return _client.SendAsync(request);
    }

    [Fact]
    public async Task AllowedOrigin_GetsAllowOriginAndExposedETag()
    {
        var response = await SendAsync(HttpMethod.Get, "/ok", "http://localhost:5173");

        Assert.Equal("http://localhost:5173", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Contains("ETag", response.Headers.GetValues("Access-Control-Expose-Headers").Single());
    }

    [Fact]
    public async Task OtherOrigin_GetsNoCorsHeaders()
    {
        var response = await SendAsync(HttpMethod.Get, "/ok", "http://localhost:9999");

        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Theory]
    [InlineData("GET")]
    [InlineData("POST")]
    [InlineData("DELETE")]
    public async Task Preflight_FromAllowedOrigin_AcceptsContractMethods(string method)
    {
        var response = await SendAsync(HttpMethod.Options, "/ok", "http://localhost:5173", method);

        Assert.Equal("http://localhost:5173", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Contains(method, response.Headers.GetValues("Access-Control-Allow-Methods").Single());
        Assert.Contains("content-type", response.Headers.GetValues("Access-Control-Allow-Headers").Single(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Preflight_ForPut_IsNotAllowed()
    {
        var response = await SendAsync(HttpMethod.Options, "/ok", "http://localhost:5173", "PUT");

        var allowedMethods = response.Headers.TryGetValues("Access-Control-Allow-Methods", out var values) ? string.Join(",", values) : string.Empty;
        Assert.DoesNotContain("PUT", allowedMethods);
    }

    [Fact]
    public async Task Preflight_FromOtherOrigin_GetsNoCorsHeaders()
    {
        var response = await SendAsync(HttpMethod.Options, "/ok", "http://localhost:9999", "POST");

        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task UnhandledException_OverRealPipeline_Is500ProblemJsonWithoutLeak()
    {
        var response = await _client.GetAsync("/boom");
        var raw = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("An unexpected error occurred.", JsonDocument.Parse(raw).RootElement.GetProperty("title").GetString());
        Assert.DoesNotContain("secret", raw);
        Assert.DoesNotContain("InvalidOperationException", raw);
        Assert.DoesNotContain(" at ", raw);
    }

    [Fact]
    public async Task ValidationException_OverRealPipeline_Is400ProblemJsonWithErrors()
    {
        var response = await _client.GetAsync("/invalid");
        var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("Latitude must be between -90 and 90.", body.GetProperty("errors").GetProperty("[0].position")[0].GetString());
    }
}
