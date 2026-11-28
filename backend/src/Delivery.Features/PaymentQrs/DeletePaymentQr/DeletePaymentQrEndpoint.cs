using System.Globalization;
using Delivery.Features.Common.Endpoints;
using Delivery.Features.Common.Http;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Delivery.Features.PaymentQrs.DeletePaymentQr;

public sealed class DeletePaymentQrEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app)
    {
        app.MapDelete("/api/v1/payment-qrs/{id:guid}", async (
            Guid id,
            HttpContext httpContext,
            DeletePaymentQrHandler handler,
            CancellationToken cancellationToken) =>
        {
            int? restrictedManagerBranchId = null;
            if (httpContext.User.IsInRole("BranchManager") &&
                !httpContext.User.IsInRole("TenantAdmin") &&
                !httpContext.User.IsInRole("SuperAdmin"))
            {
                var branchClaim = httpContext.User.FindFirst("branch_id")?.Value;
                if (int.TryParse(branchClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var claimedBranchId))
                {
                    restrictedManagerBranchId = claimedBranchId;
                }
            }

            var result = await handler.Handle(new DeletePaymentQrCommand(id, restrictedManagerBranchId), cancellationToken);
            if (result.IsSuccess)
            {
                return Results.NoContent();
            }

            return result.ToHttpResult();
        })
        .RequireAuthorization(p => p.RequireRole("SuperAdmin", "TenantAdmin", "BranchManager"))
        .WithName("DeletePaymentQr")
        .WithTags("PaymentQrs")
        .WithSummary("Elimina un código QR de pago y su archivo de imagen asociado.")
        .Produces(StatusCodes.Status204NoContent)
        .ProducesProblem(StatusCodes.Status403Forbidden)
        .ProducesProblem(StatusCodes.Status404NotFound);
    }
}
