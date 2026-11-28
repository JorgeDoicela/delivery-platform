using Delivery.Core.Common;

namespace Delivery.Features.Common.PaymentQrs;

public sealed record PaymentQrDto(
    Guid Id,
    int? BranchId,
    string? BranchName,
    string Provider,
    string Label,
    string? AccountHolder,
    string? Instructions,
    string ImageUrl,
    int DisplayOrder,
    bool IsActive,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public static class PaymentQrErrors
{
    public static readonly Error TenantNotResolved = new(
        "PaymentQr.TenantNotResolved",
        "No se pudo resolver el comercio activo para gestionar los códigos QR.");

    public static readonly Error NotFound = new(
        "PaymentQr.NotFound",
        "El código QR solicitado no existe o no pertenece a este comercio.");

    public static readonly Error InvalidBranch = new(
        "PaymentQr.InvalidBranch",
        "La sucursal seleccionada no existe o no pertenece a este comercio.");

    public static readonly Error BranchForbidden = new(
        "PaymentQr.BranchForbidden",
        "Como gerente de sucursal solo puedes administrar códigos QR asignados a tu propia sucursal.");

    public static readonly Error ImageRequired = new(
        "PaymentQr.ImageRequired",
        "Debes adjuntar una imagen del código QR (PNG, JPG o WebP).");

    public static readonly Error ImageTooLarge = new(
        "PaymentQr.ImageTooLarge",
        "La imagen del código QR supera el tamaño máximo permitido de 5 MB.");

    public static readonly Error InvalidImageFormat = new(
        "PaymentQr.InvalidImageFormat",
        "Formato no soportado. Sube una imagen PNG, JPG o WebP válida.");
}

public static class PaymentQrValidationHelper
{
    public const long MaxImageBytes = 5 * 1024 * 1024;

    private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/webp"
    };

    public static bool IsAllowedContentType(string? contentType) =>
        !string.IsNullOrWhiteSpace(contentType) && AllowedContentTypes.Contains(contentType.Trim());
}
