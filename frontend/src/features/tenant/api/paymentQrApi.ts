import {
  ApiClientError,
  getApiBaseUrl,
  getApiClientAccessToken,
  getApiClientTenantDomain,
  getApiClientTenantSlug,
} from "@/shared/lib/api-client";
import type { GetPaymentQrsResponse, PaymentQrDto } from "@/shared/types/api";

export interface UpsertPaymentQrPayload {
  provider: string;
  label: string;
  branchId: number | null;
  accountHolder?: string | null;
  instructions?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  file?: File | null;
}

export function resolvePaymentQrImageUrl(imageUrl?: string | null): string {
  if (!imageUrl) return "";
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("data:") || imageUrl.startsWith("blob:")) {
    return imageUrl;
  }
  if (imageUrl.startsWith("/uploads/")) {
    return `${getApiBaseUrl()}${imageUrl}`;
  }
  return imageUrl;
}

function buildHeaders(includeJsonContentType: boolean): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }

  const token = getApiClientAccessToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const tenantSlug = getApiClientTenantSlug();
  if (tenantSlug) {
    headers["X-Tenant-Slug"] = tenantSlug;
  }

  const tenantDomain = getApiClientTenantDomain();
  if (tenantDomain) {
    headers["X-Tenant-Domain"] = tenantDomain;
  }

  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = "Error al gestionar los códigos QR de pago.";
    let code = `HTTP_${response.status}`;

    try {
      const json = (await response.json()) as {
        detail?: string;
        message?: string;
        title?: string;
        code?: string;
      };
      message = json.detail || json.message || json.title || message;
      if (json.code) code = json.code;
    } catch {
      // Mantener mensaje por defecto
    }

    throw new ApiClientError(message, code, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function buildFormData(payload: UpsertPaymentQrPayload): FormData {
  const formData = new FormData();
  formData.append("provider", payload.provider.trim());
  formData.append("label", payload.label.trim());

  if (payload.branchId !== null && payload.branchId !== undefined) {
    formData.append("branchId", String(payload.branchId));
  }

  if (payload.accountHolder) {
    formData.append("accountHolder", payload.accountHolder.trim());
  }

  if (payload.instructions) {
    formData.append("instructions", payload.instructions.trim());
  }

  formData.append("displayOrder", String(payload.displayOrder ?? 0));
  formData.append("isActive", String(payload.isActive ?? true));

  if (payload.file) {
    formData.append("file", payload.file);
  }

  return formData;
}

export const paymentQrApi = {
  async list(params?: {
    branchId?: number | null;
    includeInactive?: boolean;
    resolveForCheckout?: boolean;
  }): Promise<PaymentQrDto[]> {
    const query = new URLSearchParams();
    if (params?.branchId !== undefined && params.branchId !== null) {
      query.set("branchId", String(params.branchId));
    }
    if (params?.includeInactive !== undefined) {
      query.set("includeInactive", String(params.includeInactive));
    }
    if (params?.resolveForCheckout !== undefined) {
      query.set("resolveForCheckout", String(params.resolveForCheckout));
    }

    const qs = query.toString();
    const url = `${getApiBaseUrl()}/api/v1/payment-qrs${qs ? `?${qs}` : ""}`;
    const response = await fetch(url, {
      method: "GET",
      headers: buildHeaders(false),
      credentials: "include",
    });

    const data = await handleResponse<GetPaymentQrsResponse>(response);
    return data.items;
  },

  async create(payload: UpsertPaymentQrPayload): Promise<PaymentQrDto> {
    const url = `${getApiBaseUrl()}/api/v1/payment-qrs`;
    const response = await fetch(url, {
      method: "POST",
      headers: buildHeaders(false),
      credentials: "include",
      body: buildFormData(payload),
    });

    return handleResponse<PaymentQrDto>(response);
  },

  async update(id: string, payload: UpsertPaymentQrPayload): Promise<PaymentQrDto> {
    const url = `${getApiBaseUrl()}/api/v1/payment-qrs/${id}`;
    const response = await fetch(url, {
      method: "PUT",
      headers: buildHeaders(false),
      credentials: "include",
      body: buildFormData(payload),
    });

    return handleResponse<PaymentQrDto>(response);
  },

  async remove(id: string): Promise<void> {
    const url = `${getApiBaseUrl()}/api/v1/payment-qrs/${id}`;
    const response = await fetch(url, {
      method: "DELETE",
      headers: buildHeaders(false),
      credentials: "include",
    });

    return handleResponse<void>(response);
  },
};
