using Delivery.Core.Common;
using Delivery.Core.Domain.Entities;
using Delivery.Core.Domain.Enums;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.Drivers.GetBranchDrivers;

public sealed record GetBranchDriversQuery(int BranchId);

public sealed record BranchDriverDto(
    Guid DriverId,
    Guid UserId,
    string FullName,
    string Phone,
    string VehicleType,
    string? LicensePlate,
    bool IsAvailable,
    int ActiveOrdersCount
);

public sealed class GetBranchDriversHandler : IHandler<GetBranchDriversQuery, Result<List<BranchDriverDto>>>
{
    private readonly AppDbContext _context;

    public GetBranchDriversHandler(AppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<BranchDriverDto>>> Handle(
        GetBranchDriversQuery query,
        CancellationToken cancellationToken = default)
    {
        var drivers = await _context.Drivers
            .AsNoTracking()
            .Include(d => d.User)
                .ThenInclude(u => u.UserRoles)
            .Where(d => d.User.IsActive)
            .ToListAsync(cancellationToken);

        // Filtrar motorizados asignados a la sucursal solicitada o globales del tenant (BranchId == null)
        var scopedDrivers = drivers
            .Where(d =>
            {
                var driverRoles = d.User.UserRoles.Where(ur => ur.RoleId == Role.Driver).ToList();
                if (driverRoles.Count == 0) return true;
                return driverRoles.Any(ur => !ur.BranchId.HasValue || ur.BranchId.Value == query.BranchId);
            })
            .ToList();

        var driverIds = scopedDrivers.Select(d => d.Id).ToList();
        var activeCounts = await _context.OrderDeliveries
            .AsNoTracking()
            .Where(od => driverIds.Contains(od.DriverId) && od.Order.Status == OrderStatus.OnTheWay)
            .GroupBy(od => od.DriverId)
            .Select(g => new { DriverId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.DriverId, x => x.Count, cancellationToken);

        var result = scopedDrivers
            .Select(d => new BranchDriverDto(
                DriverId: d.Id,
                UserId: d.UserId,
                FullName: d.User.FullName,
                Phone: d.User.Phone,
                VehicleType: d.VehicleType,
                LicensePlate: d.LicensePlate,
                IsAvailable: d.IsAvailable,
                ActiveOrdersCount: activeCounts.GetValueOrDefault(d.Id, 0)
            ))
            .OrderByDescending(d => d.IsAvailable)
            .ThenBy(d => d.ActiveOrdersCount)
            .ThenBy(d => d.FullName)
            .ToList();

        return Result.Success(result);
    }
}
