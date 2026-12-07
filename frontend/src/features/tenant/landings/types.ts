import type { ComponentType } from "react";
import type { TenantStorefrontConfigDto } from "@/shared/types/api";

export type TenantBranchSummary = NonNullable<
  TenantStorefrontConfigDto["branches"]
>[number];

export interface TenantLandingProps {
  tenant: TenantStorefrontConfigDto | null | undefined;
  activeBranch?: TenantBranchSummary | null;
}

export type TenantLandingComponent = ComponentType<TenantLandingProps>;

export type LandingTemplateId =
  | "asadero-clasico"
  | "steakhouse-gourmet"
  | "fast-casual-urbano"
  | (string & {});

export type LandingResolutionSource =
  | "custom-branch"
  | "custom-tenant"
  | "template";

export interface ResolvedLandingEntry {
  Component: TenantLandingComponent;
  source: LandingResolutionSource;
  key: string;
}

/**
 * Normaliza el nombre de una sucursal a un identificador estable tipo slug
 * (sin tildes, minúsculas, separado por guiones). Ejemplo: "Guamaní" -> "guamani".
 */
export function normalizeBranchKey(branchName: string): string {
  return branchName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
