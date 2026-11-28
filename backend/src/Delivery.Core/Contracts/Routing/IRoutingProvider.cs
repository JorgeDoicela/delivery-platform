namespace Delivery.Core.Contracts.Routing;

/// <summary>
/// Resultado de cálculo de ruta vial entre dos coordenadas geográficas.
/// </summary>
public sealed record RouteResult(
    double DistanceKm,
    int DurationMinutes,
    IReadOnlyList<double[]> GeometryCoordinates,
    string Source,
    bool IsEstimatedFallback
);

/// <summary>
/// Puerto de enrutamiento vial (OSRM / OpenStreetMap) desacoplado del motor concreto.
/// Soporta caché distribuida en Redis y fallback geodésico determinista ante indisponibilidad externa.
/// </summary>
public interface IRoutingProvider
{
    Task<RouteResult> GetRouteAsync(
        double originLat,
        double originLng,
        double destLat,
        double destLng,
        CancellationToken cancellationToken = default);
}
