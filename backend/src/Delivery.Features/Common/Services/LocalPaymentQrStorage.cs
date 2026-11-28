using Delivery.Core.Contracts.Storage;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SkiaSharp;

namespace Delivery.Features.Common.Services;

/// <summary>
/// Almacenamiento local para imágenes de códigos QR de pago.
/// Preserva la proporción original sin recortar (crítico para mantener la zona silenciosa del QR)
/// y codifica en PNG sin pérdida para máxima nitidez de escaneo en cualquier pantalla.
/// Ruta: uploads/payment-qrs/{tenantId}/{qrId}_{timestamp}.png
/// </summary>
public sealed partial class LocalPaymentQrStorage : IPaymentQrStorage
{
    private const int MaxQrDimension = 1200;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<LocalPaymentQrStorage> _logger;

    [LoggerMessage(EventId = 1, Level = LogLevel.Information, Message = "QR de pago guardado en {Path} para tenant {TenantId}")]
    private static partial void LogQrSaved(ILogger logger, string path, Guid tenantId);

    [LoggerMessage(EventId = 2, Level = LogLevel.Information, Message = "QR de pago eliminado físicamente de {Path}")]
    private static partial void LogQrDeleted(ILogger logger, string path);

    [LoggerMessage(EventId = 3, Level = LogLevel.Warning, Message = "No se pudo eliminar la imagen física del QR {Url}")]
    private static partial void LogQrDeleteFailed(ILogger logger, Exception ex, string url);

    public LocalPaymentQrStorage(IHostEnvironment environment, ILogger<LocalPaymentQrStorage> logger)
    {
        _environment = environment;
        _logger = logger;
    }

    public async Task<string> SaveQrImageAsync(
        Stream imageStream,
        string fileName,
        Guid qrId,
        Guid tenantId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(imageStream);

        if (imageStream.CanSeek)
        {
            imageStream.Position = 0;
        }

        using var originalBitmap = SKBitmap.Decode(imageStream);
        if (originalBitmap is null)
        {
            throw new InvalidOperationException("El archivo proporcionado no es una imagen válida o decodificable.");
        }

        SKBitmap targetBitmap = originalBitmap;
        SKBitmap? resizedBitmap = null;

        try
        {
            var maxSide = Math.Max(originalBitmap.Width, originalBitmap.Height);
            if (maxSide > MaxQrDimension)
            {
                var scale = (double)MaxQrDimension / maxSide;
                var newWidth = Math.Max(1, (int)Math.Round(originalBitmap.Width * scale));
                var newHeight = Math.Max(1, (int)Math.Round(originalBitmap.Height * scale));
                resizedBitmap = originalBitmap.Resize(
                    new SKImageInfo(newWidth, newHeight),
                    new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));

                if (resizedBitmap is not null)
                {
                    targetBitmap = resizedBitmap;
                }
            }

            using var finalImage = SKImage.FromBitmap(targetBitmap);
            using var pngData = finalImage.Encode(SKEncodedImageFormat.Png, 100);
            if (pngData is null || pngData.IsEmpty)
            {
                throw new InvalidOperationException("No fue posible codificar la imagen del código QR en formato PNG.");
            }

            var tenantFolder = tenantId.ToString("D");
            var uploadsDir = Path.Combine(_environment.ContentRootPath, "uploads", "payment-qrs", tenantFolder);
            Directory.CreateDirectory(uploadsDir);

            var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var uniqueFileName = $"{qrId:D}_{timestamp}.png";
            var fullPath = Path.Combine(uploadsDir, uniqueFileName);

            await using (var fileStream = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None, 81920, useAsync: true))
            {
                pngData.SaveTo(fileStream);
                await fileStream.FlushAsync(cancellationToken);
            }

            var relativeUrl = $"/uploads/payment-qrs/{tenantFolder}/{uniqueFileName}";
            LogQrSaved(_logger, relativeUrl, tenantId);
            return relativeUrl;
        }
        finally
        {
            resizedBitmap?.Dispose();
        }
    }

    public Task DeleteQrImageAsync(string? imageUrl, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(imageUrl))
        {
            return Task.CompletedTask;
        }

        const string expectedPrefix = "/uploads/payment-qrs/";
        if (!imageUrl.StartsWith(expectedPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return Task.CompletedTask;
        }

        try
        {
            var relativePath = imageUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            var fullPath = Path.GetFullPath(Path.Combine(_environment.ContentRootPath, relativePath));
            var baseUploadsDir = Path.GetFullPath(Path.Combine(_environment.ContentRootPath, "uploads", "payment-qrs"));

            if (!fullPath.StartsWith(baseUploadsDir, StringComparison.OrdinalIgnoreCase))
            {
                return Task.CompletedTask;
            }

            if (File.Exists(fullPath))
            {
                File.Delete(fullPath);
                LogQrDeleted(_logger, fullPath);
            }
        }
        catch (Exception ex)
        {
            LogQrDeleteFailed(_logger, ex, imageUrl);
        }

        return Task.CompletedTask;
    }
}
