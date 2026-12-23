import type { VastboundState, VaultProfile } from '../types/vastbound';
import { createDemoState, createEmptyState, normalizeImportedState } from './core';

const DB_NAME = 'vastbound-universe-db';
const DB_VERSION = 1;
const STORE_PRIMARY = 'primary';
const STORE_SNAPSHOTS = 'snapshots';
const LOCAL_FALLBACK_KEY = 'vastbound:state:v2';
const ACTIVE_VAULT_KEY = 'vastbound:active-vault:v1';
const LOCAL_VAULTS_REGISTRY_KEY = 'vastbound:vault-registry:v1';
const MAX_SNAPSHOTS = 12;

export interface VaultSnapshotMeta {
  id: string;
  savedAt: string;
  itemCount: number;
  sessionCount: number;
}

function idbKeyForVault(vaultId: string): string {
  return vaultId === 'main' ? 'canonical' : `vault:${vaultId}`;
}

function lsKeyForVault(vaultId: string): string {
  return vaultId === 'main' ? LOCAL_FALLBACK_KEY : `${LOCAL_FALLBACK_KEY}:${vaultId}`;
}

export function getActiveVaultId(): string {
  try {
    const saved = localStorage.getItem(ACTIVE_VAULT_KEY);
    if (saved && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'main';
}

export function setActiveVaultId(vaultId: string): void {
  try {
    localStorage.setItem(ACTIVE_VAULT_KEY, vaultId);
  } catch {
    // ignore storage errors
  }
}

function readLocalVaultRegistry(): VaultProfile[] {
  const defaultMain: VaultProfile = {
    id: 'main',
    name: 'Main Archive',
    subtitle: 'Primary personal universe',
    accentColor: '#e2a355',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  try {
    const raw = localStorage.getItem(LOCAL_VAULTS_REGISTRY_KEY);
    if (!raw) return [defaultMain];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [defaultMain];
    if (!parsed.some((p: any) => p?.id === 'main')) parsed.unshift(defaultMain);
    return parsed;
  } catch {
    return [defaultMain];
  }
}

function writeLocalVaultRegistry(profiles: VaultProfile[]): void {
  try {
    localStorage.setItem(LOCAL_VAULTS_REGISTRY_KEY, JSON.stringify(profiles));
  } catch {
    // ignore
  }
}

export async function listVaultProfiles(): Promise<VaultProfile[]> {
  try {
    const res = await fetch('/api/vaults', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'vastbound' },
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.vaults) && json.vaults.length > 0) {
        writeLocalVaultRegistry(json.vaults);
        return json.vaults as VaultProfile[];
      }
    }
  } catch {
    // fall back to local registry when offline
  }
  return readLocalVaultRegistry();
}

export async function createVaultProfile(params: {
  name: string;
  subtitle?: string;
  accentColor?: string;
  seedDemo?: boolean;
  initialState?: VastboundState;
}): Promise<{ profile: VaultProfile; state: VastboundState }> {
  const initialState = params.initialState
    ? normalizeImportedState(params.initialState)
    : params.seedDemo
      ? createDemoState()
      : createEmptyState();

  let profile: VaultProfile | null = null;
  try {
    const res = await fetch('/api/vaults', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vastbound' },
      body: JSON.stringify({
        name: params.name,
        subtitle: params.subtitle || '',
        accentColor: params.accentColor || '#e2a355',
        initialState,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.vault) profile = json.vault as VaultProfile;
    }
  } catch {
    // offline fallback below
  }

  if (!profile) {
    const slug =
      params.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24) || 'vault';
    const nowIso = new Date().toISOString();
    profile = {
      id: `${slug}-${Date.now().toString(36).slice(-4)}`,
      name: params.name.trim().slice(0, 60),
      subtitle: (params.subtitle || '').trim().slice(0, 100),
      accentColor: params.accentColor || '#e2a355',
      createdAt: nowIso,
      updatedAt: nowIso,
      itemCount: initialState.items.length,
    };
  }

  const local = readLocalVaultRegistry().filter((v) => v.id !== profile!.id);
  local.push({ ...profile, itemCount: initialState.items.length });
  writeLocalVaultRegistry(local);

  await persistState(initialState, true, profile.id);
  return { profile, state: initialState };
}

export async function updateVaultProfile(
  vaultId: string,
  patch: { name?: string; subtitle?: string; accentColor?: string }
): Promise<VaultProfile[]> {
  try {
    await fetch(`/api/vaults/${encodeURIComponent(vaultId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vastbound' },
      body: JSON.stringify(patch),
    });
  } catch {
    // offline fallback
  }
  const current = readLocalVaultRegistry().map((v) =>
    v.id === vaultId
      ? {
          ...v,
          ...(patch.name ? { name: patch.name.trim().slice(0, 60) } : {}),
          ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle.trim().slice(0, 100) } : {}),
          ...(patch.accentColor ? { accentColor: patch.accentColor } : {}),
          updatedAt: new Date().toISOString(),
        }
      : v
  );
  writeLocalVaultRegistry(current);
  return listVaultProfiles();
}

export async function deleteVaultProfile(vaultId: string): Promise<VaultProfile[]> {
  if (vaultId === 'main') return listVaultProfiles();
  try {
    await fetch(`/api/vaults/${encodeURIComponent(vaultId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'X-Requested-With': 'vastbound' },
    });
  } catch {
    // offline fallback
  }
  try {
    localStorage.removeItem(lsKeyForVault(vaultId));
  } catch {
    // ignore
  }
  const db = await openDatabase();
  if (db) {
    try {
      const tx = db.transaction(STORE_PRIMARY, 'readwrite');
      tx.objectStore(STORE_PRIMARY).delete(idbKeyForVault(vaultId));
    } catch {
      // ignore
    }
  }
  const next = readLocalVaultRegistry().filter((v) => v.id !== vaultId);
  writeLocalVaultRegistry(next);
  if (getActiveVaultId() === vaultId) {
    setActiveVaultId('main');
  }
  return listVaultProfiles();
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PRIMARY)) {
          db.createObjectStore(STORE_PRIMARY);
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIndexedDB(vaultId = 'main'): Promise<VastboundState | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PRIMARY, 'readonly');
      const req = tx.objectStore(STORE_PRIMARY).get(idbKeyForVault(vaultId));
      req.onsuccess = () => resolve(req.result ? normalizeImportedState(req.result) : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDB(state: VastboundState, takeSnapshot = false, vaultId = 'main'): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_PRIMARY, STORE_SNAPSHOTS], 'readwrite');
      tx.objectStore(STORE_PRIMARY).put(state, idbKeyForVault(vaultId));

      if (takeSnapshot) {
        const snapStore = tx.objectStore(STORE_SNAPSHOTS);
        const snapId = `snap_${vaultId}_${Date.now()}`;
        snapStore.put({
          id: snapId,
          vaultId,
          savedAt: state.updatedAt,
          itemCount: state.items.length,
          sessionCount: state.events.filter((e) => e.action === 'session').length,
          state,
        });
        const allKeysReq = snapStore.getAllKeys();
        allKeysReq.onsuccess = () => {
          const keys = (allKeysReq.result as string[]).sort();
          while (keys.length > MAX_SNAPSHOTS) {
            const oldest = keys.shift();
            if (oldest) snapStore.delete(oldest);
          }
        };
      }

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function listSnapshots(vaultId = 'main'): Promise<VaultSnapshotMeta[]> {
  const db = await openDatabase();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(
          rows
            .filter((r: any) => (r.vaultId || 'main') === vaultId)
            .map((r: any) => ({
              id: String(r.id),
              savedAt: String(r.savedAt),
              itemCount: Number(r.itemCount) || 0,
              sessionCount: Number(r.sessionCount) || 0,
            }))
            .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function restoreSnapshotById(id: string): Promise<VastboundState | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).get(id);
      req.onsuccess = () => resolve(req.result?.state ? normalizeImportedState(req.result.state) : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteSnapshotById(id: string): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function clearSnapshots(vaultId?: string): Promise<number> {
  const db = await openDatabase();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      const store = tx.objectStore(STORE_SNAPSHOTS);
      let removed = 0;

      if (!vaultId) {
        const countReq = store.count();
        countReq.onsuccess = () => {
          removed = Number(countReq.result) || 0;
        };
        store.clear();
      } else {
        const getAllReq = store.getAll();
        getAllReq.onsuccess = () => {
          const rows = Array.isArray(getAllReq.result) ? getAllReq.result : [];
          for (const row of rows) {
            if ((row?.vaultId || 'main') === vaultId && row?.id) {
              store.delete(row.id);
              removed++;
            }
          }
        };
      }

      tx.oncomplete = () => resolve(removed);
      tx.onerror = () => resolve(0);
      tx.onabort = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export function clearLocalVaultCaches(resetAll = false, vaultId?: string): void {
  try {
    if (resetAll) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (
          k.startsWith('vastbound:') ||
          k.startsWith('vb-poster-cache')
        ) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) localStorage.removeItem(k);
    } else if (vaultId) {
      localStorage.removeItem(lsKeyForVault(vaultId));
    }
  } catch {
    // ignore storage cleanup errors
  }
}

export async function clearAllIndexedDbPrimary(): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PRIMARY, 'readwrite');
      tx.objectStore(STORE_PRIMARY).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function readLocalFallback(vaultId = 'main'): VastboundState | null {
  try {
    const raw = localStorage.getItem(lsKeyForVault(vaultId));
    if (!raw) return null;
    return normalizeImportedState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalFallback(state: VastboundState, vaultId = 'main'): boolean {
  try {
    localStorage.setItem(lsKeyForVault(vaultId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export async function loadInitialState(vaultId = getActiveVaultId()): Promise<{
  state: VastboundState;
  source: 'server' | 'indexeddb' | 'localstorage' | 'demo';
  vaultId: string;
}> {
  const query = vaultId === 'main' ? '' : `?vaultId=${encodeURIComponent(vaultId)}`;
  const [serverRes, idbState, lsState] = await Promise.all([
    fetch(`/api/vault${query}`, {
      credentials: 'include',
      headers: { 'X-Requested-With': 'vastbound' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    readIndexedDB(vaultId),
    Promise.resolve(readLocalFallback(vaultId)),
  ]);

  const serverState: VastboundState | null =
    serverRes?.exists && serverRes?.state ? normalizeImportedState(serverRes.state) : null;

  const candidates: Array<{ state: VastboundState; source: 'server' | 'indexeddb' | 'localstorage' }> = [];
  if (serverState) candidates.push({ state: serverState, source: 'server' });
  if (idbState) candidates.push({ state: idbState, source: 'indexeddb' });
  if (lsState) candidates.push({ state: lsState, source: 'localstorage' });

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.state.updatedAt.localeCompare(a.state.updatedAt));
    return { ...candidates[0], vaultId };
  }

  const initial = vaultId === 'main' ? createDemoState() : createEmptyState();
  await persistState(initial, true, vaultId);
  return { state: initial, source: 'demo', vaultId };
}

export async function persistState(
  state: VastboundState,
  takeSnapshot = false,
  vaultId = getActiveVaultId()
): Promise<{ ok: boolean; serverSynced: boolean; error?: string }> {
  const idbOk = await writeIndexedDB(state, takeSnapshot, vaultId);
  const lsOk = writeLocalFallback(state, vaultId);

  let serverSynced = false;
  try {
    const query = vaultId === 'main' ? '' : `?vaultId=${encodeURIComponent(vaultId)}`;
    const res = await fetch(`/api/vault${query}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vastbound' },
      body: JSON.stringify(state),
    });
    serverSynced = res.ok;
  } catch {
    serverSynced = false;
  }

  // Update cached item count in local registry
  const registry = readLocalVaultRegistry().map((v) =>
    v.id === vaultId ? { ...v, itemCount: state.items.length, updatedAt: state.updatedAt } : v
  );
  writeLocalVaultRegistry(registry);

  if (!idbOk && !lsOk && !serverSynced) {
    return {
      ok: false,
      serverSynced: false,
      error: 'Could not write changes to browser storage or server vault. Download a JSON backup immediately.',
    };
  }
  return { ok: true, serverSynced };
}
