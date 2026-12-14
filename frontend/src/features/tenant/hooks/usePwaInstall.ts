"use client";

import { useCallback, useSyncExternalStore } from "react";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface UsePwaInstallReturn {
  isSupported: boolean;
  isInstalled: boolean;
  isIos: boolean;
  isAndroid: boolean;
  hasPrompt: boolean;
  triggerInstall: () => Promise<boolean>;
}

interface PwaWindowBridge extends Window {
  __deferredPwaPrompt?: BeforeInstallPromptEvent | null;
  __pwaInstalled?: boolean;
}

let hasAppInstalledEvent = false;
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalListenersAttached = false;
const listeners = new Set<() => void>();

function getPwaWindow(): PwaWindowBridge | null {
  return typeof window !== "undefined" ? (window as PwaWindowBridge) : null;
}

function syncFromEarlyHeadCapture() {
  const win = getPwaWindow();
  if (!win) return;
  if (win.__pwaInstalled) {
    hasAppInstalledEvent = true;
    globalDeferredPrompt = null;
  } else if (win.__deferredPwaPrompt && !globalDeferredPrompt) {
    globalDeferredPrompt = win.__deferredPwaPrompt;
  }
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function handleGlobalBeforeInstallPrompt(e: Event) {
  e.preventDefault();
  globalDeferredPrompt = e as BeforeInstallPromptEvent;
  const win = getPwaWindow();
  if (win) {
    win.__deferredPwaPrompt = globalDeferredPrompt;
  }
  notifyListeners();
}

function handleEarlyPromptReady() {
  syncFromEarlyHeadCapture();
  notifyListeners();
}

function handleGlobalAppInstalled() {
  hasAppInstalledEvent = true;
  globalDeferredPrompt = null;
  const win = getPwaWindow();
  if (win) {
    win.__pwaInstalled = true;
    win.__deferredPwaPrompt = null;
  }
  try {
    localStorage.setItem("mesafy_pwa_installed", "1");
  } catch {
    // Ignorar restricciones en navegacion privada
  }
  notifyListeners();
}

function ensureGlobalPwaListeners() {
  if (typeof window === "undefined") return;
  syncFromEarlyHeadCapture();
  if (globalListenersAttached) return;
  globalListenersAttached = true;
  window.addEventListener("beforeinstallprompt", handleGlobalBeforeInstallPrompt);
  window.addEventListener("appinstalled", handleGlobalAppInstalled);
  window.addEventListener("mesafy:pwa-prompt-ready", handleEarlyPromptReady);
  window.addEventListener("mesafy:pwa-installed", handleGlobalAppInstalled);
}

if (typeof window !== "undefined") {
  ensureGlobalPwaListeners();
}

export function resetPwaInstallState() {
  hasAppInstalledEvent = false;
  globalDeferredPrompt = null;
  const win = getPwaWindow();
  if (win) {
    win.__deferredPwaPrompt = null;
    win.__pwaInstalled = false;
  }
  notifyListeners();
}

function subscribeToPwaState(callback: () => void): () => void {
  ensureGlobalPwaListeners();
  listeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(callback);
    };
  }

  const mm = typeof window.matchMedia === "function" ? window.matchMedia : null;
  const standaloneQuery = mm ? mm("(display-mode: standalone)") : null;
  const fullscreenQuery = mm ? mm("(display-mode: fullscreen)") : null;
  const minimalUiQuery = mm ? mm("(display-mode: minimal-ui)") : null;

  standaloneQuery?.addEventListener?.("change", callback);
  fullscreenQuery?.addEventListener?.("change", callback);
  minimalUiQuery?.addEventListener?.("change", callback);

  return () => {
    listeners.delete(callback);
    standaloneQuery?.removeEventListener?.("change", callback);
    fullscreenQuery?.removeEventListener?.("change", callback);
    minimalUiQuery?.removeEventListener?.("change", callback);
  };
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (hasAppInstalledEvent) return true;

  // 1. Detección nativa por media query W3C (Chrome, Edge, Samsung Internet, Android, Windows)
  const isDisplayModeStandalone =
    typeof window.matchMedia === "function" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches);

  // 2. Detección nativa de iOS / iPadOS Safari (cuando se abre desde el icono en pantalla de inicio)
  const isIosStandalone =
    (window.navigator as unknown as { standalone?: boolean })?.standalone === true;

  // 3. Detección de Android Trusted Web Activity (TWA o WebAPK empaquetada)
  const isAndroidApp =
    typeof document !== "undefined" && document.referrer.startsWith("android-app://");

  // 4. Parámetro de origen o sesión PWA previa
  const isUrlPwa =
    typeof window.location?.search === "string" &&
    (window.location.search.includes("mode=pwa") || window.location.search.includes("source=pwa"));

  return Boolean(isDisplayModeStandalone || isIosStandalone || isAndroidApp || isUrlPwa);
}

function getPromptSnapshot(): boolean {
  return globalDeferredPrompt !== null;
}

function getServerSnapshot(): boolean {
  return false;
}

function detectIsIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent?.toLowerCase() || "";
  const isTouchMac =
    /macintosh/.test(ua) && (window.navigator.maxTouchPoints ?? 0) > 1;
  return /iphone|ipad|ipod/.test(ua) || isTouchMac;
}

function detectIsAndroid(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent?.toLowerCase() || "";
  return /android/.test(ua);
}

export function usePwaInstall(): UsePwaInstallReturn {
  const isInstalled = useSyncExternalStore(
    subscribeToPwaState,
    getStandaloneSnapshot,
    getServerSnapshot
  );

  const hasPrompt = useSyncExternalStore(
    subscribeToPwaState,
    getPromptSnapshot,
    getServerSnapshot
  );

  const isSupported = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const isIos = useSyncExternalStore(
    () => () => {},
    detectIsIos,
    getServerSnapshot
  );

  const isAndroid = useSyncExternalStore(
    () => () => {},
    detectIsAndroid,
    getServerSnapshot
  );

  const triggerInstall = useCallback(async (): Promise<boolean> => {
    syncFromEarlyHeadCapture();
    const promptEvent = globalDeferredPrompt;
    if (!promptEvent) {
      return false;
    }

    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      globalDeferredPrompt = null;
      const win = getPwaWindow();
      if (win) {
        win.__deferredPwaPrompt = null;
      }
      if (choice.outcome === "accepted") {
        hasAppInstalledEvent = true;
        if (win) {
          win.__pwaInstalled = true;
        }
        try {
          localStorage.setItem("mesafy_pwa_installed", "1");
        } catch {
          // Ignorar restricciones en navegacion privada
        }
        notifyListeners();
        return true;
      }
      notifyListeners();
      return false;
    } catch {
      globalDeferredPrompt = null;
      const win = getPwaWindow();
      if (win) {
        win.__deferredPwaPrompt = null;
      }
      notifyListeners();
      return false;
    }
  }, []);

  return {
    isSupported,
    isInstalled,
    isIos,
    isAndroid,
    hasPrompt,
    triggerInstall,
  };
}
