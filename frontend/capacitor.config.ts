import type { CapacitorConfig } from '@capacitor/cli';

const appId = (process.env.CAP_APP_ID || 'com.mesafy.repartidor').trim();
const appName = (process.env.CAP_APP_NAME || 'Mesafy Repartidor').trim();
const rawServerUrl = (process.env.CAP_SERVER_URL || '').trim();
const isHttpServer = rawServerUrl.startsWith('http://');

function resolveAllowNavigation(serverUrl: string): string[] {
  const hosts = new Set<string>();
  if (serverUrl) {
    try {
      const parsed = new URL(serverUrl);
      hosts.add(parsed.hostname);
      if (parsed.hostname.includes('.')) {
        hosts.add(`*.${parsed.hostname.split('.').slice(-2).join('.')}`);
      }
    } catch {
      // URL inválida ignorada; Capacitor usará el shell local
    }
  }
  const extra = (process.env.CAP_ALLOW_NAVIGATION || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  for (const host of extra) {
    hosts.add(host);
  }
  return Array.from(hosts);
}

const config: CapacitorConfig = {
  appId,
  appName,
  webDir: 'capacitor-shell',
  server: {
    androidScheme: isHttpServer ? 'http' : 'https',
    ...(rawServerUrl ? { url: rawServerUrl } : {}),
    cleartext: isHttpServer || process.env.CAP_ALLOW_CLEARTEXT === 'true',
    allowNavigation: resolveAllowNavigation(rawServerUrl),
  },
  android: {
    allowMixedContent: isHttpServer,
  },
  plugins: {
    Geolocation: {
      enableHighAccuracy: true,
    },
  },
};

export default config;
