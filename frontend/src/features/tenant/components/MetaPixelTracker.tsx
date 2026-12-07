"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { RESERVED_TENANT_SLUGS } from "../constants";
import { useCurrentTenantQuery } from "../hooks/useTenantQueries";
import { useCartStore } from "@/features/cart";
import { useAuthStore, UserRole, isUserInRole } from "@/features/auth";
import { useIsMounted } from "@/shared/hooks/useIsMounted";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";
import {
  resolveActiveMetaPixelId,
  setActiveMetaPixelContext,
  trackMetaPixelEvent,
} from "@/shared/lib/meta-pixel";

export function MetaPixelTracker() {
  const pathname = usePathname() || "/";
  const isMounted = useIsMounted();
  const lastTrackedRef = useRef<string | null>(null);

  const rawSlug = pathname.split("/").filter(Boolean)[0];
  const activeSlug =
    rawSlug && !RESERVED_TENANT_SLUGS.has(rawSlug.toLowerCase())
      ? rawSlug
      : undefined;

  const { data: tenant } = useCurrentTenantQuery(activeSlug);
  const routes = useTenantRoutes(activeSlug || tenant?.slug);
  const branchId = useCartStore((s) => s.branchId);
  const user = useAuthStore((s) => s.user);

  const isStaffOrAdmin =
    isMounted &&
    (isUserInRole(user, UserRole.SuperAdmin) ||
      isUserInRole(user, UserRole.TenantAdmin) ||
      isUserInRole(user, UserRole.BranchManager) ||
      isUserInRole(user, UserRole.KitchenStaff) ||
      isUserInRole(user, UserRole.Cashier) ||
      isUserInRole(user, UserRole.Driver));

  const activePixelId = resolveActiveMetaPixelId(tenant, branchId);

  useEffect(() => {
    if (!isMounted || routes.isPlatformRoot || isStaffOrAdmin || !activePixelId) {
      setActiveMetaPixelContext(null, tenant?.currencyCode);
      return;
    }

    setActiveMetaPixelContext(activePixelId, tenant?.currencyCode);

    const dedupKey = `${activePixelId}:${pathname}`;
    if (lastTrackedRef.current === dedupKey) {
      return;
    }

    if (trackMetaPixelEvent(activePixelId, "PageView")) {
      lastTrackedRef.current = dedupKey;
    }
  }, [isMounted, routes.isPlatformRoot, isStaffOrAdmin, activePixelId, pathname, tenant?.currencyCode]);

  return null;
}
