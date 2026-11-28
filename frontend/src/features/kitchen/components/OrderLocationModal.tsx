'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { ExternalLink, MapPin, Phone, X } from 'lucide-react';
import type { KitchenOrderTicketDto } from '@/shared/types/api';
import {
  buildDeliveryNavigationLinks,
  hasValidCoordinates,
} from '@/features/tracking/lib/navigationLinks';

const OrderMap = dynamic(
  () => import('@/features/tracking/components/OrderMap').then((m) => m.OrderMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[280px] bg-surface-canvas animate-pulse flex items-center justify-center text-xs text-text-muted">
        Cargando mapa...
      </div>
    ),
  }
);

interface OrderLocationModalProps {
  order: KitchenOrderTicketDto | null;
  branchOrigin?: {
    latitude: number;
    longitude: number;
    label?: string;
  };
  onClose: () => void;
}

function getOrderDisplayCode(order: KitchenOrderTicketDto): string {
  return order.orderNumber && order.orderNumber > 0
    ? String(order.orderNumber)
    : order.orderId.slice(0, 8);
}

export function OrderLocationModal({
  order,
  branchOrigin,
  onClose,
}: OrderLocationModalProps) {
  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const hasCoordinates = hasValidCoordinates(
    order.deliveryLatitude,
    order.deliveryLongitude
  );
  const { googleMapsUrl } = buildDeliveryNavigationLinks({
    latitude: order.deliveryLatitude,
    longitude: order.deliveryLongitude,
    addressStreet: order.addressStreet,
    addressReference: order.addressReference,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-location-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-surface-card border border-surface-border rounded-3xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera fija */}
        <div className="shrink-0 px-5 py-4 border-b border-surface-border flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Ubicación de entrega · Pedido{' '}
              <span className="font-mono text-text-strong">
                #{getOrderDisplayCode(order)}
              </span>
            </p>
            <h2
              id="order-location-modal-title"
              className="text-lg font-black uppercase tracking-tight font-display text-text-strong truncate"
            >
              {order.customerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ubicación"
            className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-text-muted hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cuerpo con mapa o aviso si no hay coordenadas */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {hasCoordinates ? (
            <div className="h-[320px] sm:h-[380px] w-full relative">
              <OrderMap
                origin={branchOrigin}
                destination={{
                  latitude: order.deliveryLatitude!,
                  longitude: order.deliveryLongitude!,
                }}
                className="w-full h-full"
              />
            </div>
          ) : (
            <div className="px-6 py-12 text-center space-y-2">
              <MapPin className="h-7 w-7 text-text-muted mx-auto" />
              <p className="text-sm font-semibold text-text-strong">
                Este pedido no tiene pin GPS registrado
              </p>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                Puedes consultar la dirección escrita directamente en Google Maps con el botón inferior.
              </p>
            </div>
          )}
        </div>

        {/* Pie fijo con dirección y acción */}
        <div className="shrink-0 px-5 py-4 border-t border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-text-strong break-words">
              {order.addressStreet || 'Dirección sin especificar'}
            </p>
            {order.addressReference && (
              <p className="text-xs text-text-muted break-words">
                Referencia: {order.addressReference}
              </p>
            )}
            {order.customerPhone && (
              <a
                href={`tel:${order.customerPhone}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-brand-primary transition-colors"
              >
                <Phone className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{order.customerPhone}</span>
              </a>
            )}
          </div>

          {googleMapsUrl && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display rounded-full shadow-md transition-all active:scale-95 shrink-0"
            >
              <span>Abrir en Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
