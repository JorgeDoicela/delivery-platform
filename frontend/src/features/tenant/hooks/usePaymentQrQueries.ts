"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paymentQrApi, type UpsertPaymentQrPayload } from "../api/paymentQrApi";

export const PAYMENT_QRS_QUERY_KEY = "payment-qrs";

export function useAdminPaymentQrsQuery(tenantSlug?: string | null) {
  return useQuery({
    queryKey: [PAYMENT_QRS_QUERY_KEY, "admin", tenantSlug || "current"],
    queryFn: () =>
      paymentQrApi.list({
        includeInactive: true,
        resolveForCheckout: false,
      }),
  });
}

export function useCreatePaymentQrMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertPaymentQrPayload) => paymentQrApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PAYMENT_QRS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
  });
}

export function useUpdatePaymentQrMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpsertPaymentQrPayload }) =>
      paymentQrApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PAYMENT_QRS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
  });
}

export function useDeletePaymentQrMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => paymentQrApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PAYMENT_QRS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
  });
}
