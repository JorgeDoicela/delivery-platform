import type { Map, StyleSpecification } from "maplibre-gl";

/** Zoom máximo soportado oficialmente por los servidores públicos de OpenStreetMap. */
export const OSM_MAX_ZOOM = 19;

/** Estilo raster predeterminado (OpenStreetMap) sin llaves de API. */
export const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "osm-tiles": {
      type: "raster",
      tiles: [
        "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      minzoom: 0,
      maxzoom: OSM_MAX_ZOOM,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles-layer",
      type: "raster",
      source: "osm-tiles",
      minzoom: 0,
      maxzoom: OSM_MAX_ZOOM,
    },
  ],
};

/** Resuelve el estilo de mapa configurado o usa el estilo raster OpenStreetMap por defecto. */
export function resolveMapStyle(): string | StyleSpecification {
  const styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL;
  if (styleUrl && styleUrl.startsWith("http") && !styleUrl.includes("demotiles")) {
    return styleUrl;
  }
  return OSM_RASTER_STYLE;
}

/**
 * Evita que fallos transitorios de red en teselas individuales (tile.openstreetmap.org)
 * disparen console.error y bloqueen la interfaz con el overlay de desarrollo.
 */
export function attachResilientMapErrorHandler(map: Map): void {
  map.on("error", (event) => {
    const err = event.error as { status?: number; message?: string; url?: string } | undefined;
    const msg = err?.message ?? "";
    const isTileNetworkError =
      msg.includes("Failed to fetch") ||
      msg.includes("AJAXError") ||
      Boolean(err?.url?.includes("tile.openstreetmap.org"));

    if (isTileNetworkError) {
      if (process.env.NODE_ENV === "development") {
        console.warn("[MapLibre] Error transitorio al cargar tesela:", err?.url || msg);
      }
      return;
    }

    console.error("[MapLibre] Error en mapa:", event.error);
  });
}
