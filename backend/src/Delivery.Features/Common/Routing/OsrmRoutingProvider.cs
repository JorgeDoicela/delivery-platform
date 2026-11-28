using System.Globalization;
using System.Text.Json;
using Delivery.Core.Common.Spatial;
using Delivery.Core.Contracts.Routing;
using Delivery.Core.Domain.Policies;
using Microsoft.Extensions.Logging;
using StackExchange.Redis;

namespace Delivery.Features.Common.Routing;

/// <summary>
/// Adaptador de enrutamiento vial sobre OSRM (Open Source Routing Machine / OpenStreetMap)
/// con caché distribuida en Redis (30 min, celdas de ~11m) y fallback geodésico determinista.
/// Configurable vía variable de entorno ROUTING_OSRM_BASE_URL (ej. http://osrm:5000 en VPS).
/// </summary>
public sealed partial class OsrmRoutingProvider : IRoutingProvider
{
    private const string DefaultPublicOsrmBaseUrl = "https://router.project-osrm.org";
    private const double FallbackUrbanSpeedKmH = 24.0;
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan HttpTimeout = TimeSpan.FromSeconds(3.5);

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConnectionMultiplexer? _redis;
    private readonly ILogger<OsrmRoutingProvider> _logger;
    private readonly string _osrmBaseUrl;

    [LoggerMessage(EventId = 1, Level = LogLevel.Warning, Message = "OSRM no respondió o devolvió error ({Reason}). Aplicando fallback geodésico.")]
    private static partial void LogOsrmFallback(ILogger logger, string reason);

    [LoggerMessage(EventId = 2, Level = LogLevel.Warning, Message = "Error al leer o escribir caché Redis para ruta {CacheKey}")]
    private static partial void LogRedisCacheWarning(ILogger logger, Exception ex, string cacheKey);

    public OsrmRoutingProvider(
        IHttpClientFactory httpClientFactory,
        ILogger<OsrmRoutingProvider> logger,
        IConnectionMultiplexer? redis = null)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
        _redis = redis;

        var configuredUrl = Environment.GetEnvironmentVariable("ROUTING_OSRM_BASE_URL");
        _osrmBaseUrl = string.IsNullOrWhiteSpace(configuredUrl)
            ? DefaultPublicOsrmBaseUrl
            : configuredUrl.Trim().TrimEnd('/');
    }

    public async Task<RouteResult> GetRouteAsync(
        double originLat,
        double originLng,
        double destLat,
        double destLng,
        CancellationToken cancellationToken = default)
    {
        var cacheKey = BuildCacheKey(originLat, originLng, destLat, destLng);

        var cached = await TryGetFromCacheAsync(cacheKey);
        if (cached is not null)
        {
            return cached;
        }

        var osrmResult = await TryFetchFromOsrmAsync(originLat, originLng, destLat, destLng, cancellationToken);
        if (osrmResult is not null)
        {
            await TrySaveToCacheAsync(cacheKey, osrmResult);
            return osrmResult;
        }

        return BuildGeodesicFallback(originLat, originLng, destLat, destLng);
    }

    public static string BuildCacheKey(double originLat, double originLng, double destLat, double destLng)
    {
        return string.Create(
            CultureInfo.InvariantCulture,
            $"routing:v1:{originLat:F4},{originLng:F4}:{destLat:F4},{destLng:F4}");
    }

    public static RouteResult BuildGeodesicFallback(
        double originLat,
        double originLng,
        double destLat,
        double destLng)
    {
        var straightKm = HaversineCalculator.CalculateDistanceKm(originLat, originLng, destLat, destLng);
        var estimatedRoadKm = Math.Round(straightKm * DeliveryFeePolicy.UrbanRoadFactor, 2, MidpointRounding.AwayFromZero);
        var durationMinutes = Math.Max(1, (int)Math.Ceiling((estimatedRoadKm / FallbackUrbanSpeedKmH) * 60.0));

        var geometry = new List<double[]>
        {
            new[] { Math.Round(originLng, 6), Math.Round(originLat, 6) },
            new[] { Math.Round(destLng, 6), Math.Round(destLat, 6) }
        };

        return new RouteResult(
            DistanceKm: estimatedRoadKm,
            DurationMinutes: durationMinutes,
            GeometryCoordinates: geometry,
            Source: "haversine-fallback",
            IsEstimatedFallback: true
        );
    }

    private async Task<RouteResult?> TryFetchFromOsrmAsync(
        double originLat,
        double originLng,
        double destLat,
        double destLng,
        CancellationToken cancellationToken)
    {
        var requestUrl = string.Create(
            CultureInfo.InvariantCulture,
            $"{_osrmBaseUrl}/route/v1/driving/{originLng:F6},{originLat:F6};{destLng:F6},{destLat:F6}?overview=full&geometries=geojson&alternatives=false&steps=false");

        try
        {
            var client = _httpClientFactory.CreateClient("OsrmRouting");
            client.Timeout = HttpTimeout;

            using var request = new HttpRequestMessage(HttpMethod.Get, requestUrl);
            request.Headers.UserAgent.ParseAdd("MesafyDeliveryPlatform/1.0");

            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                LogOsrmFallback(_logger, $"HTTP {(int)response.StatusCode}");
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            var payload = await JsonSerializer.DeserializeAsync<OsrmRouteResponse>(stream, JsonOptions, cancellationToken);

            var route = payload?.Routes is { Count: > 0 } ? payload.Routes[0] : null;
            var coordinates = route?.Geometry?.Coordinates;

            if (route is null || coordinates is null || coordinates.Count < 2)
            {
                LogOsrmFallback(_logger, payload?.Code ?? "NoRoute");
                return null;
            }

            var distanceKm = Math.Round(Math.Max(0.0, route.Distance / 1000.0), 2, MidpointRounding.AwayFromZero);
            var durationMinutes = Math.Max(1, (int)Math.Ceiling(route.Duration / 60.0));

            return new RouteResult(
                DistanceKm: distanceKm,
                DurationMinutes: durationMinutes,
                GeometryCoordinates: coordinates,
                Source: "osrm",
                IsEstimatedFallback: false
            );
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            LogOsrmFallback(_logger, "Timeout");
            return null;
        }
        catch (HttpRequestException ex)
        {
            LogOsrmFallback(_logger, ex.Message);
            return null;
        }
        catch (JsonException ex)
        {
            LogOsrmFallback(_logger, ex.Message);
            return null;
        }
    }

    private async Task<RouteResult?> TryGetFromCacheAsync(string cacheKey)
    {
        if (_redis is null || !_redis.IsConnected)
        {
            return null;
        }

        try
        {
            var db = _redis.GetDatabase();
            var value = await db.StringGetAsync(cacheKey);
            if (!value.HasValue)
            {
                return null;
            }

            return JsonSerializer.Deserialize<RouteResult>(value.ToString(), JsonOptions);
        }
        catch (Exception ex)
        {
            LogRedisCacheWarning(_logger, ex, cacheKey);
            return null;
        }
    }

    private async Task TrySaveToCacheAsync(string cacheKey, RouteResult route)
    {
        if (_redis is null || !_redis.IsConnected)
        {
            return;
        }

        try
        {
            var db = _redis.GetDatabase();
            var serialized = JsonSerializer.Serialize(route, JsonOptions);
            await db.StringSetAsync(cacheKey, serialized, CacheTtl);
        }
        catch (Exception ex)
        {
            LogRedisCacheWarning(_logger, ex, cacheKey);
        }
    }

    private sealed class OsrmRouteResponse
    {
        public string? Code { get; set; }
        public List<OsrmRouteItem>? Routes { get; set; }
    }

    private sealed class OsrmRouteItem
    {
        public double Distance { get; set; }
        public double Duration { get; set; }
        public OsrmGeometry? Geometry { get; set; }
    }

    private sealed class OsrmGeometry
    {
        public List<double[]>? Coordinates { get; set; }
    }
}
