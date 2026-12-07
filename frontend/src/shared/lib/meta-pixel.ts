import type { TenantStorefrontConfigDto } from "@/shared/types/api";

export type MetaPixelEventName =
  | "PageView"
  | "ViewContent"
  | "AddToCart"
  | "InitiateCheckout"
  | "Purchase"
  | "Contact";

export interface MetaPixelEventParams {
  value?: number;
  currency?: string;
  content_name?: string;
  content_category?: string;
  content_ids?: string[];
  content_type?: "product" | "product_group";
  num_items?: number;
}

interface MetaPixelEventOptions {
  eventID?: string;
}

interface FbqFunction {
  (command: "init", pixelId: string): void;
  (
    command: "trackSingle",
    pixelId: string,
    eventName: MetaPixelEventName,
    params?: MetaPixelEventParams,
    options?: MetaPixelEventOptions
  ): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
}

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
  }
}

const META_PIXEL_ID_REGEX = /^\d{10,20}$/;
const META_PIXEL_SCRIPT_ID = "mesafy-meta-pixel-base";
const META_PIXEL_SCRIPT_SRC = "https://connect.facebook.net/en_US/fbevents.js";

const initializedPixels = new Set<string>();
let activeStorefrontPixelId: string | null = null;
let activeStorefrontCurrency = "USD";

export function setActiveMetaPixelContext(
  pixelId: string | null,
  currencyCode?: string | null
): void {
  activeStorefrontPixelId = isValidMetaPixelId(pixelId) ? pixelId.trim() : null;
  activeStorefrontCurrency = currencyCode?.trim().toUpperCase() || "USD";
}

export function trackCurrentStorefrontMetaEvent(
  eventName: MetaPixelEventName,
  params?: MetaPixelEventParams,
  eventId?: string
): boolean {
  if (!activeStorefrontPixelId) return false;

  const enrichedParams: MetaPixelEventParams | undefined =
    params && typeof params.value === "number" && !params.currency
      ? { ...params, currency: activeStorefrontCurrency }
      : params;

  return trackMetaPixelEvent(activeStorefrontPixelId, eventName, enrichedParams, eventId);
}

export function isValidMetaPixelId(pixelId?: string | null): pixelId is string {
  if (!pixelId) return false;
  return META_PIXEL_ID_REGEX.test(pixelId.trim());
}

/**
 * Resuelve el ID efectivo del píxel de Meta priorizando el override de la sucursal activa
 * y heredando el píxel principal del tenant si la sucursal no define uno propio.
 */
export function resolveActiveMetaPixelId(
  tenant?: Pick<TenantStorefrontConfigDto, "metaPixelId" | "branches"> | null,
  branchId?: number | null
): string | null {
  if (!tenant) return null;

  const activeBranch =
    branchId != null
      ? tenant.branches?.find((b) => b.id === branchId)
      : tenant.branches?.[0];

  const candidate =
    activeBranch?.metaPixelIdOverride?.trim() ||
    activeBranch?.effectiveMetaPixelId?.trim() ||
    tenant.metaPixelId?.trim() ||
    null;

  return isValidMetaPixelId(candidate) ? candidate : null;
}

function bootstrapFbqStub(): FbqFunction | null {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  if (!window.fbq) {
    const fbqStub = function (...args: unknown[]) {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        fbqStub.queue.push(args);
      }
    } as FbqFunction;

    fbqStub.push = (...args: unknown[]) => {
      fbqStub.queue.push(args);
    };
    fbqStub.loaded = true;
    fbqStub.version = "2.0";
    fbqStub.queue = [];

    window.fbq = fbqStub;
    if (!window._fbq) {
      window._fbq = fbqStub;
    }
  }

  if (!document.getElementById(META_PIXEL_SCRIPT_ID)) {
    const script = document.createElement("script");
    script.id = META_PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = META_PIXEL_SCRIPT_SRC;
    const firstScript = document.getElementsByTagName("script")[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }

  return window.fbq;
}

/**
 * Carga de forma perezosa e idempotente el script base de Meta Pixel e inicializa
 * el identificador del comercio activo sin duplicar llamadas `init`.
 */
export function ensureMetaPixelLoaded(pixelId: string): boolean {
  const normalized = pixelId.trim();
  if (!isValidMetaPixelId(normalized)) return false;

  const fbq = bootstrapFbqStub();
  if (!fbq) return false;

  if (!initializedPixels.has(normalized)) {
    fbq("init", normalized);
    initializedPixels.add(normalized);
  }

  return true;
}

/**
 * Dispara un evento dirigido exclusivamente al `pixelId` activo mediante `trackSingle`,
 * impidiendo contaminación cruzada entre comercios o sucursales en la misma sesión SPA.
 */
export function trackMetaPixelEvent(
  pixelId: string | null | undefined,
  eventName: MetaPixelEventName,
  params?: MetaPixelEventParams,
  eventId?: string
): boolean {
  if (!isValidMetaPixelId(pixelId)) return false;
  const normalized = pixelId.trim();

  if (!ensureMetaPixelLoaded(normalized) || !window.fbq) {
    return false;
  }

  if (eventId) {
    window.fbq("trackSingle", normalized, eventName, params ?? {}, {
      eventID: eventId,
    });
  } else if (params) {
    window.fbq("trackSingle", normalized, eventName, params);
  } else {
    window.fbq("trackSingle", normalized, eventName);
  }

  return true;
}

export function trackActiveTenantMetaEvent(
  tenant: Pick<TenantStorefrontConfigDto, "metaPixelId" | "branches" | "currencyCode"> | null | undefined,
  branchId: number | null | undefined,
  eventName: MetaPixelEventName,
  params?: MetaPixelEventParams,
  eventId?: string
): boolean {
  const activePixelId = resolveActiveMetaPixelId(tenant, branchId);
  if (!activePixelId) return false;

  const enrichedParams: MetaPixelEventParams | undefined =
    params && typeof params.value === "number" && !params.currency
      ? { ...params, currency: tenant?.currencyCode || "USD" }
      : params;

  return trackMetaPixelEvent(activePixelId, eventName, enrichedParams, eventId);
}

/**
 * Solo para pruebas unitarias: reinicia el registro interno de píxeles inicializados.
 */
export function __resetMetaPixelRegistryForTests(): void {
  initializedPixels.clear();
  activeStorefrontPixelId = null;
  activeStorefrontCurrency = "USD";
}
