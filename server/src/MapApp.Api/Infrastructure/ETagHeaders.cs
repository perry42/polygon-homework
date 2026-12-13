using Microsoft.Net.Http.Headers;

namespace MapApp.Api.Infrastructure;

/// <summary>Helpers for the strong <c>ETag</c> that carries the board version.</summary>
public static class ETagHeaders
{
    /// <summary>Formats a version as a strong ETag value: the version in double quotes.</summary>
    public static string Format(string version) => $"\"{version}\"";

    /// <summary>
    /// True when <c>If-None-Match</c> lists the version (one value or a comma list) or is <c>*</c>.
    /// Weak validators are compared by tag, as RFC 9110 prescribes for <c>If-None-Match</c>.
    /// </summary>
    public static bool IfNoneMatchContains(HttpRequest request, string version)
    {
        var expected = Format(version);
        return request.GetTypedHeaders().IfNoneMatch
            .Any(tag => tag.Equals(EntityTagHeaderValue.Any) || tag.Tag.Value == expected);
    }

    /// <summary>Sets <c>ETag</c> and <c>Cache-Control: no-cache</c> so the browser always revalidates with <c>If-None-Match</c>.</summary>
    public static void Apply(HttpResponse response, string version)
    {
        response.Headers.ETag = Format(version);
        response.Headers.CacheControl = "no-cache";
    }

    /// <summary>Applies the validator only when the version is known; a delete whose bump failed sends none.</summary>
    public static void ApplyIfKnown(HttpResponse response, string? version)
    {
        if (version is not null)
        {
            Apply(response, version);
        }
    }
}
