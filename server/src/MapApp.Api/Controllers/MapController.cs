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
    /// Returns the board. When <c>If-None-Match</c> matches the in-memory version the answer is
    /// <c>304</c> without any database access, which keeps polling nearly free.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var current = _service.CurrentVersion;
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
