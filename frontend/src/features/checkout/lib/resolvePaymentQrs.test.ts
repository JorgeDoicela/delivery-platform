import { describe, it, expect } from "vitest";
import { resolvePaymentQrsForBranch } from "./resolvePaymentQrs";
import type { PaymentQrDto } from "@/shared/types/api";

function makeQr(overrides: Partial<PaymentQrDto> = {}): PaymentQrDto {
  return {
    id: overrides.id ?? "qr-1",
    branchId: overrides.branchId ?? null,
    branchName: overrides.branchName ?? null,
    provider: overrides.provider ?? "Deuna",
    label: overrides.label ?? "Deuna Principal",
    accountHolder: overrides.accountHolder ?? "La Granjita",
    instructions: overrides.instructions ?? null,
    imageUrl: overrides.imageUrl ?? "/uploads/payment-qrs/t1/qr.png",
    displayOrder: overrides.displayOrder ?? 0,
    isActive: overrides.isActive ?? true,
    createdAt: overrides.createdAt ?? "2026-11-28T00:00:00Z",
    updatedAt: overrides.updatedAt ?? "2026-11-28T00:00:00Z",
  };
}

describe("resolvePaymentQrsForBranch", () => {
  it("prioriza los QRs activos asignados a la sucursal seleccionada", () => {
    const qrs = [
      makeQr({ id: "global-1", branchId: null }),
      makeQr({ id: "branch-10-a", branchId: 10, branchName: "Matriz Norte" }),
      makeQr({ id: "branch-20", branchId: 20, branchName: "Sucursal Sur" }),
    ];

    const result = resolvePaymentQrsForBranch(qrs, 10);
    expect(result.map((q) => q.id)).toEqual(["branch-10-a"]);
  });

  it("hereda los QRs globales cuando la sucursal no tiene QRs propios activos", () => {
    const qrs = [
      makeQr({ id: "global-1", branchId: null }),
      makeQr({ id: "branch-10-inactive", branchId: 10, isActive: false }),
      makeQr({ id: "branch-20", branchId: 20 }),
    ];

    const result = resolvePaymentQrsForBranch(qrs, 10);
    expect(result.map((q) => q.id)).toEqual(["global-1"]);
  });

  it("retorna solo QRs globales activos cuando aún no hay sucursal seleccionada", () => {
    const qrs = [
      makeQr({ id: "global-active", branchId: null, isActive: true }),
      makeQr({ id: "global-inactive", branchId: null, isActive: false }),
      makeQr({ id: "branch-10", branchId: 10, isActive: true }),
    ];

    const result = resolvePaymentQrsForBranch(qrs, null);
    expect(result.map((q) => q.id)).toEqual(["global-active"]);
  });

  it("retorna lista vacía cuando no hay QRs configurados", () => {
    expect(resolvePaymentQrsForBranch(undefined, 10)).toEqual([]);
    expect(resolvePaymentQrsForBranch([], 10)).toEqual([]);
  });
});
