using MapApp.Api.Domain;
using MapApp.Api.Dtos;
using MapApp.Api.Infrastructure;
using MapApp.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace MapApp.Api.Controllers;

/// <summary>Create and delete objects (markers and jeeps). Reading is done through <c>GET api/map</c>.</summary>
[ApiController]
[Route("api/objects")]
public sealed class ObjectsController : ControllerBase
{
    private readonly MapFeatureService _service;

    public ObjectsController(MapFeatureService service)
    {
        _service = service;
    }

    /// <summary>Creates 1..100 objects atomically.</summary>
    [HttpPost]
    [Consumes("application/json")]
    public async Task<IActionResult> Create([FromBody] List<CreateObjectDto> items, CancellationToken cancellationToken)
    {
        var created = await _service.CreateObjectsAsync(items, cancellationToken);
        ETagHeaders.Apply(Response, created.Version);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>Deletes one object; an unknown, malformed or non-object id is a 404.</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken cancellationToken)
    {
        var result = await _service.DeleteAsync(id, FeatureType.Object, cancellationToken);
        if (result is null)
        {
            return NotFound();
        }

        ETagHeaders.ApplyIfKnown(Response, result.Version);
        return NoContent();
    }
}
