'use client';

import { useState } from 'react';
import {
  DriverDispatchMode,
  OrderStatus,
  type BranchDriverDto,
} from '@/shared/types/api';

interface KitchenTicketActionsProps {
  status: OrderStatus;
  isTakeout: boolean;
  isSubmitting: boolean;
  useKitchenWorkflow: boolean;
  allowDirectCounterTakeoutDelivery: boolean;
  allowDirectCounterDeliveryDispatch: boolean;
  driverDispatchMode: DriverDispatchMode;
  branchDrivers: BranchDriverDto[];
  onAdvance: (nextStatus: OrderStatus, driverId?: string | null) => Promise<void>;
  onApprove?: (isApproved: boolean) => Promise<void>;
}

export function KitchenTicketActions({
  status,
  isTakeout,
  isSubmitting,
  useKitchenWorkflow,
  allowDirectCounterTakeoutDelivery,
  allowDirectCounterDeliveryDispatch,
  driverDispatchMode,
  branchDrivers,
  onAdvance,
  onApprove,
}: KitchenTicketActionsProps) {
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');

  const effectiveDriverId =
    selectedDriverId ||
    branchDrivers.find((d) => d.isAvailable)?.driverId ||
    branchDrivers[0]?.driverId ||
    '';

  const isPendingValidation = status === OrderStatus.PendingValidation;

  return (
    <div className="pt-1">
      {isPendingValidation && onApprove && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onApprove(false)}
            disabled={isSubmitting}
            className="flex-1 min-h-[44px] py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-status-danger border border-status-danger/40 text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            Rechazar
          </button>
          <button
            type="button"
            onClick={() => onApprove(true)}
            disabled={isSubmitting}
            className="flex-1 min-h-[44px] py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            Confirmar
          </button>
        </div>
      )}

      {status === OrderStatus.Confirmed && (
        useKitchenWorkflow ? (
          <button
            type="button"
            onClick={() => onAdvance(OrderStatus.InKitchen)}
            disabled={isSubmitting}
            className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Iniciando...' : 'Iniciar en Cocina'}
          </button>
        ) : isTakeout && allowDirectCounterTakeoutDelivery ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.ReadyForDelivery)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-text-strong border border-surface-border text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Guardando...' : 'Marcar Listo'}
            </button>
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.Delivered)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Entregando...' : 'Entregar'}
            </button>
          </div>
        ) : !isTakeout &&
          allowDirectCounterDeliveryDispatch &&
          driverDispatchMode === DriverDispatchMode.AutoAssignAvailableDriver ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.ReadyForDelivery)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-text-strong border border-surface-border text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Guardando...' : 'Marcar Listo'}
            </button>
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.OnTheWay)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Despachando...' : 'Despachar'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdvance(OrderStatus.ReadyForDelivery)}
            disabled={isSubmitting}
            className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
          </button>
        )
      )}

      {status === OrderStatus.InKitchen && (
        <button
          type="button"
          onClick={() => onAdvance(OrderStatus.ReadyForDelivery)}
          disabled={isSubmitting}
          className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
        </button>
      )}

      {status === OrderStatus.ReadyForDelivery && (
        isTakeout ? (
          <button
            type="button"
            onClick={() => onAdvance(OrderStatus.Delivered)}
            disabled={isSubmitting}
            className="w-full min-h-[44px] py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Entregando...' : 'Entregar en Mostrador'}
          </button>
        ) : driverDispatchMode === DriverDispatchMode.CounterAssignsDriver ? (
          <div className="space-y-2">
            {branchDrivers.length > 0 && (
              <select
                aria-label="Seleccionar repartidor"
                value={effectiveDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-surface-canvas border border-surface-border rounded-xl text-xs font-semibold text-text-strong focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                {branchDrivers.map((d) => (
                  <option key={d.driverId} value={d.driverId}>
                    {d.fullName}
                    {d.activeOrdersCount > 0 ? ` (${d.activeOrdersCount} en ruta)` : ''}
                    {!d.isAvailable ? ' · No disponible' : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.OnTheWay, effectiveDriverId || null)}
              disabled={isSubmitting || (branchDrivers.length > 0 && !effectiveDriverId)}
              className="w-full min-h-[44px] py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Asignando...' : 'Asignar y Despachar'}
            </button>
          </div>
        ) : driverDispatchMode === DriverDispatchMode.DriverSelfClaim ? (
          <div className="space-y-2">
            <p className="text-[11px] text-text-muted text-center">
              Visible en la app de repartidores para toma manual
            </p>
            <button
              type="button"
              onClick={() => onAdvance(OrderStatus.OnTheWay)}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-surface-card hover:bg-surface-card-hover text-text-strong border border-surface-border text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Despachando...' : 'Despachar manualmente'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdvance(OrderStatus.OnTheWay)}
            disabled={isSubmitting}
            className="w-full min-h-[44px] py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Despachando...' : 'Despachar a Repartidor'}
          </button>
        )
      )}
    </div>
  );
}
