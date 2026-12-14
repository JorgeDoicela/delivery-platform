// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  downloadFile,
  resolveDownloadFileName,
  sanitizeFileBaseName,
  inferExtensionFromMimeType,
} from "./download-file";

describe("download-file utilities", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sanitiza nombres con acentos, espacios y caracteres especiales", () => {
    expect(sanitizeFileBaseName("QR Deuna! Matriz #1")).toBe("qr-deuna-matriz-1");
    expect(sanitizeFileBaseName("   ")).toBe("archivo");
  });

  it("infiere la extensión correcta desde el MIME type o URL", () => {
    expect(inferExtensionFromMimeType("image/jpeg; charset=utf-8")).toBe("jpg");
    expect(inferExtensionFromMimeType("image/webp")).toBe("webp");
    expect(
      resolveDownloadFileName("qr-pago", "https://cdn.test/img.png", "image/webp")
    ).toBe("qr-pago.webp");
    expect(
      resolveDownloadFileName("mi-qr.jpg", "https://cdn.test/img.png", "image/png")
    ).toBe("mi-qr.jpg");
  });

  it("descarga URLs data: directamente sin invocar fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const result = await downloadFile({
      url: "data:image/png;base64,iVBORw0KGgo=",
      fileName: "qr-local",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      method: "direct",
      fileName: "qr-local.png",
    });
  });

  it("descarga vía fetch con cache no-store y revocación diferida del objectUrl", async () => {
    const blob = new Blob(["qr-bytes"], { type: "image/webp" });
    const mockResponse = {
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "image/webp" }),
      blob: vi.fn().mockResolvedValue(blob),
    } as unknown as Response;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:http://localhost:3005/1234");
    const revokeUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const result = await downloadFile({
      url: "https://api.example.com/uploads/qr.webp",
      fileName: "qr-deuna",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.example.com/uploads/qr.webp",
      expect.objectContaining({
        mode: "cors",
        cache: "no-store",
      })
    );
    expect(createUrlSpy).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      method: "blob",
      fileName: "qr-deuna.webp",
    });

    // No debe revocarse síncronamente para no romper Safari/iOS
    expect(revokeUrlSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(revokeUrlSpy).toHaveBeenCalledWith("blob:http://localhost:3005/1234");
  });

  it("usa fallback controlado cuando fetch falla por CORS o red", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const result = await downloadFile({
      url: "https://external.example.com/qr.png",
      fileName: "qr-externo",
    });

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      method: "fallback",
      fileName: "qr-externo.png",
    });
  });

  it("retorna error controlado si la URL está vacía", async () => {
    const result = await downloadFile({ url: "   ", fileName: "vacio" });
    expect(result.ok).toBe(false);
    expect(result.error).toBeDefined();
  });
});
