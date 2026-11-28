using Delivery.Core.Common;
using Delivery.Core.Contracts.Realtime;
using Delivery.Core.Domain.Entities;
using Delivery.Core.Domain.Enums;
using Delivery.Core.Domain.Policies;
using Delivery.Core.Infrastructure.Persistence;
using Delivery.Features.Common.Handlers;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace Delivery.Features.Orders.UpdateOrderStatus;

public sealed record UpdateOrderStatusCommand(
    Guid OrderId,
    OrderStatus NewStatus,
    string? Reason = null,
    Guid? DriverId = null
);

public sealed record UpdateOrderStatusResponse(
    Guid OrderId,
    OrderStatus PreviousStatus,
    OrderStatus CurrentStatus,
    DateTime UpdatedAt,
    Guid? AssignedDriverId = null,
    string? AssignedDriverName = null
);

public sealed class UpdateOrderStatusValidator : AbstractValidator<UpdateOrderStatusCommand>
{
    public UpdateOrderStatusValidator()
    {
        RuleFor(x => x.OrderId)
            .NotEmpty()
            .WithMessage("El identificador de la orden no puede ser un GUID vacío.");

        RuleFor(x => x.NewStatus)
            .IsInEnum()
            .WithMessage("El estado objetivo proporcionado no es un enumerador válido.");

        When(x => !string.IsNullOrEmpty(x.Reason), () =>
        {
            RuleFor(x => x.Reason).MaximumLength(500);
        });
    }
}

public static class UpdateOrderStatusErrors
{
    public static readonly Error OrderNotFound = new(
        "Orders.NotFound",
        "La orden especificada no fue encontrada."
    );

    public static readonly Error InvalidTransition = new(
        "Orders.InvalidTransition",
        "La transición de estado solicitada no es válida según el ciclo de vida del pedido."
    );

    public static readonly Error DriverNotFound = new(
        "Orders.DriverNotFound",
        "El repartidor seleccionado no existe o no pertenece a este negocio."
    );
}

public sealed class UpdateOrderStatusHandler : IHandler<UpdateOrderStatusCommand, Result<UpdateOrderStatusResponse>>
{
    private readonly AppDbContext _context;
    private readonly IValidator<UpdateOrderStatusCommand> _validator;
    private readonly ITrackingNotifier _trackingNotifier;
    private readonly IKitchenNotifier _kitchenNotifier;

    public UpdateOrderStatusHandler(
        AppDbContext context,
        IValidator<UpdateOrderStatusCommand> validator,
        ITrackingNotifier trackingNotifier,
        IKitchenNotifier kitchenNotifier)
    {
        _context = context;
        _validator = validator;
        _trackingNotifier = trackingNotifier;
        _kitchenNotifier = kitchenNotifier;
    }

    public async Task<Result<UpdateOrderStatusResponse>> Handle(UpdateOrderStatusCommand command, CancellationToken cancellationToken = default)
    {
        var validation = await _validator.ValidateAsync(command, cancellationToken);
        if (!validation.IsValid)
        {
            var first = validation.Errors[0];
            return Result.Failure<UpdateOrderStatusResponse>(new Error(first.ErrorCode, first.ErrorMessage));
        }

        var order = await _context.Orders
            .FirstOrDefaultAsync(o => o.Id == command.OrderId, cancellationToken);

        if (order is null)
        {
            return Result.Failure<UpdateOrderStatusResponse>(UpdateOrderStatusErrors.OrderNotFound);
        }

        var previousStatus = order.Status;

        var branchWorkflow = await _context.Branches
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(b => b.Id == order.BranchId)
            .Select(b => new
            {
                b.EnableKitchenWorkflowOverride,
                b.AllowDirectCounterTakeoutDeliveryOverride,
                b.DriverDispatchModeOverride,
                b.AllowDirectCounterDeliveryDispatchOverride
            })
            .FirstOrDefaultAsync(cancellationToken);

        var tenantWorkflow = order.TenantId != Guid.Empty
            ? await _context.TenantSettings
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(ts => ts.TenantId == order.TenantId)
                .Select(ts => new
                {
                    ts.EnableKitchenWorkflow,
                    ts.AllowDirectCounterTakeoutDelivery,
                    ts.DriverDispatchMode,
                    ts.AllowDirectCounterDeliveryDispatch
                })
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        var useKitchenWorkflow = KitchenWorkflowPolicy.ResolveKitchenWorkflow(
            tenantWorkflow?.EnableKitchenWorkflow ?? true,
            branchWorkflow?.EnableKitchenWorkflowOverride
        );
        var allowDirectCounterTakeout = KitchenWorkflowPolicy.ResolveDirectCounterTakeoutDelivery(
            tenantWorkflow?.AllowDirectCounterTakeoutDelivery ?? true,
            branchWorkflow?.AllowDirectCounterTakeoutDeliveryOverride
        );
        var effectiveDispatchMode = KitchenWorkflowPolicy.ResolveDriverDispatchMode(
            tenantWorkflow?.DriverDispatchMode ?? DriverDispatchMode.DriverSelfClaim,
            branchWorkflow?.DriverDispatchModeOverride
        );
        var allowDirectCounterDelivery = KitchenWorkflowPolicy.ResolveDirectCounterDeliveryDispatch(
            tenantWorkflow?.AllowDirectCounterDeliveryDispatch ?? true,
            branchWorkflow?.AllowDirectCounterDeliveryDispatchOverride
        );

        // Validación estricta de la máquina de estados adaptada al modo operativo (KDS vs Solo Mostrador)
        var isValid = (previousStatus, command.NewStatus) switch
        {
            (OrderStatus.Created, OrderStatus.Confirmed) => true,
            (OrderStatus.Created, OrderStatus.PendingValidation) => true,
            (OrderStatus.Created, OrderStatus.Cancelled) => true,

            (OrderStatus.PendingValidation, OrderStatus.Confirmed) => true,
            (OrderStatus.PendingValidation, OrderStatus.Cancelled) => true,

            (OrderStatus.Confirmed, OrderStatus.InKitchen) => useKitchenWorkflow,
            (OrderStatus.Confirmed, OrderStatus.ReadyForDelivery) => !useKitchenWorkflow,
            (OrderStatus.Confirmed, OrderStatus.OnTheWay) => !useKitchenWorkflow && allowDirectCounterDelivery && order.DeliveryType == DeliveryType.Delivery,
            (OrderStatus.Confirmed, OrderStatus.Delivered) => !useKitchenWorkflow && allowDirectCounterTakeout && order.DeliveryType == DeliveryType.Takeout,
            (OrderStatus.Confirmed, OrderStatus.Cancelled) => true,

            (OrderStatus.InKitchen, OrderStatus.ReadyForDelivery) => true,
            (OrderStatus.ReadyForDelivery, OrderStatus.OnTheWay) => true,
            (OrderStatus.ReadyForDelivery, OrderStatus.Delivered) => order.DeliveryType == DeliveryType.Takeout,
            (OrderStatus.OnTheWay, OrderStatus.Delivered) => true,

            _ => false
        };

        if (!isValid)
        {
            return Result.Failure<UpdateOrderStatusResponse>(UpdateOrderStatusErrors.InvalidTransition);
        }

        var now = DateTime.UtcNow;
        Guid? assignedDriverId = null;
        string? assignedDriverName = null;

        // Asignación manual o automática de repartidor cuando un pedido Delivery entra en ruta (OnTheWay)
        if (order.DeliveryType == DeliveryType.Delivery && command.NewStatus == OrderStatus.OnTheWay)
        {
            var existingDelivery = await _context.OrderDeliveries
                .FirstOrDefaultAsync(od => od.OrderId == order.Id, cancellationToken);

            if (command.DriverId.HasValue && command.DriverId.Value != Guid.Empty)
            {
                var explicitDriver = await _context.Drivers
                    .IgnoreQueryFilters()
                    .Include(d => d.User)
                    .FirstOrDefaultAsync(
                        d => d.Id == command.DriverId.Value && d.TenantId == order.TenantId && d.User.IsActive,
                        cancellationToken
                    );

                if (explicitDriver is null)
                {
                    return Result.Failure<UpdateOrderStatusResponse>(UpdateOrderStatusErrors.DriverNotFound);
                }

                if (existingDelivery is null)
                {
                    await _context.OrderDeliveries.AddAsync(new OrderDelivery
                    {
                        OrderId = order.Id,
                        DriverId = explicitDriver.Id,
                        AssignedAt = now,
                        PickedUpAt = now
                    }, cancellationToken);
                }
                else
                {
                    existingDelivery.DriverId = explicitDriver.Id;
                    existingDelivery.PickedUpAt ??= now;
                }

                assignedDriverId = explicitDriver.Id;
                assignedDriverName = explicitDriver.User.FullName;
            }
            else if (existingDelivery is null && effectiveDispatchMode == DriverDispatchMode.AutoAssignAvailableDriver)
            {
                var candidateDrivers = await _context.Drivers
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Include(d => d.User)
                        .ThenInclude(u => u.UserRoles)
                    .Where(d => d.TenantId == order.TenantId && d.IsAvailable && d.User.IsActive)
                    .ToListAsync(cancellationToken);

                var scopedDrivers = candidateDrivers
                    .Where(d =>
                    {
                        var driverRoles = d.User.UserRoles.Where(ur => ur.RoleId == Role.Driver).ToList();
                        if (driverRoles.Count == 0) return true;
                        return driverRoles.Any(ur => !ur.BranchId.HasValue || ur.BranchId.Value == order.BranchId);
                    })
                    .ToList();

                if (scopedDrivers.Count > 0)
                {
                    var scopedIds = scopedDrivers.Select(d => d.Id).ToList();
                    var activeCounts = await _context.OrderDeliveries
                        .AsNoTracking()
                        .Where(od => scopedIds.Contains(od.DriverId) && od.Order.Status == OrderStatus.OnTheWay)
                        .GroupBy(od => od.DriverId)
                        .Select(g => new { DriverId = g.Key, Count = g.Count() })
                        .ToDictionaryAsync(x => x.DriverId, x => x.Count, cancellationToken);

                    var selectedDriver = scopedDrivers
                        .OrderBy(d => activeCounts.GetValueOrDefault(d.Id, 0))
                        .ThenBy(d => d.Id)
                        .First();

                    await _context.OrderDeliveries.AddAsync(new OrderDelivery
                    {
                        OrderId = order.Id,
                        DriverId = selectedDriver.Id,
                        AssignedAt = now,
                        PickedUpAt = now
                    }, cancellationToken);

                    assignedDriverId = selectedDriver.Id;
                    assignedDriverName = selectedDriver.User.FullName;
                }
            }
        }

        // Si se marca como Delivered, cerrar la marca temporal del OrderDelivery si existe
        if (command.NewStatus == OrderStatus.Delivered)
        {
            var delivery = await _context.OrderDeliveries
                .FirstOrDefaultAsync(od => od.OrderId == order.Id, cancellationToken);
            if (delivery is not null && !delivery.DeliveredAt.HasValue)
            {
                delivery.DeliveredAt = now;
            }
        }

        order.Status = command.NewStatus;
        order.UpdatedAt = now;

        await _context.SaveChangesAsync(cancellationToken);

        // Notificaciones en tiempo real (Canal de Tracking de cliente y Pantallas KDS/Repartidores de sucursal)
        await _trackingNotifier.NotifyOrderStatusChangedAsync(order.Id, order.Status, cancellationToken);
        if (order.CreatedByUserId.HasValue)
        {
            await _trackingNotifier.NotifyUserOrdersChangedAsync(order.CreatedByUserId.Value, order.Id, cancellationToken);
        }
        await _kitchenNotifier.NotifyOrderStatusChangedAsync(order.Id, order.Status, cancellationToken);

        return Result.Success(new UpdateOrderStatusResponse(
            order.Id,
            previousStatus,
            order.Status,
            order.UpdatedAt.Value,
            assignedDriverId,
            assignedDriverName
        ));
    }
}
