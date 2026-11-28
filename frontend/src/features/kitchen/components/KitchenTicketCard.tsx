'use client';

import { useState, useEffect } from 'react';
import { KitchenOrderTicketDto, OrderStatus, DeliveryType, PaymentMethod } from '@/shared/types/api';
import { Clock, ChefHat, CheckCircle2, Bike, Store, AlertTriangle, Receipt, ExternalLink, Check, X, MessageCircle } from 'lucide-react';

interface KitchenTicketCardProps {
  order: KitchenOrderTicketDto;
  onAdvance: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onApproveTransfer?: (orderId: string, isApproved: boolean, rejectionReason?: string) => Promise<void>;
  useKitchenWorkflow?: boolean;
  allowDirectCounterTakeoutDelivery?: boolean;
  tenantName?: string;
}

function getOrderDisplayCode(order: KitchenOrderTicketDto): string {
  return order.orderNumber && order.orderNumber > 0
    ? String(order.orderNumber)
    : order.orderId.slice(0, 8);
}

function formatElapsedTime(totalMinutes: number): string {
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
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

  // Semáforo de tiempos limpio y de alto contraste (sin fondos deslavados)
  let timerBadgeColor = 'bg-surface-card text-status-success border-surface-border';
  if (elapsedMinutes >= 25) {
    timerBadgeColor = 'bg-surface-card text-status-danger border-status-danger/40';
  } else if (elapsedMinutes >= 15) {
    timerBadgeColor = 'bg-surface-card text-brand-accent border-brand-accent/40';
  }

  const isTakeout = order.deliveryType === DeliveryType.Takeout;
  const isPendingValidation = order.status === OrderStatus.PendingValidation;
  const whatsAppReceiptHref = isPendingValidation
    ? buildWhatsAppReceiptHref(order, tenantName)
    : null;

  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl shadow-sm flex flex-col justify-between overflow-hidden transition-colors duration-200">
      {/* Cabecera del Ticket */}
      <div className="p-3.5 bg-surface-canvas border-b border-surface-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-text-strong bg-surface-card px-2.5 py-0.5 rounded-full border border-surface-border">
            #{getOrderDisplayCode(order)}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
              isTakeout
                ? 'bg-surface-card border-surface-border text-brand-primary'
                : 'bg-surface-card border-surface-border text-text-strong'
            }`}
          >
            {isTakeout ? (
              <>
                <Store className="h-3 w-3 text-brand-primary" /> Mostrador
              </>
            ) : (
              <>
                <Bike className="h-3 w-3 text-text-muted" /> Delivery
              </>
            )}
          </span>
        </div>

        {/* Cronómetro Semáforo */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-mono font-black tabular-nums shadow-xs ${timerBadgeColor}`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>{formatElapsedTime(elapsedMinutes)}</span>
          {elapsedMinutes >= 25 && <AlertTriangle className="h-3.5 w-3.5" />}
        </div>
      </div>

      {/* Datos del Cliente y Pago */}
      <div className="px-3.5 pt-2.5 pb-2 border-b border-surface-border text-xs space-y-1">
        <div className="flex items-center justify-between">
          <p className="font-bold text-text-strong truncate">{order.customerName}</p>
          {order.total !== undefined && order.total > 0 && (
            <span className="font-mono font-black text-brand-primary text-sm tabular-nums">
              ${order.total.toFixed(2)}
            </span>
          )}
        </div>
        {!isTakeout && order.addressStreet && (
          <p className="text-text-muted text-[11px] truncate">
            {order.addressStreet} {order.addressReference && `(${order.addressReference})`}
          </p>
        )}
        {order.paymentMethod === PaymentMethod.Cash && order.changeDue !== undefined && order.changeDue !== null && order.changeDue > 0 && (
          <p className="text-[11px] text-brand-accent font-semibold font-sans">
            Cambio a entregar: <strong className="font-mono font-black tabular-nums">${order.changeDue.toFixed(2)}</strong>
          </p>
        )}
        {!isPendingValidation && order.paymentMethod === PaymentMethod.BankTransfer && (
          <p className="text-[11px] text-text-muted font-medium">
            Pago: <span className="font-semibold text-text-strong">Transferencia / Deuna</span>
          </p>
        )}
      </div>

      {/* Bloque especial de Transferencia Bancaria por Validar */}
      {isPendingValidation && (
        <div className="px-3.5 py-2.5 bg-surface-canvas border-b border-surface-border text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-brand-accent uppercase tracking-wider flex items-center gap-1 font-display">
              <Receipt className="h-3.5 w-3.5" /> Transferencia / Deuna
            </span>
            <div className="flex items-center gap-2.5 shrink-0">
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

      {/* Lista de Items */}
      <div className="p-3.5 space-y-2.5 flex-1 overflow-y-auto max-h-60 divide-y divide-surface-border">
        {order.items.map((item, idx) => (
          <div key={idx} className="pt-2 first:pt-0">
            <div className="flex items-start gap-2">
              <span className="font-mono font-black text-brand-accent text-sm w-5 text-right tabular-nums">
                {item.quantity}x
              </span>
              <div className="flex-1">
                <p className="text-text-strong text-xs font-bold leading-tight">{item.productName}</p>
                {item.modifiers && item.modifiers.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {item.modifiers.map((m, mIdx) => (
                      <li
                        key={mIdx}
                        className="text-[10px] font-bold uppercase tracking-wider text-brand-accent bg-surface-canvas px-2 py-0.5 rounded-full border border-surface-border inline-block mr-1 mb-1 font-display"
                      >
                        + {m.modifierName}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Acciones de Flujo de Cocina y Mostrador */}
      <div className="p-3 bg-surface-canvas border-t border-surface-border">
        {isPendingValidation && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleApprove(false)}
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-1 py-2 px-3 bg-surface-card hover:bg-surface-card-hover text-status-danger border border-status-danger/40 text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <X className="h-3.5 w-3.5" />
              Rechazar
            </button>
            <button
              onClick={() => handleApprove(true)}
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-1 py-2 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Confirmar
            </button>
          </div>
        )}

        {order.status === OrderStatus.Confirmed && (
          useKitchenWorkflow ? (
            <button
              onClick={() => handleAdvance(OrderStatus.InKitchen)}
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <ChefHat className="h-4 w-4" />
              {isSubmitting ? 'Iniciando...' : 'Iniciar en Cocina'}
            </button>
          ) : isTakeout && allowDirectCounterTakeoutDelivery ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 bg-surface-card hover:bg-surface-card-hover text-text-strong border border-surface-border text-xs font-black uppercase tracking-wider font-display rounded-full transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-brand-accent" />
                {isSubmitting ? 'Guardando...' : 'Marcar Listo'}
              </button>
              <button
                onClick={() => handleAdvance(OrderStatus.Delivered)}
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Store className="h-3.5 w-3.5" />
                {isSubmitting ? 'Entregando...' : 'Entregar'}
              </button>
            </div>
          ) : (
            <button
              onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
            </button>
          )
        )}

        {order.status === OrderStatus.InKitchen && (
          <button
            onClick={() => handleAdvance(OrderStatus.ReadyForDelivery)}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isSubmitting ? 'Guardando...' : isTakeout ? 'Listo en Mostrador' : 'Listo para Reparto'}
          </button>
        )}

        {order.status === OrderStatus.ReadyForDelivery && (
          isTakeout ? (
            <button
              onClick={() => handleAdvance(OrderStatus.Delivered)}
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Store className="h-4 w-4" />
              {isSubmitting ? 'Entregando...' : 'Entregar en Mostrador'}
            </button>
          ) : (
            <button
              onClick={() => handleAdvance(OrderStatus.OnTheWay)}
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-status-success hover:bg-status-success/85 text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Bike className="h-4 w-4" />
              {isSubmitting ? 'Despachando...' : 'Despachar / En Camino'}
            </button>
          )
        )}
      </div>
    </div>
  );
}
