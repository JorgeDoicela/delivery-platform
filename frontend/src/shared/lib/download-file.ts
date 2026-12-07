const MIME_TO_EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "text/csv": "csv",
  "text/plain": "txt",
  "application/json": "json",
};

export interface DownloadFileOptions {
  url: string;
  fileName?: string;
  fallbackExtension?: string;
}

export interface DownloadFileResult {
  ok: boolean;
  method: "direct" | "blob" | "fallback";
  fileName: string;
  error?: string;
}

/**
 * Sanitiza un nombre base para archivo evitando caracteres inválidos en sistemas de archivos.
 */
export function sanitizeFileBaseName(rawName: string, fallback = "archivo"): string {
  const normalized = rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || fallback;
}

/**
 * Extrae una extensión conocida desde una URL o nombre de archivo.
 */
export function extractExtensionFromPath(pathOrUrl: string): string | null {
  if (!pathOrUrl || pathOrUrl.startsWith("data:") || pathOrUrl.startsWith("blob:")) {
    return null;
  }

  const cleanPath = pathOrUrl.split(/[?#]/)[0] ?? "";
  const lastSegment = cleanPath.split("/").pop() ?? "";
  const match = /\.([a-zA-Z0-9]{2,5})$/.exec(lastSegment);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Resuelve la extensión desde un MIME type.
 */
export function inferExtensionFromMimeType(mimeType?: string | null): string | null {
  if (!mimeType) return null;
  const cleanMime = mimeType.split(";")[0].trim().toLowerCase();
  return MIME_TO_EXTENSION[cleanMime] ?? null;
}

/**
 * Construye el nombre final del archivo preservando o infiriendo su extensión.
 */
export function resolveDownloadFileName(
  requestedName: string | undefined,
  url: string,
  mimeType?: string | null,
  fallbackExtension = "png"
): string {
  const trimmed = (requestedName ?? "").trim();
  const explicitExt = extractExtensionFromPath(trimmed);
  const baseWithoutExt = explicitExt
    ? trimmed.slice(0, -(explicitExt.length + 1))
    : trimmed;

  const safeBase = sanitizeFileBaseName(baseWithoutExt, "archivo");
  const resolvedExt =
    explicitExt ||
    inferExtensionFromMimeType(mimeType) ||
    extractExtensionFromPath(url) ||
    fallbackExtension;

  return resolvedExt ? `${safeBase}.${resolvedExt}` : safeBase;
}

function triggerAnchorDownload(href: string, fileName: string, openInNewTab = false): void {
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  if (openInNewTab) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Descarga un archivo desde URL http(s), data: o blob: manejando caché CORS,
 * inferencia de extensión y revocación diferida para compatibilidad móvil/Safari.
 */
export async function downloadFile({
  url,
  fileName,
  fallbackExtension = "png",
}: DownloadFileOptions): Promise<DownloadFileResult> {
  const trimmedUrl = url.trim();
  if (!trimmedUrl) {
    const emptyName = resolveDownloadFileName(fileName, "", null, fallbackExtension);
    return {
      ok: false,
      method: "fallback",
      fileName: emptyName,
      error: "URL de descarga vacía.",
    };
  }

  // data: y blob: no requieren fetch (evita bloqueos de CSP connect-src)
  if (trimmedUrl.startsWith("data:") || trimmedUrl.startsWith("blob:")) {
    const mimeMatch = trimmedUrl.startsWith("data:")
      ? /^data:([^;,]+)/i.exec(trimmedUrl)?.[1]
      : null;
    const resolvedName = resolveDownloadFileName(
      fileName,
      trimmedUrl,
      mimeMatch,
      fallbackExtension
    );
    triggerAnchorDownload(trimmedUrl, resolvedName);
    return { ok: true, method: "direct", fileName: resolvedName };
  }

  try {
    const isSameOrigin =
      typeof window !== "undefined" &&
      trimmedUrl.startsWith(window.location.origin);

    // cache: "no-store" evita colisión con respuestas cacheadas por <img> sin cabeceras CORS
    const response = await fetch(trimmedUrl, {
      mode: isSameOrigin ? "same-origin" : "cors",
      credentials: isSameOrigin ? "same-origin" : "omit",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }

    const blob = await response.blob();
    const resolvedName = resolveDownloadFileName(
      fileName,
      trimmedUrl,
      blob.type,
      fallbackExtension
    );
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objectUrl, resolvedName);

    // Revocación diferida: evita que Safari/iOS y WebViews cancelen la descarga antes de leer el blob
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1500);

    return { ok: true, method: "blob", fileName: resolvedName };
  } catch {
    const resolvedName = resolveDownloadFileName(
      fileName,
      trimmedUrl,
      null,
      fallbackExtension
    );

    // Fallback cuando el servidor externo bloquea CORS en fetch()
    try {
      triggerAnchorDownload(trimmedUrl, resolvedName, true);
      return { ok: true, method: "fallback", fileName: resolvedName };
    } catch (err) {
      return {
        ok: false,
        method: "fallback",
        fileName: resolvedName,
        error: err instanceof Error ? err.message : "No se pudo descargar el archivo.",
      };
    }
  }
}
