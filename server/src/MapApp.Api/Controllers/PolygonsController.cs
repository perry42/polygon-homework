using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Infrastructure;
using MapApp.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace MapApp.Api.Controllers;

/// <summary>Create and delete polygons. Reading is done through <c>GET api/map</c>.</summary>
[ApiController]
[Route("api/polygons")]
public sealed class PolygonsController : ControllerBase
{
    private readonly MapFeatureService _service;

    public PolygonsController(MapFeatureService service)
    {
        _service = service;
    }

    /// <summary>Creates 1..100 polygons atomically.</summary>
    [HttpPost]
    [Consumes("application/json")]
    public async Task<IActionResult> Create([FromBody] List<CreatePolygonDto> items, CancellationToken cancellationToken)
    {
        var created = await _service.CreatePolygonsAsync(items, cancellationToken);
        ETagHeaders.Apply(Response, created.Version);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>Deletes one polygon; an unknown, malformed or non-polygon id is a 404.</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken cancellationToken)
    {
        if (!await _service.DeleteAsync(id, FeatureType.Polygon, cancellationToken))
        {
            return NotFound();
        }

        ETagHeaders.Apply(Response, await _service.GetCurrentVersionAsync(cancellationToken));
        return NoContent();
    }

    /// <summary>Deletes all polygons; idempotent, so it is 204 even when there were none.</summary>
    [HttpDelete]
    public async Task<IActionResult> DeleteAll(CancellationToken cancellationToken)
    {
        await _service.DeleteAllPolygonsAsync(cancellationToken);
        ETagHeaders.Apply(Response, await _service.GetCurrentVersionAsync(cancellationToken));
        return NoContent();
    }
}
