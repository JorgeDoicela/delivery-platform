"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { useCartStore } from "../store/useCartStore";
import { useAuthStore, UserRole, isUserInRole } from "@/features/auth";
import { useIsMounted } from "@/shared/hooks/useIsMounted";
import { useSmartScrollHeader } from "@/shared/hooks/useSmartScrollHeader";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";
import { formatCurrency } from "@/shared/lib/utils";

const HIDDEN_ROUTE_PATTERN =
  /(?:^|\/)(?:checkout|finalizar-pedido|login|registro|pedidos|rastreo|track|mi-cuenta|cuenta)(?:\/|$)/i;

export function FloatingCartBar() {
  const pathname = usePathname() || "";
  const isMounted = useIsMounted();
  const routes = useTenantRoutes();
  const { isVisible: isHeaderVisible } = useSmartScrollHeader({
    threshold: 15,
    pinThreshold: 76,
  });

  const user = useAuthStore((s) => s.user);
  const itemCount = useCartStore((s) => s.getItemCount());
  const subtotal = useCartStore((s) => s.getSubtotal());
  const isCartOpen = useCartStore((s) => s.isCartOpen);
  const openCart = useCartStore((s) => s.openCart);

  const isStaffOrAdmin =
    isMounted &&
    (isUserInRole(user, UserRole.SuperAdmin) ||
      isUserInRole(user, UserRole.TenantAdmin) ||
      isUserInRole(user, UserRole.BranchManager) ||
      isUserInRole(user, UserRole.KitchenStaff) ||
      isUserInRole(user, UserRole.Cashier) ||
      isUserInRole(user, UserRole.Driver));

  // Solo aparece dentro de una tienda activa cuando el header superior se ocultó al bajar
  if (
    !isMounted ||
    routes.isPlatformRoot ||
    isHeaderVisible ||
    isStaffOrAdmin ||
    itemCount === 0 ||
    isCartOpen ||
    HIDDEN_ROUTE_PATTERN.test(pathname)
  ) {
    return null;
  }

  return (
    <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 px-3 pointer-events-none print:hidden">
      <button
        type="button"
        onClick={openCart}
        aria-label={`Ver y confirmar pedido (${itemCount} ${
          itemCount === 1 ? "producto" : "productos"
        }, subtotal ${formatCurrency(subtotal)})`}
        className="pointer-events-auto inline-flex items-center justify-between gap-3 sm:gap-5 h-12 sm:h-13 min-w-[232px] sm:min-w-[320px] max-w-[calc(100vw-2rem)] sm:max-w-md px-3.5 sm:px-5 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white shadow-xl shadow-brand-primary/25 transition-all duration-200 hover:scale-[1.02] active:scale-95 cursor-pointer animate-in fade-in slide-in-from-bottom-4"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="min-w-7 h-7 px-2 rounded-full bg-white text-brand-primary text-xs sm:text-sm font-black font-mono tabular-nums flex items-center justify-center shrink-0">
            {itemCount}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black uppercase tracking-wider font-display truncate">
            <Check className="w-4 h-4 stroke-[3] shrink-0" />
            <span>Ver Pedido</span>
          </span>
        </span>

        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black font-mono tabular-nums shrink-0">
          <span>{formatCurrency(subtotal)}</span>
          <ArrowRight className="w-4 h-4 stroke-[2.5]" />
        </span>
      </button>
    </div>
  );
}
