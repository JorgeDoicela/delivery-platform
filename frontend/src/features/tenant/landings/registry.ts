"use client";

import React from "react";
import dynamic from "next/dynamic";
import { AsaderoClassicLandingLayout } from "@/features/tenant/layouts/AsaderoClassicLandingLayout";
import { LandingSkeleton } from "./LandingSkeleton";
import {
  normalizeBranchKey,
  type LandingTemplateId,
  type ResolvedLandingEntry,
  type TenantBranchSummary,
  type TenantLandingComponent,
  type TenantLandingProps,
} from "./types";

/**
 * Envuelve una landing personalizada o plantilla secundaria con carga diferida (code splitting)
 * para impedir que el bundle de un comercio impacte la carga de otros establecimientos.
 */
export function createLazyLanding(
  loader: () => Promise<{ default: TenantLandingComponent } | TenantLandingComponent>
): TenantLandingComponent {
  return dynamic<TenantLandingProps>(loader, {
    loading: () => React.createElement(LandingSkeleton),
  });
}

/**
 * Plantillas reutilizables seleccionables desde /admin/personalizacion (landingLayoutTemplate).
 */
export const TEMPLATE_LANDINGS: Readonly<Record<string, TenantLandingComponent>> = {
  "asadero-clasico": AsaderoClassicLandingLayout,
  "steakhouse-gourmet": createLazyLanding(() =>
    import("@/features/tenant/layouts/SteakhouseGourmetLandingLayout").then(
      (mod) => mod.SteakhouseGourmetLandingLayout
    )
  ),
  "fast-casual-urbano": createLazyLanding(() =>
    import("@/features/tenant/layouts/FastCasualUrbanLandingLayout").then(
      (mod) => mod.FastCasualUrbanLandingLayout
    )
  ),
};

/**
 * Landings 100% a medida por código asociadas al slug de un comercio.
 * Ejemplo:
 *   "la-granjita": createLazyLanding(() => import("./custom/la-granjita/LaGranjitaLanding")),
 */
export const CUSTOM_TENANT_LANDINGS: Readonly<Record<string, TenantLandingComponent>> = {};

/**
 * Landings 100% a medida por código asociadas a una sucursal específica de un comercio.
 * Acepta clave por ID numérico (`"{slug}:{branchId}"`) o por slug normalizado del nombre
 * (`"{slug}:{normalizeBranchKey(branch.name)}"`, ej. `"la-granjita:guamani"`).
 *
 * Ejemplo:
 *   "la-granjita:guamani": createLazyLanding(() => import("./custom/la-granjita/branches/GuamaniBranchLanding")),
 */
export const CUSTOM_BRANCH_LANDINGS: Readonly<Record<string, TenantLandingComponent>> = {};

export interface ResolveTenantLandingParams {
  tenantSlug?: string | null;
  activeBranch?: TenantBranchSummary | null;
  templateId?: LandingTemplateId | null;
  branchLandings?: Readonly<Record<string, TenantLandingComponent>>;
  tenantLandings?: Readonly<Record<string, TenantLandingComponent>>;
  templateLandings?: Readonly<Record<string, TenantLandingComponent>>;
}

/**
 * Resuelve el componente de landing con prioridad determinística:
 * 1. Override por Tenant + Sucursal (ID numérico o nombre normalizado)
 * 2. Override por Tenant (slug)
 * 3. Plantilla configurable en BD (landingLayoutTemplate) con fallback a "asadero-clasico"
 */
export function resolveTenantLanding({
  tenantSlug,
  activeBranch,
  templateId,
  branchLandings = CUSTOM_BRANCH_LANDINGS,
  tenantLandings = CUSTOM_TENANT_LANDINGS,
  templateLandings = TEMPLATE_LANDINGS,
}: ResolveTenantLandingParams): ResolvedLandingEntry {
  const cleanSlug = tenantSlug?.trim().toLowerCase() ?? "";

  if (cleanSlug && activeBranch) {
    const idKey = `${cleanSlug}:${activeBranch.id}`;
    if (branchLandings[idKey]) {
      return {
        Component: branchLandings[idKey],
        source: "custom-branch",
        key: idKey,
      };
    }

    const normalizedName = normalizeBranchKey(activeBranch.name);
    if (normalizedName) {
      const slugKey = `${cleanSlug}:${normalizedName}`;
      if (branchLandings[slugKey]) {
        return {
          Component: branchLandings[slugKey],
          source: "custom-branch",
          key: slugKey,
        };
      }
    }
  }

  if (cleanSlug && tenantLandings[cleanSlug]) {
    return {
      Component: tenantLandings[cleanSlug],
      source: "custom-tenant",
      key: cleanSlug,
    };
  }

  const normalizedTemplate = templateId?.trim().toLowerCase() || "asadero-clasico";
  const resolvedTemplate = templateLandings[normalizedTemplate]
    ? normalizedTemplate
    : "asadero-clasico";

  return {
    Component: templateLandings[resolvedTemplate] ?? AsaderoClassicLandingLayout,
    source: "template",
    key: resolvedTemplate,
  };
}
