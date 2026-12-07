import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CartDrawerSummary } from "./CartDrawerSummary";
import { useCartStore } from "../store/useCartStore";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/shared/lib/tenant-routing", () => ({
  useTenantRoutes: () => ({
    getCheckoutHref: () => "/la-granjita/checkout",
  }),
}));

describe("CartDrawerSummary — Reglas inteligentes por Tenant y Sucursal", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useCartStore.getState().syncTenantContext("la-granjita", 1.5, { id: 1, name: "Guamaní" });
    useCartStore.getState().clearCart();
    useCartStore.getState().setDeliveryType("delivery");
    useCartStore.getState().addItem({
      productId: 101,
      name: "Combo 1 Broaster",
      unitPrice: 15.0,
      imageUrl: "/images/combo.webp",
      quantity: 1,
      selectedModifiers: [],
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("no adelanta cobro de envío cuando el tenant ofrece delivery y retiro en local", () => {
    act(() => {
      root.render(<CartDrawerSummary enableDelivery={true} enableTakeout={true} branchDeliveryFee={1.5} />);
    });

    expect(container.textContent).toContain("Se elige al continuar");
    expect(container.textContent).toContain("Continuar");
    expect(container.textContent).toContain("$15.00");
    expect(container.textContent).not.toContain("$16.50");
  });

  it("muestra Retiro en local Gratis cuando el tenant solo opera para llevar", () => {
    act(() => {
      root.render(<CartDrawerSummary enableDelivery={false} enableTakeout={true} branchDeliveryFee={1.5} />);
    });

    expect(container.textContent).toContain("Retiro en local:");
    expect(container.textContent).toContain("Gratis");
    expect(container.textContent).toContain("Ir a pagar");
    expect(container.textContent).toContain("$15.00");
  });

  it("aplica la tarifa override de la sucursal cuando el tenant opera exclusivamente con delivery", () => {
    act(() => {
      root.render(<CartDrawerSummary enableDelivery={true} enableTakeout={false} branchDeliveryFee={2.5} />);
    });

    expect(container.textContent).toContain("Envío estimado:");
    expect(container.textContent).toContain("$2.50");
    expect(container.textContent).toContain("Ir a pagar");
    expect(container.textContent).toContain("$17.50");
  });
});
