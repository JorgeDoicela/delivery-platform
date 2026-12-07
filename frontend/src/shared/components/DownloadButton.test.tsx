// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderToString } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { DownloadButton } from "./DownloadButton";
import * as downloadLib from "@/shared/lib/download-file";

describe("DownloadButton Component", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    container.remove();
  });

  it("renderiza correctamente variantes primary y secondary", () => {
    const secondaryHtml = renderToString(
      <DownloadButton url="https://example.com/qr.png" fileName="qr" label="Descargar" />
    );
    expect(secondaryHtml).toContain("Descargar");
    expect(secondaryHtml).toContain("bg-surface-card");

    const primaryHtml = renderToString(
      <DownloadButton
        url="https://example.com/qr.png"
        fileName="qr"
        label="Descargar QR"
        variant="primary"
        size="md"
        fullWidth
      />
    );
    expect(primaryHtml).toContain("Descargar QR");
    expect(primaryHtml).toContain("bg-brand-primary");
    expect(primaryHtml).toContain("w-full");
  });

  it("deshabilita el botón cuando la url está vacía", () => {
    const html = renderToString(
      <DownloadButton url="" fileName="qr" label="Descargar" />
    );
    expect(html).toContain("disabled");
  });

  it("ejecuta downloadFile al hacer clic y muestra estado de éxito", async () => {
    const downloadSpy = vi
      .spyOn(downloadLib, "downloadFile")
      .mockResolvedValue({
        ok: true,
        method: "blob",
        fileName: "qr-deuna.png",
      });
    const onSuccess = vi.fn();

    const root = createRoot(container);
    await act(async () => {
      root.render(
        <DownloadButton
          url="https://example.com/qr.png"
          fileName="qr-deuna"
          onSuccess={onSuccess}
        />
      );
    });

    const button = container.querySelector("button");
    expect(button).not.toBeNull();

    await act(async () => {
      button?.click();
    });

    expect(downloadSpy).toHaveBeenCalledWith({
      url: "https://example.com/qr.png",
      fileName: "qr-deuna",
      fallbackExtension: "png",
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(button?.textContent).toContain("Descargado");

    await act(async () => {
      root.unmount();
    });
  });
});
