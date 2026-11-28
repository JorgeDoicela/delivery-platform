using System.Globalization;
using Delivery.Features.Common.Endpoints;
using Delivery.Features.Common.Http;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Delivery.Features.PaymentQrs.GetPaymentQrs;

public sealed class GetPaymentQrsEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/v1/payment-qrs", async (
            int? branchId,
            bool? includeInactive,
            bool? resolveForCheckout,
            GetPaymentQrsHandler handler,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var wantsInactive = includeInactive == true;
            if (wantsInactive)
            {
                var isAdminOrManager = httpContext.User.Identity?.IsAuthenticated == true && (
                    httpContext.User.IsInRole("SuperAdmin") ||
                    httpContext.User.IsInRole("TenantAdmin") ||
                    httpContext.User.IsInRole("BranchManager"));

                if (!isAdminOrManager)
                {
                    return Results.Problem(
                        statusCode: StatusCodes.Status403Forbidden,
                        title: "Forbidden",
                        detail: "Se requieren permisos administrativos para listar códigos QR inactivos.");
                }
            }

            // Si un BranchManager con branch_id en JWT consulta en modo admin, restringir a su sucursal
            var effectiveBranchId = branchId;
            if (wantsInactive &&
                httpContext.User.IsInRole("BranchManager") &&
                !httpContext.User.IsInRole("TenantAdmin") &&
                !httpContext.User.IsInRole("SuperAdmin"))
            {
                var branchClaim = httpContext.User.FindFirst("branch_id")?.Value;
                if (int.TryParse(branchClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var claimedBranchId))
                {
                    effectiveBranchId = claimedBranchId;
                }
            }

            var query = new GetPaymentQrsQuery(
                BranchId: effectiveBranchId,
                IncludeInactive: wantsInactive,
                ResolveForCheckout: resolveForCheckout ?? !wantsInactive
            );

            var result = await handler.Handle(query, cancellationToken);
            return result.ToHttpResult();
        })
        .WithName("GetPaymentQrs")
        .WithTags("PaymentQrs")
        .WithSummary("Obtiene los códigos QR de pago del comercio activo, opcionalmente filtrados o resueltos por sucursal.")
        .Produces<GetPaymentQrsResponse>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status403Forbidden);
    }
}
