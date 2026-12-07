"use client";

import React, { useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useCurrentTenantQuery } from "@/features/tenant";
import { useTenantStore } from "@/features/tenant/store/useTenantStore";
import { useCartStore } from "@/features/cart";
import { useIsMounted } from "@/shared/hooks/useIsMounted";
import {
  normalizeBranchKey,
  resolveTenantLanding,
  type TenantBranchSummary,
} from "@/features/tenant/landings";

interface RestaurantStorefrontViewProps {
  initialSlug?: string;
  initialBranchId?: number | string;
}

function findMatchingBranch(
  branches: TenantBranchSummary[],
  selector?: number | string | null
): TenantBranchSummary | null {
  if (!selector || branches.length === 0) return null;
  const raw = String(selector).trim();
  if (!raw) return null;

  const numericId = Number(raw);
  const normalizedSelector = normalizeBranchKey(raw);

  return (
    branches.find(
      (b) =>
        (Number.isFinite(numericId) && b.id === numericId) ||
        normalizeBranchKey(b.name) === normalizedSelector ||
        b.name.toLowerCase().includes(raw.toLowerCase())
    ) ?? null
  );
}

function BranchSync({
  initialBranchId,
  branches,
}: {
  initialBranchId?: number | string;
  branches: TenantBranchSummary[];
}) {
  const searchParams = useSearchParams();
  const queryBranch = searchParams?.get("branch") || searchParams?.get("sucursal");
  const setBranch = useCartStore((s) => s.setBranch);
  const currentBranchId = useCartStore((s) => s.branchId);

  useEffect(() => {
    const found = findMatchingBranch(branches, initialBranchId || queryBranch);
    if (found && found.id !== currentBranchId) {
      setBranch(found.id, found.name);
    }
  }, [initialBranchId, queryBranch, branches, currentBranchId, setBranch]);

  return null;
}

export function RestaurantStorefrontView({
  initialSlug,
  initialBranchId,
}: RestaurantStorefrontViewProps) {
  const setTenantSlug = useTenantStore((s) => s.setTenantSlug);
  const currentSlug = useTenantStore((s) => s.tenantSlug);
  const isMounted = useIsMounted();
  const rawSelectedBranchId = useCartStore((s) => s.branchId);
  const selectedBranchId = isMounted ? rawSelectedBranchId : null;

  useEffect(() => {
    if (initialSlug && initialSlug !== currentSlug) {
      setTenantSlug(initialSlug);
    }
  }, [initialSlug, currentSlug, setTenantSlug]);

  const { data: tenant } = useCurrentTenantQuery(initialSlug);
  const branches = useMemo(() => tenant?.branches ?? [], [tenant?.branches]);

  const activeBranch = useMemo<TenantBranchSummary | null>(() => {
    return (
      findMatchingBranch(branches, initialBranchId) ??
      findMatchingBranch(branches, selectedBranchId) ??
      branches.find((b) => b.isActive) ??
      branches[0] ??
      null
    );
  }, [branches, initialBranchId, selectedBranchId]);

  const { Component: LandingComponent } = useMemo(
    () =>
      resolveTenantLanding({
        tenantSlug: tenant?.slug ?? initialSlug,
        activeBranch,
        templateId: tenant?.landingLayoutTemplate,
      }),
    [tenant?.slug, initialSlug, activeBranch, tenant?.landingLayoutTemplate]
  );

  return (
    <>
      <Suspense fallback={null}>
        <BranchSync initialBranchId={initialBranchId} branches={branches} />
      </Suspense>
      <LandingComponent tenant={tenant} activeBranch={activeBranch} />
    </>
  );
}
