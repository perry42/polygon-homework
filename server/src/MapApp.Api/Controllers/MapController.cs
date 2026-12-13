using MapApp.Api.Infrastructure;
using MapApp.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace MapApp.Api.Controllers;

/// <summary>The single read endpoint: version, polygons and objects in one consistent response.</summary>
[ApiController]
[Route("api/map")]
public sealed class MapController : ControllerBase
{
    private readonly MapFeatureService _service;

    public MapController(MapFeatureService service)
    {
        _service = service;
    }

    /// <summary>
    /// Returns the board. The stored version is read first (one primary-key lookup); when
    /// <c>If-None-Match</c> matches it the answer is <c>304</c> and the features are never read, which
    /// keeps polling cheap and gives the same answer on every API instance.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var current = await _service.GetCurrentVersionAsync(cancellationToken);
        if (ETagHeaders.IfNoneMatchContains(Request, current))
        {
            ETagHeaders.Apply(Response, current);
            return StatusCode(StatusCodes.Status304NotModified);
        }

        var map = await _service.GetMapAsync(cancellationToken);
        ETagHeaders.Apply(Response, map.Version);
        return Ok(map);
    }
}
