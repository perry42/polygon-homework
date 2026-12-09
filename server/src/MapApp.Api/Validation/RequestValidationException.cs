namespace MapApp.Api.Validation;

/// <summary>
/// Thrown when a request violates a domain rule. The global exception handler turns it into
/// a <c>400</c> ProblemDetails whose <c>errors</c> are the messages carried here.
/// </summary>
public sealed class RequestValidationException : Exception
{
    public RequestValidationException(IReadOnlyDictionary<string, string[]> errors)
        : base("Request validation failed.")
    {
        Errors = errors;
    }

    /// <summary>Messages keyed by JSON path into the request array, e.g. <c>[0].vertices</c>.</summary>
    public IReadOnlyDictionary<string, string[]> Errors { get; }
}
