using Delivery.Core.Common;
using Delivery.Core.Domain.Enums;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.Branches.GetBranches;

public sealed record GetBranchesQuery;

public sealed record BranchDetailDto(
    int Id,
    string Name,
    string Address,
    string Phone,
    string OpeningTime,
    string ClosingTime,
    int MaxOrdersPerSlot,
    string SriEstablishmentCode,
    string SriEmissionPoint,
    double Latitude,
    double Longitude,
    bool IsActive,
    double? DeliveryRadiusKm = null,
    bool IsCoverageStrict = true,
    bool? EnableKitchenWorkflowOverride = null,
    bool UseKitchenWorkflow = true,
    bool? AllowDirectCounterTakeoutDeliveryOverride = null,
    bool AllowDirectCounterTakeoutDelivery = true,
    decimal? BaseDeliveryFeeOverride = null,
    decimal EffectiveDeliveryFee = 1.50m,
    DriverDispatchMode? DriverDispatchModeOverride = null,
    DriverDispatchMode EffectiveDriverDispatchMode = DriverDispatchMode.DriverSelfClaim,
    bool? AllowDirectCounterDeliveryDispatchOverride = null,
    bool AllowDirectCounterDeliveryDispatch = true
);

public sealed class GetBranchesHandler : IHandler<GetBranchesQuery, Result<List<BranchDetailDto>>>
{
    private readonly AppDbContext _context;

    public GetBranchesHandler(AppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<BranchDetailDto>>> Handle(GetBranchesQuery query, CancellationToken cancellationToken = default)
    {
        var branches = await _context.Branches
            .AsNoTracking()
            .Where(b => b.IsActive)
            .OrderBy(b => b.Id)
            .Select(b => new BranchDetailDto(
                b.Id,
                b.Name,
                b.Address,
                b.Phone,
                b.OpeningTime,
                b.ClosingTime,
                b.MaxOrdersPerSlot,
                b.SriEstablishmentCode,
                b.SriEmissionPoint,
                b.LocationPoint.Y,
                b.LocationPoint.X,
                b.IsActive,
                b.DeliveryRadiusKm,
                b.IsCoverageStrict,
                b.EnableKitchenWorkflowOverride,
                b.EnableKitchenWorkflowOverride ?? (b.Tenant.Settings != null ? b.Tenant.Settings.EnableKitchenWorkflow : true),
                b.AllowDirectCounterTakeoutDeliveryOverride,
                b.AllowDirectCounterTakeoutDeliveryOverride ?? (b.Tenant.Settings != null ? b.Tenant.Settings.AllowDirectCounterTakeoutDelivery : true),
                b.BaseDeliveryFeeOverride,
                b.BaseDeliveryFeeOverride ?? (b.Tenant.Settings != null ? b.Tenant.Settings.BaseDeliveryFee : 1.50m),
                b.DriverDispatchModeOverride,
                b.DriverDispatchModeOverride ?? (b.Tenant.Settings != null ? b.Tenant.Settings.DriverDispatchMode : DriverDispatchMode.DriverSelfClaim),
                b.AllowDirectCounterDeliveryDispatchOverride,
                b.AllowDirectCounterDeliveryDispatchOverride ?? (b.Tenant.Settings != null ? b.Tenant.Settings.AllowDirectCounterDeliveryDispatch : true)
            ))
            .ToListAsync(cancellationToken);

        return Result.Success(branches);
    }
}
