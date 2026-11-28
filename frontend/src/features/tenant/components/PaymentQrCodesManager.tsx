"use client";

import React, { useMemo, useState } from "react";
import { Plus, QrCode, Pencil, Trash2, Power, AlertCircle, Building2, Globe } from "lucide-react";
import type { PaymentQrDto, TenantBranchSummaryDto } from "@/shared/types/api";
import { useAuthStore } from "@/features/auth";
import {
  useAdminPaymentQrsQuery,
  useCreatePaymentQrMutation,
  useDeletePaymentQrMutation,
  useUpdatePaymentQrMutation,
} from "../hooks/usePaymentQrQueries";
import { resolvePaymentQrImageUrl, type UpsertPaymentQrPayload } from "../api/paymentQrApi";
import { PaymentQrFormModal } from "./PaymentQrFormModal";

interface PaymentQrCodesManagerProps {
  tenantSlug: string;
  branches: TenantBranchSummaryDto[];
  defaultAccountHolder?: string;
}

type ScopeFilter = "all" | "global" | number;

export function PaymentQrCodesManager({
  tenantSlug,
  branches,
  defaultAccountHolder = "",
}: PaymentQrCodesManagerProps) {
  const user = useAuthStore((s) => s.user);
  const isBranchManagerOnly =
    user?.role === "BranchManager" &&
    !user?.roles?.includes("TenantAdmin") &&
    !user?.roles?.includes("SuperAdmin");
  const restrictedBranchId =
    isBranchManagerOnly && user?.branchId ? Number(user.branchId) : null;

  const { data: qrCodes = [], isLoading, isError, refetch } = useAdminPaymentQrsQuery(tenantSlug);
  const createMutation = useCreatePaymentQrMutation();
  const updateMutation = useUpdatePaymentQrMutation();
  const deleteMutation = useDeletePaymentQrMutation();

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingQr, setEditingQr] = useState<PaymentQrDto | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredQrs = useMemo(() => {
    if (scopeFilter === "all") return qrCodes;
    if (scopeFilter === "global") return qrCodes.filter((q) => q.branchId === null);
    return qrCodes.filter((q) => q.branchId === scopeFilter);
  }, [qrCodes, scopeFilter]);

  const handleOpenCreate = () => {
    setActionError(null);
    setEditingQr(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (qr: PaymentQrDto) => {
    setActionError(null);
    setEditingQr(qr);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingQr(null);
    createMutation.reset();
    updateMutation.reset();
  };

  const handleSubmitModal = async (payload: UpsertPaymentQrPayload) => {
    setActionError(null);
    if (editingQr) {
      await updateMutation.mutateAsync({ id: editingQr.id, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
    handleCloseModal();
  };

  const handleToggleActive = async (qr: PaymentQrDto) => {
    setActionError(null);
    try {
      await updateMutation.mutateAsync({
        id: qr.id,
        payload: {
          provider: qr.provider,
          label: qr.label,
          branchId: qr.branchId,
          accountHolder: qr.accountHolder,
          instructions: qr.instructions,
          displayOrder: qr.displayOrder,
          isActive: !qr.isActive,
        },
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "No se pudo cambiar el estado del QR.");
    }
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(id);
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "No se pudo eliminar el código QR.");
    }
  };

  const modalServerError =
    (createMutation.error instanceof Error ? createMutation.error.message : null) ||
    (updateMutation.error instanceof Error ? updateMutation.error.message : null);

  return (
    <section className="bg-surface-card border border-surface-border rounded-3xl p-6 space-y-5 shadow-xs transition-colors duration-200">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-border pb-4">
        <div className="space-y-1">
          <h3 className="text-base font-black uppercase tracking-wide text-text-strong font-display">
            Códigos QR de Pago (Deuna / Bancos)
          </h3>
          <p className="text-xs text-text-muted leading-relaxed">
            Carga uno o varios códigos QR globales para toda la marca o específicos por sucursal. Si una sucursal tiene QR propio, el checkout lo prioriza automáticamente.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-full bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-display font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar QR</span>
        </button>
      </div>

      {/* Filtros por alcance cuando hay sucursales */}
      {branches.length > 0 && restrictedBranchId === null && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setScopeFilter("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              scopeFilter === "all"
                ? "bg-brand-primary text-white"
                : "bg-surface-canvas border border-surface-border text-text-muted hover:text-text-strong"
            }`}
          >
            Todos ({qrCodes.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter("global")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              scopeFilter === "global"
                ? "bg-brand-primary text-white"
                : "bg-surface-canvas border border-surface-border text-text-muted hover:text-text-strong"
            }`}
          >
            Todas las sucursales ({qrCodes.filter((q) => q.branchId === null).length})
          </button>
          {branches.map((branch) => {
            const count = qrCodes.filter((q) => q.branchId === branch.id).length;
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => setScopeFilter(branch.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  scopeFilter === branch.id
                    ? "bg-brand-primary text-white"
                    : "bg-surface-canvas border border-surface-border text-text-muted hover:text-text-strong"
                }`}
              >
                {branch.name} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Error de acción */}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-surface-canvas border border-surface-border text-xs text-text-strong flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-brand-primary shrink-0" />
          <span className="font-medium">{actionError}</span>
        </div>
      )}

      {/* Estados: loading / error / empty / grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-2xl bg-surface-canvas border border-surface-border animate-pulse"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="p-6 rounded-2xl bg-surface-canvas border border-surface-border text-center space-y-3">
          <p className="text-xs font-semibold text-text-strong">
            No se pudieron cargar los códigos QR configurados.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-full bg-surface-card border border-surface-border text-xs font-bold text-text-strong hover:bg-surface-card-hover cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : filteredQrs.length === 0 ? (
        <div className="p-8 rounded-2xl bg-surface-canvas border border-dashed border-surface-border text-center space-y-2.5">
          <QrCode className="w-8 h-8 text-text-muted mx-auto" />
          <p className="text-sm font-bold text-text-strong">
            No hay códigos QR registrados en esta vista
          </p>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            Agrega tu QR de Deuna o transferencia bancaria para que tus clientes puedan escanearlo o descargarlo directo desde el checkout.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredQrs.map((qr) => {
            const isDeletingThis = confirmDeleteId === qr.id;
            return (
              <article
                key={qr.id}
                className={`rounded-2xl bg-surface-canvas border border-surface-border p-4 flex flex-col justify-between gap-4 transition-opacity ${
                  qr.isActive ? "" : "opacity-65"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-24 h-24 rounded-xl bg-white border border-surface-border p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvePaymentQrImageUrl(qr.imageUrl)}
                      alt={`QR ${qr.label}`}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand-primary truncate">
                        {qr.provider}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                          qr.isActive ? "text-status-success" : "text-text-muted"
                        }`}
                      >
                        {qr.isActive ? "Activo" : "Pausado"}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-text-strong leading-tight truncate">
                      {qr.label}
                    </h4>

                    <p className="text-[11px] text-text-muted flex items-center gap-1 truncate">
                      {qr.branchId ? (
                        <>
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{qr.branchName || `Sucursal #${qr.branchId}`}</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 shrink-0" />
                          <span>Todas las sucursales</span>
                        </>
                      )}
                    </p>

                    {qr.accountHolder && (
                      <p className="text-[11px] text-text-muted truncate">
                        Titular: {qr.accountHolder}
                      </p>
                    )}
                  </div>
                </div>

                {/* Acciones */}
                <div className="pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                  {isDeletingThis ? (
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="text-[11px] font-semibold text-text-strong">
                        ¿Eliminar este QR?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deleteMutation.isPending}
                          className="px-3 py-1.5 rounded-full bg-surface-card border border-surface-border text-[11px] font-bold text-text-strong cursor-pointer"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(qr.id)}
                          disabled={deleteMutation.isPending}
                          className="px-3 py-1.5 rounded-full bg-brand-primary text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Sí, eliminar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(qr)}
                        disabled={updateMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border text-[11px] font-semibold text-text-strong transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Power className="w-3.5 h-3.5 text-text-muted" />
                        <span>{qr.isActive ? "Pausar" : "Activar"}</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(qr)}
                          aria-label={`Editar ${qr.label}`}
                          className="w-9 h-9 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border flex items-center justify-center text-text-strong transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(qr.id)}
                          aria-label={`Eliminar ${qr.label}`}
                          className="w-9 h-9 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border flex items-center justify-center text-text-muted hover:text-brand-primary transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PaymentQrFormModal
        key={editingQr?.id ?? (modalOpen ? "create-open" : "closed")}
        isOpen={modalOpen}
        editingQr={editingQr}
        branches={branches}
        restrictedBranchId={restrictedBranchId}
        defaultAccountHolder={defaultAccountHolder}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        serverError={modalServerError}
        onClose={handleCloseModal}
        onSubmit={handleSubmitModal}
      />
    </section>
  );
}
