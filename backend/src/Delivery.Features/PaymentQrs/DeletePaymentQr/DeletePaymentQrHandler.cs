using Delivery.Core.Common;
using Delivery.Core.Contracts.Storage;
using Delivery.Core.Domain.Common;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Delivery.Features.Common.PaymentQrs;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.PaymentQrs.DeletePaymentQr;

public sealed record DeletePaymentQrCommand(
    Guid Id,
    int? RestrictedManagerBranchId = null
);

public sealed class DeletePaymentQrHandler : IHandler<DeletePaymentQrCommand, Result>
{
    private readonly AppDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IPaymentQrStorage _qrStorage;

    public DeletePaymentQrHandler(
        AppDbContext context,
        ITenantContext tenantContext,
        IPaymentQrStorage qrStorage)
    {
        _context = context;
        _tenantContext = tenantContext;
        _qrStorage = qrStorage;
    }

    public async Task<Result> Handle(
        DeletePaymentQrCommand request,
        CancellationToken cancellationToken = default)
    {
        if (!_tenantContext.TenantId.HasValue)
        {
            return Result.Failure(PaymentQrErrors.TenantNotResolved);
        }

        var tenantId = _tenantContext.TenantId.Value;

        var entity = await _context.TenantPaymentQrs
            .FirstOrDefaultAsync(q => q.Id == request.Id && q.TenantId == tenantId, cancellationToken);

        if (entity is null)
        {
            return Result.Failure(PaymentQrErrors.NotFound);
        }

        if (request.RestrictedManagerBranchId.HasValue &&
            entity.BranchId != request.RestrictedManagerBranchId.Value)
        {
            return Result.Failure(PaymentQrErrors.BranchForbidden);
        }

        var imageUrl = entity.ImageUrl;
        _context.TenantPaymentQrs.Remove(entity);
        await _context.SaveChangesAsync(cancellationToken);

        await _qrStorage.DeleteQrImageAsync(imageUrl, cancellationToken);

        return Result.Success();
    }
}
