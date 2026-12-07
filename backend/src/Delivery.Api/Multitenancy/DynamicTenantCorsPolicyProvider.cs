using Delivery.Core.Infrastructure.Persistence;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Delivery.Api.Multitenancy;

/// <summary>
/// Proveedor dinámico de políticas CORS multi-tenant.
/// Autoriza orígenes locales, orígenes configurados explícitamente, el dominio base de la plataforma
/// y cualquier dominio personalizado (<c>TenantSetting.CustomDomain</c>) registrado en PostgreSQL
/// (incluyendo su variante <c>www.</c>), con caché en memoria de 60 segundos para evitar latencia.
/// </summary>
public sealed class DynamicTenantCorsPolicyProvider : ICorsPolicyProvider
{
    private const string CacheKey = "cors:active_tenant_custom_domains";
    private static readonly TimeSpan CacheDuration = TimeSpan.FromSeconds(60);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMemoryCache _cache;
    private readonly string[] _allowedOrigins;
    private readonly string _platformDomain;

    public DynamicTenantCorsPolicyProvider(
        IServiceScopeFactory scopeFactory,
        IMemoryCache cache,
        IConfiguration configuration)
    {
        _scopeFactory = scopeFactory;
        _cache = cache;
        _allowedOrigins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
            ?? ["http://localhost:3005", "http://127.0.0.1:3005"];
        _platformDomain = (Environment.GetEnvironmentVariable("NEXT_PUBLIC_PLATFORM_DOMAIN")
            ?? Environment.GetEnvironmentVariable("PLATFORM_DOMAIN")
            ?? "mesafy.doicela.dev").Trim().ToLowerInvariant();
    }

    public async Task<CorsPolicy?> GetPolicyAsync(HttpContext context, string? policyName)
    {
        if (!string.Equals(policyName, "AllowFrontend", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var origin = context.Request.Headers.Origin.FirstOrDefault();
        var allowed = await IsOriginAllowedAsync(origin, context.RequestAborted);

        var builder = new CorsPolicyBuilder()
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();

        if (allowed && !string.IsNullOrWhiteSpace(origin))
        {
            builder.WithOrigins(origin);
        }

        return builder.Build();
    }

    private async Task<bool> IsOriginAllowedAsync(string? origin, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(origin)) return false;
        if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri)) return false;

        var host = uri.Host.ToLowerInvariant();

        // 1. Orígenes locales de desarrollo y pruebas
        if (host is "localhost" or "127.0.0.1")
        {
            return true;
        }

        // 2. Orígenes explícitamente configurados en Cors:AllowedOrigins
        if (_allowedOrigins.Any(ao => string.Equals(ao, origin, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        // 3. Dominio raíz de la plataforma y sus subdominios
        if (host.Equals(_platformDomain, StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith("." + _platformDomain, StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".doicela.dev", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        // 4. Dominios personalizados activos de cualquier comercio (incluyendo www.)
        var customDomains = await GetActiveCustomDomainsAsync(ct);
        var bareHost = host.StartsWith("www.", StringComparison.OrdinalIgnoreCase) ? host[4..] : host;

        return customDomains.Contains(host) || customDomains.Contains(bareHost);
    }

    private async Task<HashSet<string>> GetActiveCustomDomainsAsync(CancellationToken ct)
    {
        if (_cache.TryGetValue(CacheKey, out HashSet<string>? cached) && cached != null)
        {
            return cached;
        }

        using var scope = _scopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var rawDomains = await dbContext.TenantSettings
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(ts => ts.CustomDomain != null && ts.Tenant.IsActive)
            .Select(ts => ts.CustomDomain!)
            .ToListAsync(ct);

        var normalized = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in rawDomains)
        {
            var host = NormalizeDomainHost(raw);
            if (!string.IsNullOrWhiteSpace(host))
            {
                normalized.Add(host);
            }
        }

        _cache.Set(CacheKey, normalized, CacheDuration);
        return normalized;
    }

    private static string? NormalizeDomainHost(string raw)
    {
        var trimmed = raw.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(trimmed)) return null;

        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
        {
            trimmed = uri.Host.ToLowerInvariant();
        }
        else
        {
            var slashIdx = trimmed.IndexOf('/');
            if (slashIdx >= 0) trimmed = trimmed[..slashIdx];
            var colonIdx = trimmed.IndexOf(':');
            if (colonIdx >= 0) trimmed = trimmed[..colonIdx];
        }

        return trimmed.StartsWith("www.", StringComparison.OrdinalIgnoreCase) ? trimmed[4..] : trimmed;
    }
}
