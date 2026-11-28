namespace Delivery.Core.Domain.Policies;

/// <summary>
/// Política determinista de resolución de códigos QR de pago por sucursal.
/// Reglas:
/// 1. Solo considera elementos activos.
/// 2. Si se especifica una sucursal (branchId) y existen QRs propios de esa sucursal,
///    se devuelven exclusivamente los de esa sucursal (override de sucursal).
/// 3. Si la sucursal no tiene QRs propios (o aún no hay sucursal seleccionada),
///    se devuelven los QRs globales de la marca (BranchId == null).
/// </summary>
public static class PaymentQrResolutionPolicy
{
    public static IReadOnlyList<T> ResolveForBranch<T>(
        IEnumerable<T> items,
        int? branchId,
        Func<T, bool> isActiveSelector,
        Func<T, int?> branchIdSelector)
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(isActiveSelector);
        ArgumentNullException.ThrowIfNull(branchIdSelector);

        var activeItems = items.Where(isActiveSelector).ToList();
        if (activeItems.Count == 0)
        {
            return Array.Empty<T>();
        }

        if (branchId.HasValue)
        {
            var branchSpecific = activeItems
                .Where(item => branchIdSelector(item) == branchId.Value)
                .ToList();

            if (branchSpecific.Count > 0)
            {
                return branchSpecific;
            }
        }

        return activeItems
            .Where(item => !branchIdSelector(item).HasValue)
            .ToList();
    }
}
