"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Upload, Loader2, AlertCircle, QrCode } from "lucide-react";
import type { PaymentQrDto, TenantBranchSummaryDto } from "@/shared/types/api";
import { resolvePaymentQrImageUrl, type UpsertPaymentQrPayload } from "../api/paymentQrApi";

const QUICK_PROVIDERS = [
  "Deuna",
  "Banco Pichincha",
  "Banco Guayaquil",
  "Produbanco",
  "PayPhone",
  "Banco Pacífico",
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);

interface PaymentQrFormModalProps {
  isOpen: boolean;
  editingQr: PaymentQrDto | null;
  branches: TenantBranchSummaryDto[];
  restrictedBranchId?: number | null;
  defaultAccountHolder?: string;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (payload: UpsertPaymentQrPayload) => Promise<void>;
}

export function PaymentQrFormModal({
  isOpen,
  editingQr,
  branches,
  restrictedBranchId = null,
  defaultAccountHolder = "",
  isSubmitting,
  serverError,
  onClose,
  onSubmit,
}: PaymentQrFormModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [provider, setProvider] = useState(editingQr?.provider ?? "Deuna");
  const [label, setLabel] = useState(editingQr?.label ?? "");
  const [branchId, setBranchId] = useState<number | null>(
    restrictedBranchId ?? editingQr?.branchId ?? null
  );
  const [accountHolder, setAccountHolder] = useState(
    editingQr?.accountHolder ?? defaultAccountHolder
  );
  const [instructions, setInstructions] = useState(editingQr?.instructions ?? "");
  const [isActive, setIsActive] = useState(editingQr?.isActive ?? true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(
    editingQr ? resolvePaymentQrImageUrl(editingQr.imageUrl) : ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setValidationError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setValidationError("Formato no soportado. Usa una imagen PNG, JPG o WebP.");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setValidationError("La imagen supera el límite de 5 MB.");
      return;
    }

    if (previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedProvider = provider.trim();
    const trimmedLabel = label.trim() || trimmedProvider;

    if (!trimmedProvider) {
      setValidationError("Indica el proveedor o entidad financiera (ej. Deuna, Banco Pichincha).");
      return;
    }

    if (!editingQr && !selectedFile) {
      setValidationError("Debes subir la imagen del código QR antes de guardar.");
      return;
    }

    await onSubmit({
      provider: trimmedProvider,
      label: trimmedLabel,
      branchId: restrictedBranchId ?? branchId,
      accountHolder: accountHolder.trim() || null,
      instructions: instructions.trim() || null,
      displayOrder: editingQr?.displayOrder ?? 0,
      isActive,
      file: selectedFile,
    });
  };

  const inputClass =
    "w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-surface-canvas border border-surface-border text-sm text-text-strong focus:outline-none focus:border-brand-primary focus:bg-surface-card transition-colors placeholder:text-text-muted";

  const activeError = validationError || serverError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col bg-surface-card border border-surface-border rounded-3xl shadow-2xl overflow-hidden text-text-strong">
        {/* Cabecera fija */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-surface-border bg-surface-canvas">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-brand-primary shrink-0" />
            <h2
              id="payment-qr-modal-title"
              className="text-lg font-black uppercase tracking-wide font-display text-text-strong truncate"
            >
              {editingQr ? "Editar Código QR" : "Nuevo Código QR de Pago"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-text-muted hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario con scroll interno */}
        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-5">
          {activeError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-surface-canvas border border-surface-border text-xs text-text-strong flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{activeError}</span>
            </div>
          )}

          {/* Imagen QR */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Imagen del Código QR {!editingQr && <span className="text-brand-primary">*</span>}
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-surface-canvas border border-surface-border">
              <div className="w-32 h-32 rounded-2xl bg-white border border-surface-border p-2 flex items-center justify-center shrink-0 overflow-hidden">
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="Vista previa del código QR"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <QrCode className="w-10 h-10 text-neutral-300" />
                )}
              </div>

              <div className="flex-1 text-center sm:text-left space-y-2">
                <p className="text-xs text-text-muted leading-relaxed">
                  Sube el QR original de Deuna o tu banco (PNG, JPG o WebP, máx. 5 MB). Se conserva sin recortes para garantizar escaneo nítido.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border text-xs font-bold text-text-strong transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5 text-brand-primary" />
                  <span>{previewUrl ? "Cambiar imagen QR" : "Seleccionar imagen QR"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Proveedor */}
          <div className="space-y-2">
            <label
              htmlFor="qr-provider"
              className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
            >
              Proveedor / Entidad <span className="text-brand-primary">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROVIDERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setProvider(item);
                    if (!label.trim() || QUICK_PROVIDERS.includes(label.trim())) {
                      setLabel(item);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    provider.trim().toLowerCase() === item.toLowerCase()
                      ? "bg-brand-primary text-white"
                      : "bg-surface-canvas border border-surface-border text-text-muted hover:text-text-strong"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <input
              id="qr-provider"
              type="text"
              maxLength={80}
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder="Ej: Deuna, Banco Pichincha, Produbanco"
              className={inputClass}
              required
            />
          </div>

          {/* Etiqueta y Alcance por Sucursal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="qr-label"
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
              >
                Nombre visible <span className="text-brand-primary">*</span>
              </label>
              <input
                id="qr-label"
                type="text"
                maxLength={120}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ej: Deuna Matriz"
                className={inputClass}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="qr-branch"
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
              >
                Sucursal asignada
              </label>
              <select
                id="qr-branch"
                value={branchId === null ? "" : String(branchId)}
                disabled={restrictedBranchId !== null}
                onChange={(e) => {
                  const val = e.target.value;
                  setBranchId(val === "" ? null : Number(val));
                }}
                className={`${inputClass} cursor-pointer disabled:opacity-60`}
              >
                {restrictedBranchId === null && (
                  <option value="">Todas las sucursales (Global)</option>
                )}
                {branches.map((branch) => (
                  <option key={branch.id} value={String(branch.id)}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Titular */}
          <div className="space-y-1.5">
            <label
              htmlFor="qr-holder"
              className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
            >
              Titular de la cuenta (opcional)
            </label>
            <input
              id="qr-holder"
              type="text"
              maxLength={150}
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Ej: Asadero La Granjita Cia. Ltda."
              className={inputClass}
            />
          </div>

          {/* Instrucciones */}
          <div className="space-y-1.5">
            <label
              htmlFor="qr-instructions"
              className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
            >
              Nota para el cliente (opcional)
            </label>
            <input
              id="qr-instructions"
              type="text"
              maxLength={300}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ej: Escanea con Deuna o Banca Móvil y comparte tu comprobante"
              className={inputClass}
            />
          </div>

          {/* Estado activo */}
          <label className="flex items-center gap-2.5 cursor-pointer text-xs text-text-strong pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-surface-border w-4 h-4"
            />
            <span className="font-semibold">Mostrar este código QR en el checkout</span>
          </label>

          {/* Pie de acciones */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-surface-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-canvas hover:bg-surface-card-hover border border-surface-border text-xs font-bold text-text-strong transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-display font-black text-xs uppercase tracking-wider shadow-md transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingQr ? "Guardar cambios" : "Guardar código QR"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
