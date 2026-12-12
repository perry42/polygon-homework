using System.Text.Json;
using MapApp.Api.Infrastructure;
using MapApp.Api.Validation;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace MapApp.Tests.Unit;

public class HttpInfrastructureTests
{
    private static async Task<(DefaultHttpContext Context, JsonElement Body)> HandleAsync(Exception exception)
    {
        var context = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        context.Response.Body = new MemoryStream();

        var handled = await new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance)
            .TryHandleAsync(context, exception, CancellationToken.None);

        Assert.True(handled);
        context.Response.Body.Position = 0;
        var body = await JsonSerializer.DeserializeAsync<JsonElement>(context.Response.Body);
        return (context, body);
    }

    [Fact]
    public async Task UnhandledException_Returns500ProblemDetailsWithoutLeakingDetails()
    {
        var (context, body) = await HandleAsync(new InvalidOperationException("secret connection string mongodb://user:pw@host"));

        Assert.Equal(500, context.Response.StatusCode);
        Assert.StartsWith("application/problem+json", context.Response.ContentType);
        Assert.Equal("An unexpected error occurred.", body.GetProperty("title").GetString());
        Assert.True(body.TryGetProperty("traceId", out _));
        var raw = body.GetRawText();
        Assert.DoesNotContain("secret", raw);
        Assert.DoesNotContain("InvalidOperationException", raw);
        Assert.DoesNotContain("   at ", raw);
        Assert.False(body.TryGetProperty("errors", out _));
    }

    [Fact]
    public async Task RequestValidationException_Returns400WithErrors()
    {
        var errors = new Dictionary<string, string[]> { ["[0].vertices"] = ["A polygon needs at least 3 distinct vertices."] };

        var (context, body) = await HandleAsync(new RequestValidationException(errors));

        Assert.Equal(400, context.Response.StatusCode);
        Assert.Equal("Request validation failed.", body.GetProperty("detail").GetString());
        Assert.Equal(
            "A polygon needs at least 3 distinct vertices.",
            body.GetProperty("errors").GetProperty("[0].vertices")[0].GetString());
    }

    [Fact]
    public async Task ClientAbort_IsNotAServerErrorAndWritesNoBody()
    {
        using var aborted = new CancellationTokenSource();
        var context = new DefaultHttpContext { RequestAborted = aborted.Token };
        await aborted.CancelAsync();

        var handled = await new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance)
            .TryHandleAsync(context, new OperationCanceledException(), CancellationToken.None);

        Assert.True(handled);
        Assert.Equal(499, context.Response.StatusCode);
    }

    [Fact]
    public async Task OperationCanceled_WithoutClientAbort_IsStill500()
    {
        var (context, _) = await HandleAsync(new OperationCanceledException());

        Assert.Equal(500, context.Response.StatusCode);
    }

    private static CorsResult Evaluate(string origin)
    {
        var provider = new ServiceCollection().AddLogging().AddMapAppCors().BuildServiceProvider();
        var context = new DefaultHttpContext();
        context.Request.Method = "GET";
        context.Request.Headers.Origin = origin;
        var policy = provider.GetRequiredService<ICorsPolicyProvider>()
            .GetPolicyAsync(context, CorsExtensions.PolicyName).GetAwaiter().GetResult()!;
        return provider.GetRequiredService<ICorsService>().EvaluatePolicy(context, policy);
    }

    [Fact]
    public void ViteDevOrigin_GetsCorsHeadersAndETagIsExposed()
    {
        var result = Evaluate("http://localhost:5173");

        Assert.True(result.IsOriginAllowed);
        Assert.Equal("http://localhost:5173", result.AllowedOrigin);
        Assert.Contains("ETag", result.AllowedExposedHeaders);
    }

    [Fact]
    public void OtherOrigin_GetsNoCorsHeaders() =>
        Assert.False(Evaluate("http://localhost:9999").IsOriginAllowed);

    [Fact]
    public async Task ValidationFailure_IsLoggedAsInformationWithoutAStackTrace()
    {
        var logs = new CapturingLoggerProvider();
        var errors = new Dictionary<string, string[]> { ["[0].vertices"] = ["bad"] };

        await HandleWithLogsAsync(new RequestValidationException(errors), logs);

        var entry = Assert.Single(logs.Entries);
        Assert.Equal(LogLevel.Information, entry.Level);
        Assert.Null(entry.Exception);
    }

    [Fact]
    public async Task UnexpectedException_IsStillLoggedAsErrorWithTheException()
    {
        var logs = new CapturingLoggerProvider();
        var failure = new InvalidOperationException("boom");

        await HandleWithLogsAsync(failure, logs);

        var entry = Assert.Single(logs.Entries);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.Same(failure, entry.Exception);
    }

    private static async Task HandleWithLogsAsync(Exception exception, CapturingLoggerProvider logs)
    {
        using var factory = LoggerFactory.Create(builder => builder.AddProvider(logs));
        var context = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        context.Response.Body = new MemoryStream();

        await new GlobalExceptionHandler(factory.CreateLogger<GlobalExceptionHandler>())
            .TryHandleAsync(context, exception, CancellationToken.None);
    }
}
