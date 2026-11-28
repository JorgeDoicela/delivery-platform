import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeLocationUpdateEvent {
  latitude: number;
  longitude: number;
  heading?: number;
  timestamp: number;
}

export interface NativeLocationSyncedEvent {
  syncedAt: number;
}

export interface StartNativeTrackingOptions {
  apiBaseUrl: string;
  accessToken: string;
  tenantSlug?: string;
  driverId: string;
  orderId: string;
  intervalMs?: number;
  notificationTitle?: string;
  notificationBody?: string;
}

export interface UpdateNativeTrackingSessionOptions {
  apiBaseUrl?: string;
  accessToken?: string;
  tenantSlug?: string;
  driverId?: string;
  orderId?: string;
}

interface BackgroundLocationPlugin {
  start(options: StartNativeTrackingOptions): Promise<{ running: boolean }>;
  updateSession(options: UpdateNativeTrackingSessionOptions): Promise<{ running: boolean }>;
  stop(): Promise<{ running: boolean }>;
  isRunning(): Promise<{ running: boolean }>;
  addListener(
    eventName: 'locationUpdate',
    listenerFunc: (event: NativeLocationUpdateEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'locationSynced',
    listenerFunc: (event: NativeLocationSyncedEvent) => void
  ): Promise<PluginListenerHandle>;
}

const BackgroundLocation = registerPlugin<BackgroundLocationPlugin>('BackgroundLocation');

export function isNativeAndroidTrackingSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function startNativeBackgroundTracking(
  options: StartNativeTrackingOptions
): Promise<boolean> {
  if (!isNativeAndroidTrackingSupported()) return false;
  const result = await BackgroundLocation.start(options);
  return Boolean(result?.running);
}

export async function updateNativeTrackingSession(
  options: UpdateNativeTrackingSessionOptions
): Promise<boolean> {
  if (!isNativeAndroidTrackingSupported()) return false;
  const result = await BackgroundLocation.updateSession(options);
  return Boolean(result?.running);
}

export async function stopNativeBackgroundTracking(): Promise<void> {
  if (!isNativeAndroidTrackingSupported()) return;
  await BackgroundLocation.stop().catch(() => {});
}

export async function subscribeNativeLocationUpdates(
  onLocation: (event: NativeLocationUpdateEvent) => void,
  onSynced?: (event: NativeLocationSyncedEvent) => void
): Promise<() => void> {
  if (!isNativeAndroidTrackingSupported()) {
    return () => {};
  }

  const handles: PluginListenerHandle[] = [];
  handles.push(await BackgroundLocation.addListener('locationUpdate', onLocation));
  if (onSynced) {
    handles.push(await BackgroundLocation.addListener('locationSynced', onSynced));
  }

  return () => {
    for (const handle of handles) {
      void handle.remove().catch(() => {});
    }
  };
}
