'use client';

import { useState, useEffect } from 'react';
import { KitchenOrderTicketDto, OrderStatus, DeliveryType, PaymentMethod } from '@/shared/types/api';
import { ExternalLink, MapPin, MessageCircle } from 'lucide-react';

interface KitchenTicketCardProps {
  order: KitchenOrderTicketDto;
  onAdvance: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onApproveTransfer?: (orderId: string, isApproved: boolean, rejectionReason?: string) => Promise<void>;
  onViewLocation?: (order: KitchenOrderTicketDto) => void;
  useKitchenWorkflow?: boolean;
  allowDirectCounterTakeoutDelivery?: boolean;
  tenantName?: string;
}

function getOrderDisplayCode(order: KitchenOrderTicketDto): string {
  return order.orderNumber && order.orderNumber > 0
    ? String(order.orderNumber)
    : order.orderId.slice(0, 8);
}

function formatOrderCreatedTime(isoDate: string): string {
  const created = new Date(isoDate);
  if (Number.isNaN(created.getTime())) return '';

  const now = new Date();
  const isSameDay =
    created.getFullYear() === now.getFullYear() &&
    created.getMonth() === now.getMonth() &&
    created.getDate() === now.getDate();

  const timeStr = created.toLocaleTimeString('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (isSameDay) {
    return timeStr;
  }

  const dateStr = created.toLocaleDateString('es-EC', {
    day: 'numeric',
    month: 'short',
  });
  return `${dateStr}, ${timeStr}`;
}

function formatElapsedLabel(totalMinutes: number): string {
  if (totalMinutes < 1) {
    return 'Recién recibido';
  }
  if (totalMinutes < 60) {
    return `Hace ${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `Hace ${hours}h ${mins}m` : `Hace ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `Hace ${days}d ${remHours}h` : `Hace ${days}d`;
}

function buildWhatsAppReceiptHref(order: KitchenOrderTicketDto, tenantName?: string): string | null {
  const digits = (order.customerPhone || '').replace(/\D/g, '');
  if (!digits) return null;

  const normalized = digits.startsWith('0') && digits.length === 10
    ? `593${digits.slice(1)}`
    : digits;

  const totalText = order.total && order.total > 0 ? ` por $${order.total.toFixed(2)}` : '';
  const storeText = tenantName ? ` en ${tenantName}` : '';
  const text = `Hola ${order.customerName}, recibimos tu pedido #${getOrderDisplayCode(order)}${totalText}${storeText}. ¿Nos compartes tu comprobante de transferencia/Deuna o lo presentarás al recibir?`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function KitchenTicketCard({
  order,
  onAdvance,
  onApproveTransfer,
  onViewLocation,
  useKitchenWorkflow = true,
  allowDirectCounterTakeoutDelivery = true,
  tenantName,
}: KitchenTicketCardProps) {
  const [elapsedMinutes, setElapsedMinutes] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const calcElapsed = () => {
      const created = new Date(order.createdAt).getTime();
      const now = Date.now();
      const diffMs = Math.max(0, now - created);
      setElapsedMinutes(Math.floor(diffMs / 60000));
    };

    calcElapsed();
    const interval = setInterval(calcElapsed, 30000);
    return () => clearInterval(interval);
  }, [order.createdAt]);

  const handleAdvance = async (nextStatus: OrderStatus) => {
    setIsSubmitting(true);
    try {
      await onAdvance(order.orderId, nextStatus);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = async (isApproved: boolean) => {
    if (!onApproveTransfer) return;
    setIsSubmitting(true);
    try {
      await onApproveTransfer(order.orderId, isApproved);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Semáforo tipográfico limpio (sin marcos ni fondos deslavados)
  let elapsedTextColor = 'text-text-muted';
  if (elapsedMinutes >= 25) {
    elapsedTextColor = 'text-status-danger font-bold';
  } else if (elapsedMinutes >= 15) {
    elapsedTextColor = 'text-brand-accent font-bold';
  }

  const isTakeout = order.deliveryType === DeliveryType.Takeout;
  const isPendingValidation = order.status === OrderStatus.PendingValidation;
  const whatsAppReceiptHref = isPendingValidation
    ? buildWhatsAppReceiptHref(order, tenantName)
    : null;
  const createdTimeLabel = formatOrderCreatedTime(order.createdAt);
  const hasLocationInfo =
    !isTakeout &&
    (Boolean(order.addressStreet) ||
      (typeof order.deliveryLatitude === 'number' &&
        typeof order.deliveryLongitude === 'number'));

  return (
    <article className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-xs flex flex-col gap-3 transition-colors duration-200">
      {/* Cabecera limpia sin recuadros internos */}
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-mono text-sm font-black text-text-strong tabular-nums">
            #{getOrderDisplayCode(order)}
          </span>
          <span className="text-text-subtle text-xs">·</span>
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${
              isTakeout ? 'text-brand-primary' : 'text-text-muted'
            }`}
          >
            {isTakeout ? 'Mostrador' : 'Delivery'}
          </span>
        </div>

        {/* Hora exacta de ingreso y tiempo transcurrido explícito */}
        <div
          className="text-right text-[11px] tabular-nums shrink-0 leading-tight"
          title={`Pedido recibido: ${createdTimeLabel}`}
        >
          <span className={elapsedTextColor}>{formatElapsedLabel(elapsedMinutes)}</span>
          {createdTimeLabel && (
            <span className="text-text-subtle ml-1.5 font-mono">{createdTimeLabel}</span>
          )}
        </div>
      </div>

      {/* Cliente, dirección con acceso a mapa y total */}
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-bold text-sm text-text-strong truncate">{order.customerName}</p>
          {order.total !== undefined && order.total > 0 && (
            <span className="font-mono font-black text-brand-primary text-base tabular-nums shrink-0">
              ${order.total.toFixed(2)}
            </span>
          )}
        </div>

        {hasLocationInfo && (
          <div className="flex items-start justify-between gap-2 text-xs">
            <p className="text-text-muted leading-snug line-clamp-2 min-w-0">
              {order.addressStreet || 'Ubicación por coordenadas GPS'}
              {order.addressReference ? ` (${order.addressReference})` : ''}
            </p>
            {onViewLocation && (
              <button
                type="button"
                onClick={() => onViewLocation(order)}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline shrink-0 cursor-pointer py-0.5"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Ver mapa</span>
              </button>
            )}
          </div>
        )}

        {order.paymentMethod === PaymentMethod.Cash &&
          order.changeDue !== undefined &&
          order.changeDue !== null &&
          order.changeDue > 0 && (
            <p className="text-xs text-brand-accent font-semibold">
              Cambio a entregar:{' '}
              <strong className="font-mono font-black tabular-nums">
                ${order.changeDue.toFixed(2)}
              </strong>
            </p>
          )}

        {!isPendingValidation && order.paymentMethod === PaymentMethod.BankTransfer && (
          <p className="text-xs text-text-muted">
            Pago: <span className="font-semibold text-text-strong">Transferencia / Deuna</span>
          </p>
        )}
      </div>

      {/* Bloque de Transferencia Bancaria por Validar */}
      {isPendingValidation && (
        <div className="pt-2.5 border-t border-surface-border text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-brand-accent uppercase tracking-wider font-display">
              Transferencia / Deuna
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {order.transferReceiptUrl && (
                <a
                  href={order.transferReceiptUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary hover:underline font-display uppercase tracking-wide"
                >
                  Comprobante <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {whatsAppReceiptHref && (
                <a
                  href={whatsAppReceiptHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-status-success hover:underline font-display uppercase tracking-wide"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </div>
          <p className="text-[11px] text-text-muted leading-snug">
            Valida por WhatsApp o confirma si el cliente presenta el comprobante al recibir.
          </p>
        </div>
      )}

      {/* Lista de Productos limpia */}
      <div className="pt-2.5 border-t border-surface-border space-y-2 flex-1 overflow-y-auto max-h-60">
        {order.items.map((item, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <span className="font-mono font-black text-brand-accent text-sm w-6 text-right tabular-nums shrink-0">
              {item.quantity}x
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-text-strong text-xs font-bold leading-snug">
                {item.productName}
              </p>
              {item.modifiers && item.modifiers.length > 0 && (
                <p className="mt-0.5 text-[11px] text-text-muted leading-snug">
                  {item.modifiers.map((m) => `+ ${m.modifierName}`).join(' · ')}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Acciones de Flujo */}
      <div className="pt-1">
        {isPendingValidation && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleApprove(false)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-status-danger border border-status-danger/40 text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              Rechazar
            </button>
            <button
              type="button"
              onClick={() => handleApprove(true)}
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              Confirmar
            </button>
          </div>
        )}

        {order.status === OrderStatus.Confirmed && (
          useKitchenWorkflow ? (
            <button
              type="button"
              onClick={() => handleAdvance(OrderStatus.InKitchen)}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Iniciando...' : 'Iniciar en Cocina'}
            </button>
          ) : isTakeout && allowDirectCounterTakeoutDelivery ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-text-strong border border-surface-border text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Guardando...' : 'Marcar Listo'}
              </button>
              <button
                type="button"
                onClick={() => handleAdvance(OrderStatus.Delivered)}
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Entregando...' : 'Entregar'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
            </button>
          )
        )}

        {order.status === OrderStatus.InKitchen && (
          <button
            type="button"
            onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
            disabled={isSubmitting}
            className="w-full min-h-[44px] py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
          </button>
        )}

        {order.status === OrderStatus.ReadyForDelivery && (
          isTakeout ? (
            <button
              type="button"
              onClick={() => handleAdvance(OrderStatus.Delivered)}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Entregando...' : 'Entregar en Mostrador'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleAdvance(OrderStatus.OnTheWay)}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Despachando...' : 'Despachar / En Camino'}
            </button>
          )
        )}
      </div>
    </article>
  );
}
