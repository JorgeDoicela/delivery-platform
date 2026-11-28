using Delivery.Core.Domain.Entities;

namespace Delivery.Features.Chatbot.WhatsAppWebhook;

/// <summary>
/// Resuelve URLs públicas de tienda, menú, rastreo y autenticación respetando el dominio propio del comercio si existe.
/// </summary>
internal static class WhatsAppTenantUrlBuilder
{
    public static string BuildBaseUrl(Tenant? tenant, string? tenantSlug, string platformDomain)
    {
        var customDomain = NormalizeDomain(tenant?.Settings?.CustomDomain);
        if (!string.IsNullOrWhiteSpace(customDomain))
        {
            return $"https://{customDomain}";
        }

        var effectivePlatformDomain = NormalizeDomain(platformDomain);
        var slug = !string.IsNullOrWhiteSpace(tenant?.Slug)
            ? tenant.Slug.Trim().Trim('/')
            : tenantSlug?.Trim().Trim('/');

        return string.IsNullOrWhiteSpace(slug)
            ? $"https://{effectivePlatformDomain}"
            : $"https://{effectivePlatformDomain}/{slug}";
    }

    public static string BuildPathUrl(Tenant? tenant, string platformDomain, string relativePath, string? fallbackSlug = null)
    {
        var baseUrl = BuildBaseUrl(tenant, fallbackSlug, platformDomain);
        var normalizedPath = string.IsNullOrWhiteSpace(relativePath)
            ? string.Empty
            : "/" + relativePath.TrimStart('/');

        return $"{baseUrl}{normalizedPath}";
    }

    private static string NormalizeDomain(string? rawDomain)
    {
        if (string.IsNullOrWhiteSpace(rawDomain))
        {
            return string.Empty;
        }

        var trimmed = rawDomain.Trim();
        if (trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed["https://".Length..];
        }
        else if (trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed["http://".Length..];
        }

        return trimmed.TrimEnd('/');
    }
}
