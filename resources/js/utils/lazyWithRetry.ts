import { ComponentType, lazy, LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'gbp_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15000;

/**
 * Determine whether an error was caused by a stale/deleted Vite lazy chunk after a deployment.
 */
export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : '';

  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /ChunkLoadError/i.test(message)
  );
}

/**
 * Clear stale app shell caches (preserving push worker state) and trigger a hard page reload.
 * Uses a short sessionStorage cooldown for automatic retries to prevent reload loops.
 */
export async function reloadForChunkUpdate(force: boolean = false): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  if (!force) {
    try {
      const lastAttempt = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
      if (lastAttempt > 0 && Date.now() - lastAttempt < CHUNK_RELOAD_COOLDOWN_MS) {
        return false;
      }
      window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
    } catch {}
  } else {
    try {
      window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
    } catch {}
  }

  try {
    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys.filter((k) => k.startsWith('gbp-sync-')).map((k) => caches.delete(k))
      );
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {}

  window.location.reload();
  return true;
}

/**
 * Wrapper around React.lazy() that transparently reloads once when a deployed build
 * replaces hashed JS chunks while a user still has an older tab or SW cache open.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error)) {
        const startedReload = await reloadForChunkUpdate(false);
        if (startedReload) {
          return await new Promise<{ default: T }>(() => {});
        }
      }
      throw error;
    }
  });
}
