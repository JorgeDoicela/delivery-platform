"use client";

import { useState, useMemo, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useKitchenOrders } from "../hooks/useKitchenOrders";
import { KitchenTicketCard } from "./KitchenTicketCard";
import { OrderLocationModal } from "./OrderLocationModal";
import { OrderStatus, type KitchenOrderTicketDto } from "@/shared/types/api";
import { Building2 } from "lucide-react";
import { Select, type SelectOption } from "@/shared/components/Select";
import { useBranchesQuery, useCurrentTenantQuery } from "@/features/tenant";
import { useAuthStore, UserRole } from "@/features/auth";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";

export function KitchenView() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: tenant, isLoading: isLoadingTenant } = useCurrentTenantQuery();
  const routes = useTenantRoutes(tenant?.slug);
  const { data: branchesData } = useBranchesQuery();
  const rawBranchId = useAuthStore((s) => s.user?.branchId);
  const userBranchId = useMemo(() => {
    if (rawBranchId === null || rawBranchId === undefined) return null;
    const parsed = Number(rawBranchId);
    return Number.isNaN(parsed) ? null : parsed;
  }, [rawBranchId]);

  const branches = useMemo(
    () => branchesData ?? tenant?.branches ?? [],
    [branchesData, tenant?.branches]
  );
  const hasMultipleBranches = branches.length > 1;

  const branchOptions = useMemo<SelectOption<number>[]>(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: b.name,
      })),
    [branches]
  );

  const user = useAuthStore((s) => s.user);
  const isBranchScopedStaff =
    (user?.role === "KitchenStaff" ||
      user?.role === UserRole.KitchenStaff ||
      user?.role === "Cashier" ||
      user?.role === UserRole.Cashier ||
      Number(user?.role) === 5 ||
      Number(user?.role) === 4) &&
    Boolean(userBranchId);

  const [selectedBranchId, setSelectedBranchId] = useState<number>(userBranchId ?? 1);
  const branchId: number =
    isBranchScopedStaff && userBranchId
      ? userBranchId
      : branches.length > 0 && !branches.some((b) => b.id === selectedBranchId)
        ? (userBranchId && branches.some((b) => b.id === userBranchId)
            ? userBranchId
            : branches[0].id)
        : selectedBranchId;

  const activeBranch = branches.find((b) => b.id === branchId);
  const useKitchenWorkflow =
    activeBranch?.useKitchenWorkflow ?? tenant?.enableKitchenWorkflow ?? true;
  const allowDirectCounterTakeoutDelivery =
    activeBranch?.allowDirectCounterTakeoutDelivery ??
    tenant?.allowDirectCounterTakeoutDelivery ??
    true;
  const isKitchenOnlyRole =
    user?.role === "KitchenStaff" ||
    user?.role === UserRole.KitchenStaff ||
    Number(user?.role) === 5;
  const canViewLocation = !isKitchenOnlyRole;
  const [locationOrder, setLocationOrder] = useState<KitchenOrderTicketDto | null>(null);
  const branchOrigin = useMemo(() => {
    if (
      activeBranch &&
      typeof activeBranch.latitude === "number" &&
      typeof activeBranch.longitude === "number"
    ) {
      return {
        latitude: activeBranch.latitude,
        longitude: activeBranch.longitude,
        label: activeBranch.name,
      };
    }
    return undefined;
  }, [activeBranch]);

  const { orders, error, advanceOrderStatus, approveTransfer } =
    useKitchenOrders(branchId);

  const pendingValidationOrders = orders.filter((o) => o.status === OrderStatus.PendingValidation);
  const confirmedOrders = orders.filter((o) => o.status === OrderStatus.Confirmed);
  const inKitchenOrders = orders.filter((o) => o.status === OrderStatus.InKitchen);
  const readyOrders = orders.filter((o) => o.status === OrderStatus.ReadyForDelivery);
  const showInKitchenColumn = useKitchenWorkflow || inKitchenOrders.length > 0;

  const [mobileColumn, setMobileColumn] = useState<"pending" | "confirmed" | "inkitchen" | "ready">("confirmed");
  const effectiveMobileColumn =
    !showInKitchenColumn && mobileColumn === "inkitchen" ? "confirmed" : mobileColumn;

  // Sincronización semántica de la URL:
  // Si la sucursal opera en modo Solo Mostrador y la URL contiene /cocina, redirige a /mostrador.
  // Si la sucursal opera con Cocina (KDS) y la URL contiene /mostrador, redirige a /cocina.
  useEffect(() => {
    if (!pathname || !tenant) return;
    const isCocinaRoute = pathname.endsWith("/cocina") || pathname.endsWith("/kitchen");
    const isMostradorRoute = pathname.endsWith("/mostrador") || pathname.endsWith("/despacho");

    if (!useKitchenWorkflow && isCocinaRoute) {
      router.replace(routes.getMostradorHref());
    } else if (useKitchenWorkflow && isMostradorRoute) {
      router.replace(routes.getKitchenHref());
    }
  }, [useKitchenWorkflow, pathname, router, routes, tenant]);

  if (isLoadingTenant && !tenant) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 rounded-xl bg-surface-card border border-surface-border animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-[60vh]">
          <div className="rounded-2xl bg-surface-card border border-surface-border animate-pulse" />
          <div className="rounded-2xl bg-surface-card border border-surface-border animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight font-display">
              <span className="text-text-strong">
                {useKitchenWorkflow ? "Pantalla de Cocina" : "Despacho de Mostrador"}
              </span>
              {tenant?.name && (
                <>
                  <span className="text-text-muted mx-2 font-normal">•</span>
                  <span className="text-brand-primary">{tenant.name}</span>
                </>
              )}
            </h1>
          </div>
        </div>

        {hasMultipleBranches && (
          <div className="flex flex-wrap items-center gap-2">
            {isBranchScopedStaff ? (
              <div className="flex items-center gap-2 bg-surface-card border border-surface-border rounded-full px-3.5 py-1.5 shadow-xs">
                <Building2 className="h-4 w-4 text-brand-primary" />
                <span className="text-xs text-text-strong font-bold uppercase tracking-wider">
                  {activeBranch?.name || `Sucursal #${branchId}`}
                </span>
                <span className="text-[9px] bg-brand-primary/10 text-brand-primary font-bold uppercase px-2 py-0.5 rounded-full font-mono">
                  Sede Asignada
                </span>
              </div>
            ) : (
              <Select<number>
                options={branchOptions}
                value={branchId}
                onChange={(val) => setSelectedBranchId(Number(val))}
                size="sm"
                leftIcon={Building2}
                variant="surface"
                className="w-auto min-w-[170px]"
                triggerClassName="!rounded-full !py-1.5 !px-3.5 shadow-xs font-bold uppercase tracking-wider text-xs"
              />
            )}
          </div>
        )}
      </div>

      {!useKitchenWorkflow && isKitchenOnlyRole && (
        <div className="p-4 rounded-2xl bg-status-info/10 border border-status-info/30 text-text-strong text-xs leading-relaxed">
          <strong className="font-bold uppercase tracking-wider font-display text-status-info block mb-0.5">
            Modo Solo Mostrador Activo
          </strong>
          Esta sucursal opera actualmente sin etapa intermedia de cocina. Los pedidos pasan directamente de Confirmado a Listo/Entrega desde mostrador.
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-status-danger/15 border border-status-danger/30 text-status-danger text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Alerta / Sección destacada de transferencias pendientes de validación para cajeros */}
      {pendingValidationOrders.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-brand-accent font-display">
              Transferencias por Validar
            </h2>
            <span className="font-mono text-xs font-black tabular-nums text-brand-accent">
              {pendingValidationOrders.length}{" "}
              {pendingValidationOrders.length === 1 ? "pendiente" : "pendientes"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingValidationOrders.map((order) => (
              <KitchenTicketCard
                key={order.orderId}
                order={order}
                onAdvance={advanceOrderStatus}
                onApproveTransfer={approveTransfer}
                onViewLocation={canViewLocation ? setLocationOrder : undefined}
                tenantName={tenant?.name}
              />
            ))}
          </div>
        </section>
      )}

      {/* Selector de Columnas en Dispositivos Móviles (< md) */}
      <div className="flex md:hidden items-center gap-1.5 p-1 bg-surface-card border border-surface-border rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => setMobileColumn("confirmed")}
          className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-black uppercase font-display tracking-wide transition-all flex items-center justify-center gap-1.5 ${
            effectiveMobileColumn === "confirmed"
              ? "bg-status-warning text-neutral-950 shadow-sm"
              : "text-text-muted hover:text-text-strong"
          }`}
        >
          <span>{useKitchenWorkflow ? "Espera" : "Recibidos"}</span>
          <span className="font-mono text-[10px] font-bold bg-black/15 px-1.5 py-0.2 rounded-full">
            {confirmedOrders.length}
          </span>
        </button>

        {showInKitchenColumn && (
          <button
            type="button"
            onClick={() => setMobileColumn("inkitchen")}
            className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-black uppercase font-display tracking-wide transition-all flex items-center justify-center gap-1.5 ${
              effectiveMobileColumn === "inkitchen"
                ? "bg-status-info text-white shadow-sm"
                : "text-text-muted hover:text-text-strong"
            }`}
          >
            <span>Horno</span>
            <span className="font-mono text-[10px] font-bold bg-white/20 px-1.5 py-0.2 rounded-full">
              {inKitchenOrders.length}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMobileColumn("ready")}
          className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-black uppercase font-display tracking-wide transition-all flex items-center justify-center gap-1.5 ${
            effectiveMobileColumn === "ready"
              ? "bg-status-success text-white shadow-sm"
              : "text-text-muted hover:text-text-strong"
          }`}
        >
          <span>Listos</span>
          <span className="font-mono text-[10px] font-bold bg-white/20 px-1.5 py-0.2 rounded-full">
            {readyOrders.length}
          </span>
        </button>
      </div>

      <div
        className={`grid grid-cols-1 ${
          showInKitchenColumn ? "md:grid-cols-3" : "md:grid-cols-2"
        } gap-6 min-h-[calc(100vh-180px)]`}
      >
        {/* Columna 1: En Espera / Recibidos */}
        <section
          className={`flex flex-col min-w-0 ${
            effectiveMobileColumn === "confirmed" ? "flex" : "hidden md:flex"
          }`}
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-surface-border text-xs font-black uppercase tracking-wider font-display">
            <span className="text-brand-accent">
              {useKitchenWorkflow ? "EN ESPERA" : "PEDIDOS RECIBIDOS"}
            </span>
            <span className="font-mono text-sm font-black tabular-nums text-text-strong">
              {confirmedOrders.length}
            </span>
          </div>

          <div className="flex-1 mt-3 space-y-3 overflow-y-auto max-h-[calc(100vh-250px)] md:max-h-[calc(100vh-220px)] pr-1">
            {confirmedOrders.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-xs text-text-muted font-medium rounded-2xl border border-dashed border-surface-border">
                Sin pedidos en espera
              </div>
            ) : (
              confirmedOrders.map((order) => (
                <KitchenTicketCard
                  key={order.orderId}
                  order={order}
                  onAdvance={advanceOrderStatus}
                  onApproveTransfer={approveTransfer}
                  onViewLocation={canViewLocation ? setLocationOrder : undefined}
                  useKitchenWorkflow={useKitchenWorkflow}
                  allowDirectCounterTakeoutDelivery={allowDirectCounterTakeoutDelivery}
                />
              ))
            )}
          </div>
        </section>

        {/* Columna 2: En Preparación (Solo si Cocina KDS activa o hay comandas en curso) */}
        {showInKitchenColumn && (
          <section
            className={`flex flex-col min-w-0 ${
              effectiveMobileColumn === "inkitchen" ? "flex" : "hidden md:flex"
            }`}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-surface-border text-xs font-black uppercase tracking-wider font-display">
              <span className="text-status-info">EN PREPARACIÓN (HORNO)</span>
              <span className="font-mono text-sm font-black tabular-nums text-text-strong">
                {inKitchenOrders.length}
              </span>
            </div>

            <div className="flex-1 mt-3 space-y-3 overflow-y-auto max-h-[calc(100vh-250px)] md:max-h-[calc(100vh-220px)] pr-1">
              {inKitchenOrders.length === 0 ? (
                <div className="h-36 flex items-center justify-center text-xs text-text-muted font-medium rounded-2xl border border-dashed border-surface-border">
                  Sin pedidos en preparación
                </div>
              ) : (
                inKitchenOrders.map((order) => (
                  <KitchenTicketCard
                    key={order.orderId}
                    order={order}
                    onAdvance={advanceOrderStatus}
                    onApproveTransfer={approveTransfer}
                    onViewLocation={canViewLocation ? setLocationOrder : undefined}
                    useKitchenWorkflow={useKitchenWorkflow}
                    allowDirectCounterTakeoutDelivery={allowDirectCounterTakeoutDelivery}
                  />
                ))
              )}
            </div>
          </section>
        )}

        {/* Columna 3: Listos para Despacho */}
        <section
          className={`flex flex-col min-w-0 ${
            effectiveMobileColumn === "ready" ? "flex" : "hidden md:flex"
          }`}
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-surface-border text-xs font-black uppercase tracking-wider font-display">
            <span className="text-status-success">LISTOS PARA DESPACHO</span>
            <span className="font-mono text-sm font-black tabular-nums text-text-strong">
              {readyOrders.length}
            </span>
          </div>

          <div className="flex-1 mt-3 space-y-3 overflow-y-auto max-h-[calc(100vh-250px)] md:max-h-[calc(100vh-220px)] pr-1">
            {readyOrders.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-xs text-text-muted font-medium rounded-2xl border border-dashed border-surface-border">
                Sin pedidos listos para entrega
              </div>
            ) : (
              readyOrders.map((order) => (
                <KitchenTicketCard
                  key={order.orderId}
                  order={order}
                  onAdvance={advanceOrderStatus}
                  onApproveTransfer={approveTransfer}
                  onViewLocation={canViewLocation ? setLocationOrder : undefined}
                  useKitchenWorkflow={useKitchenWorkflow}
                  allowDirectCounterTakeoutDelivery={allowDirectCounterTakeoutDelivery}
                />
              ))
            )}
          </div>
        </section>
      </div>

      <OrderLocationModal
        order={locationOrder}
        branchOrigin={branchOrigin}
        onClose={() => setLocationOrder(null)}
      />
    </div>
  );
}
