using System.Globalization;
using Delivery.Features.Common.Endpoints;
using Delivery.Features.Common.Http;
using Delivery.Features.Common.PaymentQrs;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Delivery.Features.PaymentQrs.CreatePaymentQr;

public sealed class CreatePaymentQrEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app)
    {
        app.MapPost("/api/v1/payment-qrs", async (
            HttpContext httpContext,
            CreatePaymentQrHandler handler,
            CancellationToken cancellationToken) =>
        {
            if (!httpContext.Request.HasFormContentType)
            {
                return Results.Problem(
                    statusCode: StatusCodes.Status400BadRequest,
                    title: "Bad Request",
                    detail: "Se requiere una solicitud multipart/form-data con la imagen del código QR.");
            }

            var form = await httpContext.Request.ReadFormAsync(cancellationToken);
            var provider = form["provider"].ToString();
            var label = form["label"].ToString();
            var accountHolder = form["accountHolder"].ToString();
            var instructions = form["instructions"].ToString();

            int? branchId = null;
            var branchRaw = form["branchId"].ToString();
            if (!string.IsNullOrWhiteSpace(branchRaw) &&
                int.TryParse(branchRaw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsedBranchId))
            {
                branchId = parsedBranchId;
            }

            var displayOrder = 0;
            var orderRaw = form["displayOrder"].ToString();
            if (int.TryParse(orderRaw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsedOrder))
            {
                displayOrder = parsedOrder;
            }

            var isActive = true;
            var isActiveRaw = form["isActive"].ToString();
            if (bool.TryParse(isActiveRaw, out var parsedActive))
            {
                isActive = parsedActive;
            }

            var file = form.Files.GetFile("file") ?? (form.Files.Count > 0 ? form.Files[0] : null);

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

            var command = new CreatePaymentQrCommand(
                Provider: provider,
                Label: label,
                BranchId: branchId,
                AccountHolder: accountHolder,
                Instructions: instructions,
                DisplayOrder: displayOrder,
                IsActive: isActive,
                File: file,
                RestrictedManagerBranchId: restrictedManagerBranchId
            );

            var result = await handler.Handle(command, cancellationToken);
            if (result.IsSuccess)
            {
                return Results.Created($"/api/v1/payment-qrs/{result.Value.Id}", result.Value);
            }

            return result.ToHttpResult();
        })
        .RequireAuthorization(p => p.RequireRole("SuperAdmin", "TenantAdmin", "BranchManager"))
        .DisableAntiforgery()
        .WithName("CreatePaymentQr")
        .WithTags("PaymentQrs")
        .WithSummary("Crea un nuevo código QR de pago para el comercio o una sucursal específica.")
        .Produces<PaymentQrDto>(StatusCodes.Status201Created)
        .ProducesProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status403Forbidden);
    }
}
