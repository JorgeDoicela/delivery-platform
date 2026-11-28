using Delivery.Features.Common.Endpoints;
using Delivery.Features.Common.Http;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Delivery.Features.Tracking.GetDeliveryRoute;

public sealed class GetDeliveryRouteEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/v1/tracking/route", async (
            double originLat,
            double originLng,
            double destLat,
            double destLng,
            GetDeliveryRouteHandler handler,
            CancellationToken cancellationToken) =>
        {
            var query = new GetDeliveryRouteQuery(originLat, originLng, destLat, destLng);
            var result = await handler.Handle(query, cancellationToken);
            return result.ToHttpResult();
        })
        .WithName("GetDeliveryRoute")
        .WithTags("Tracking")
        .WithSummary("Calcula la ruta vial real (OSRM/OpenStreetMap), distancia y ETA entre origen y destino con caché en Redis.")
        .Produces<DeliveryRouteResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
