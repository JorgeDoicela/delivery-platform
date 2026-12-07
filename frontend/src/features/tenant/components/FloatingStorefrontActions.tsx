"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useAuthStore, UserRole, isUserInRole } from "@/features/auth";
import { useCartStore } from "@/features/cart";
import { useIsMounted } from "@/shared/hooks/useIsMounted";
import { useSmartScrollHeader } from "@/shared/hooks/useSmartScrollHeader";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";
import { FloatingPwaInstallButton } from "./FloatingPwaInstallButton";
import { FloatingWhatsAppButton } from "./FloatingWhatsAppButton";

export function FloatingStorefrontActions() {
  const pathname = usePathname() || "";
  const isMounted = useIsMounted();
  const routes = useTenantRoutes();
  const user = useAuthStore((s) => s.user);
  const itemCount = useCartStore((s) => s.getItemCount());
  const isCartOpen = useCartStore((s) => s.isCartOpen);
  const { isVisible: isHeaderVisible } = useSmartScrollHeader({
    threshold: 15,
    pinThreshold: 76,
  });

  const isCheckoutRoute = /(?:^|\/)checkout(?:\/|$)/i.test(pathname);

  const isStaffOrAdmin =
    isMounted &&
    (isUserInRole(user, UserRole.SuperAdmin) ||
      isUserInRole(user, UserRole.TenantAdmin) ||
      isUserInRole(user, UserRole.BranchManager) ||
      isUserInRole(user, UserRole.KitchenStaff) ||
      isUserInRole(user, UserRole.Cashier) ||
      isUserInRole(user, UserRole.Driver));

  if (isStaffOrAdmin || isCheckoutRoute) {
    return null;
  }

  // En móvil (< sm), cuando la barra flotante del carrito aparece abajo, elevamos WhatsApp/PWA para cero colisiones
  const isFloatingCartVisible =
    isMounted &&
    !routes.isPlatformRoot &&
    !isHeaderVisible &&
    itemCount > 0 &&
    !isCartOpen;

  const mobileBottomClass = isFloatingCartVisible
    ? "bottom-[76px]"
    : isHeaderVisible
    ? "bottom-[64px]"
    : "bottom-4";

  return (
    <aside
      aria-label="Acciones rápidas flotantes"
      className={`fixed ${mobileBottomClass} right-3 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-2 sm:gap-2.5 select-none print:hidden pointer-events-none transition-[bottom] duration-300 ease-out`}
    >
      <FloatingPwaInstallButton />
      <div className="pointer-events-auto">
        <FloatingWhatsAppButton isEmbedded />
      </div>
    </aside>
  );
}
