using Delivery.Features.Common.Endpoints;
using Delivery.Features.Common.Http;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Delivery.Features.Drivers.GetBranchDrivers;

public sealed class GetBranchDriversEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/drivers/branch/{branchId:int}", async (
            int branchId,
            GetBranchDriversHandler handler,
            CancellationToken ct) =>
        {
            var result = await handler.Handle(new GetBranchDriversQuery(branchId), ct);
            return result.ToHttpResult();
        })
        .WithTags("Drivers")
        .WithName("GetBranchDrivers")
        .WithSummary("Lista los repartidores activos del tenant disponibles para despacho en una sucursal.")
        .RequireAuthorization("BranchStaffOnly")
        .Produces<List<BranchDriverDto>>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status403Forbidden);
    }
}
