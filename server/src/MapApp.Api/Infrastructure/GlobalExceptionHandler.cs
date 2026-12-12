using System.Diagnostics;
using System.Text.Json;
using MapApp.Api.Validation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using MongoDB.Driver;

namespace MapApp.Api.Infrastructure;

/// <summary>
/// Single place where exceptions become RFC 7807 responses. Clients get a stable, generic body;
/// stack traces, exception messages and MongoDB details are only ever logged. Problems caused by
/// the client (bad JSON, oversize body, validation failures, aborted request) are not server errors and are
/// not logged as such. Handled exceptions are logged here only: the framework's own
/// <c>ExceptionHandlerMiddleware</c> log (Error plus stack trace for every exception) is switched off in
/// <c>appsettings.json</c> so that a 400 never shows up as a <c>fail:</c> entry.
/// </summary>
public sealed class GlobalExceptionHandler : IExceptionHandler
{
    /// <summary>MongoDB error code for "Can't extract geo keys": the 2dsphere backstop for invalid geometry.</summary>
    private const int GeoKeyExtractionErrorCode = 16755;

    /// <summary>Non-standard status (nginx convention) recorded when the client disconnects first.</summary>
    private const int ClientClosedRequest = 499;

    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
    {
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            httpContext.Response.StatusCode = ClientClosedRequest;
            return true;
        }

        var problem = exception switch
        {
            RequestValidationException validation => LogAndBuildValidation(validation),
            BadHttpRequestException badRequest => BuildClientError(exception, badRequest.StatusCode, "The request could not be processed."),
            JsonException => BuildClientError(exception, StatusCodes.Status400BadRequest, "The request body is not valid JSON."),
            MongoWriteException { WriteError.Code: GeoKeyExtractionErrorCode } => BuildGeometryProblem(),
            MongoBulkWriteException bulk when bulk.WriteErrors.Any(e => e.Code == GeoKeyExtractionErrorCode) => BuildGeometryProblem(),
            _ => BuildServerError(httpContext, exception),
        };

        problem.Extensions["traceId"] = Activity.Current?.Id ?? httpContext.TraceIdentifier;
        httpContext.Response.StatusCode = problem.Status!.Value;
        await httpContext.Response.WriteAsJsonAsync(
            problem, problem.GetType(), options: null, contentType: "application/problem+json", cancellationToken);

        return true;
    }

    private static string TypeFor(int status) => status switch
    {
        400 => "https://tools.ietf.org/html/rfc9110#section-15.5.1",
        413 => "https://tools.ietf.org/html/rfc9110#section-15.5.14",
        _ => "https://tools.ietf.org/html/rfc9110#section-15.6.1",
    };

    private static ValidationProblemDetails BuildValidationProblem(IReadOnlyDictionary<string, string[]> errors) =>
        new(errors.ToDictionary(e => e.Key, e => e.Value))
        {
            Type = TypeFor(StatusCodes.Status400BadRequest),
            Title = "One or more validation errors occurred.",
            Status = StatusCodes.Status400BadRequest,
            Detail = "Request validation failed.",
        };

    private ValidationProblemDetails LogAndBuildValidation(RequestValidationException validation)
    {
        _logger.LogInformation("Request rejected with 400: {ErrorCount} validation error(s).", validation.Errors.Count);
        return BuildValidationProblem(validation.Errors);
    }

    /// <summary>Client mistakes are logged at Warning with the exception type only: no stack trace, no user-controlled text.</summary>
    private ProblemDetails BuildClientError(Exception exception, int status, string detail)
    {
        _logger.LogWarning("Client request rejected with status {Status} ({ExceptionType}).", status, exception.GetType().Name);
        return new ProblemDetails
        {
            Type = TypeFor(status),
            Title = ReasonPhrases.GetReasonPhrase(status),
            Status = status,
            Detail = detail,
        };
    }

    private ValidationProblemDetails BuildGeometryProblem()
    {
        _logger.LogWarning("MongoDB rejected a polygon geometry that passed validation.");
        return BuildValidationProblem(new Dictionary<string, string[]>
        {
            ["vertices"] = ["The polygon geometry is not valid."],
        });
    }

    private ProblemDetails BuildServerError(HttpContext httpContext, Exception exception)
    {
        _logger.LogError(exception, "Unhandled exception while processing a {Method} request.", httpContext.Request.Method);
        return new ProblemDetails
        {
            Type = TypeFor(StatusCodes.Status500InternalServerError),
            Title = "An unexpected error occurred.",
            Status = StatusCodes.Status500InternalServerError,
        };
    }
}
