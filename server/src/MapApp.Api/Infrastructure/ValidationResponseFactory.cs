using System.Text.RegularExpressions;
using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace MapApp.Api.Infrastructure;

/// <summary>
/// Shapes the 400 that <c>[ApiController]</c> produces for binding and DataAnnotations failures
/// (malformed JSON, unknown enum value, missing required field) to the same ProblemDetails
/// contract as domain validation errors: JSON-path keys and messages safe to show to the user.
/// </summary>
public static partial class ValidationResponseFactory
{
    [GeneratedRegex(@"(^|\.)([A-Z])")]
    private static partial Regex PascalSegment();

    /// <summary>
    /// Builds the 400 response for an invalid model state. MVC also reports a key named after the
    /// action parameter ("items") whenever its body fails to bind; that is internal noise, so it is
    /// dropped, and the root path <c>$</c> is used if nothing else explains the failure.
    /// </summary>
    public static IActionResult Create(ActionContext context)
    {
        var parameterNames = context.ActionDescriptor.Parameters.Select(p => p.Name).ToHashSet();
        var errors = context.ModelState
            .Where(entry => entry.Value is { Errors.Count: > 0 } && !parameterNames.Contains(entry.Key))
            .GroupBy(entry => NormalizeKey(entry.Key))
            .ToDictionary(
                group => group.Key,
                group => group
                    .SelectMany(entry => entry.Value!.Errors.Select(error => MessageFor(entry.Key, error)))
                    .Distinct()
                    .ToArray());

        if (errors.Count == 0)
        {
            errors["$"] = ["The request body is required and must be a JSON array."];
        }

        var problem = new ValidationProblemDetails(errors)
        {
            Type = "https://tools.ietf.org/html/rfc9110#section-15.5.1",
            Title = "One or more validation errors occurred.",
            Status = StatusCodes.Status400BadRequest,
            Detail = "Request validation failed.",
        };
        problem.Extensions["traceId"] = Activity.Current?.Id ?? context.HttpContext.TraceIdentifier;

        return new BadRequestObjectResult(problem) { ContentTypes = { "application/problem+json" } };
    }

    /// <summary>
    /// Keys starting with <c>$</c> come from the JSON deserializer, whose messages quote internal type
    /// names; they are replaced by a generic message. DataAnnotations messages are already user-safe.
    /// </summary>
    private static string MessageFor(string key, ModelError error) =>
        key.StartsWith('$') || error.Exception is not null || string.IsNullOrEmpty(error.ErrorMessage)
            ? "The value is missing or has an invalid format."
            : error.ErrorMessage;

    /// <summary>Turns MVC keys such as <c>$[0].symbolType</c> or <c>[0].Vertices</c> into <c>[0].symbolType</c> / <c>[0].vertices</c>.</summary>
    private static string NormalizeKey(string key)
    {
        var trimmed = key.TrimStart('$');
        return trimmed.Length == 0 ? "$" : PascalSegment().Replace(trimmed, m => m.Groups[1].Value + char.ToLowerInvariant(m.Groups[2].Value[0]));
    }
}
