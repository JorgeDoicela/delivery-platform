"use client";

import React, { useState, useEffect } from "react";
import { Download, Maximize2, X, QrCode } from "lucide-react";
import type { PaymentQrDto } from "@/shared/types/api";
import { resolvePaymentQrImageUrl } from "@/features/tenant";

interface CheckoutPaymentQrBlockProps {
  qrCodes: PaymentQrDto[];
  tenantName?: string;
  existingAccountHolder?: string | null;
}

export function CheckoutPaymentQrBlock({
  qrCodes,
  tenantName,
  existingAccountHolder,
}: CheckoutPaymentQrBlockProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const safeIndex = selectedIndex < qrCodes.length ? selectedIndex : 0;
  const activeQr = qrCodes[safeIndex] ?? null;

  useEffect(() => {
    if (!isZoomOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsZoomOpen(false);
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isZoomOpen]);

  if (!activeQr) {
    return null;
  }

  const imageUrl = resolvePaymentQrImageUrl(activeQr.imageUrl);

  const handleDownloadQr = async () => {
    const safeFileName = `qr-${(activeQr.label || activeQr.provider || "pago")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}.png`;

    try {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error("download-failed");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = safeFileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(imageUrl, "_blank", "noopener,noreferrer");
    }
  };

  const showHolder =
    Boolean(activeQr.accountHolder) &&
    activeQr.accountHolder?.trim().toLowerCase() !==
      existingAccountHolder?.trim().toLowerCase();

  const labelAlreadyHasProvider = activeQr.label
    .trim()
    .toLowerCase()
    .startsWith(activeQr.provider.trim().toLowerCase());

  return (
    <>
      <div className="pt-3 border-t border-surface-border/70 space-y-2.5">
        {/* Selector cuando hay más de un QR */}
        {qrCodes.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {qrCodes.map((qr, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={qr.id}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-brand-primary text-white"
                      : "bg-surface-card border border-surface-border text-text-base hover:text-text-strong"
                  }`}
                >
                  {qr.label || qr.provider}
                </button>
              );
            })}
          </div>
        )}

        {/* Bloque directo sin cajas anidadas */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            aria-label={`Ampliar código QR ${activeQr.label}`}
            className="w-28 h-28 rounded-xl bg-white p-2 flex items-center justify-center shrink-0 shadow-2xs hover:opacity-90 transition-opacity cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={`Código QR ${activeQr.label}`}
              className="w-full h-full object-contain"
            />
          </button>

          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
            <div className="space-y-0.5">
              <div className="flex items-center justify-center sm:justify-start gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                <p className="text-xs font-bold uppercase tracking-wide font-display text-text-strong truncate">
                  {activeQr.label}
                  {activeQr.branchName ? ` • ${activeQr.branchName}` : ""}
                </p>
              </div>
              {showHolder && (
                <p className="text-[11px] text-text-muted">
                  Titular: <span className="font-medium text-text-strong">{activeQr.accountHolder}</span>
                </p>
              )}
              <p className="text-[11px] text-text-muted">
                Escanea o descarga el QR para pagar desde tu app.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => setIsZoomOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border text-[11px] font-bold text-text-strong transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-brand-primary" />
                <span>Ampliar</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border text-[11px] font-bold text-text-strong transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-brand-primary" />
                <span>Descargar</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Lightbox de QR ampliado */}
      {isZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-qr-zoom-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsZoomOpen(false);
            }
          }}
        >
          <div className="w-full max-w-sm bg-surface-card border border-surface-border rounded-3xl p-6 shadow-2xl space-y-4 text-center">
            <div className="flex items-center justify-between gap-2">
              <div className="text-left min-w-0">
                {!labelAlreadyHasProvider && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-primary block">
                    {activeQr.provider}
                  </span>
                )}
                <h3
                  id="checkout-qr-zoom-title"
                  className="text-lg font-black uppercase font-display text-text-strong truncate"
                >
                  {activeQr.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsZoomOpen(false)}
                aria-label="Cerrar vista ampliada"
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-text-muted hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-white rounded-2xl p-3 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt={`Código QR ampliado ${activeQr.label} - ${tenantName || ""}`}
                className="w-64 h-64 object-contain"
              />
            </div>

            {activeQr.accountHolder && (
              <p className="text-xs text-text-muted">
                {activeQr.accountHolder}
              </p>
            )}

            <button
              type="button"
              onClick={handleDownloadQr}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-full bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-display font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Descargar QR</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
