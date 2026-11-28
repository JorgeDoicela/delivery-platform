"use client";

import { useEffect, useState, useCallback } from "react";
import { Fingerprint, X, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuthStore } from "../store/useAuthStore";
import { usePasskeyAuth } from "../lib/usePasskeyAuth";
import { webauthnApi } from "../api/webauthnApi";
import { useCurrentTenantQuery } from "@/features/tenant";
import {
  clearPendingNativeBiometricCredentials,
  getNativeBiometricStatus,
  getPendingNativeBiometricCredentials,
  isNativeAndroidBiometricPlatform,
  saveNativeBiometricCredentials,
} from "../lib/nativeBiometric";

const OPT_OUT_STORAGE_PREFIX = "mesafy_biometric_prompt_optout_";

type ModalStep = "prompt" | "success";

function getOptOutStorageKey(userId: string): string {
  return `${OPT_OUT_STORAGE_PREFIX}${userId}`;
}

function buildDeviceFriendlyName(): string {
  if (typeof navigator === "undefined") {
    return "Mi dispositivo";
  }

  const ua = navigator.userAgent;
  let deviceLabel = "Este equipo";

  if (/iPhone/i.test(ua)) {
    deviceLabel = "iPhone";
  } else if (/iPad/i.test(ua)) {
    deviceLabel = "iPad";
  } else if (/Android/i.test(ua)) {
    deviceLabel = "Android";
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    deviceLabel = "Mac";
  } else if (/Windows/i.test(ua)) {
    deviceLabel = "Windows";
  } else if (/Linux/i.test(ua)) {
    deviceLabel = "Linux";
  }

  const dateLabel = new Date().toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
  });

  return `${deviceLabel} (${dateLabel})`;
}

async function hasPlatformBiometricAuthenticator(): Promise<boolean> {
  if (
    typeof PublicKeyCredential === "undefined" ||
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== "function"
  ) {
    return true;
  }

  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return true;
  }
}

export function BiometricEnrollmentModal() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const pendingBiometricPrompt = useAuthStore((s) => s.pendingBiometricPrompt);
  const dismissBiometricPrompt = useAuthStore((s) => s.dismissBiometricPrompt);

  const { data: tenant } = useCurrentTenantQuery();
  const { isSupported, isLoading, error, clearError, registerPasskey } = usePasskeyAuth();

  const userId = user?.id;
  const tenantSlug = tenant?.slug;
  const tenantName = tenant?.name;

  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<ModalStep>("prompt");
  const [nativeLoading, setNativeLoading] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);

  const isNativeAndroid = isNativeAndroidBiometricPlatform();
  const effectiveLoading = isLoading || nativeLoading;
  const effectiveError = nativeError || error;

  const handleClose = useCallback(() => {
    if (effectiveLoading) return;
    setIsOpen(false);
    setStep("prompt");
    setNativeError(null);
    clearPendingNativeBiometricCredentials();
    clearError();
    dismissBiometricPrompt();
  }, [effectiveLoading, clearError, dismissBiometricPrompt]);

  const handleOptOut = useCallback(() => {
    if (effectiveLoading) return;
    if (userId && typeof window !== "undefined") {
      try {
        localStorage.setItem(getOptOutStorageKey(userId), "1");
      } catch {
        // Ignorar si el almacenamiento local está bloqueado
      }
    }
    handleClose();
  }, [effectiveLoading, userId, handleClose]);

  const handleActivate = useCallback(async () => {
    clearError();
    setNativeError(null);

    if (isNativeAndroid) {
      const pending = getPendingNativeBiometricCredentials();
      if (!pending) {
        setNativeError("Vuelve a iniciar sesión con tu contraseña para activar la huella.");
        return;
      }
      setNativeLoading(true);
      try {
        const saved = await saveNativeBiometricCredentials({
          email: pending.email,
          password: pending.password,
          tenantSlug: pending.tenantSlug || tenantSlug,
          title: "Activar acceso biométrico",
          subtitle: tenantName
            ? `Guarda tu acceso en ${tenantName} con huella o rostro.`
            : "Confirma tu huella o rostro para ingresar más rápido.",
        });
        if (saved) {
          setStep("success");
        }
      } catch (err: unknown) {
        setNativeError(
          err instanceof Error && err.message
            ? err.message
            : "Se canceló la verificación biométrica."
        );
      } finally {
        setNativeLoading(false);
      }
      return;
    }

    const friendlyName = buildDeviceFriendlyName();
    const credential = await registerPasskey(friendlyName, tenantSlug);
    if (credential) {
      setStep("success");
    }
  }, [clearError, isNativeAndroid, registerPasskey, tenantName, tenantSlug]);

  useEffect(() => {
    if (!isAuthenticated || !userId || !pendingBiometricPrompt || isOpen) {
      return;
    }

    let cancelled = false;

    async function evaluatePromptEligibility(currentUserId: string) {
      if (typeof window !== "undefined") {
        try {
          if (localStorage.getItem(getOptOutStorageKey(currentUserId)) === "1") {
            dismissBiometricPrompt();
            return;
          }
        } catch {
          // Continuar si localStorage no está disponible
        }
      }

      if (isNativeAndroid) {
        const pending = getPendingNativeBiometricCredentials();
        console.info("[MesafyBiometric] Modal check: pending=", Boolean(pending));
        if (!pending) {
          dismissBiometricPrompt();
          return;
        }
        const status = await getNativeBiometricStatus();
        console.info("[MesafyBiometric] Modal check: nativeStatus=", status, "cancelled=", cancelled);
        if (cancelled) return;
        if (!status.available || status.hasCredentials) {
          clearPendingNativeBiometricCredentials();
          dismissBiometricPrompt();
          return;
        }
        console.info("[MesafyBiometric] Opening enrollment modal");
        setStep("prompt");
        setIsOpen(true);
        return;
      }

      if (!isSupported) {
        dismissBiometricPrompt();
        return;
      }

      const hasPlatformAuth = await hasPlatformBiometricAuthenticator();
      if (cancelled) return;

      if (!hasPlatformAuth) {
        dismissBiometricPrompt();
        return;
      }

      try {
        const credentials = await webauthnApi.getCredentials();
        if (cancelled) return;

        if (credentials.length > 0) {
          dismissBiometricPrompt();
          return;
        }

        setStep("prompt");
        setIsOpen(true);
      } catch {
        if (!cancelled) {
          dismissBiometricPrompt();
        }
      }
    }

    void evaluatePromptEligibility(userId);

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userId, pendingBiometricPrompt, isOpen, isSupported, isNativeAndroid, dismissBiometricPrompt]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !effectiveLoading) {
        handleClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, effectiveLoading, handleClose]);

  useEffect(() => {
    if (!isOpen || step !== "success") return;

    const timer = window.setTimeout(() => {
      handleClose();
    }, 1800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, step, handleClose]);

  if (!isOpen || !isAuthenticated || !user) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !effectiveLoading) {
          handleClose();
        }
      }}
    >
      <div className="relative w-full max-w-lg max-h-[92vh] flex flex-col bg-surface-card border border-surface-border rounded-3xl shadow-2xl overflow-hidden text-text-strong">
        {/* Cabecera fija */}
        <div className="shrink-0 flex items-center justify-end px-6 sm:px-8 pt-6 pb-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={effectiveLoading}
            aria-label="Cerrar ventana"
            className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-text-muted hover:text-text-strong hover:bg-surface-card-hover transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary focus:outline-none disabled:opacity-40 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo con scroll interno si la pantalla es pequeña */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 sm:px-8 pt-2 pb-6 sm:pb-8">
          {step === "success" ? (
            <div className="flex flex-col items-center text-center py-6 space-y-4">
              <div className="w-20 h-20 rounded-full bg-surface-canvas border border-surface-border flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-status-success" />
              </div>

              <div className="space-y-2 max-w-sm">
                <h2
                  id="biometric-modal-title"
                  className="text-3xl sm:text-4xl font-black font-display uppercase tracking-tight text-text-strong leading-none"
                >
                  Biometría activada
                </h2>
                <p className="text-sm text-text-muted leading-relaxed">
                  Listo. La próxima vez podrás entrar al instante con tu huella o rostro.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Bloque principal con icono limpio */}
              <div className="flex flex-col items-center text-center space-y-4 pt-1">
                <div className="w-20 h-20 rounded-full bg-surface-canvas border border-surface-border flex items-center justify-center">
                  <Fingerprint className="w-10 h-10 text-brand-primary" />
                </div>

                <div className="space-y-2.5">
                  <h2
                    id="biometric-modal-title"
                    className="text-3xl sm:text-4xl font-black font-display uppercase tracking-tight text-text-strong leading-none"
                  >
                    ¿Activar ingreso biométrico?
                  </h2>
                  <p className="text-sm text-text-muted leading-relaxed max-w-sm mx-auto">
                    Usa tu huella, rostro o PIN para entrar más rápido. Si prefieres, puedes activarlo después en{" "}
                    <span className="font-semibold text-text-strong">Mi Perfil</span>.
                  </p>
                </div>
              </div>

              {/* Alerta contextual de error */}
              {effectiveError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="bg-surface-canvas border border-surface-border text-text-strong text-xs sm:text-sm p-3.5 rounded-2xl flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-brand-primary mt-0.5" />
                  <span className="leading-relaxed font-medium">{effectiveError}</span>
                </div>
              )}

              {/* Acciones */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleActivate}
                  disabled={effectiveLoading}
                  className="w-full min-h-[50px] px-6 py-3 bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-display font-black text-sm uppercase tracking-wider rounded-full shadow-md transition-all flex items-center justify-center gap-2.5 focus-visible:ring-2 focus-visible:ring-brand-primary focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {effectiveLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
                      <span>Confirma en tu dispositivo...</span>
                    </>
                  ) : (
                    <span>Activar biometría</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleClose}
                  disabled={effectiveLoading}
                  className="w-full min-h-[46px] px-6 py-2.5 bg-surface-canvas hover:bg-surface-card-hover active:scale-95 border border-surface-border text-text-strong font-medium text-sm rounded-full transition-all focus-visible:ring-2 focus-visible:ring-brand-primary focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Hacerlo después
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={handleOptOut}
                    disabled={effectiveLoading}
                    className="text-xs font-medium text-text-muted hover:text-text-strong underline underline-offset-4 transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary focus:outline-none disabled:opacity-50 cursor-pointer py-1 px-2"
                  >
                    No volver a preguntar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
