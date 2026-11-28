namespace Delivery.Core.Domain.Enums;

/// <summary>
/// Estrategia operativa de asignación y despacho de pedidos a domicilio para repartidores.
/// Configurable por marca (TenantSetting) y sobrescribible por sucursal (Branch).
/// </summary>
public enum DriverDispatchMode
{
    /// <summary>
    /// Los repartidores ven la cola de pedidos listos de su sucursal y los reclaman desde su app.
    /// Ideal para operaciones con múltiples repartidores.
    /// </summary>
    DriverSelfClaim = 1,

    /// <summary>
    /// Al despachar desde mostrador/cocina, el sistema asigna automáticamente al repartidor disponible
    /// con menor carga activa en la sucursal. Ideal para negocios con 1 solo repartidor o flujo ágil.
    /// </summary>
    AutoAssignAvailableDriver = 2,

    /// <summary>
    /// Caja / Mostrador selecciona manualmente qué repartidor llevará cada pedido al despachar.
    /// Ideal para control operativo estricto con varios motorizados.
    /// </summary>
    CounterAssignsDriver = 3
}
