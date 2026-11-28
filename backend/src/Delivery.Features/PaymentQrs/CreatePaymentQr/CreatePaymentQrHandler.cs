using Delivery.Core.Common;
using Delivery.Core.Contracts.Storage;
using Delivery.Core.Domain.Common;
using Delivery.Core.Domain.Entities;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Delivery.Features.Common.PaymentQrs;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.PaymentQrs.CreatePaymentQr;

public sealed record CreatePaymentQrCommand(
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

public sealed class CreatePaymentQrHandler : IHandler<CreatePaymentQrCommand, Result<PaymentQrDto>>
{
    private readonly AppDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IPaymentQrStorage _qrStorage;

    public CreatePaymentQrHandler(
        AppDbContext context,
        ITenantContext tenantContext,
        IPaymentQrStorage qrStorage)
    {
        _context = context;
        _tenantContext = tenantContext;
        _qrStorage = qrStorage;
    }

    public async Task<Result<PaymentQrDto>> Handle(
        CreatePaymentQrCommand request,
        CancellationToken cancellationToken = default)
    {
        if (!_tenantContext.TenantId.HasValue)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.TenantNotResolved);
        }

        var tenantId = _tenantContext.TenantId.Value;

        var provider = request.Provider?.Trim() ?? string.Empty;
        var label = request.Label?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(provider) || provider.Length > 80)
        {
            return Result.Failure<PaymentQrDto>(
                new Error("PaymentQr.Validation", "El proveedor es obligatorio y no puede superar 80 caracteres (ej. Deuna, Banco Pichincha)."));
        }

        if (string.IsNullOrWhiteSpace(label) || label.Length > 120)
        {
            return Result.Failure<PaymentQrDto>(
                new Error("PaymentQr.Validation", "El nombre o etiqueta del QR es obligatorio y no puede superar 120 caracteres."));
        }

        if (request.RestrictedManagerBranchId.HasValue && request.BranchId != request.RestrictedManagerBranchId.Value)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.BranchForbidden);
        }

        if (request.File is null || request.File.Length == 0)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.ImageRequired);
        }

        if (request.File.Length > PaymentQrValidationHelper.MaxImageBytes)
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.ImageTooLarge);
        }

        if (!PaymentQrValidationHelper.IsAllowedContentType(request.File.ContentType))
        {
            return Result.Failure<PaymentQrDto>(PaymentQrErrors.InvalidImageFormat);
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

        var qrId = Guid.NewGuid();
        string imageUrl;
        try
        {
            await using var stream = request.File.OpenReadStream();
            imageUrl = await _qrStorage.SaveQrImageAsync(stream, request.File.FileName, qrId, tenantId, cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            return Result.Failure<PaymentQrDto>(new Error("PaymentQr.InvalidImage", ex.Message));
        }

        var now = DateTime.UtcNow;
        var entity = new TenantPaymentQr
        {
            Id = qrId,
            TenantId = tenantId,
            BranchId = request.BranchId,
            Provider = provider,
            Label = label,
            AccountHolder = string.IsNullOrWhiteSpace(request.AccountHolder) ? null : request.AccountHolder.Trim()[..Math.Min(request.AccountHolder.Trim().Length, 150)],
            Instructions = string.IsNullOrWhiteSpace(request.Instructions) ? null : request.Instructions.Trim()[..Math.Min(request.Instructions.Trim().Length, 300)],
            ImageUrl = imageUrl,
            DisplayOrder = Math.Max(0, request.DisplayOrder),
            IsActive = request.IsActive,
            CreatedAt = now,
            UpdatedAt = now
        };

        await _context.TenantPaymentQrs.AddAsync(entity, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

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
