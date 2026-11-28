using System.Net;
using System.Text;
using Delivery.Features.Common.Routing;
using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Delivery.UnitTests.Features;

public sealed class OsrmRoutingProviderTests
{
    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _responder;

        public StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responder)
        {
            _responder = responder;
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return Task.FromResult(_responder(request));
        }
    }

    [Fact]
    public async Task GetRouteAsync_WhenOsrmReturnsValidRoute_ReturnsStreetGeometryAndEta()
    {
        const string osrmJson = """
        {
          "code": "Ok",
          "routes": [
            {
              "distance": 1420.5,
              "duration": 215.0,
              "geometry": {
                "type": "LineString",
                "coordinates": [
                  [-78.5501, -0.3251],
                  [-78.5520, -0.3255],
                  [-78.5550, -0.3260]
                ]
              }
            }
          ]
        }
        """;

        var httpClient = new HttpClient(new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(osrmJson, Encoding.UTF8, "application/json")
        }));

        var factoryMock = new Mock<IHttpClientFactory>();
        factoryMock.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(httpClient);

        var provider = new OsrmRoutingProvider(factoryMock.Object, NullLogger<OsrmRoutingProvider>.Instance);

        var result = await provider.GetRouteAsync(-0.3251, -78.5501, -0.3260, -78.5550);

        result.Source.Should().Be("osrm");
        result.IsEstimatedFallback.Should().BeFalse();
        result.DistanceKm.Should().Be(1.42);
        result.DurationMinutes.Should().Be(4);
        result.GeometryCoordinates.Should().HaveCount(3);
    }

    [Fact]
    public async Task GetRouteAsync_WhenOsrmFails_FallsBackToGeodesicEstimate()
    {
        var httpClient = new HttpClient(new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)));

        var factoryMock = new Mock<IHttpClientFactory>();
        factoryMock.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(httpClient);

        var provider = new OsrmRoutingProvider(factoryMock.Object, NullLogger<OsrmRoutingProvider>.Instance);

        var result = await provider.GetRouteAsync(-0.3251, -78.5501, -0.3260, -78.5550);

        result.Source.Should().Be("haversine-fallback");
        result.IsEstimatedFallback.Should().BeTrue();
        result.DistanceKm.Should().BeGreaterThan(0);
        result.DurationMinutes.Should().BeGreaterThanOrEqualTo(1);
        result.GeometryCoordinates.Should().HaveCount(2);
    }

    [Fact]
    public void BuildCacheKey_NormalizesCoordinatesToFourDecimals()
    {
        var key = OsrmRoutingProvider.BuildCacheKey(-0.32514, -78.55016, -0.32601, -78.55509);
        key.Should().Be("routing:v1:-0.3251,-78.5502:-0.3260,-78.5551");
    }
}
