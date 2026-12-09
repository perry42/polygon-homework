using System.Diagnostics;
using MapApp.Api.Validation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using MongoDB.Driver;

namespace MapApp.Api.Infrastructure;

/// <summary>
/// Single place where exceptions become RFC 7807 responses. Clients get a stable, generic body;
/// stack traces, exception messages and MongoDB details are only ever logged.
/// </summary>
public sealed class GlobalExceptionHandler : IExceptionHandler
{
    /// <summary>MongoDB error code for "Can't extract geo keys": the 2dsphere backstop for invalid geometry.</summary>
    private const int GeoKeyExtractionErrorCode = 16755;

    private const string BadRequestType = "https://tools.ietf.org/html/rfc9110#section-15.5.1";
    private const string InternalServerErrorType = "https://tools.ietf.org/html/rfc9110#section-15.6.1";

    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
    {
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ProblemDetails problem;
        switch (exception)
        {
            case RequestValidationException validation:
                problem = BuildValidationProblem(validation.Errors);
                break;
            case MongoWriteException { WriteError.Code: GeoKeyExtractionErrorCode }:
            case MongoBulkWriteException { WriteErrors: [{ Code: GeoKeyExtractionErrorCode }, ..] }:
                _logger.LogWarning(exception, "MongoDB rejected a polygon the validator accepted.");
                problem = BuildValidationProblem(new Dictionary<string, string[]>
                {
                    ["vertices"] = ["The polygon geometry is not valid."],
                });
                break;
            default:
                _logger.LogError(exception, "Unhandled exception while processing {Method} {Path}.", httpContext.Request.Method, httpContext.Request.Path);
                problem = new ProblemDetails
                {
                    Type = InternalServerErrorType,
                    Title = "An unexpected error occurred.",
                    Status = StatusCodes.Status500InternalServerError,
                };
                break;
        }

        problem.Extensions["traceId"] = Activity.Current?.Id ?? httpContext.TraceIdentifier;
        httpContext.Response.StatusCode = problem.Status!.Value;
        await httpContext.Response.WriteAsJsonAsync(
            problem, problem.GetType(), options: null, contentType: "application/problem+json", cancellationToken);

        return true;
    }

    private static ValidationProblemDetails BuildValidationProblem(IReadOnlyDictionary<string, string[]> errors) =>
        new(errors.ToDictionary(e => e.Key, e => e.Value))
        {
            Type = BadRequestType,
            Title = "One or more validation errors occurred.",
            Status = StatusCodes.Status400BadRequest,
            Detail = "Request validation failed.",
        };
}
