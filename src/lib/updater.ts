export interface SystemVersionInfo {
  name: string;
  version: string;
  commit?: string | null;
  branch?: string | null;
  startedAt?: string;
  nodeVersion?: string;
  cacheEntries?: number;
}

export interface UpdateCheckResult {
  checkedAt: string;
  currentVersion: string;
  currentCommit?: string | null;
  remoteCommit?: string | null;
  commitsBehind?: number;
  updateAvailable: boolean;
  swUpdateWaiting: boolean;
  source: 'git' | 'service-worker' | 'up-to-date' | 'container';
  message: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  clearedCacheEntries?: number;
  clearedBrowserCaches?: number;
  reloadRecommended?: boolean;
  appliedAt?: string;
  message: string;
}

export async function fetchSystemVersion(): Promise<SystemVersionInfo | null> {
  try {
    const res = await fetch('/api/system/version', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as SystemVersionInfo;
  } catch {
    return null;
  }
}

async function checkServiceWorkerUpdate(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    let waiting = false;
    for (const reg of regs) {
      if (reg.waiting) {
        waiting = true;
        continue;
      }
      await reg.update().catch(() => {});
      if (reg.waiting || reg.installing) {
        waiting = true;
      }
    }
    return waiting;
  } catch {
    return false;
  }
}

export async function checkForAppUpdates(): Promise<UpdateCheckResult> {
  const checkedAt = new Date().toISOString();
  const [serverRes, swWaiting] = await Promise.all([
    fetch('/api/system/check-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    })
      .then(async (r) => (r.ok ? await r.json() : null))
      .catch(() => null),
    checkServiceWorkerUpdate(),
  ]);

  const serverUpdate = Boolean(serverRes?.updateAvailable);
  const updateAvailable = serverUpdate || swWaiting;
  const source: UpdateCheckResult['source'] = serverUpdate
    ? 'git'
    : swWaiting
      ? 'service-worker'
      : serverRes?.source === 'git'
        ? 'up-to-date'
        : 'container';

  const message =
    serverUpdate && swWaiting
      ? 'New server and app assets are ready to apply.'
      : serverUpdate
        ? serverRes?.message || 'A newer version is available on the server.'
        : swWaiting
          ? 'A newer app bundle is downloaded and ready to reload.'
          : serverRes?.message || 'You are running the latest available version.';

  return {
    checkedAt,
    currentVersion: serverRes?.version || serverRes?.currentVersion || 'unknown',
    currentCommit: serverRes?.localCommit || serverRes?.currentCommit || null,
    remoteCommit: serverRes?.remoteCommit || null,
    commitsBehind: typeof serverRes?.behindCount === 'number' ? serverRes.behindCount : (typeof serverRes?.commitsBehind === 'number' ? serverRes.commitsBehind : 0),
    updateAvailable,
    swUpdateWaiting: swWaiting,
    source,
    message,
  };
}

export async function applyAppUpdate(): Promise<UpdateApplyResult> {
  let clearedBrowserCaches = 0;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await caches.keys();
      for (const key of keys) {
        const deleted = await caches.delete(key);
        if (deleted) clearedBrowserCaches += 1;
      }
    } catch {
      // ignore cache clearing errors
    }
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        await reg.update().catch(() => {});
      }
    } catch {
      // ignore service worker update errors
    }
  }

  try {
    const res = await fetch('/api/system/apply-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    const data = res.ok ? await res.json() : null;
    return {
      ok: Boolean(data?.ok ?? res.ok),
      clearedCacheEntries: data?.clearedCacheEntries ?? 0,
      clearedBrowserCaches,
      reloadRecommended: true,
      appliedAt: data?.appliedAt || new Date().toISOString(),
      message: data?.message || 'Caches refreshed. Ready to reload.',
    };
  } catch (err: any) {
    return {
      ok: false,
      clearedBrowserCaches,
      reloadRecommended: true,
      message: err?.message || 'Could not reach the update endpoint, reloading local cache instead.',
    };
  }
}
