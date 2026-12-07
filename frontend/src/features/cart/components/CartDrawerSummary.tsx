"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useCartStore } from "../store/useCartStore";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";
import { trackCurrentStorefrontMetaEvent } from "@/shared/lib/meta-pixel";

interface CartDrawerSummaryProps {
  enableDelivery?: boolean;
  enableTakeout?: boolean;
  branchDeliveryFee?: number | null;
}

export function CartDrawerSummary({
  enableDelivery = true,
  enableTakeout = true,
  branchDeliveryFee,
}: CartDrawerSummaryProps = {}) {
  const router = useRouter();
  const routes = useTenantRoutes();

  const getSubtotal = useCartStore((s) => s.getSubtotal);
  const getDeliveryFee = useCartStore((s) => s.getDeliveryFee);
  const items = useCartStore((s) => s.items);
  const discountAmount = useCartStore((s) => s.discountAmount);
  const deliveryType = useCartStore((s) => s.deliveryType);
  const closeCart = useCartStore((s) => s.closeCart);

  const subtotal = getSubtotal();
  const productsTotal = Math.max(0, subtotal - discountAmount);

  // Regla inteligente según capacidades reales del tenant y tarifa de la sucursal activa:
  // - Solo Delivery: no hay elección de retiro, se muestra envío estimado real de la sucursal.
  // - Solo Retiro o usuario ya eligió retiro: Retiro en local Gratis.
  // - Ambos habilitados: no se adelanta cobro de envío hasta que el cliente elija en checkout.
  const isDeliveryOnly = enableDelivery && !enableTakeout;
  const isTakeoutSelectedOrOnly =
    (!enableDelivery && enableTakeout) ||
    (enableTakeout && deliveryType === "takeout");

  const effectiveDeliveryFee = isDeliveryOnly
    ? typeof branchDeliveryFee === "number"
      ? branchDeliveryFee
      : getDeliveryFee()
    : 0;

  const displayTotal = productsTotal + effectiveDeliveryFee;

  const handleCheckout = () => {
    trackCurrentStorefrontMetaEvent("InitiateCheckout", {
      value: Number(displayTotal.toFixed(2)),
      content_ids: items.map((i) => String(i.productId)),
      content_type: "product",
      num_items: items.reduce((acc, i) => acc + i.quantity, 0),
    });
    closeCart();
    router.push(routes.getCheckoutHref());
  };

  return (
    <div className="pt-2 space-y-4">
      <div className="space-y-2 text-xs sm:text-sm text-text-muted">
        <div className="flex items-center justify-between">
          <span>Subtotal:</span>
          <span className="font-mono font-bold text-text-strong tabular-nums">
            ${subtotal.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span>
            {isDeliveryOnly
              ? "Envío estimado:"
              : isTakeoutSelectedOrOnly
              ? "Retiro en local:"
              : "Entrega:"}
          </span>
          <span
            className={
              isDeliveryOnly
                ? "font-mono font-bold text-text-strong tabular-nums"
                : "font-semibold text-text-muted"
            }
          >
            {isDeliveryOnly
              ? effectiveDeliveryFee > 0
                ? `$${effectiveDeliveryFee.toFixed(2)}`
                : "Gratis"
              : isTakeoutSelectedOrOnly
              ? "Gratis"
              : "Se elige al continuar"}
          </span>
        </div>

        {discountAmount > 0 && (
          <div className="flex items-center justify-between text-brand-primary font-semibold">
            <span>Descuento aplicado:</span>
            <span className="font-mono font-bold tabular-nums">
              -${discountAmount.toFixed(2)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2.5 border-t border-surface-border text-base font-black text-text-strong font-display uppercase tracking-wide">
          <span>
            {isDeliveryOnly || isTakeoutSelectedOrOnly
              ? "Total del pedido:"
              : "Subtotal del pedido:"}
          </span>
          <span className="font-mono font-black text-xl text-text-strong tabular-nums">
            ${displayTotal.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={handleCheckout}
          className="w-full h-13 sm:h-14 py-4 px-6 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white flex items-center justify-between font-display font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg hover:shadow-xl transition-all active:scale-[0.98] cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <span>{isDeliveryOnly || isTakeoutSelectedOrOnly ? "Ir a pagar" : "Continuar"}</span>
            <ArrowRight className="w-4 h-4" />
          </div>
          <span className="font-mono text-base sm:text-lg font-black tabular-nums">
            ${displayTotal.toFixed(2)}
          </span>
        </button>
      </div>
    </div>
  );
}
