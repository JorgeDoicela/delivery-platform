using Delivery.Core.Common;
using Delivery.Core.Domain.Common;
using Delivery.Core.Domain.Policies;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Delivery.Features.Common.PaymentQrs;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.PaymentQrs.GetPaymentQrs;

public sealed record GetPaymentQrsQuery(
    int? BranchId = null,
    bool IncludeInactive = false,
    bool ResolveForCheckout = false
);

public sealed record GetPaymentQrsResponse(List<PaymentQrDto> Items);

public sealed class GetPaymentQrsHandler : IHandler<GetPaymentQrsQuery, Result<GetPaymentQrsResponse>>
{
    private readonly AppDbContext _context;
    private readonly ITenantContext _tenantContext;

    public GetPaymentQrsHandler(AppDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<Result<GetPaymentQrsResponse>> Handle(
        GetPaymentQrsQuery request,
        CancellationToken cancellationToken = default)
    {
        if (!_tenantContext.TenantId.HasValue)
        {
            return Result.Failure<GetPaymentQrsResponse>(PaymentQrErrors.TenantNotResolved);
        }

        var query = _context.TenantPaymentQrs
            .AsNoTracking()
            .Where(q => q.TenantId == _tenantContext.TenantId.Value);

        if (!request.IncludeInactive)
        {
            query = query.Where(q => q.IsActive);
        }

        var rawItems = await query
            .OrderBy(q => q.DisplayOrder)
            .ThenBy(q => q.CreatedAt)
            .Select(q => new PaymentQrDto(
                q.Id,
                q.BranchId,
                q.Branch != null ? q.Branch.Name : null,
                q.Provider,
                q.Label,
                q.AccountHolder,
                q.Instructions,
                q.ImageUrl,
                q.DisplayOrder,
                q.IsActive,
                q.CreatedAt,
                q.UpdatedAt
            ))
            .ToListAsync(cancellationToken);

        List<PaymentQrDto> finalItems;
        if (request.ResolveForCheckout)
        {
            finalItems = PaymentQrResolutionPolicy
                .ResolveForBranch(rawItems, request.BranchId, q => q.IsActive, q => q.BranchId)
                .ToList();
        }
        else if (request.BranchId.HasValue)
        {
            finalItems = rawItems
                .Where(q => q.BranchId == request.BranchId.Value)
                .ToList();
        }
        else
        {
            finalItems = rawItems;
        }

        return Result.Success(new GetPaymentQrsResponse(finalItems));
    }
}
