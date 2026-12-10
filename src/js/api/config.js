/**
 * Binge Sync - API Base Configuration
 * Uses relative `/api/...` on the web/dev server, and automatically points to
 * the live Vercel backend when running inside the Capacitor Android/iOS app.
 */

const PRODUCTION_API_BASE = 'https://binge-sync-one.vercel.app';

export function getApiUrl(path) {
  const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
  return isNative ? `${PRODUCTION_API_BASE}${path}` : path;
}
