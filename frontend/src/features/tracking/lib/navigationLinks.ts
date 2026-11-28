export interface NavigationTarget {
  latitude?: number | null;
  longitude?: number | null;
  addressStreet?: string | null;
  addressReference?: string | null;
}

export interface DeliveryNavigationLinks {
  googleMapsUrl: string | null;
  wazeUrl: string | null;
  mode: 'coordinates' | 'address' | 'none';
}

/**
 * Valida que un par de coordenadas geográficas sea finito, esté en rango WGS84
 * y no corresponda al punto nulo (0, 0). Permite latitud 0 con longitud válida
 * (por ejemplo, zona ecuatorial).
 */
export function hasValidCoordinates(
  latitude?: number | null,
  longitude?: number | null
): boolean {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return false;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return false;
  }
  if (latitude === 0 && longitude === 0) {
    return false;
  }
  return true;
}

/**
 * Construye enlaces oficiales (Universal Links) de navegación paso a paso
 * para Google Maps y Waze, priorizando coordenadas GPS exactas y haciendo
 * fallback a la dirección escrita cuando el pedido no tiene pin GPS.
 */
export function buildDeliveryNavigationLinks(
  target: NavigationTarget
): DeliveryNavigationLinks {
  if (hasValidCoordinates(target.latitude, target.longitude)) {
    const lat = target.latitude as number;
    const lng = target.longitude as number;
    return {
      googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
      wazeUrl: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
      mode: 'coordinates',
    };
  }

  const addressQuery = [target.addressStreet, target.addressReference]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(', ');

  if (addressQuery.length > 0) {
    const encoded = encodeURIComponent(addressQuery);
    return {
      googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encoded}&travelmode=driving`,
      wazeUrl: `https://waze.com/ul?q=${encoded}&navigate=yes`,
      mode: 'address',
    };
  }

  return {
    googleMapsUrl: null,
    wazeUrl: null,
    mode: 'none',
  };
}
