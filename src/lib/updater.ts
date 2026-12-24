export interface SystemVersionInfo {
  name: string;
  version: string;
  buildId?: string | null;
  commit?: string | null;
  branch?: string | null;
  serverStartedAt?: string;
  cacheEntries?: number;
}

export interface UpdateCheckResult {
  checkedAt: string;
  currentVersion: string;
  buildId?: string | null;
  buildChanged?: boolean;
  currentCommit?: string | null;
  remoteCommit?: string | null;
  commitsBehind?: number;
  updateAvailable: boolean;
  swUpdateWaiting: boolean;
  source: 'git' | 'build' | 'service-worker' | 'up-to-date' | 'container';
  message: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  version?: string;
  buildId?: string | null;
  clearedCacheEntries?: number;
  clearedBrowserCaches?: number;
  reloadRecommended?: boolean;
  appliedAt?: string;
  message: string;
}

let baselineBuildId: string | null = null;
let baselineVersion: string | null = null;

function rememberBaseline(version?: string | null, buildId?: string | null) {
  if (!baselineBuildId && buildId) baselineBuildId = buildId;
  if (!baselineVersion && version) baselineVersion = version;
}

export async function fetchSystemVersion(): Promise<SystemVersionInfo | null> {
  try {
    const res = await fetch('/api/system/version', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as SystemVersionInfo;
    rememberBaseline(data.version, data.buildId);
    return data;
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
      body: JSON.stringify({
        clientBuildId: baselineBuildId,
        clientVersion: baselineVersion,
      }),
      cache: 'no-store',
    })
      .then(async (r) => (r.ok ? await r.json() : null))
      .catch(() => null),
    checkServiceWorkerUpdate(),
  ]);

  const resolvedVersion = serverRes?.version || serverRes?.currentVersion || baselineVersion || '0.12.24';
  const resolvedBuildId = serverRes?.buildId || null;

  if (!baselineBuildId && resolvedBuildId) {
    rememberBaseline(resolvedVersion, resolvedBuildId);
  }

  const buildChanged = Boolean(serverRes?.buildChanged);
  const gitUpdate = Boolean(serverRes?.source === 'git' && (serverRes?.behindCount || 0) > 0);
  const serverUpdate = Boolean(serverRes?.updateAvailable) || buildChanged || gitUpdate;
  const updateAvailable = serverUpdate || swWaiting;

  const source: UpdateCheckResult['source'] = gitUpdate
    ? 'git'
    : buildChanged
      ? 'build'
      : swWaiting
        ? 'service-worker'
        : 'up-to-date';

  const message =
    serverUpdate && swWaiting
      ? 'New server build and app assets are ready to apply.'
      : serverUpdate
        ? serverRes?.message || `New version v${resolvedVersion} is ready to apply.`
        : swWaiting
          ? 'A newer app bundle is downloaded and ready to reload.'
          : serverRes?.message || `Up to date on v${resolvedVersion}.`;

  return {
    checkedAt,
    currentVersion: resolvedVersion,
    buildId: resolvedBuildId,
    buildChanged,
    currentCommit: serverRes?.localCommit || serverRes?.currentCommit || null,
    remoteCommit: serverRes?.remoteCommit || null,
    commitsBehind: typeof serverRes?.behindCount === 'number' ? serverRes.behindCount : 0,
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
    if (data?.buildId) {
      baselineBuildId = data.buildId;
    }
    if (data?.version) {
      baselineVersion = data.version;
    }
    return {
      ok: Boolean(data?.ok ?? res.ok),
      version: data?.version,
      buildId: data?.buildId || null,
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
