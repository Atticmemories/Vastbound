import type { MediaType } from '../types/vastbound';

interface CacheEntry {
  candidates: string[];
  at: number;
}

const STORAGE_KEY = 'vb-poster-cache-v4';
const LEGACY_KEYS = ['vb-poster-cache-v1', 'vb-poster-cache-v2', 'vb-poster-cache-v3'];
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days for verified exact artwork lists
const MAX_CACHE_ENTRIES = 500;
const MAX_CONCURRENT = 10;
const MAX_FETCH_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [900, 1800, 3500, 7000, 14000, 25000, 40000, 60000];

const memoryCache = new Map<string, CacheEntry>();
const missRetryCount = new Map<string, number>();
const missRetryAt = new Map<string, number>();
const missTimers = new Map<string, number>();
const listeners = new Map<string, Set<(candidates: string[]) => void>>();
const inflight = new Map<string, Promise<string[]>>();
const queue: Array<() => void> = [];
let activeCount = 0;
let hydrated = false;
let onlineBound = false;
let persistTimer: number | null = null;

function hydrateAndClean() {
  if (typeof window === 'undefined') return;
  if (!onlineBound) {
    onlineBound = true;
    window.addEventListener('online', () => {
      // As soon as connectivity returns, reset backoff so missing posters retry immediately
      missRetryCount.clear();
      missRetryAt.clear();
      for (const [key, subs] of listeners.entries()) {
        if (subs.size === 0) continue;
        const parts = key.split('|');
        const type = parts[0] as MediaType;
        const year = parts[2] ? Number(parts[2]) : null;
        if (parts[1]) void resolvePosterCandidatesUniversal(type, parts[1], year, true);
      }
    });
  }
  if (hydrated) return;
  hydrated = true;

  // Automatic garbage collection: purge poisoned legacy caches & empty session entries
  try {
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const sk = sessionStorage.key(i);
      if (sk && (sk.startsWith('vb-rec-poster:') || (sk.startsWith('vb-rec-poster-v3:') && !sessionStorage.getItem(sk)))) {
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
  return t.startsWith('https://') || t.startsWith('http://') || t.startsWith('/api/image-proxy?');
}

function notifyListeners(key: string, candidates: string[]) {
  const subs = listeners.get(key);
  if (!subs || subs.size === 0) return;
  for (const cb of subs) {
    try {
      cb(candidates);
    } catch {
      // Ignore listener errors
    }
  }
}

function scheduleBackgroundRetry(key: string, type: MediaType, title: string, year?: number | null) {
  if (typeof window === 'undefined') return;
  if (missTimers.has(key)) return;
  const subs = listeners.get(key);
  if (!subs || subs.size === 0) return;

  const attemptNum = missRetryCount.get(key) || 0;
  if (attemptNum >= RETRY_DELAYS_MS.length) return;
  const delay = RETRY_DELAYS_MS[attemptNum];
  missRetryCount.set(key, attemptNum + 1);
  missRetryAt.set(key, Date.now() + delay);

  const tid = window.setTimeout(() => {
    missTimers.delete(key);
    const activeSubs = listeners.get(key);
    if (!activeSubs || activeSubs.size === 0) return;
    void resolvePosterCandidatesUniversal(type, title, year, true);
  }, delay);
  missTimers.set(key, tid);
}

export function subscribePosterCandidates(
  type: MediaType,
  title: string,
  year: number | null | undefined,
  onUpdate: (candidates: string[]) => void
): () => void {
  const cleanTitle = title.trim();
  if (!cleanTitle || typeof window === 'undefined') return () => {};
  hydrateAndClean();
  const key = makeKey(type, cleanTitle, year);
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(onUpdate);
  return () => {
    const s = listeners.get(key);
    if (!s) return;
    s.delete(onUpdate);
    if (s.size === 0) {
      listeners.delete(key);
      const t = missTimers.get(key);
      if (t !== undefined) {
        window.clearTimeout(t);
        missTimers.delete(key);
      }
    }
  };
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
      scheduleBackgroundRetry(key, type, cleanTitle, year);
      return Promise.resolve([]);
    }
  } else {
    memoryCache.delete(key);
    missRetryAt.delete(key);
    const t = missTimers.get(key);
    if (t !== undefined) {
      window.clearTimeout(t);
      missTimers.delete(key);
    }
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
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 12000);
      const res = await fetch(`/api/catalog/poster?${params.toString()}`, { signal: controller.signal }).finally(() => {
        window.clearTimeout(timeoutId);
      });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < MAX_FETCH_ATTEMPTS) {
          await new Promise((r) => window.setTimeout(r, 400 * attempt));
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
        await new Promise((r) => window.setTimeout(r, 350));
        return fetchWithRetry(attempt + 1);
      }
      return unique;
    } catch {
      if (attempt < MAX_FETCH_ATTEMPTS) {
        await new Promise((r) => window.setTimeout(r, 400 * attempt));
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
            missRetryCount.delete(key);
            schedulePersist();
            notifyListeners(key, candidates);
          } else {
            // Never permanently cache misses — keep retrying in background with progressive backoff
            scheduleBackgroundRetry(key, type, cleanTitle, year);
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
