import type { PaymentQrDto } from "@/shared/types/api";

/**
 * Resuelve los códigos QR aplicables en el checkout según la sucursal activa.
 * Regla sincronizada con PaymentQrResolutionPolicy en backend:
 * 1. Solo considera QRs activos.
 * 2. Si existe al menos un QR asignado específicamente a la sucursal activa, prioriza esos.
 * 3. De lo contrario, hereda los QRs globales de la marca (branchId === null).
 */
export function resolvePaymentQrsForBranch(
  qrCodes: PaymentQrDto[] | undefined | null,
  branchId: number | null | undefined
): PaymentQrDto[] {
  if (!qrCodes || qrCodes.length === 0) {
    return [];
  }

  const active = qrCodes.filter((q) => q.isActive);
  if (active.length === 0) {
    return [];
  }

  if (typeof branchId === "number" && branchId > 0) {
    const branchSpecific = active.filter((q) => q.branchId === branchId);
    if (branchSpecific.length > 0) {
      return branchSpecific;
    }
  }

  return active.filter((q) => q.branchId === null);
}
