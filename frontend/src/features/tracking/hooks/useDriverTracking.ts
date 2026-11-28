'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  apiClient,
  getApiClientAccessToken,
  refreshApiClientAccessToken,
} from '@/shared/lib/api-client';
import { isJwtExpired } from '@/shared/lib/jwt';
import { useAuthStore } from '@/features/auth';
import { useTenantStore } from '@/features/tenant';
import {
  isNativeAndroidTrackingSupported,
  startNativeBackgroundTracking,
  stopNativeBackgroundTracking,
  subscribeNativeLocationUpdates,
  updateNativeTrackingSession,
} from '../lib/nativeDriverLocation';

export type DriverGpsMode = 'idle' | 'native-background' | 'web-foreground' | 'simulating' | 'error';

export interface DriverPosition {
  latitude: number;
  longitude: number;
  heading?: number;
}

interface UseDriverTrackingProps {
  orderId: string;
  driverId?: string;
  isActive: boolean;
  destinationLat?: number;
  destinationLng?: number;
  branchName?: string;
}

const ALLOW_DEV_SIMULATION = process.env.NODE_ENV !== 'production';

function resolveApiBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL || '').trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://localhost:5005';
}

export function useDriverTracking({
  orderId,
  driverId: explicitDriverId,
  isActive,
  destinationLat,
  destinationLng,
  branchName,
}: UseDriverTrackingProps) {
  const authUserId = useAuthStore((s) => s.user?.id);
  const accessToken = useAuthStore((s) => s.accessToken);
  const tenantSlug = useTenantStore((s) => s.tenantSlug);
  const driverId = explicitDriverId || authUserId || '';

  const [currentPosition, setCurrentPosition] = useState<DriverPosition | null>(null);
  const [lastSentAt, setLastSentAt] = useState<Date | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isNativeRunning, setIsNativeRunning] = useState(false);
  const [useSimulation, setUseSimulation] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const nativeActiveRef = useRef(false);

  const effectiveSimulation = ALLOW_DEV_SIMULATION && useSimulation;
  const canTrack = isActive && Boolean(orderId) && Boolean(driverId);

  const sendLocationFromWeb = useCallback(
    async (lat: number, lng: number, heading?: number) => {
      if (!orderId || !driverId || !isActive) return;
      setIsSending(true);
      try {
        await apiClient.ingestDriverLocation(driverId, orderId, lat, lng, heading);
        setLastSentAt(new Date());
      } catch {
        // Error de red temporal al enviar posición
      } finally {
        setIsSending(false);
      }
    },
    [orderId, driverId, isActive]
  );

  // 1. Modo Nativo Android (Foreground Service) o Web Geolocation API
  useEffect(() => {
    if (!canTrack || effectiveSimulation) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (nativeActiveRef.current) {
        nativeActiveRef.current = false;
        void stopNativeBackgroundTracking();
      }
      return;
    }

    let cancelled = false;

    // 1A. Ruta Nativa Android (Capacitor Foreground Service: sobrevive a Waze/Maps y pantalla apagada)
    if (isNativeAndroidTrackingSupported()) {
      let unsubscribe: (() => void) | null = null;

      const bootNativeTracking = async () => {
        try {
          let token = getApiClientAccessToken() || accessToken || '';
          if (token && isJwtExpired(token)) {
            token = (await refreshApiClientAccessToken(true)) || token;
          }

          unsubscribe = await subscribeNativeLocationUpdates(
            (event) => {
              if (cancelled) return;
              setGpsError(null);
              setCurrentPosition({
                latitude: event.latitude,
                longitude: event.longitude,
                heading: event.heading,
              });
            },
            (syncEvent) => {
              if (cancelled) return;
              setLastSentAt(new Date(syncEvent.syncedAt));
            }
          );

          const started = await startNativeBackgroundTracking({
            apiBaseUrl: resolveApiBaseUrl(),
            accessToken: token,
            tenantSlug: tenantSlug || undefined,
            driverId,
            orderId,
            intervalMs: 4000,
            notificationTitle: branchName ? `Reparto en curso · ${branchName}` : 'Reparto en curso',
            notificationBody: 'Compartiendo ubicación en tiempo real con el cliente.',
          });

          if (!cancelled) {
            nativeActiveRef.current = started;
            setIsNativeRunning(started);
            setGpsError(started ? null : 'No se pudo iniciar el servicio GPS en segundo plano.');
          }
        } catch (err: unknown) {
          if (!cancelled) {
            setIsNativeRunning(false);
            setGpsError(
              err instanceof Error && err.message
                ? err.message
                : 'Permiso de ubicación denegado. Actívalo en los ajustes del teléfono.'
            );
          }
        }
      };

      void bootNativeTracking();

      return () => {
        cancelled = true;
        if (unsubscribe) {
          unsubscribe();
        }
        if (nativeActiveRef.current) {
          nativeActiveRef.current = false;
          void stopNativeBackgroundTracking();
        }
      };
    }

    // 1B. Ruta Web / PWA (primer plano)
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          const { latitude, longitude, heading } = pos.coords;
          const safeHeading =
            typeof heading === 'number' && Number.isFinite(heading) && heading >= 0
              ? heading
              : undefined;
          setGpsError(null);
          setCurrentPosition({
            latitude,
            longitude,
            heading: safeHeading,
          });
          void sendLocationFromWeb(latitude, longitude, safeHeading);
        },
        (geoErr) => {
          if (cancelled) return;
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            setGpsError('Permiso de ubicación denegado en el navegador.');
          } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
            setGpsError('Señal GPS no disponible en este momento.');
          } else {
            setGpsError('Tiempo de espera agotado al obtener señal GPS.');
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 15000,
        }
      );
    }

    return () => {
      cancelled = true;
      if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [canTrack, orderId, driverId, effectiveSimulation, sendLocationFromWeb, branchName, accessToken, tenantSlug]);

  // 2. Mantener sincronizado el JWT renovado en el Foreground Service nativo sin reiniciar el GPS
  useEffect(() => {
    if (!nativeActiveRef.current || !accessToken || !orderId || !driverId) return;
    void updateNativeTrackingSession({
      apiBaseUrl: resolveApiBaseUrl(),
      accessToken,
      tenantSlug: tenantSlug || undefined,
      driverId,
      orderId,
    });
  }, [accessToken, tenantSlug, driverId, orderId]);

  // 3. Simulación manual exclusiva de entorno de desarrollo (nunca en producción)
  useEffect(() => {
    if (!canTrack || !effectiveSimulation) return;

    const targetLat = typeof destinationLat === 'number' ? destinationLat : -0.1782;
    const targetLng = typeof destinationLng === 'number' ? destinationLng : -78.4845;

    const tick = () => {
      setGpsError(null);
      setCurrentPosition((prev) => {
        const base = prev ?? {
          latitude: targetLat - 0.004,
          longitude: targetLng - 0.004,
          heading: 45,
        };
        const step = 0.0003;
        const dLat = targetLat - base.latitude;
        const dLng = targetLng - base.longitude;
        const dist = Math.hypot(dLat, dLng);

        if (dist < 0.0001) {
          return base;
        }

        const nextLat = base.latitude + (dLat / dist) * step;
        const nextLng = base.longitude + (dLng / dist) * step;
        const rawHeading = (Math.atan2(dLng, dLat) * 180) / Math.PI;
        const nextHeading = (rawHeading + 360) % 360;

        void sendLocationFromWeb(nextLat, nextLng, nextHeading);

        return {
          latitude: nextLat,
          longitude: nextLng,
          heading: nextHeading,
        };
      });
    };

    const initialTimer = setTimeout(tick, 0);
    const interval = setInterval(tick, 4000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [canTrack, effectiveSimulation, destinationLat, destinationLng, sendLocationFromWeb]);

  const supportsWebGeolocation =
    typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const effectiveGpsError =
    !canTrack || effectiveSimulation
      ? null
      : !isNativeAndroidTrackingSupported() && !supportsWebGeolocation
        ? 'Este dispositivo no soporta geolocalización web.'
        : gpsError;

  const gpsMode: DriverGpsMode = !canTrack
    ? 'idle'
    : effectiveSimulation
      ? 'simulating'
      : effectiveGpsError
        ? 'error'
        : isNativeRunning
          ? 'native-background'
          : 'web-foreground';

  return {
    currentPosition,
    lastSentAt,
    isSending,
    gpsMode,
    gpsError: effectiveGpsError,
    canSimulate: ALLOW_DEV_SIMULATION,
    useSimulation: effectiveSimulation,
    setUseSimulation,
  };
}
