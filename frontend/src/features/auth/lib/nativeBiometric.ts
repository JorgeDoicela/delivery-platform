import { Capacitor, registerPlugin } from "@capacitor/core";

export interface NativeBiometricStatus {
  available: boolean;
  hasCredentials: boolean;
  email?: string;
}

export interface NativeBiometricCredentials {
  email: string;
  password: string;
  tenantSlug?: string;
}

interface NativeBiometricPlugin {
  isAvailable(): Promise<NativeBiometricStatus>;
  saveCredentials(options: {
    email: string;
    password: string;
    tenantSlug?: string;
    title?: string;
    subtitle?: string;
  }): Promise<{ saved: boolean }>;
  authenticate(options?: {
    title?: string;
    subtitle?: string;
  }): Promise<NativeBiometricCredentials>;
  clearCredentials(): Promise<{ cleared: boolean }>;
}

const NativeBiometric = registerPlugin<NativeBiometricPlugin>("NativeBiometric");

// Búfer efímero estrictamente en memoria RAM (nunca persiste en localStorage/sessionStorage)
// con expiración automática a 2 minutos para el flujo inmediato post-login de activación biométrica.
let pendingCredentials: (NativeBiometricCredentials & { expiresAt: number }) | null = null;
const PENDING_TTL_MS = 2 * 60 * 1000;

export function isNativeAndroidBiometricPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export function setPendingNativeBiometricCredentials(creds: NativeBiometricCredentials): void {
  pendingCredentials = {
    ...creds,
    expiresAt: Date.now() + PENDING_TTL_MS,
  };
}

export function getPendingNativeBiometricCredentials(): NativeBiometricCredentials | null {
  if (!pendingCredentials) return null;
  if (Date.now() > pendingCredentials.expiresAt) {
    pendingCredentials = null;
    return null;
  }
  return {
    email: pendingCredentials.email,
    password: pendingCredentials.password,
    tenantSlug: pendingCredentials.tenantSlug,
  };
}

export function clearPendingNativeBiometricCredentials(): void {
  pendingCredentials = null;
}

export async function getNativeBiometricStatus(): Promise<NativeBiometricStatus> {
  if (!isNativeAndroidBiometricPlatform()) {
    return { available: false, hasCredentials: false };
  }
  try {
    return await NativeBiometric.isAvailable();
  } catch {
    return { available: false, hasCredentials: false };
  }
}

export async function saveNativeBiometricCredentials(options: {
  email: string;
  password: string;
  tenantSlug?: string;
  title?: string;
  subtitle?: string;
}): Promise<boolean> {
  if (!isNativeAndroidBiometricPlatform()) return false;
  const result = await NativeBiometric.saveCredentials(options);
  clearPendingNativeBiometricCredentials();
  return Boolean(result?.saved);
}

export async function authenticateWithNativeBiometric(options?: {
  title?: string;
  subtitle?: string;
}): Promise<NativeBiometricCredentials> {
  return NativeBiometric.authenticate(options);
}

export async function clearNativeBiometricCredentials(): Promise<void> {
  clearPendingNativeBiometricCredentials();
  if (!isNativeAndroidBiometricPlatform()) return;
  await NativeBiometric.clearCredentials().catch(() => {});
}
