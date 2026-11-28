namespace Delivery.Core.Contracts.Storage;

/// <summary>
/// Servicio de almacenamiento físico seguro para imágenes de códigos QR de pago.
/// Preserva la proporción original sin recortes ni compresión con pérdida para garantizar legibilidad de escaneo.
/// </summary>
public interface IPaymentQrStorage
{
    /// <summary>
    /// Valida, normaliza a PNG sin pérdida y almacena un código QR en el directorio aislado del tenant.
    /// </summary>
    Task<string> SaveQrImageAsync(
        Stream imageStream,
        string fileName,
        Guid qrId,
        Guid tenantId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Elimina físicamente la imagen de un código QR si existe en el almacenamiento local.
    /// </summary>
    Task DeleteQrImageAsync(string? imageUrl, CancellationToken cancellationToken = default);
}
