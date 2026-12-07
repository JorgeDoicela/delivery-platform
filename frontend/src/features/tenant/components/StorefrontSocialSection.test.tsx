import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { StorefrontSocialSection } from "./StorefrontSocialSection";
import { getFallbackTenantConfig } from "../store/useTenantStore";

describe("StorefrontSocialSection", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renderiza las redes sociales de La Granjita con TikTok, Facebook e Instagram", async () => {
    const tenant = getFallbackTenantConfig("la-granjita");

    await act(async () => {
      root.render(<StorefrontSocialSection tenant={tenant} />);
    });

    const links = Array.from(container.querySelectorAll("a"));
    expect(links).toHaveLength(3);
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "https://www.tiktok.com/@asaderolagranjitaecuador?_r=1&_t=ZS-9C1ZIx3Pw8r",
      "https://www.facebook.com/share/1ETj8zvrih/",
      "https://www.instagram.com/asaderolagranjita?gwpx=cDcxd2xiazUwcmoz",
    ]);
  });

  it("prioriza el override de redes sociales de la sucursal activa sobre el tenant", async () => {
    const tenant = getFallbackTenantConfig("la-granjita");
    const branch = {
      ...tenant.branches[0],
      name: "Sur",
      socialLinks: [
        {
          platform: "instagram",
          url: "https://www.instagram.com/sucursalsur",
          label: "Instagram Sur",
          handle: "@sucursalsur",
          isActive: true,
        },
      ],
    };

    await act(async () => {
      root.render(<StorefrontSocialSection tenant={tenant} activeBranch={branch} />);
    });

    const links = Array.from(container.querySelectorAll("a"));
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://www.instagram.com/sucursalsur");
    expect(container.textContent).toContain("Sucursal Sur");
  });

  it("no renderiza la sección si no hay redes sociales activas", async () => {
    const tenant = { ...getFallbackTenantConfig("la-granjita"), socialLinks: [] };

    await act(async () => {
      root.render(<StorefrontSocialSection tenant={tenant} />);
    });

    expect(container.querySelector("section")).toBeNull();
  });
});
