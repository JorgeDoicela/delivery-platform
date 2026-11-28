using Delivery.Core.Domain.Common;

namespace Delivery.Core.Domain.Entities;

/// <summary>
/// Código QR de pago (Deuna, Banco Pichincha, Guayaquil, Produbanco, PayPhone, etc.)
/// aislado por Tenant y opcionalmente asignado a una sucursal específica.
/// Si BranchId es nulo, aplica como QR global para todas las sucursales de la marca.
/// </summary>
public class TenantPaymentQr : IMustHaveTenant
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;

    /// <summary>
    /// Identificador opcional de sucursal.
    /// null = QR global de la marca (heredado por sucursales sin QR propio);
    /// valor entero = QR exclusivo de esa sucursal.
    /// </summary>
    public int? BranchId { get; set; }
    public Branch? Branch { get; set; }

    /// <summary>
    /// Proveedor o entidad financiera (ej. "Deuna", "Banco Pichincha", "Banco Guayaquil", "PayPhone").
    /// </summary>
    public string Provider { get; set; } = string.Empty;

    /// <summary>
    /// Etiqueta descriptiva visible para el cliente y administradores (ej. "Deuna Matriz Norte").
    /// </summary>
    public string Label { get; set; } = string.Empty;

    /// <summary>
    /// Nombre del titular de la cuenta o billetera que aparecerá al escanear el QR.
    /// </summary>
    public string? AccountHolder { get; set; }

    /// <summary>
    /// Instrucciones breves opcionales para el cliente (ej. "Escanea desde tu app Deuna y envía el comprobante").
    /// </summary>
    public string? Instructions { get; set; }

    /// <summary>
    /// Ruta pública de la imagen del código QR (ej. "/uploads/payment-qrs/{tenantId}/{id}_{ts}.png").
    /// </summary>
    public string ImageUrl { get; set; } = string.Empty;

    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
