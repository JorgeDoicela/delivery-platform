import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { FloatingCartBar } from "./FloatingCartBar";
import { useCartStore } from "../store/useCartStore";

const mockUsePathname = vi.fn<() => string>();
const mockUseSmartScrollHeader = vi.fn<() => { isVisible: boolean; isScrolled: boolean }>();
const mockUseTenantRoutes = vi.fn<() => { isPlatformRoot: boolean }>();

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

vi.mock("@/shared/hooks/useSmartScrollHeader", () => ({
  useSmartScrollHeader: () => mockUseSmartScrollHeader(),
}));

vi.mock("@/shared/lib/tenant-routing", () => ({
  useTenantRoutes: () => mockUseTenantRoutes(),
}));

describe("FloatingCartBar", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    mockUsePathname.mockReturnValue("/la-granjita");
    mockUseSmartScrollHeader.mockReturnValue({ isVisible: false, isScrolled: true });
    mockUseTenantRoutes.mockReturnValue({ isPlatformRoot: false });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useCartStore.getState().syncTenantContext("la-granjita", 1.5, { id: 1, name: "Guamaní" });
    useCartStore.getState().clearCart();
    useCartStore.getState().closeCart();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("no se muestra cuando el carrito está vacío", () => {
    act(() => {
      root.render(<FloatingCartBar />);
    });
    expect(container.querySelector("button")).toBeNull();
  });

  it("no se duplica cuando el header superior está visible", () => {
    mockUseSmartScrollHeader.mockReturnValue({ isVisible: true, isScrolled: false });
    useCartStore.getState().addItem({
      productId: 101,
      name: "Combo 1 Broaster",
      unitPrice: 15.0,
      imageUrl: "/images/combo.webp",
      quantity: 1,
      selectedModifiers: [],
    });

    act(() => {
      root.render(<FloatingCartBar />);
    });

    expect(container.querySelector("button")).toBeNull();
  });

  it("aparece al ocultarse el header, muestra el subtotal sin recargo sorpresivo de envío y abre el carrito", () => {
    useCartStore.getState().addItem({
      productId: 101,
      name: "Combo 1 Broaster",
      unitPrice: 15.0,
      imageUrl: "/images/combo.webp",
      quantity: 1,
      selectedModifiers: [],
    });

    act(() => {
      root.render(<FloatingCartBar />);
    });

    const button = container.querySelector("button");
    expect(button).not.toBeNull();
    expect(button?.textContent).toContain("Ver Pedido");
    expect(button?.textContent).toContain("1");
    expect(button?.textContent).toContain("15");
    expect(button?.textContent).not.toContain("16");

    act(() => {
      button!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });

    expect(useCartStore.getState().isCartOpen).toBe(true);
  });

  it("se oculta en la portada raíz de la plataforma (isPlatformRoot) aunque existan productos en un tenant", () => {
    mockUsePathname.mockReturnValue("/");
    mockUseTenantRoutes.mockReturnValue({ isPlatformRoot: true });
    useCartStore.getState().addItem({
      productId: 101,
      name: "Combo 1 Broaster",
      unitPrice: 15.0,
      imageUrl: "/images/combo.webp",
      quantity: 1,
      selectedModifiers: [],
    });

    act(() => {
      root.render(<FloatingCartBar />);
    });

    expect(container.querySelector("button")).toBeNull();
  });

  it("se oculta automáticamente en la ruta de checkout aunque el header esté oculto", () => {
    mockUsePathname.mockReturnValue("/la-granjita/checkout");
    useCartStore.getState().addItem({
      productId: 101,
      name: "Combo 1 Broaster",
      unitPrice: 15.0,
      imageUrl: "/images/combo.webp",
      quantity: 1,
      selectedModifiers: [],
    });

    act(() => {
      root.render(<FloatingCartBar />);
    });

    expect(container.querySelector("button")).toBeNull();
  });
});
