import type { MediaType } from '../types/vastbound';

interface CacheEntry {
  candidates: string[];
  at: number;
}

const STORAGE_KEY = 'vb-poster-cache-v3';
const LEGACY_KEYS = ['vb-poster-cache-v1', 'vb-poster-cache-v2'];
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days for verified artwork lists
const RETRY_COOLDOWN_MS = 1000 * 15; // 15 seconds in-memory only for misses (never persisted!)
const MAX_CACHE_ENTRIES = 450;
const MAX_CONCURRENT = 4;
const MAX_FETCH_ATTEMPTS = 3;

const memoryCache = new Map<string, CacheEntry>();
const missRetryAt = new Map<string, number>();
const inflight = new Map<string, Promise<string[]>>();
const queue: Array<() => void> = [];
let activeCount = 0;
let hydrated = false;
let persistTimer: number | null = null;

function hydrateAndClean() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;

  // Automatic garbage collection: purge old poisoned v1 cache & empty session entries
  try {
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const sk = sessionStorage.key(i);
      if (sk && sk.startsWith('vb-rec-poster:') && !sessionStorage.getItem(sk)) {
        sessionStorage.removeItem(sk);
      }
    }
  } catch {
    // Ignore storage errors
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || !Array.isArray(v.candidates) || v.candidates.length === 0 || typeof v.at !== 'number') continue;
      if (now - v.at < HIT_TTL_MS) {
        const clean = v.candidates.filter((u) => typeof u === 'string' && isUsableUrl(u)).slice(0, 6);
        if (clean.length > 0) memoryCache.set(k, { candidates: clean, at: v.at });
      }
    }
    schedulePersist();
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }
}

function schedulePersist() {
  if (typeof window === 'undefined' || persistTimer !== null) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    try {
      const now = Date.now();
      const entries = Array.from(memoryCache.entries())
        .filter(([, v]) => v.candidates.length > 0 && now - v.at < HIT_TTL_MS)
        .sort((a, b) => b[1].at - a[1].at)
        .slice(0, MAX_CACHE_ENTRIES);
      const obj: Record<string, CacheEntry> = {};
      for (const [k, v] of entries) obj[k] = v;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota errors
    }
  }, 800);
}

function makeKey(type: MediaType, title: string, year?: number | null): string {
  return `${type}|${title.trim().toLowerCase()}|${year || ''}`;
}

function pumpQueue() {
  while (activeCount < MAX_CONCURRENT && queue.length > 0) {
    const job = queue.shift();
    if (job) job();
  }
}

function isUsableUrl(url: string): boolean {
  const t = url.trim();
  return t.startsWith('https://') || t.startsWith('http://');
}

export function getCachedPosterCandidates(type: MediaType, title: string, year?: number | null): string[] {
  hydrateAndClean();
  const key = makeKey(type, title, year);
  const entry = memoryCache.get(key);
  if (!entry) return [];
  if (Date.now() - entry.at > HIT_TTL_MS) {
    memoryCache.delete(key);
    return [];
  }
  return entry.candidates;
}

export function resolvePosterCandidatesUniversal(
  type: MediaType,
  title: string,
  year?: number | null,
  forceRefresh = false
): Promise<string[]> {
  const cleanTitle = title.trim();
  if (!cleanTitle || typeof window === 'undefined') return Promise.resolve([]);
  hydrateAndClean();

  const key = makeKey(type, cleanTitle, year);
  if (!forceRefresh) {
    const cached = memoryCache.get(key);
    if (cached && Date.now() - cached.at < HIT_TTL_MS && cached.candidates.length > 0) {
      return Promise.resolve(cached.candidates);
    }
    const cooldown = missRetryAt.get(key);
    if (cooldown && Date.now() < cooldown) {
      return Promise.resolve([]);
    }
  } else {
    memoryCache.delete(key);
    missRetryAt.delete(key);
  }

  const existing = inflight.get(key);
  if (existing) return existing;

  const fetchWithRetry = async (attempt: number): Promise<string[]> => {
    try {
      const params = new URLSearchParams({
        type,
        title: cleanTitle,
        year: year ? String(year) : '',
      });
      const res = await fetch(`/api/catalog/poster?${params.toString()}`);
      if (res.status === 429 || res.status >= 500) {
        if (attempt < MAX_FETCH_ATTEMPTS) {
          await new Promise((r) => window.setTimeout(r, 900 * attempt));
          return fetchWithRetry(attempt + 1);
        }
        return [];
      }
      if (!res.ok) return [];
      const json = await res.json();
      const rawList: string[] = [];
      if (Array.isArray(json?.candidates)) {
        for (const u of json.candidates) if (typeof u === 'string' && isUsableUrl(u)) rawList.push(u.trim());
      }
      if (typeof json?.poster === 'string' && isUsableUrl(json.poster)) rawList.push(json.poster.trim());
      if (typeof json?.banner === 'string' && isUsableUrl(json.banner)) rawList.push(json.banner.trim());
      const unique = Array.from(new Set(rawList)).slice(0, 6);
      if (unique.length === 0 && attempt < 2) {
        await new Promise((r) => window.setTimeout(r, 700));
        return fetchWithRetry(attempt + 1);
      }
      return unique;
    } catch {
      if (attempt < MAX_FETCH_ATTEMPTS) {
        await new Promise((r) => window.setTimeout(r, 800 * attempt));
        return fetchWithRetry(attempt + 1);
      }
      return [];
    }
  };

  const p = new Promise<string[]>((resolve) => {
    const run = () => {
      activeCount++;
      fetchWithRetry(1)
        .then((candidates) => {
          if (candidates.length > 0) {
            memoryCache.set(key, { candidates, at: Date.now() });
            missRetryAt.delete(key);
            schedulePersist();
          } else {
            // Never permanently cache misses — allow retrying again after short cooldown
            missRetryAt.set(key, Date.now() + RETRY_COOLDOWN_MS);
          }
          resolve(candidates);
        })
        .finally(() => {
          activeCount--;
          inflight.delete(key);
          pumpQueue();
        });
    };

    queue.push(run);
    pumpQueue();
  });

  inflight.set(key, p);
  return p;
}
