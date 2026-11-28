using Delivery.Core.Common;
using Delivery.Core.Contracts.Storage;
using Delivery.Core.Domain.Common;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Delivery.Features.Common.PaymentQrs;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.PaymentQrs.UpdatePaymentQr;

public sealed record UpdatePaymentQrCommand(
    Guid Id,
    string Provider,
    string Label,
    int? BranchId,
    string? AccountHolder,
    string? Instructions,
    int DisplayOrder,
    bool IsActive,
    IFormFile? File,
    int? RestrictedManagerBranchId = null
);

public sealed class UpdatePaymentQrHandler : IHandler<UpdatePaymentQrCommand, Result<PaymentQrDto>>
{
    private readonly AppDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IPaymentQrStorage _qrStorage;

    public UpdatePaymentQrHandler(
        AppDbContext context,
        ITenantContext tenantContext,
        IPaymentQrStorage qrStorage)
    {
        _context = context;
        _tenantContext = tenantContext;
        _qrStorage = qrStorage;
    }

    public async Task<Result<PaymentQrDto>> Handle(
        UpdatePaymentQrCommand request,
        CancellationToken cancellationToken = default)
    {
        if (!_tenantContext.TenantId.HasValue)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.TenantNotResolved);
        }

        var tenantId = _tenantContext.TenantId.Value;

        var entity = await _context.TenantPaymentQrs
            .FirstOrDefaultAsync(q => q.Id == request.Id && q.TenantId == tenantId, cancellationToken);

        if (entity is null)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.NotFound);
        }

        if (request.RestrictedManagerBranchId.HasValue &&
            (entity.BranchId != request.RestrictedManagerBranchId.Value ||
             request.BranchId != request.RestrictedManagerBranchId.Value))
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.BranchForbidden);
        }

        var provider = request.Provider?.Trim() ?? string.Empty;
        var label = request.Label?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(provider) || provider.Length > 80)
        {
            return Result.Failure<PaymentQrDto>(
                new Error("PaymentQr.Validation", "El proveedor es obligatorio y no puede superar 80 caracteres."));
        }

        if (string.IsNullOrWhiteSpace(label) || label.Length > 120)
        {
            return Result.Failure<PaymentQrDto>(
                new Error("PaymentQr.Validation", "El nombre o etiqueta del QR es obligatorio y no puede superar 120 caracteres."));
        }

        string? branchName = null;
        if (request.BranchId.HasValue)
        {
            var branch = await _context.Branches
                .AsNoTracking()
                .Where(b => b.Id == request.BranchId.Value && b.TenantId == tenantId)
                .Select(b => new { b.Id, b.Name })
                .FirstOrDefaultAsync(cancellationToken);

            if (branch is null)
            {
                return Result.Failure<PaymentQrDto>(PaymentQrErrors.InvalidBranch);
            }

            branchName = branch.Name;
        }

        string? oldImageUrlToDelete = null;
        if (request.File is not null && request.File.Length > 0)
        {
            if (request.File.Length > PaymentQrValidationHelper.MaxImageBytes)
            {
                return Result.Failure<PaymentQrDto>(PaymentQrErrors.ImageTooLarge);
            }

            if (!PaymentQrValidationHelper.IsAllowedContentType(request.File.ContentType))
            {
                return Result.Failure<PaymentQrDto>(PaymentQrErrors.InvalidImageFormat);
            }

            try
            {
                await using var stream = request.File.OpenReadStream();
                var newImageUrl = await _qrStorage.SaveQrImageAsync(stream, request.File.FileName, entity.Id, tenantId, cancellationToken);
                oldImageUrlToDelete = entity.ImageUrl;
                entity.ImageUrl = newImageUrl;
            }
            catch (InvalidOperationException ex)
            {
                return Result.Failure<PaymentQrDto>(new Error("PaymentQr.InvalidImage", ex.Message));
            }
        }

        entity.Provider = provider;
        entity.Label = label;
        entity.BranchId = request.BranchId;
        entity.AccountHolder = string.IsNullOrWhiteSpace(request.AccountHolder)
            ? null
            : request.AccountHolder.Trim()[..Math.Min(request.AccountHolder.Trim().Length, 150)];
        entity.Instructions = string.IsNullOrWhiteSpace(request.Instructions)
            ? null
            : request.Instructions.Trim()[..Math.Min(request.Instructions.Trim().Length, 300)];
        entity.DisplayOrder = Math.Max(0, request.DisplayOrder);
        entity.IsActive = request.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(oldImageUrlToDelete))
        {
            await _qrStorage.DeleteQrImageAsync(oldImageUrlToDelete, cancellationToken);
        }

        return Result.Success(new PaymentQrDto(
            entity.Id,
            entity.BranchId,
            branchName,
            entity.Provider,
            entity.Label,
            entity.AccountHolder,
            entity.Instructions,
            entity.ImageUrl,
            entity.DisplayOrder,
            entity.IsActive,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }
}
