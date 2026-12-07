import { describe, it, expect } from "vitest";
import {
  normalizeBranchKey,
  type TenantBranchSummary,
  type TenantLandingComponent,
} from "./types";
import { resolveTenantLanding } from "./registry";

const StubBranchByIdLanding: TenantLandingComponent = () => null;
const StubBranchBySlugLanding: TenantLandingComponent = () => null;
const StubTenantLanding: TenantLandingComponent = () => null;
const StubClassicTemplate: TenantLandingComponent = () => null;
const StubSteakhouseTemplate: TenantLandingComponent = () => null;
const StubUrbanTemplate: TenantLandingComponent = () => null;

const mockTemplates = {
  "asadero-clasico": StubClassicTemplate,
  "steakhouse-gourmet": StubSteakhouseTemplate,
  "fast-casual-urbano": StubUrbanTemplate,
};

const mockBranch: TenantBranchSummary = {
  id: 1,
  name: "Guamaní",
  address: "Clodoveo Carrión, Sector Guamaní",
  phone: "+593999773825",
  openingTime: "11:30",
  closingTime: "21:30",
  maxOrdersPerSlot: 15,
  latitude: -0.33228,
  longitude: -78.557082,
  isActive: true,
};

describe("normalizeBranchKey", () => {
  it("normaliza tildes, espacios y mayúsculas a slug limpio", () => {
    expect(normalizeBranchKey("Guamaní")).toBe("guamani");
    expect(normalizeBranchKey("Matriz Cumbayá #2")).toBe("matriz-cumbaya-2");
    expect(normalizeBranchKey("  Norte / El Inca  ")).toBe("norte-el-inca");
  });
});

describe("resolveTenantLanding", () => {
  it("prioriza override por Tenant + BranchId sobre cualquier otro nivel", () => {
    const resolved = resolveTenantLanding({
      tenantSlug: "la-granjita",
      activeBranch: mockBranch,
      templateId: "steakhouse-gourmet",
      branchLandings: {
        "la-granjita:1": StubBranchByIdLanding,
        "la-granjita:guamani": StubBranchBySlugLanding,
      },
      tenantLandings: {
        "la-granjita": StubTenantLanding,
      },
      templateLandings: mockTemplates,
    });

    expect(resolved.source).toBe("custom-branch");
    expect(resolved.key).toBe("la-granjita:1");
    expect(resolved.Component).toBe(StubBranchByIdLanding);
  });

  it("resuelve override por Tenant + nombre normalizado de sucursal cuando no hay clave por ID", () => {
    const resolved = resolveTenantLanding({
      tenantSlug: "la-granjita",
      activeBranch: mockBranch,
      templateId: "steakhouse-gourmet",
      branchLandings: {
        "la-granjita:guamani": StubBranchBySlugLanding,
      },
      tenantLandings: {
        "la-granjita": StubTenantLanding,
      },
      templateLandings: mockTemplates,
    });

    expect(resolved.source).toBe("custom-branch");
    expect(resolved.key).toBe("la-granjita:guamani");
    expect(resolved.Component).toBe(StubBranchBySlugLanding);
  });

  it("resuelve override por Tenant cuando no existe override de sucursal", () => {
    const resolved = resolveTenantLanding({
      tenantSlug: "la-granjita",
      activeBranch: mockBranch,
      templateId: "fast-casual-urbano",
      branchLandings: {},
      tenantLandings: {
        "la-granjita": StubTenantLanding,
      },
      templateLandings: mockTemplates,
    });

    expect(resolved.source).toBe("custom-tenant");
    expect(resolved.key).toBe("la-granjita");
    expect(resolved.Component).toBe(StubTenantLanding);
  });

  it("resuelve la plantilla de BD cuando no existen overrides en código", () => {
    const resolved = resolveTenantLanding({
      tenantSlug: "brasas-del-valle",
      activeBranch: mockBranch,
      templateId: "steakhouse-gourmet",
      branchLandings: {},
      tenantLandings: {},
      templateLandings: mockTemplates,
    });

    expect(resolved.source).toBe("template");
    expect(resolved.key).toBe("steakhouse-gourmet");
    expect(resolved.Component).toBe(StubSteakhouseTemplate);
  });

  it("usa asadero-clasico como fallback seguro ante plantilla desconocida o nula", () => {
    const resolved = resolveTenantLanding({
      tenantSlug: "nuevo-local",
      activeBranch: null,
      templateId: "plantilla-inexistente",
      branchLandings: {},
      tenantLandings: {},
      templateLandings: mockTemplates,
    });

    expect(resolved.source).toBe("template");
    expect(resolved.key).toBe("asadero-clasico");
    expect(resolved.Component).toBe(StubClassicTemplate);
  });
});
