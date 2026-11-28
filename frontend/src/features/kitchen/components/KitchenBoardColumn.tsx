'use client';

import {
  DriverDispatchMode,
  OrderStatus,
  type BranchDriverDto,
  type KitchenOrderTicketDto,
} from '@/shared/types/api';
import { KitchenTicketCard } from './KitchenTicketCard';

interface KitchenBoardColumnProps {
  title: string;
  titleColorClass: string;
  emptyLabel: string;
  visibleOnMobile: boolean;
  orders: KitchenOrderTicketDto[];
  onAdvance: (orderId: string, nextStatus: OrderStatus, driverId?: string | null) => Promise<void>;
  onApproveTransfer: (orderId: string, isApproved: boolean, rejectionReason?: string) => Promise<void>;
  onViewLocation?: (order: KitchenOrderTicketDto) => void;
  useKitchenWorkflow: boolean;
  allowDirectCounterTakeoutDelivery: boolean;
  allowDirectCounterDeliveryDispatch: boolean;
  driverDispatchMode: DriverDispatchMode;
  branchDrivers: BranchDriverDto[];
}

export function KitchenBoardColumn({
  title,
  titleColorClass,
  emptyLabel,
  visibleOnMobile,
  orders,
  onAdvance,
  onApproveTransfer,
  onViewLocation,
  useKitchenWorkflow,
  allowDirectCounterTakeoutDelivery,
  allowDirectCounterDeliveryDispatch,
  driverDispatchMode,
  branchDrivers,
}: KitchenBoardColumnProps) {
  return (
    <section className={`flex flex-col min-w-0 ${visibleOnMobile ? 'flex' : 'hidden md:flex'}`}>
      <div className="flex items-center justify-between pb-2.5 border-b border-surface-border text-xs font-black uppercase tracking-wider font-display">
        <span className={titleColorClass}>{title}</span>
        <span className="font-mono text-sm font-black tabular-nums text-text-strong">
          {orders.length}
        </span>
      </div>

      <div className="flex-1 mt-3 space-y-3 overflow-y-auto max-h-[calc(100vh-250px)] md:max-h-[calc(100vh-220px)] pr-1">
        {orders.length === 0 ? (
          <div className="h-36 flex items-center justify-center text-xs text-text-muted font-medium rounded-2xl border border-dashed border-surface-border">
            {emptyLabel}
          </div>
        ) : (
          orders.map((order) => (
            <KitchenTicketCard
              key={order.orderId}
              order={order}
              onAdvance={onAdvance}
              onApproveTransfer={onApproveTransfer}
              onViewLocation={onViewLocation}
              useKitchenWorkflow={useKitchenWorkflow}
              allowDirectCounterTakeoutDelivery={allowDirectCounterTakeoutDelivery}
              allowDirectCounterDeliveryDispatch={allowDirectCounterDeliveryDispatch}
              driverDispatchMode={driverDispatchMode}
              branchDrivers={branchDrivers}
            />
          ))
        )}
      </div>
    </section>
  );
}
