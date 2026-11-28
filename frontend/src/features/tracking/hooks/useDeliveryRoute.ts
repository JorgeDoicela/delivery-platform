"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/api-client";
import type { DeliveryRouteResponse } from "@/shared/types/api";

interface RoutePoint {
  latitude: number;
  longitude: number;
}

function roundCoord(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function useDeliveryRoute(
  origin?: RoutePoint | null,
  destination?: RoutePoint | null
) {
  const hasPoints =
    Boolean(origin && destination) &&
    Number.isFinite(origin!.latitude) &&
    Number.isFinite(origin!.longitude) &&
    Number.isFinite(destination!.latitude) &&
    Number.isFinite(destination!.longitude);

  const oLat = hasPoints ? roundCoord(origin!.latitude) : null;
  const oLng = hasPoints ? roundCoord(origin!.longitude) : null;
  const dLat = hasPoints ? roundCoord(destination!.latitude) : null;
  const dLng = hasPoints ? roundCoord(destination!.longitude) : null;

  return useQuery<DeliveryRouteResponse>({
    queryKey: ["delivery-route", oLat, oLng, dLat, dLng],
    queryFn: () => apiClient.getDeliveryRoute(oLat!, oLng!, dLat!, dLng!),
    enabled: hasPoints,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    placeholderData: (previous) => previous,
  });
}
