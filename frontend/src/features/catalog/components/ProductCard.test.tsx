import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ProductCard } from "./ProductCard";
import { useCartStore } from "@/features/cart";
import type { MenuProductDto } from "@/shared/types/api";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => {
    const { src, alt, className } = props;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt ?? ""} className={className} />;
  },
}));

const plainProduct: MenuProductDto = {
  id: 101,
  name: "Pollo Completo",
  description: "Pollo entero asado a la brasa (8 presas) con papas fritas, arroz, menestra y ensalada.",
  category: "Pollos",
  basePrice: 13.0,
  imageUrl: "/images/tenants/la-granjita/catalogo/pollo-completo.webp",
  isActive: true,
  modifierGroups: [],
};

const customizableProduct: MenuProductDto = {
  id: 202,
  name: "Parrillada Imperial",
  description: "Corte de res al carbón con guarnición a elección.",
  category: "Parrilladas",
  basePrice: 34.5,
  imageUrl: "/images/shared/placeholders/dish-default.webp",
  isActive: true,
  modifierGroups: [
    {
      id: 10,
      name: "Término de Cocción",
      minSelectable: 1,
      maxSelectable: 1,
      isRequired: true,
      options: [
        { id: 1001, name: "Término Medio", additionalPrice: 0, isAvailable: true },
        { id: 1002, name: "Tres Cuartos", additionalPrice: 0, isAvailable: true },
        { id: 1003, name: "Bien Cocido", additionalPrice: 0, isAvailable: false },
      ],
    },
    {
      id: 20,
      name: "Extras Opcionales",
      minSelectable: 0,
      maxSelectable: 2,
      isRequired: false,
      options: [
        { id: 2001, name: "Chorizo Parrillero", additionalPrice: 2.0, isAvailable: true },
        { id: 2002, name: "Papas Rústicas", additionalPrice: 1.5, isAvailable: true },
        { id: 2003, name: "Ensalada César", additionalPrice: 2.5, isAvailable: true },
      ],
    },
  ],
};

function clickElement(el: Element | null) {
  expect(el).not.toBeNull();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

describe("ProductCard y ModifierModal — Flujo inteligente con y sin modificadores", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useCartStore.getState().syncTenantContext("la-granjita", 1.5, { id: 1, name: "Guamaní" });
    useCartStore.getState().clearCart();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("agrega en 1 toque sin abrir modal cuando el producto no tiene modificadores y muestra stepper inline", () => {
    act(() => {
      root.render(<ProductCard product={plainProduct} />);
    });

    const addButton = container.querySelector('button[aria-label="Agregar Pollo Completo al pedido"]');
    clickElement(addButton);

    // No debe abrir el modal
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    // Debe agregar 1 unidad al carrito y mostrar stepper inline con cantidad 1
    expect(useCartStore.getState().items).toHaveLength(1);
    expect(useCartStore.getState().items[0].quantity).toBe(1);
    expect(container.querySelector('[data-testid="product-qty-101"]')?.textContent).toBe("1");

    // Incrementar a 2 desde el stepper inline
    clickElement(container.querySelector('button[aria-label="Aumentar cantidad de Pollo Completo"]'));
    expect(useCartStore.getState().items[0].quantity).toBe(2);
    expect(container.querySelector('[data-testid="product-qty-101"]')?.textContent).toBe("2");

    // Decrementar a 1 y luego quitar del carrito
    clickElement(container.querySelector('button[aria-label="Disminuir cantidad de Pollo Completo"]'));
    expect(useCartStore.getState().items[0].quantity).toBe(1);

    clickElement(container.querySelector('button[aria-label="Quitar Pollo Completo del pedido"]'));
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(container.querySelector('button[aria-label="Agregar Pollo Completo al pedido"]')).not.toBeNull();
  });

  it("permite abrir el modal de detalle al tocar el cuerpo de una tarjeta sin modificadores", () => {
    act(() => {
      root.render(<ProductCard product={plainProduct} />);
    });

    const title = container.querySelector("h3");
    clickElement(title);

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Agregar al Pedido");
  });

  it("abre el modal al pulsar Pedir con modificadores, valida obligatorios, aplica radio/max y actualiza badge", () => {
    act(() => {
      root.render(<ProductCard product={customizableProduct} />);
    });

    clickElement(container.querySelector('button[aria-label="Personalizar y pedir Parrillada Imperial"]'));

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(useCartStore.getState().items).toHaveLength(0);

    const findSubmitButton = () =>
      Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Agregar al Pedido")
      ) ?? null;

    // Intentar agregar sin elegir el grupo obligatorio debe bloquear y mostrar aviso
    clickElement(findSubmitButton());
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(document.body.textContent).toContain("Selecciona al menos 1");

    // Opción agotada debe estar deshabilitada
    const radios = Array.from(document.querySelectorAll('button[role="radio"]')) as HTMLButtonElement[];
    const radioMedio = radios.find((b) => b.textContent?.includes("Término Medio"))!;
    const radioTresCuartos = radios.find((b) => b.textContent?.includes("Tres Cuartos"))!;
    const radioBienCocido = radios.find((b) => b.textContent?.includes("Bien Cocido"))!;

    expect(radioBienCocido.disabled).toBe(true);
    expect(radioBienCocido.textContent).toContain("Agotado");

    // Selección única (radio): al elegir Tres Cuartos desmarca Término Medio
    clickElement(radioMedio);
    expect(radioMedio.getAttribute("aria-checked")).toBe("true");
    clickElement(radioTresCuartos);
    expect(radioMedio.getAttribute("aria-checked")).toBe("false");
    expect(radioTresCuartos.getAttribute("aria-checked")).toBe("true");

    // Selección múltiple con máximo 2: la tercera opción se deshabilita
    const checkboxes = Array.from(document.querySelectorAll('button[role="checkbox"]')) as HTMLButtonElement[];
    const opt1 = checkboxes.find((b) => b.textContent?.includes("Chorizo Parrillero"))!;
    const opt2 = checkboxes.find((b) => b.textContent?.includes("Papas Rústicas"))!;
    const opt3 = checkboxes.find((b) => b.textContent?.includes("Ensalada César"))!;
    clickElement(opt1);
    clickElement(opt2);
    expect(opt3.disabled).toBe(true);

    // Agregar al pedido ahora sí funciona y actualiza la tarjeta con badge y botón "Otro"
    clickElement(findSubmitButton());
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    const cartItems = useCartStore.getState().items;
    expect(cartItems).toHaveLength(1);
    expect(cartItems[0].selectedModifiers.map((m) => m.name)).toEqual([
      "Tres Cuartos",
      "Chorizo Parrillero",
      "Papas Rústicas",
    ]);
    expect(container.querySelector('[aria-label="1 en tu pedido"]')).not.toBeNull();
    expect(container.textContent).toContain("Otro");
  });
});
