import { describe, it, expect } from "vitest";
import {
  buildWhatsAppUrl,
  formatWhatsAppBrandName,
} from "./FloatingWhatsAppButton";

describe("FloatingWhatsAppButton helpers", () => {
  it("antepone el tagline corto al nombre del restaurante sin duplicar", () => {
    expect(formatWhatsAppBrandName("La Granjita", "Asadero")).toBe(
      "Asadero La Granjita"
    );
    expect(formatWhatsAppBrandName("Asadero La Granjita", "Asadero")).toBe(
      "Asadero La Granjita"
    );
    expect(
      formatWhatsAppBrandName("Brasas del Valle", "Parrilla & Cortes Madurados")
    ).toBe("Brasas del Valle");
  });

  it("construye la URL de WhatsApp con el nombre completo y mensaje contextual de web", () => {
    const url = buildWhatsAppUrl("0999773825", "La Granjita", "Asadero");
    expect(url).not.toBeNull();
    expect(url).toContain("https://wa.me/593999773825?text=");

    const decodedText = decodeURIComponent(url!.split("?text=")[1]);
    expect(decodedText).toBe(
      "¡Hola Asadero La Granjita! Vengo desde su página web y tengo una consulta sobre un pedido."
    );
  });

  it("retorna null si no hay teléfono válido", () => {
    expect(buildWhatsAppUrl(null, "La Granjita", "Asadero")).toBeNull();
    expect(buildWhatsAppUrl("", "La Granjita", "Asadero")).toBeNull();
  });
});
