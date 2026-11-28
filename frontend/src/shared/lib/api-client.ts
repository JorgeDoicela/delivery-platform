import type {
    ActiveMenuResponse,
    MenuProductDto,
    BranchCoverageDto,
    BranchCapacityResponse,
    BranchDetailDto,
    BranchDriverDto,
    UpdateBranchHoursRequest,
    UpdateBranchHoursResponse,
    CreateOrderCommand,
    CreateOrderResponse,
    OrderDetailResponse,
    DriverLocationResponse,
    DeliveryRouteResponse,
    KitchenOrderTicketDto,
    PublicTenantsResponse,
    PlatformTenantsResponse,
    CreateTenantCommand,
    CreatedTenantDto,
    ToggleTenantStatusResponse,
    TenantStorefrontConfigDto,
    UpdateTenantStorefrontCommand,
    UpsertProductCommand,
    UpsertProductResponse,
    DriverProfileResponse,
    DriverOrdersResponse,
    DriverOrderDto,
    UpdateDriverStatusRequest,
    UpdateDriverStatusResponse,
    ApiError,
} from "@/shared/types/api";

export function getApiBaseUrl(): string {
    if (typeof window !== "undefined") {
        return process.env.NEXT_PUBLIC_API_URL || "";
    }
    return (
        process.env.INTERNAL_API_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:5005"
    );
}

import {
    ACTIVE_TENANT_STORAGE_KEY,
    DEFAULT_TENANT_SLUG,
    RESERVED_TENANT_SLUGS,
    PLATFORM_HOSTS,
    isPlatformHost,
    getTenantSubdomain,
    getApiClientTenantDomain,
    getApiClientAccessToken,
    getApiClientTenantSlug,
    setApiClientAccessToken,
    setApiClientTenantSlug,
    registerApiClientTokenRefresh,
    refreshApiClientAccessToken,
} from "./tenant-context";
import { isJwtExpired } from "./jwt";

export {
    ACTIVE_TENANT_STORAGE_KEY,
    DEFAULT_TENANT_SLUG,
    RESERVED_TENANT_SLUGS,
    PLATFORM_HOSTS,
    isPlatformHost,
    getTenantSubdomain,
    getApiClientTenantDomain,
    getApiClientAccessToken,
    getApiClientTenantSlug,
    setApiClientAccessToken,
    setApiClientTenantSlug,
    registerApiClientTokenRefresh,
    refreshApiClientAccessToken,
};

function buildHeaders(
    extraHeaders?: Record<string, string>,
    tenantSlugOverride?: string,
    includeJsonContentType = true
): Record<string, string> {
    const slug = tenantSlugOverride || getApiClientTenantSlug();
    const domain = getApiClientTenantDomain();

    const headers: Record<string, string> = {
        ...(includeJsonContentType ? { "Content-Type": "application/json" } : {}),
        ...(slug ? { "X-Tenant-Slug": slug } : {}),
        ...(domain ? { "X-Tenant-Domain": domain } : {}),
        ...extraHeaders,
    };

    const token = getApiClientAccessToken();
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
}

export interface AuthFetchOptions {
    extraHeaders?: Record<string, string>;
    tenantSlugOverride?: string;
    includeJsonContentType?: boolean;
}

/**
 * Ejecuta una petición HTTP con renovación transparente y deduplicada (single-flight) del JWT:
 * 1. Si el accessToken actual ya está expirado, renueva proactivamente antes de salir.
 * 2. Si el servidor responde 401 Unauthorized, fuerza una única rotación de Refresh Token
 *    y reintenta exactamente una vez con el nuevo Bearer token.
 */
export async function fetchWithAuthRefresh(
    url: string,
    init: RequestInit = {},
    options?: AuthFetchOptions
): Promise<Response> {
    const includeJson = options?.includeJsonContentType ?? true;

    const currentToken = getApiClientAccessToken();
    if (currentToken && isJwtExpired(currentToken)) {
        try {
            await refreshApiClientAccessToken(false);
        } catch {
            // Continuar y dejar que el servidor responda o capture el 401
        }
    }

    let response = await fetch(url, {
        ...init,
        headers: buildHeaders(options?.extraHeaders, options?.tenantSlugOverride, includeJson),
    });

    if (response.status === 401) {
        try {
            const refreshedToken = await refreshApiClientAccessToken(true);
            if (refreshedToken) {
                response = await fetch(url, {
                    ...init,
                    headers: buildHeaders(options?.extraHeaders, options?.tenantSlugOverride, includeJson),
                });
            }
        } catch {
            // Devolver el 401 original para manejo estándar
        }
    }

    return response;
}

export class ApiClientError extends Error {
    code: string;
    status: number;

    constructor(message: string, code: string, status: number) {
        super(message);
        this.name = "ApiClientError";
        this.code = code;
        this.status = status;
    }
}

async function handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const errorData: ApiError = {
            code: `HTTP_${response.status}`,
            message: "Ha ocurrido un error inesperado en el servidor.",
        };

        try {
            const json = await response.json();
            if (json.detail) {
                errorData.message = json.detail;
            } else if (json.message) {
                errorData.message = json.message;
            } else if (json.error) {
                errorData.message = json.error;
            } else if (json.title) {
                errorData.message = json.title;
            }

            if (json.code) {
                errorData.code = json.code;
            } else if (json.status) {
                errorData.code = `HTTP_${json.status}`;
            }
        } catch {
            // Usar mensaje predeterminado si no es un payload JSON válido
        }

        throw new ApiClientError(errorData.message, errorData.code, response.status);
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json();
}

export const apiClient = {
    // 0. Multi-Tenant: Directorio público de negocios y configuración de Storefront
    async getPublicTenants(): Promise<PublicTenantsResponse> {
        const res = await fetch(`${getApiBaseUrl()}/api/tenants`, {
            method: "GET",
            headers: buildHeaders(),
            cache: "no-store",
        });
        return handleResponse<PublicTenantsResponse>(res);
    },

    async getPlatformTenants(): Promise<PlatformTenantsResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/tenants/platform`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<PlatformTenantsResponse>(res);
    },

    async createTenant(command: CreateTenantCommand): Promise<CreatedTenantDto> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/tenants`, {
            method: "POST",
            body: JSON.stringify(command),
        });
        return handleResponse<CreatedTenantDto>(res);
    },

    async toggleTenantStatus(
        tenantId: string,
        isActive: boolean
    ): Promise<ToggleTenantStatusResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/tenants/${tenantId}/status`, {
            method: "PATCH",
            body: JSON.stringify({ isActive }),
        });
        return handleResponse<ToggleTenantStatusResponse>(res);
    },

    async getCurrentTenant(tenantSlugOverride?: string): Promise<TenantStorefrontConfigDto> {
        const res = await fetchWithAuthRefresh(
            `${getApiBaseUrl()}/api/tenants/current`,
            {
                method: "GET",
                cache: "no-store",
            },
            { tenantSlugOverride }
        );
        return handleResponse<TenantStorefrontConfigDto>(res);
    },

    async updateTenantStorefront(
        command: UpdateTenantStorefrontCommand
    ): Promise<TenantStorefrontConfigDto> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/tenants/current/storefront`, {
            method: "PUT",
            body: JSON.stringify(command),
        });
        return handleResponse<TenantStorefrontConfigDto>(res);
    },

    async getBranches(): Promise<BranchDetailDto[]> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/branches`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<BranchDetailDto[]>(res);
    },

    async updateBranchOperatingHours(
        branchId: number,
        data: UpdateBranchHoursRequest
    ): Promise<UpdateBranchHoursResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/branches/${branchId}/schedule`, {
            method: "PUT",
            body: JSON.stringify(data),
        });
        return handleResponse<UpdateBranchHoursResponse>(res);
    },

    // 1. Geofencing: Resolución espacial de cobertura y tarifa dinámica por distancia
    async resolveBranch(
        latitude: number,
        longitude: number,
        orderSubtotal?: number
    ): Promise<BranchCoverageDto> {
        const res = await fetch(`${getApiBaseUrl()}/api/geofencing/resolve`, {
            method: "POST",
            headers: buildHeaders(),
            body: JSON.stringify({ latitude, longitude, orderSubtotal }),
        });
        return handleResponse<BranchCoverageDto>(res);
    },

    // 1.1 Capacidad y Throttling por franja de 20 min en Redis con estimación de distancia/modalidad
    async getBranchCapacity(
        branchId: number,
        distanceKm?: number,
        isTakeout = false
    ): Promise<BranchCapacityResponse> {
        const queryParams = new URLSearchParams();
        if (typeof distanceKm === "number" && !Number.isNaN(distanceKm)) {
            queryParams.append("distanceKm", distanceKm.toString());
        }
        if (isTakeout) {
            queryParams.append("isTakeout", "true");
        }
        const queryString = queryParams.toString() ? `?${queryParams.toString()}` : "";
        const res = await fetch(`${getApiBaseUrl()}/api/branches/${branchId}/capacity${queryString}`, {
            method: "GET",
            headers: buildHeaders(),
            cache: "no-store",
        });
        return handleResponse<BranchCapacityResponse>(res);
    },

    // 2. Catálogo: Menú activo y platos más vendidos
    async getActiveMenu(
        includeInactive = false,
        tenantSlugOverride?: string
    ): Promise<ActiveMenuResponse> {
        const query = includeInactive ? "?includeInactive=true" : "";
        const res = await fetch(`${getApiBaseUrl()}/api/catalog/menu${query}`, {
            method: "GET",
            headers: buildHeaders(undefined, tenantSlugOverride),
            cache: "no-store",
        });
        return handleResponse<ActiveMenuResponse>(res);
    },

    async getPopularProducts(
        limit = 8,
        days = 30,
        tenantSlugOverride?: string
    ): Promise<MenuProductDto[]> {
        const params = new URLSearchParams();
        if (limit) params.set("limit", String(limit));
        if (days) params.set("days", String(days));
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`${getApiBaseUrl()}/api/catalog/popular${qs}`, {
            method: "GET",
            headers: buildHeaders(undefined, tenantSlugOverride),
            cache: "no-store",
        });
        return handleResponse<MenuProductDto[]>(res);
    },

    // 3. Órdenes: Creación transaccional con idempotencia
    async createOrder(
        command: CreateOrderCommand,
        idempotencyKey?: string
    ): Promise<CreateOrderResponse> {
        const extra: Record<string, string> = {};
        if (idempotencyKey) {
            extra["Idempotency-Key"] = idempotencyKey;
        }

        const res = await fetchWithAuthRefresh(
            `${getApiBaseUrl()}/api/orders`,
            {
                method: "POST",
                body: JSON.stringify(command),
            },
            { extraHeaders: extra }
        );
        return handleResponse<CreateOrderResponse>(res);
    },

    // 4. Órdenes: Detalle y tracking
    async getOrderById(orderId: string): Promise<OrderDetailResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/orders/${orderId}`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<OrderDetailResponse>(res);
    },

    // 5. Tracking: Posición del repartidor desde Redis
    async getDriverLocation(orderId: string): Promise<DriverLocationResponse> {
        const res = await fetch(
            `${getApiBaseUrl()}/api/tracking/orders/${orderId}/driver-location`,
            {
                method: "GET",
                headers: buildHeaders(),
                cache: "no-store",
            }
        );
        return handleResponse<DriverLocationResponse>(res);
    },

    // 5.1 Tracking: Ruta vial real (OSRM / OpenStreetMap) con caché distribuida en Redis
    async getDeliveryRoute(
        originLat: number,
        originLng: number,
        destLat: number,
        destLng: number
    ): Promise<DeliveryRouteResponse> {
        const params = new URLSearchParams({
            originLat: originLat.toFixed(6),
            originLng: originLng.toFixed(6),
            destLat: destLat.toFixed(6),
            destLng: destLng.toFixed(6),
        });
        const res = await fetch(`${getApiBaseUrl()}/api/v1/tracking/route?${params.toString()}`, {
            method: "GET",
            headers: buildHeaders(),
        });
        return handleResponse<DeliveryRouteResponse>(res);
    },

    // 6. Cocina: Comandas activas FIFO para KDS
    async getActiveKitchenOrders(branchId: number): Promise<KitchenOrderTicketDto[]> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/kitchen/branches/${branchId}/orders`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<KitchenOrderTicketDto[]>(res);
    },

    // 7. Órdenes: Actualización de estado en máquina de estados (soporta asignación de repartidor)
    async updateOrderStatus(
        orderId: string,
        status: number,
        reason?: string,
        driverId?: string | null
    ): Promise<void> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/orders/${orderId}/status`, {
            method: "PUT",
            body: JSON.stringify({
                orderId,
                newStatus: status,
                reason,
                driverId: driverId || undefined,
            }),
        });
        return handleResponse<void>(res);
    },

    // 7.0 Repartidores activos de una sucursal (para asignación desde caja/mostrador)
    async getBranchDrivers(branchId: number): Promise<BranchDriverDto[]> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/drivers/branch/${branchId}`);
        return handleResponse<BranchDriverDto[]>(res);
    },

    // 7.1 Órdenes: Validación o rechazo de transferencia bancaria
    async approveTransferOrder(
        orderId: string,
        isApproved: boolean,
        rejectionReason?: string
    ): Promise<{ orderId: string; newStatus: number; message: string }> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/orders/${orderId}/transfer-approval`, {
            method: "POST",
            body: JSON.stringify({ orderId, isApproved, rejectionReason }),
        });
        return handleResponse<{ orderId: string; newStatus: number; message: string }>(res);
    },

    // 8. Repartidor: Ingesta de geoposición satelital
    async ingestDriverLocation(
        driverId: string,
        orderId: string,
        latitude: number,
        longitude: number,
        heading?: number
    ): Promise<void> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/tracking/driver-location`, {
            method: "POST",
            body: JSON.stringify({ driverId, orderId, latitude, longitude, heading }),
        });
        return handleResponse<void>(res);
    },

    // 9. Catálogo: Conmutar disponibilidad de producto (Stock en tiempo real)
    async toggleProductStatus(
        productId: number,
        isActive: boolean
    ): Promise<{ productId: number; isActive: boolean; productName: string }> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/catalog/products/${productId}/status`, {
            method: "PUT",
            body: JSON.stringify({ productId, isActive }),
        });
        return handleResponse<{ productId: number; isActive: boolean; productName: string }>(res);
    },

    // 10. Catálogo: Crear nuevo producto con su imagen personalizada
    async createProduct(command: UpsertProductCommand): Promise<UpsertProductResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/catalog/products`, {
            method: "POST",
            body: JSON.stringify(command),
        });
        return handleResponse<UpsertProductResponse>(res);
    },

    // 11. Catálogo: Editar producto existente (nombre, descripción, precio, categoría e imagen)
    async updateProduct(
        productId: number,
        command: UpsertProductCommand
    ): Promise<UpsertProductResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/catalog/products/${productId}`, {
            method: "PUT",
            body: JSON.stringify({ ...command, productId }),
        });
        return handleResponse<UpsertProductResponse>(res);
    },

    // 12. Repartidor: Perfil operativo y estado
    async getDriverProfile(): Promise<DriverProfileResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/driver/me`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<DriverProfileResponse>(res);
    },

    // 13. Repartidor: Actualizar disponibilidad y vehículo
    async updateDriverStatus(
        data: UpdateDriverStatusRequest
    ): Promise<UpdateDriverStatusResponse> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/driver/status`, {
            method: "PUT",
            body: JSON.stringify(data),
        });
        return handleResponse<UpdateDriverStatusResponse>(res);
    },

    // 14. Repartidor: Bandejas de pedidos (Activos, Disponibles, Entregados hoy)
    async getDriverOrders(branchId?: number | null, allBranches?: boolean): Promise<DriverOrdersResponse> {
        const params = new URLSearchParams();
        if (allBranches) {
            params.set("allBranches", "true");
        } else if (branchId !== undefined && branchId !== null) {
            params.set("branchId", String(branchId));
        }
        const query = params.toString() ? `?${params.toString()}` : "";
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/driver/orders${query}`, {
            method: "GET",
            cache: "no-store",
        });
        return handleResponse<DriverOrdersResponse>(res);
    },

    // 15. Repartidor: Reclamar / Asignarse comanda lista en cocina
    async claimDriverOrder(orderId: string): Promise<DriverOrderDto> {
        const res = await fetchWithAuthRefresh(`${getApiBaseUrl()}/api/driver/orders/${orderId}/claim`, {
            method: "POST",
        });
        return handleResponse<DriverOrderDto>(res);
    },
};
