using System.Net;
using static MapApp.Tests.Integration.ApiHelpers;

namespace MapApp.Tests.Integration;

/// <summary>
/// Two complete API hosts over one database stand in for two replicas behind a load balancer. A
/// change made through one must invalidate the <c>ETag</c> held by a client of the other.
/// </summary>
[Trait("Category", "Integration")]
public sealed class TwoInstanceApiTests : IDisposable
{
    private readonly ApiFactory _first = new();
    private readonly ApiFactory _second;

    public TwoInstanceApiTests()
    {
        _second = new ApiFactory { DatabaseName = _first.DatabaseName };
    }

    public void Dispose()
    {
        _second.Dispose();
        _first.Dispose();
    }

    [Fact]
    public async Task MutationThroughOneInstance_InvalidatesTheETagSeenThroughTheOther()
    {
        var clientA = _first.CreateClient();
        var clientB = _second.CreateClient();
        var tag = (await clientB.GetAsync("/api/map")).Version();
        Assert.Equal(HttpStatusCode.NotModified, (await clientB.SendAsync(ConditionalGet($"\"{tag}\""))).StatusCode);

        var (created, _) = await PostAsync(clientA, "/api/polygons", TriangleBody);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var revalidated = await clientB.SendAsync(ConditionalGet($"\"{tag}\""));
        Assert.Equal(HttpStatusCode.OK, revalidated.StatusCode);
        Assert.NotEqual(tag, revalidated.Version());
        Assert.Equal(created.Version(), revalidated.Version());
        Assert.Equal(1, (await revalidated.ReadJsonAsync()).GetProperty("polygons").GetArrayLength());
        Assert.Equal(
            HttpStatusCode.NotModified,
            (await clientB.SendAsync(ConditionalGet($"\"{revalidated.Version()}\""))).StatusCode);
    }
}
