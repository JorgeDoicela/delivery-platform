import { describe, it, expect, beforeEach } from "vitest";
import {
  isValidMetaPixelId,
  resolveActiveMetaPixelId,
  trackMetaPixelEvent,
  setActiveMetaPixelContext,
  trackCurrentStorefrontMetaEvent,
  __resetMetaPixelRegistryForTests,
} from "./meta-pixel";
import type { TenantBranchSummaryDto } from "@/shared/types/api";

const makeBranch = (overrides: Partial<TenantBranchSummaryDto> = {}): TenantBranchSummaryDto => ({
  id: 1,
  name: "Guamaní",
  address: "Av. Principal",
  phone: "+593981772784",
  openingTime: "11:30",
  closingTime: "21:30",
  maxOrdersPerSlot: 15,
  latitude: -0.33,
  longitude: -78.55,
  isActive: true,
  ...overrides,
});

describe("meta-pixel (Multi-Tenant & Multi-Sucursal)", () => {
  beforeEach(() => {
    __resetMetaPixelRegistryForTests();
    delete window.fbq;
    delete window._fbq;
    document.getElementById("mesafy-meta-pixel-base")?.remove();
  });

  it("valida estrictamente IDs numéricos de 10 a 20 dígitos y rechaza inyecciones", () => {
    expect(isValidMetaPixelId("1045576508586548")).toBe(true);
    expect(isValidMetaPixelId("1234567890")).toBe(true);
    expect(isValidMetaPixelId("12345")).toBe(false);
    expect(isValidMetaPixelId("1045576508586548<script>")).toBe(false);
    expect(isValidMetaPixelId("")).toBe(false);
    expect(isValidMetaPixelId(null)).toBe(false);
  });

  it("resuelve el píxel priorizando el override de la sucursal activa sobre el píxel del tenant", () => {
    const tenant = {
      metaPixelId: "1045576508586548",
      branches: [
        makeBranch({ id: 1, metaPixelIdOverride: null }),
        makeBranch({ id: 2, name: "Norte", metaPixelIdOverride: "9988776655443322" }),
      ],
    };

    expect(resolveActiveMetaPixelId(tenant, 1)).toBe("1045576508586548");
    expect(resolveActiveMetaPixelId(tenant, 2)).toBe("9988776655443322");
    expect(resolveActiveMetaPixelId({ metaPixelId: null, branches: [makeBranch({ id: 1 })] }, 1)).toBeNull();
  });

  it("inyecta fbevents.js una sola vez y aísla eventos multi-tenant usando trackSingle", () => {
    const ok1 = trackMetaPixelEvent("1045576508586548", "PageView");
    const ok2 = trackMetaPixelEvent(
      "1045576508586548",
      "Purchase",
      { value: 15.5, currency: "USD", num_items: 2 },
      "order-uuid-123"
    );
    const ok3 = trackMetaPixelEvent("9988776655443322", "PageView");

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(ok3).toBe(true);

    const scripts = document.querySelectorAll("#mesafy-meta-pixel-base");
    expect(scripts).toHaveLength(1);

    const queue = window.fbq?.queue ?? [];
    expect(queue).toEqual([
      ["init", "1045576508586548"],
      ["trackSingle", "1045576508586548", "PageView"],
      [
        "trackSingle",
        "1045576508586548",
        "Purchase",
        { value: 15.5, currency: "USD", num_items: 2 },
        { eventID: "order-uuid-123" },
      ],
      ["init", "9988776655443322"],
      ["trackSingle", "9988776655443322", "PageView"],
    ]);
  });

  it("no dispara eventos cuando el contexto de tienda está desactivado e inyecta moneda por defecto al activar", () => {
    setActiveMetaPixelContext(null, "USD");
    expect(trackCurrentStorefrontMetaEvent("AddToCart", { value: 13 })).toBe(false);
    expect(window.fbq).toBeUndefined();

    setActiveMetaPixelContext("1045576508586548", "USD");
    expect(trackCurrentStorefrontMetaEvent("AddToCart", { value: 13, num_items: 1 })).toBe(true);
    expect(window.fbq?.queue).toContainEqual([
      "trackSingle",
      "1045576508586548",
      "AddToCart",
      { value: 13, num_items: 1, currency: "USD" },
    ]);
  });
});
