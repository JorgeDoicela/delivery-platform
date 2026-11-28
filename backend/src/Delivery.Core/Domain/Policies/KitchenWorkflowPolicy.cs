using Delivery.Core.Domain.Enums;

namespace Delivery.Core.Domain.Policies;

/// <summary>
/// Reglas de dominio para resolver el modo operativo de Cocina (KDS), Mostrador y Despacho de Repartidores
/// con herencia desde el Tenant y override opcional por sucursal.
/// </summary>
public static class KitchenWorkflowPolicy
{
    public static bool ResolveKitchenWorkflow(bool tenantDefault, bool? branchOverride)
        => branchOverride ?? tenantDefault;

    public static bool ResolveDirectCounterTakeoutDelivery(bool tenantDefault, bool? branchOverride)
        => branchOverride ?? tenantDefault;

    public static DriverDispatchMode ResolveDriverDispatchMode(
        DriverDispatchMode tenantDefault,
        DriverDispatchMode? branchOverride)
        => branchOverride ?? tenantDefault;

    public static bool ResolveDirectCounterDeliveryDispatch(bool tenantDefault, bool? branchOverride)
        => branchOverride ?? tenantDefault;
}
