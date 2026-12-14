"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownToLine,
  Share,
  PlusSquare,
  X,
  Smartphone,
  CheckCircle2,
  MoreVertical,
  MonitorDown,
} from "lucide-react";
import { usePwaInstall } from "../hooks/usePwaInstall";
import { useCurrentTenantQuery } from "../hooks/useTenantQueries";
import { useCartStore } from "@/features/cart";
import { useIsMounted } from "@/shared/hooks/useIsMounted";

export function FloatingPwaInstallButton() {
  const isMounted = useIsMounted();
  const { isInstalled, isIos, isAndroid, hasPrompt, triggerInstall } = usePwaInstall();
  const { data: tenant } = useCurrentTenantQuery();
  const rawSelectedBranchId = useCartStore((s) => s.branchId);
  const selectedBranchId = isMounted ? rawSelectedBranchId : null;
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [isSuccessFeedback, setIsSuccessFeedback] = useState(false);

  useEffect(() => {
    if (!showInstructionsModal || isInstalled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowInstructionsModal(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showInstructionsModal, isInstalled]);

  // Si la aplicación ya está instalada en el dispositivo (modo standalone), no mostrar
  if (isInstalled) {
    return null;
  }

  const brandName = tenant?.name || "el restaurante";
  const matchedBranch =
    selectedBranchId && tenant?.branches
      ? tenant.branches.find((b) => b.id === selectedBranchId)
      : null;

  const appDisplayName = matchedBranch
    ? `${brandName} (${matchedBranch.name})`
    : brandName;

  const handleInstallClick = async () => {
    if (hasPrompt) {
      const accepted = await triggerInstall();
      if (accepted) {
        setIsSuccessFeedback(true);
        setTimeout(() => setIsSuccessFeedback(false), 3000);
      }
      return;
    }

    setShowInstructionsModal(true);
  };

  const instructionsModal =
    isMounted && showInstructionsModal
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Instrucciones para instalar la app de ${appDisplayName}`}
            onClick={() => setShowInstructionsModal(false)}
            className="fixed inset-0 z-[70] pointer-events-auto flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-fadeIn"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="bg-surface-card rounded-3xl border border-surface-border text-text-strong shadow-2xl max-w-sm w-full max-h-[90vh] flex flex-col overflow-hidden animate-slideUp"
            >
              <div className="shrink-0 flex items-center justify-between px-5 pt-5 pb-3 border-b border-surface-border/60">
                <div className="flex items-center gap-2.5 min-w-0">
                  {tenant?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={tenant.logoUrl}
                      alt={brandName}
                      className="w-7 h-7 rounded-full object-contain shrink-0 border border-surface-border bg-surface-canvas p-0.5"
                    />
                  ) : (
                    <Smartphone className="w-5 h-5 text-brand-primary shrink-0" />
                  )}
                  <h3 className="font-display font-black text-base uppercase tracking-tight text-text-strong truncate">
                    Instalar Aplicación
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInstructionsModal(false)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-text-muted hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer shrink-0"
                  aria-label="Cerrar instrucciones"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
                <p className="text-xs text-text-muted leading-relaxed">
                  Instala la aplicación directa de{" "}
                  <strong className="text-text-strong">{appDisplayName}</strong> en tu
                  dispositivo para pedir más rápido y sin intermediarios:
                </p>

                {isIos ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <Share className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          1. Toca &quot;Compartir&quot;
                        </p>
                        <p className="text-[11px] text-text-muted">
                          En la barra inferior de Safari (o superior en iPad).
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <PlusSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          2. Selecciona &quot;Agregar a inicio&quot;
                        </p>
                        <p className="text-[11px] text-text-muted">
                          Desliza hacia abajo y presiona &quot;Agregar a pantalla de inicio&quot;.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : isAndroid ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <MoreVertical className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          1. Abre el menú del navegador
                        </p>
                        <p className="text-[11px] text-text-muted">
                          Toca el icono de tres puntos en la esquina superior o inferior.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <PlusSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          2. Selecciona &quot;Instalar aplicación&quot;
                        </p>
                        <p className="text-[11px] text-text-muted">
                          También puede aparecer como &quot;Agregar a pantalla de inicio&quot;.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <MonitorDown className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          1. Busca el icono de instalación
                        </p>
                        <p className="text-[11px] text-text-muted">
                          En la barra de direcciones de Chrome o Edge, o abre el menú del navegador.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-canvas border border-surface-border">
                      <div className="p-1.5 rounded-xl bg-surface-card text-brand-primary shrink-0">
                        <PlusSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-text-strong">
                          2. Haz clic en &quot;Instalar&quot;
                        </p>
                        <p className="text-[11px] text-text-muted">
                          En Safari para Mac, ve a Archivo y selecciona &quot;Agregar al Dock&quot;.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="shrink-0 px-5 pb-5 pt-2 flex flex-col gap-2">
                {hasPrompt && (
                  <button
                    type="button"
                    onClick={async () => {
                      setShowInstructionsModal(false);
                      const accepted = await triggerInstall();
                      if (accepted) {
                        setIsSuccessFeedback(true);
                        setTimeout(() => setIsSuccessFeedback(false), 3000);
                      }
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white font-bold text-xs uppercase tracking-wider font-display transition-colors cursor-pointer"
                  >
                    Instalar ahora
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowInstructionsModal(false)}
                  className={`w-full min-h-[44px] py-2.5 px-4 rounded-full font-bold text-xs uppercase tracking-wider font-display transition-colors cursor-pointer ${
                    hasPrompt
                      ? "bg-surface-canvas hover:bg-surface-card-hover text-text-strong border border-surface-border"
                      : "bg-brand-primary hover:bg-brand-primary-hover text-white"
                  }`}
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="relative group pointer-events-auto">
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label={`Instalar aplicación de ${appDisplayName}`}
          title={`Instalar aplicación de ${appDisplayName}`}
          className="group flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 bg-surface-card/95 hover:bg-surface-card-hover text-text-strong hover:text-brand-primary rounded-full shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all duration-300 focus:outline-hidden focus:ring-2 focus:ring-brand-primary/40 cursor-pointer shrink-0 border border-surface-border/90 hover:border-brand-primary/40 backdrop-blur-md"
        >
          {isSuccessFeedback ? (
            <CheckCircle2 className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-emerald-500 animate-scaleIn" />
          ) : (
            <ArrowDownToLine className="w-4 h-4 sm:w-4.5 sm:h-4.5 transition-transform duration-200 group-hover:translate-y-0.5" />
          )}
        </button>

        {/* Tooltip flotante en hover para escritorio */}
        <div
          role="tooltip"
          className="absolute right-full mr-2.5 top-1/2 -translate-y-1/2 hidden md:group-hover:flex items-center whitespace-nowrap px-2.5 py-1 rounded-lg bg-surface-card/95 backdrop-blur-md text-text-strong text-[11px] font-bold tracking-tight shadow-lg border border-surface-border pointer-events-none transition-opacity duration-200"
        >
          <span>Instalar App de {appDisplayName}</span>
          <div className="absolute left-full top-1/2 -translate-y-1/2 border-4 border-transparent border-l-surface-border" />
        </div>
      </div>

      {instructionsModal}
    </>
  );
}
