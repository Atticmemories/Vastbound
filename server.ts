import { execFile } from 'child_process';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import { expandSearchQuery, scoreSmartMatch } from './src/lib/smartSearch.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.VASTBOUND_DATA_DIR
  ? path.resolve(process.env.VASTBOUND_DATA_DIR)
  : path.resolve(__dirname, '.vastbound-data');
const VAULT_FILE = path.join(DATA_DIR, 'vault.json');
const VAULTS_DIR = path.resolve(DATA_DIR, 'vaults');
const VAULTS_INDEX_FILE = path.join(DATA_DIR, 'vaults-index.json');
const WEBHOOKS_FILE = path.join(DATA_DIR, 'webhooks.json');

interface CatalogResult {
  id: string;
  provider: string;
  providerLabel: string;
  type: string;
  title: string;
  creator: string;
  year: number | null;
  genre: string;
  description: string;
  poster: string;
  banner: string;
  totalUnits: number | null;
  progressUnit: string;
  releaseDate: string;
  externalUrl: string;
  score: number | null;
  studio?: string;
  cast?: string;
  language?: string;
  imdbRating?: number | null;
  rottenTomatoes?: number | null;
  tmdbRating?: number | null;
  externalIds?: {
    imdb?: string;
    tmdb?: string;
    tvdb?: string;
    anilist?: string;
    kitsu?: string;
    steam?: string;
    openlibrary?: string;
  };
}

// Bounded LRU in-memory public metadata cache with automatic garbage collection (never stores private user data)
const catalogCache = new Map<string, { expires: number; data: unknown }>();
const CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes
const EMPTY_CACHE_TTL_MS = 1000 * 45; // 45 seconds for empty hits so transient rate limits heal quickly
const MAX_CACHE_ENTRIES = 600;

function pruneExpiredCache(): number {
  const now = Date.now();
  let removed = 0;
  for (const [k, v] of catalogCache.entries()) {
    if (now > v.expires) {
      catalogCache.delete(k);
      removed++;
    }
  }
  return removed;
}

// Automatic background garbage collector every 5 minutes (unref so it never blocks graceful shutdown)
setInterval(() => {
  pruneExpiredCache();
}, 1000 * 60 * 5).unref?.();

function getCached<T>(key: string): T | null {
  const hit = catalogCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    catalogCache.delete(key);
    return null;
  }
  // Refresh LRU order so frequently viewed posters stay warm
  catalogCache.delete(key);
  catalogCache.set(key, hit);
  return hit.data as T;
}

function setCached(key: string, data: unknown, ttlMs = CACHE_TTL_MS) {
  if (catalogCache.size >= MAX_CACHE_ENTRIES) {
    pruneExpiredCache();
  }
  while (catalogCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = catalogCache.keys().next().value;
    if (!firstKey) break;
    catalogCache.delete(firstKey);
  }
  catalogCache.set(key, { expires: Date.now() + ttlMs, data });
}

function stripHtml(raw: unknown): string {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeHttps(url: unknown): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('http://')) return 'https://' + s.slice(7);
  if (s.startsWith('https://')) return s;
  return '';
}

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 8000): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': 'Vastbound/1.0 (Personal Media Archive)',
      Accept: 'application/json',
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Upstream ${res.status}`);
  }
  return res.json();
}

// --- Multi-Source Keyless Public Metadata Engine ---

interface ProviderBatch {
  source: string;
  results: CatalogResult[];
  hasMore?: boolean;
}

function upgradeAppleArt(url: unknown, size: '600x900' | '600x600'): string {
  const s = safeHttps(url);
  if (!s) return '';
  // Crisp Retina dimensions (~2x card display width) with ~50% fewer bytes for instant scroll loading
  const fastSize = size === '600x900' ? '480x720' : '480x480';
  return s.replace(/\/\d+x\d+bb[^/]*\.(png|jpg|jpeg|webp)$/i, `/${fastSize}bb.jpg`);
}

function upgradeImdbArt(url: unknown): string {
  const s = safeHttps(url);
  if (!s) return '';
  return s.replace(/\._V1_[^.]*\.jpg$/i, '._V1_UX600_.jpg');
}

function normalizeTitleKey(title: string): string {
  return String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/\((?:19|20)\d{2}\)\s*$/g, '')
    .replace(/\([^)]*(unabridged|abridged|deluxe|remaster|edition|anniversary|soundtrack|vol\.?\s*\d+|original motion picture|directors? cut|extended)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[-:–—]\s*(deluxe|special|expanded|collector'?s|complete|anniversary|remastered|original soundtrack).*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mergeCatalogEntries(base: CatalogResult, extra: CatalogResult): CatalogResult {
  // Never merge metadata or ratings across different media formats (e.g., Anime rating leaking onto Manga)
  if (base.type !== extra.type) return base;
  return {
    ...base,
    poster: base.poster || extra.poster,
    banner: base.banner || extra.banner,
    creator: base.creator || extra.creator,
    studio: base.studio || extra.studio,
    cast: base.cast || extra.cast,
    language: base.language || extra.language,
    year: base.year ?? extra.year,
    genre: base.genre && base.genre.length >= extra.genre.length ? base.genre : extra.genre,
    description:
      base.description && base.description.length >= extra.description.length
        ? base.description
        : extra.description,
    totalUnits: base.totalUnits ?? extra.totalUnits,
    releaseDate: base.releaseDate || extra.releaseDate,
    score: base.score ?? extra.score,
    imdbRating: base.imdbRating ?? extra.imdbRating,
    tmdbRating: base.tmdbRating ?? extra.tmdbRating,
    rottenTomatoes: base.rottenTomatoes ?? extra.rottenTomatoes,
    externalUrl: base.externalUrl || extra.externalUrl,
  };
}

// --- Universal Metadata Filter Helpers (Genre / Studio / Actor / Language / Score) ---
interface CatalogFilters {
  genre?: string;
  studio?: string;
  cast?: string;
  language?: string;
  minScore?: number | null;
}

function hasAnyFilter(filters?: CatalogFilters): boolean {
  if (!filters) return false;
  return Boolean(
    filters.genre?.trim() ||
      filters.studio?.trim() ||
      filters.cast?.trim() ||
      filters.language?.trim() ||
      (typeof filters.minScore === 'number' && Number.isFinite(filters.minScore) && filters.minScore > 0)
  );
}

interface LanguageInfo {
  name: string;
  iso: string;
  appleCountry: string;
  aniCountry: string;
  aliases: string[];
}

const LANGUAGE_TABLE: LanguageInfo[] = [
  { name: 'English', iso: 'en', appleCountry: 'us', aniCountry: 'US', aliases: ['en', 'eng', 'english', 'american', 'british'] },
  { name: 'Japanese', iso: 'ja', appleCountry: 'jp', aniCountry: 'JP', aliases: ['ja', 'jp', 'jpn', 'japanese', 'japan'] },
  { name: 'Korean', iso: 'ko', appleCountry: 'kr', aniCountry: 'KR', aliases: ['ko', 'kr', 'kor', 'korean', 'korea', 'k-drama', 'kdrama'] },
  { name: 'Hindi', iso: 'hi', appleCountry: 'in', aniCountry: 'IN', aliases: ['hi', 'hin', 'hindi', 'bollywood', 'indian'] },
  { name: 'Tamil', iso: 'ta', appleCountry: 'in', aniCountry: 'IN', aliases: ['ta', 'tam', 'tamil', 'kollywood'] },
  { name: 'Telugu', iso: 'te', appleCountry: 'in', aniCountry: 'IN', aliases: ['te', 'tel', 'telugu', 'tollywood'] },
  { name: 'Malayalam', iso: 'ml', appleCountry: 'in', aniCountry: 'IN', aliases: ['ml', 'mal', 'malayalam'] },
  { name: 'Spanish', iso: 'es', appleCountry: 'es', aniCountry: 'ES', aliases: ['es', 'spa', 'spanish', 'latin'] },
  { name: 'French', iso: 'fr', appleCountry: 'fr', aniCountry: 'FR', aliases: ['fr', 'fre', 'fra', 'french', 'france'] },
  { name: 'German', iso: 'de', appleCountry: 'de', aniCountry: 'DE', aliases: ['de', 'ger', 'deu', 'german', 'germany'] },
  { name: 'Chinese', iso: 'zh', appleCountry: 'hk', aniCountry: 'CN', aliases: ['zh', 'cn', 'chi', 'zho', 'chinese', 'mandarin', 'cantonese', 'zh-hk', 'zh-cn', 'taiwanese'] },
  { name: 'Italian', iso: 'it', appleCountry: 'it', aniCountry: 'IT', aliases: ['it', 'ita', 'italian', 'italy'] },
  { name: 'Portuguese', iso: 'pt', appleCountry: 'br', aniCountry: 'BR', aliases: ['pt', 'por', 'portuguese', 'brazilian'] },
  { name: 'Russian', iso: 'ru', appleCountry: 'ru', aniCountry: 'RU', aliases: ['ru', 'rus', 'russian', 'russia'] },
  { name: 'Turkish', iso: 'tr', appleCountry: 'tr', aniCountry: 'TR', aliases: ['tr', 'tur', 'turkish', 'turkey'] },
  { name: 'Thai', iso: 'th', appleCountry: 'th', aniCountry: 'TH', aliases: ['th', 'tha', 'thai', 'thailand'] },
  { name: 'Swedish', iso: 'sv', appleCountry: 'se', aniCountry: 'SE', aliases: ['sv', 'swe', 'swedish', 'sweden'] },
  { name: 'Danish', iso: 'da', appleCountry: 'dk', aniCountry: 'DK', aliases: ['da', 'dan', 'danish', 'denmark'] },
  { name: 'Norwegian', iso: 'no', appleCountry: 'no', aniCountry: 'NO', aliases: ['no', 'nor', 'norwegian', 'norway'] },
  { name: 'Polish', iso: 'pl', appleCountry: 'pl', aniCountry: 'PL', aliases: ['pl', 'pol', 'polish', 'poland'] },
  { name: 'Arabic', iso: 'ar', appleCountry: 'ae', aniCountry: 'AE', aliases: ['ar', 'ara', 'arabic'] },
  { name: 'Dutch', iso: 'nl', appleCountry: 'nl', aniCountry: 'NL', aliases: ['nl', 'dut', 'nld', 'dutch'] },
  { name: 'Persian', iso: 'fa', appleCountry: 'us', aniCountry: 'IR', aliases: ['fa', 'per', 'persian', 'farsi', 'iranian'] },
];

function resolveLanguageInfo(raw?: string): LanguageInfo | null {
  const needle = (raw || '').trim().toLowerCase();
  if (!needle) return null;
  return (
    LANGUAGE_TABLE.find((l) => l.aliases.includes(needle) || l.name.toLowerCase() === needle) ||
    LANGUAGE_TABLE.find((l) => l.name.toLowerCase().includes(needle) || needle.includes(l.name.toLowerCase())) ||
    null
  );
}

function isoToLanguageName(code?: string): string {
  const c = (code || '').trim().toLowerCase();
  if (!c) return '';
  const hit = LANGUAGE_TABLE.find((l) => l.iso === c || l.aniCountry.toLowerCase() === c || l.aliases.includes(c));
  return hit ? hit.name : '';
}

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

const APPLE_MOVIE_GENRE_IDS: Array<{ terms: string[]; id: string; label: string }> = [
  { terms: ['sci-fi', 'scifi', 'sci fi', 'science fiction', 'fantasy'], id: '4413', label: 'Sci-Fi & Fantasy' },
  { terms: ['action', 'adventure', 'superhero'], id: '4401', label: 'Action & Adventure' },
  { terms: ['drama'], id: '4406', label: 'Drama' },
  { terms: ['thriller', 'mystery', 'crime', 'noir', 'suspense'], id: '4416', label: 'Thriller' },
  { terms: ['comedy', 'romcom', 'satire'], id: '4404', label: 'Comedy' },
  { terms: ['horror', 'slasher', 'zombie'], id: '4408', label: 'Horror' },
  { terms: ['indie', 'independent', 'arthouse'], id: '4409', label: 'Independent' },
  { terms: ['documentary', 'doc'], id: '4405', label: 'Documentary' },
  { terms: ['romance', 'romantic', 'love'], id: '4412', label: 'Romance' },
  { terms: ['classic', 'vintage'], id: '4402', label: 'Classic' },
  { terms: ['foreign', 'world', 'international'], id: '4407', label: 'World Cinema' },
  { terms: ['family', 'animation', 'animated', 'kids', 'cartoon', 'anime'], id: '4410', label: 'Family & Animation' },
  { terms: ['western'], id: '4417', label: 'Western' },
  { terms: ['sport', 'sports'], id: '4414', label: 'Sports' },
  { terms: ['music', 'musical', 'concert'], id: '4411', label: 'Music' },
];

const ANILIST_GENRE_LIST = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror',
  'Mahou Shoujo', 'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance',
  'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
];

function resolveAniListGenre(raw?: string): string | undefined {
  const n = (raw || '').trim().toLowerCase();
  if (!n) return undefined;
  if (n.includes('science fiction') || n === 'scifi' || n === 'sci fi' || n === 'sci-fi') return 'Sci-Fi';
  if (n === 'romcom' || n.includes('romantic')) return 'Romance';
  if (n.includes('slice')) return 'Slice of Life';
  if (n.includes('magical')) return 'Mahou Shoujo';
  if (n.includes('psych')) return 'Psychological';
  if (n.includes('supernat')) return 'Supernatural';
  if (n.includes('sport')) return 'Sports';
  const exact = ANILIST_GENRE_LIST.find((g) => g.toLowerCase() === n);
  if (exact) return exact;
  return ANILIST_GENRE_LIST.find((g) => g.toLowerCase().includes(n) || n.includes(g.toLowerCase()));
}

function genreNeedles(raw: string): string[] {
  const n = raw.trim().toLowerCase();
  if (!n) return [];
  const set = new Set<string>([n]);
  if (n === 'sci-fi' || n === 'scifi' || n === 'sci fi' || n === 'science fiction' || n === 'science-fiction') {
    set.add('sci-fi');
    set.add('scifi');
    set.add('science fiction');
    set.add('science-fiction');
    set.add('sci fi');
  } else if (n === 'romcom' || n === 'rom-com') {
    set.add('romance');
    set.add('comedy');
  } else if (n === 'doc' || n === 'documentary') {
    set.add('documentary');
  } else if (n === 'rpg') {
    set.add('rpg');
    set.add('role-playing');
    set.add('role playing');
  } else if (n === 'animated' || n === 'animation') {
    set.add('animation');
    set.add('anime');
    set.add('animated');
  } else if (n === 'suspense') {
    set.add('thriller');
    set.add('suspense');
  }
  return Array.from(set);
}

// Curated studio franchise search terms so keyless Movie studio filters (Marvel, A24, Pixar, Ghibli, etc.) return genuine titles
const STUDIO_KEYWORD_MAP: Array<{ keys: string[]; searchTerms: string[]; display: string }> = [
  { keys: ['marvel', 'mcu', 'marvel studios'], searchTerms: ['avengers', 'iron man', 'spider-man', 'black panther', 'guardians of the galaxy'], display: 'Marvel Studios' },
  { keys: ['dc', 'dc studios', 'dc comics', 'dceu'], searchTerms: ['batman', 'superman', 'wonder woman', 'joker', 'aquaman'], display: 'DC Studios' },
  { keys: ['pixar'], searchTerms: ['toy story', 'finding nemo', 'incredibles', 'coco', 'inside out'], display: 'Pixar' },
  { keys: ['ghibli', 'studio ghibli'], searchTerms: ['spirited away', 'my neighbor totoro', 'princess mononoke', 'howl moving castle', 'kiki delivery'], display: 'Studio Ghibli' },
  { keys: ['a24'], searchTerms: ['everything everywhere', 'hereditary', 'midsommar', 'moonlight', 'lady bird', 'ex machina', 'uncut gems'], display: 'A24' },
  { keys: ['disney'], searchTerms: ['lion king', 'frozen', 'moana', 'encanto', 'aladdin'], display: 'Disney' },
  { keys: ['dreamworks'], searchTerms: ['shrek', 'kung fu panda', 'how to train your dragon', 'madagascar'], display: 'DreamWorks' },
  { keys: ['lucasfilm', 'star wars'], searchTerms: ['star wars', 'indiana jones', 'rogue one'], display: 'Lucasfilm' },
  { keys: ['blumhouse'], searchTerms: ['get out', 'split', 'sinister', 'insidious', 'happy death day'], display: 'Blumhouse' },
  { keys: ['warner', 'warner bros', 'wb'], searchTerms: ['dark knight', 'inception', 'harry potter', 'dune', 'mad max'], display: 'Warner Bros.' },
  { keys: ['nolan', 'christopher nolan'], searchTerms: ['inception', 'interstellar', 'oppenheimer', 'tenet', 'memento'], display: 'Christopher Nolan' },
  { keys: ['tarantino', 'quentin tarantino'], searchTerms: ['pulp fiction', 'inglourious basterds', 'kill bill', 'django unchained'], display: 'Quentin Tarantino' },
  { keys: ['villeneuve', 'denis villeneuve'], searchTerms: ['dune', 'arrival', 'blade runner 2049', 'sicario', 'prisoners'], display: 'Denis Villeneuve' },
  { keys: ['miyazaki', 'hayao miyazaki'], searchTerms: ['spirited away', 'totoro', 'princess mononoke', 'ponyo', 'boy and the heron'], display: 'Hayao Miyazaki' },
  { keys: ['neon'], searchTerms: ['parasite', 'anora', 'anatomy of a fall', 'portrait of a lady on fire'], display: 'NEON' },
  { keys: ['universal'], searchTerms: ['jurassic park', 'oppenheimer', 'fast furious', 'jaws', 'back to the future'], display: 'Universal Pictures' },
  { keys: ['paramount'], searchTerms: ['mission impossible', 'godfather', 'top gun', 'interstellar', 'quiet place'], display: 'Paramount Pictures' },
  { keys: ['sony', 'columbia'], searchTerms: ['spider-man', 'blade runner 2049', 'baby driver', 'social network'], display: 'Sony Pictures' },
  { keys: ['searchlight'], searchTerms: ['grand budapest hotel', 'shape of water', 'poor things', 'jojo rabbit', 'birdman'], display: 'Searchlight Pictures' },
];

function resolveStudioPreset(raw?: string) {
  const n = (raw || '').trim().toLowerCase();
  if (!n) return null;
  return STUDIO_KEYWORD_MAP.find((s) => s.keys.some((k) => k === n || k.includes(n) || n.includes(k))) || null;
}

function itemMatchesFilters(item: CatalogResult, filters?: CatalogFilters): boolean {
  if (!filters) return true;
  if (filters.genre?.trim()) {
    const needles = genreNeedles(filters.genre);
    const haystack = `${item.genre || ''} ${item.description || ''}`.toLowerCase();
    const genreOnly = (item.genre || '').toLowerCase();
    const matched = needles.some((nd) => genreOnly.includes(nd)) || (genreOnly.length <= 6 && needles.some((nd) => haystack.includes(nd)));
    if (!matched) return false;
  }
  if (filters.studio?.trim()) {
    const sNeedle = filters.studio.trim().toLowerCase();
    const haystack = `${item.studio || ''} ${item.creator || ''} ${item.providerLabel || ''}`.toLowerCase();
    if (!haystack.includes(sNeedle)) return false;
  }
  if (filters.cast?.trim()) {
    const cNeedle = filters.cast.trim().toLowerCase();
    const tokens = cNeedle.split(/\s+/).filter(Boolean);
    const haystack = `${item.cast || ''} ${item.creator || ''} ${item.description || ''}`.toLowerCase();
    if (!haystack.includes(cNeedle) && !tokens.every((t) => haystack.includes(t))) return false;
  }
  if (filters.language?.trim()) {
    const langInfo = resolveLanguageInfo(filters.language);
    const rawNeedle = filters.language.trim().toLowerCase();
    const haystack = `${item.language || ''} ${item.description || ''}`.toLowerCase();
    const matched = langInfo
      ? haystack.includes(langInfo.name.toLowerCase()) || langInfo.aliases.some((al) => al.length >= 4 && haystack.includes(al))
      : haystack.includes(rawNeedle);
    if (!matched) return false;
  }
  if (typeof filters.minScore === 'number' && Number.isFinite(filters.minScore) && filters.minScore > 0) {
    const bestRating = Math.max(
      item.imdbRating ?? 0,
      item.tmdbRating ?? 0,
      item.rottenTomatoes ? item.rottenTomatoes / 10 : 0,
      item.score !== null ? (item.score > 10 ? item.score / 10 : item.score) : 0
    );
    if (bestRating < filters.minScore) return false;
  }
  return true;
}

function interleaveAndDedupe(batches: ProviderBatch[], mode: string, coversOnly = false): {
  results: CatalogResult[];
  sources: string[];
} {
  const activeSources = Array.from(new Set(batches.filter((b) => b.results.length > 0).map((b) => b.source)));
  const byKey = new Map<string, CatalogResult>();
  const orderedKeys: string[] = [];

  // Interleave round-robin so no single source dominates the top rows
  const maxLen = Math.max(0, ...batches.map((b) => b.results.length));
  for (let i = 0; i < maxLen; i++) {
    for (const batch of batches) {
      const item = batch.results[i];
      if (!item || !item.title || !item.title.trim()) continue;
      if (item.title.trim().toLowerCase() === 'untitled') continue;
      if (coversOnly && !item.poster) continue;

      const norm = normalizeTitleKey(item.title);
      if (!norm) continue;
      const key = `${item.type}|${norm}`;
      const existing = byKey.get(key);
      if (existing) {
        byKey.set(key, mergeCatalogEntries(existing, item));
      } else {
        byKey.set(key, { ...item, title: item.title.trim() });
        orderedKeys.push(key);
      }
    }
  }

  let merged = orderedKeys.map((k) => byKey.get(k)!);

  // Move entries with crisp artwork ahead of coverless fallbacks
  if (mode === 'new') {
    const currentYear = new Date().getFullYear();
    merged.sort((a, b) => {
      const aHasArt = a.poster ? 1 : 0;
      const bHasArt = b.poster ? 1 : 0;
      const aYear = a.year && a.year <= currentYear + 1 ? a.year : 0;
      const bYear = b.year && b.year <= currentYear + 1 ? b.year : 0;
      const aDate = a.releaseDate && a.releaseDate.slice(0, 4) <= String(currentYear + 1) ? a.releaseDate : `${aYear || '0000'}-00-00`;
      const bDate = b.releaseDate && b.releaseDate.slice(0, 4) <= String(currentYear + 1) ? b.releaseDate : `${bYear || '0000'}-00-00`;
      if (bDate !== aDate) return bDate.localeCompare(aDate);
      return bHasArt - aHasArt;
    });
  } else {
    // Keep chart interleaving order, but push coverless items behind items with artwork
    const withArt = merged.filter((x) => Boolean(x.poster));
    const withoutArt = merged.filter((x) => !x.poster);
    merged = [...withArt, ...withoutArt];
  }

  return { results: merged, sources: activeSources };
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

// 1) MOVIES — iTunes Top Movies RSS + Top Video Rentals RSS + iTunes Search + IMDb Public Index
async function fetchItunesMovieRss(
  feed: 'topmovies' | 'topvideorentals',
  label: string,
  country = 'us',
  genreId?: string
): Promise<ProviderBatch> {
  try {
    const genreSegment = genreId ? `/genre=${genreId}` : '';
    const url = `https://itunes.apple.com/${country}/rss/${feed}/limit=60${genreSegment}/json`;
    const json = await fetchJson(url);
    const entries = asArray<any>(json?.feed?.entry);
    const results: CatalogResult[] = entries
      .filter((e) => e?.['im:name']?.label && e?.id?.attributes?.['im:id'])
      .map((e) => {
        const imgs = asArray<any>(e['im:image']);
        const bestImg = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
        const rel = String(e['im:releaseDate']?.label || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(e.id.attributes['im:id']),
          provider: 'apple-movies',
          providerLabel: label,
          type: 'Movie',
          title: String(e['im:name'].label),
          creator: String(e['im:artist']?.label || ''),
          year,
          genre: String(e.category?.attributes?.label || 'Film'),
          description: stripHtml(e.summary?.label || '').slice(0, 360),
          poster: upgradeAppleArt(bestImg, '600x900'),
          banner: upgradeAppleArt(bestImg, '600x900'),
          totalUnits: 1,
          progressUnit: 'custom',
          releaseDate: rel ? rel.slice(0, 10) : year ? `${year}-01-01` : '',
          externalUrl: safeHttps(e.id?.label || ''),
          score: null,
        };
      });
    return { source: label, results };
  } catch {
    return { source: label, results: [] };
  }
}

async function fetchItunesMovieSearch(query: string, limit = 50): Promise<ProviderBatch> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&country=US&limit=${limit}`;
    const json = await fetchJson(url);
    const items = asArray<any>(json?.results);
    const results: CatalogResult[] = items
      .filter((e) => e?.trackId && e?.trackName)
      .map((e) => {
        const rel = String(e.releaseDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(e.trackId),
          provider: 'apple-movies',
          providerLabel: 'Apple Movies',
          type: 'Movie',
          title: String(e.trackName),
          creator: String(e.artistName || ''),
          year,
          genre: String(e.primaryGenreName || 'Film'),
          description: stripHtml(e.longDescription || e.shortDescription || '').slice(0, 360),
          poster: upgradeAppleArt(e.artworkUrl100, '600x900'),
          banner: upgradeAppleArt(e.artworkUrl100, '600x900'),
          totalUnits: 1,
          progressUnit: 'custom',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(e.trackViewUrl || ''),
          score: null,
        };
      });
    return { source: 'Apple Movies', results };
  } catch {
    return { source: 'Apple Movies', results: [] };
  }
}

async function fetchImdbMovies(query: string): Promise<ProviderBatch> {
  try {
    const q = query.trim();
    if (!q) return { source: 'IMDb Index', results: [] };
    const cleaned = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    const first = cleaned[0] || 'a';
    const url = `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(first)}/${encodeURIComponent(q)}.json`;
    const json = await fetchJson(url);
    const items = asArray<any>(json?.d);
    const results: CatalogResult[] = items
      .filter(
        (entry) =>
          entry?.id &&
          String(entry.id).startsWith('tt') &&
          entry?.l &&
          (!entry.qid || entry.qid === 'movie' || entry.qid === 'tvMovie')
      )
      .slice(0, 30)
      .map((entry) => ({
        id: String(entry.id),
        provider: 'imdb-public',
        providerLabel: 'IMDb Index',
        type: 'Movie',
        title: String(entry.l),
        creator: String(entry.s || ''),
        year: typeof entry.y === 'number' ? entry.y : null,
        genre: entry.qid === 'tvMovie' ? 'TV Film' : 'Feature Film',
        cast: String(entry.s || ''),
        description: entry.s ? `Featuring ${entry.s}.` : '',
        poster: upgradeImdbArt(entry.i?.imageUrl),
        banner: '',
        totalUnits: 1,
        progressUnit: 'custom',
        releaseDate: typeof entry.y === 'number' ? `${entry.y}-01-01` : '',
        externalUrl: `https://www.imdb.com/title/${encodeURIComponent(String(entry.id))}/`,
        score: null,
      }));
    return { source: 'IMDb Index', results };
  } catch {
    return { source: 'IMDb Index', results: [] };
  }
}

const MOVIE_RSS_WAVES: Array<{ country: string; genreId?: string; label: string }> = [
  { country: 'us', genreId: '4413', label: 'Apple Sci-Fi & Fantasy' },
  { country: 'us', genreId: '4401', label: 'Apple Action & Adventure' },
  { country: 'us', genreId: '4406', label: 'Apple Drama Charts' },
  { country: 'us', genreId: '4416', label: 'Apple Thriller Charts' },
  { country: 'us', genreId: '4404', label: 'Apple Comedy Charts' },
  { country: 'us', genreId: '4408', label: 'Apple Horror Charts' },
  { country: 'us', genreId: '4409', label: 'Apple Independent Films' },
  { country: 'us', genreId: '4405', label: 'Apple Documentary Charts' },
  { country: 'us', genreId: '4412', label: 'Apple Romance Charts' },
  { country: 'us', genreId: '4402', label: 'Apple Classic Cinema' },
  { country: 'us', genreId: '4407', label: 'Apple World Cinema' },
  { country: 'us', genreId: '4410', label: 'Apple Family & Animation' },
  { country: 'gb', label: 'Apple UK Top Movies' },
  { country: 'au', label: 'Apple AU Top Movies' },
  { country: 'fr', label: 'Apple FR Top Movies' },
  { country: 'de', label: 'Apple DE Top Movies' },
  { country: 'jp', label: 'Apple JP Top Movies' },
  { country: 'in', label: 'Apple IN Top Movies' },
  { country: 'es', label: 'Apple ES Top Movies' },
  { country: 'it', label: 'Apple IT Top Movies' },
  { country: 'us', genreId: '4417', label: 'Apple Western Charts' },
  { country: 'us', genreId: '4414', label: 'Apple Sports Films' },
  { country: 'us', genreId: '4411', label: 'Apple Music Films' },
  { country: 'kr', label: 'Apple KR Top Movies' },
  { country: 'br', label: 'Apple BR Top Movies' },
  { country: 'mx', label: 'Apple MX Top Movies' },
];

const MOVIE_SEARCH_WAVES = [
  'christopher nolan', 'studio ghibli', 'a24', 'quentin tarantino', 'martin scorsese',
  'steven spielberg', 'david fincher', 'denis villenueve', 'pixar', 'coen brothers',
  'alfred hitchcock', 'stanley kubrick', 'ridley scott', 'james cameron', 'akira kurosawa',
  'hayao miyazaki', 'mystery thriller', 'space sci fi', 'detective noir', 'war drama',
  'heist crime', 'biopic history', 'cyberpunk future', 'martial arts', 'vampire horror',
  'time travel', 'survival drama', 'sports underdog', 'coming of age', 'musical drama',
  'anime movie', 'award winner', 'cult classic', 'psychological thriller', 'epic fantasy',
  '2024 film', '2023 film', '2022 film', '2021 film', '2020 film',
  '1999 classic', '1994 classic', '1980s classic', '1970s cinema', 'documentary nature',
];

async function fetchTmdbBatch(
  mediaType: 'Movie' | 'TV',
  query: string,
  mode: string,
  page = 1
): Promise<ProviderBatch> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) return { source: 'TMDB', results: [], hasMore: false };
  try {
    const kind = mediaType === 'TV' ? 'tv' : 'movie';
    const endpoint = query.trim()
      ? `https://api.themoviedb.org/3/search/${kind}?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(query.trim())}&page=${page}&include_adult=false`
      : mode === 'trending'
        ? `https://api.themoviedb.org/3/trending/${kind}/week?api_key=${encodeURIComponent(apiKey)}&page=${page}`
        : mode === 'new'
          ? `https://api.themoviedb.org/3/${kind}/${kind === 'tv' ? 'on_the_air' : 'now_playing'}?api_key=${encodeURIComponent(apiKey)}&page=${page}`
          : `https://api.themoviedb.org/3/${kind}/popular?api_key=${encodeURIComponent(apiKey)}&page=${page}`;
    const json = await fetchJson(endpoint, undefined, 9000);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && (r?.title || r?.name))
      .map((r) => {
        const rel = String(r.release_date || r.first_air_date || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const genreNames = asArray<number>(r.genre_ids)
          .map((gid) => TMDB_GENRE_MAP[gid])
          .filter(Boolean)
          .slice(0, 3)
          .join(', ');
        return {
          id: String(r.id),
          provider: 'tmdb',
          providerLabel: 'TMDB',
          type: mediaType,
          title: String(r.title || r.name),
          creator: '',
          year,
          genre: genreNames || mediaType,
          language: isoToLanguageName(r.original_language),
          description: String(r.overview || '').slice(0, 360),
          poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : '',
          banner: r.backdrop_path ? `https://image.tmdb.org/t/p/w1280${r.backdrop_path}` : '',
          totalUnits: null,
          progressUnit: mediaType === 'TV' ? 'episodes' : 'minutes',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: `https://www.themoviedb.org/${kind}/${r.id}`,
          score: typeof r.vote_average === 'number' && r.vote_average > 0 ? Number(r.vote_average.toFixed(1)) : null,
          tmdbRating: typeof r.vote_average === 'number' && r.vote_average > 0 ? Number(r.vote_average.toFixed(1)) : null,
        };
      });
    const totalPages = Number(json?.total_pages) || 1;
    return { source: 'TMDB', results, hasMore: page < totalPages };
  } catch {
    return { source: 'TMDB', results: [], hasMore: false };
  }
}

// --- Universal Extra Keyless & Optional-API Fetchers (all API keys strictly optional) ---

const VB_UA = 'Vastbound/1.0 (https://github.com/Atticmemories/Vastbound)';

async function fetchImdbSuggestByType(query: string, type: 'Movie' | 'TV'): Promise<ProviderBatch> {
  const q = query.trim();
  if (!q) return { source: type === 'TV' ? 'IMDb TV' : 'IMDb', results: [], hasMore: false };
  try {
    const clean = q.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!clean) return { source: type === 'TV' ? 'IMDb TV' : 'IMDb', results: [], hasMore: false };
    const data = await fetchJson(`https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(clean[0])}/${encodeURIComponent(clean)}.json`, undefined, 6500);
    const rows = asArray<any>(data?.d);
    const results: CatalogResult[] = rows
      .filter((d) => {
        const qid = String(d?.qid || '').toLowerCase();
        if (type === 'TV') return qid === 'tvseries' || qid === 'tvminiseries' || qid === 'tvspecial';
        return qid === 'movie' || qid === 'tvmovie';
      })
      .slice(0, 20)
      .map((d) => {
        const id = String(d?.id || '');
        const poster = upgradeImdbArt(d?.i?.imageUrl);
        return {
          id,
          provider: 'imdb',
          providerLabel: type === 'TV' ? 'IMDb TV' : 'IMDb',
          type,
          title: String(d?.l || ''),
          creator: String(d?.s || ''),
          year: typeof d?.y === 'number' ? d.y : null,
          genre: type === 'TV' ? 'TV Series' : 'Movie',
          description: '',
          poster,
          banner: poster,
          totalUnits: null,
          progressUnit: type === 'TV' ? 'episodes' : 'custom',
          releaseDate: typeof d?.y === 'number' ? `${d.y}-01-01` : '',
          externalIds: id.startsWith('tt') ? { imdb: id } : undefined,
          externalUrl: id ? `https://www.imdb.com/title/${id}/` : '',
          score: null,
        };
      })
      .filter((x) => Boolean(x.id && x.title));
    return { source: type === 'TV' ? 'IMDb TV' : 'IMDb', results, hasMore: false };
  } catch {
    return { source: type === 'TV' ? 'IMDb TV' : 'IMDb', results: [], hasMore: false };
  }
}

async function fetchOmdbSearchBatch(type: 'Movie' | 'TV', query: string): Promise<ProviderBatch> {
  const key = (process.env.OMDB_API_KEY || '').trim();
  const q = query.trim();
  if (!key || !q) return { source: 'OMDb', results: [], hasMore: false };
  try {
    const omdbType = type === 'TV' ? 'series' : 'movie';
    const data = await fetchJson(`https://www.omdbapi.com/?apikey=${encodeURIComponent(key)}&s=${encodeURIComponent(q)}&type=${omdbType}`, undefined, 6500);
    const rows = asArray<any>(data?.Search);
    const results: CatalogResult[] = rows
      .filter((r) => r?.imdbID && r?.Title)
      .map((r) => {
        const poster = r.Poster && r.Poster !== 'N/A' ? safeHttps(r.Poster) : '';
        const yr = parseInt(String(r.Year || ''), 10);
        return {
          id: String(r.imdbID),
          provider: 'omdb',
          providerLabel: 'OMDb',
          type,
          title: String(r.Title),
          creator: '',
          year: Number.isFinite(yr) ? yr : null,
          genre: type,
          description: '',
          poster,
          banner: poster,
          totalUnits: null,
          progressUnit: type === 'TV' ? 'episodes' : 'custom',
          releaseDate: Number.isFinite(yr) ? `${yr}-01-01` : '',
          externalIds: { imdb: String(r.imdbID) },
          externalUrl: `https://www.imdb.com/title/${r.imdbID}/`,
          score: null,
        };
      });
    return { source: 'OMDb', results, hasMore: false };
  } catch {
    return { source: 'OMDb', results: [], hasMore: false };
  }
}

async function fetchTraktSearchBatch(type: 'Movie' | 'TV', query: string): Promise<ProviderBatch> {
  const clientId = (process.env.TRAKT_CLIENT_ID || '').trim();
  const q = query.trim();
  if (!clientId || !q) return { source: 'Trakt', results: [], hasMore: false };
  try {
    const tkType = type === 'TV' ? 'show' : 'movie';
    const rows = await fetchJson(
      `https://api.trakt.tv/search/${tkType}?query=${encodeURIComponent(q)}&limit=20&extended=full`,
      { headers: { 'trakt-api-version': '2', 'trakt-api-key': clientId, 'User-Agent': VB_UA } },
      6500
    );
    const results: CatalogResult[] = asArray<any>(rows)
      .map((entry) => entry?.[tkType])
      .filter((m) => m?.ids?.slug && m?.title)
      .map((m) => ({
        id: String(m.ids.trakt || m.ids.slug),
        provider: 'trakt',
        providerLabel: 'Trakt',
        type,
        title: String(m.title),
        creator: '',
        year: typeof m.year === 'number' ? m.year : null,
        genre: asArray<string>(m.genres).slice(0, 3).join(', ') || type,
        description: String(m.overview || '').slice(0, 360),
        poster: '',
        banner: '',
        totalUnits: type === 'TV' && typeof m.aired_episodes === 'number' ? m.aired_episodes : null,
        progressUnit: type === 'TV' ? 'episodes' : 'custom',
        releaseDate: m.released || m.first_aired?.slice(0, 10) || (m.year ? `${m.year}-01-01` : ''),
        externalIds: {
          ...(m.ids.imdb ? { imdb: String(m.ids.imdb) } : {}),
          ...(m.ids.tmdb ? { tmdb: String(m.ids.tmdb) } : {}),
          ...(m.ids.tvdb ? { tvdb: String(m.ids.tvdb) } : {}),
        },
        externalUrl: `https://trakt.tv/${tkType}s/${m.ids.slug}`,
        score: typeof m.rating === 'number' ? Number(m.rating.toFixed(1)) : null,
      }));
    return { source: 'Trakt', results, hasMore: false };
  } catch {
    return { source: 'Trakt', results: [], hasMore: false };
  }
}

async function fetchArchiveMediaBatch(
  type: 'Movie' | 'Comic' | 'Audiobook',
  query: string,
  rows = 24
): Promise<ProviderBatch> {
  const q = query.trim();
  if (!q) return { source: 'Internet Archive', results: [], hasMore: false };
  try {
    const scope =
      type === 'Movie'
        ? 'mediatype:movies AND (collection:feature_films OR collection:classic_cinema)'
        : type === 'Comic'
          ? 'mediatype:texts AND (collection:comics OR subject:comics OR subject:"graphic novel")'
          : 'mediatype:audio AND (collection:librivoxaudio OR subject:audiobook)';
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${scope} AND (${q})`)}&output=json&rows=${rows}&fl[]=identifier,title,year,creator,description`;
    const data = await fetchJson(url, { headers: { 'User-Agent': VB_UA } }, 6500);
    const docs = asArray<any>(data?.response?.docs);
    const results: CatalogResult[] = docs
      .filter((d) => d?.identifier && d?.title)
      .map((d) => {
        const yr = parseInt(String(d.year || ''), 10);
        const rawTitle = Array.isArray(d.title) ? d.title[0] : d.title;
        const rawCreator = Array.isArray(d.creator) ? d.creator.slice(0, 2).join(', ') : d.creator;
        const rawDesc = Array.isArray(d.description) ? d.description[0] : d.description;
        return {
          id: String(d.identifier),
          provider: 'archive',
          providerLabel: 'Internet Archive',
          type,
          title: String(rawTitle || '').trim(),
          creator: String(rawCreator || 'Archive Collection'),
          year: Number.isFinite(yr) && yr > 1800 && yr < 2100 ? yr : null,
          genre: type === 'Movie' ? 'Classic / Public Domain' : type === 'Comic' ? 'Comic Archive' : 'Public Domain Audio',
          description: stripHtml(String(rawDesc || '')).slice(0, 300),
          poster: `https://archive.org/services/img/${encodeURIComponent(String(d.identifier))}`,
          banner: '',
          totalUnits: null,
          progressUnit: type === 'Audiobook' ? 'hours' : 'custom',
          releaseDate: Number.isFinite(yr) ? `${yr}-01-01` : '',
          externalUrl: `https://archive.org/details/${encodeURIComponent(String(d.identifier))}`,
          score: null,
        };
      });
    return { source: 'Internet Archive', results, hasMore: false };
  } catch {
    return { source: 'Internet Archive', results: [], hasMore: false };
  }
}

async function fetchGogGamesBatch(query: string, page = 1): Promise<ProviderBatch> {
  try {
    const qParam = query.trim() ? `&query=${encodeURIComponent(query.trim())}` : '&order=desc:bestselling';
    const data = await fetchJson(
      `https://catalog.gog.com/v1/catalog?limit=24&page=${page}${qParam}&productType=in:game`,
      { headers: { 'User-Agent': VB_UA } },
      6500
    );
    const products = asArray<any>(data?.products);
    const results: CatalogResult[] = products
      .filter((p) => p?.id && p?.title)
      .map((p) => {
        const rel = String(p.releaseDate || '');
        const yr = rel ? Number(rel.slice(0, 4)) || null : null;
        const poster = safeHttps(p.coverVertical || p.coverHorizontal || '');
        const banner = safeHttps(p.coverHorizontal || p.coverVertical || '');
        const genres = asArray<any>(p.genres).map((g) => g?.name).filter(Boolean).slice(0, 3).join(', ');
        const devs = asArray<string>(p.developers).slice(0, 2).join(', ');
        return {
          id: String(p.id),
          provider: 'gog',
          providerLabel: 'GOG',
          type: 'Game',
          title: String(p.title),
          creator: devs || 'GOG',
          year: yr,
          genre: genres || 'PC Game',
          description: '',
          poster,
          banner,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: p.storeLink ? safeHttps(p.storeLink) : '',
          score: typeof p.reviewsRating === 'number' && p.reviewsRating > 0 ? Number((p.reviewsRating / 5).toFixed(1)) : null,
        };
      });
    const totalPages = Number(data?.pages) || 1;
    return { source: 'GOG', results, hasMore: page < totalPages };
  } catch {
    return { source: 'GOG', results: [], hasMore: false };
  }
}

async function fetchMobyGamesBatch(query: string): Promise<ProviderBatch> {
  const key = (process.env.MOBYGAMES_API_KEY || '').trim();
  const q = query.trim();
  if (!key || !q) return { source: 'MobyGames', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://api.mobygames.com/v1/games?api_key=${encodeURIComponent(key)}&title=${encodeURIComponent(q)}&limit=20`,
      { headers: { 'User-Agent': VB_UA } },
      6500
    );
    const games = asArray<any>(data?.games);
    const results: CatalogResult[] = games
      .filter((g) => g?.game_id && g?.title)
      .map((g) => {
        const poster = safeHttps(g?.sample_cover?.image || '');
        const genres = asArray<any>(g.genres).map((x) => x?.genre_name).filter(Boolean).slice(0, 3).join(', ');
        const rel = String(g?.platforms?.[0]?.first_release_date || '');
        const yr = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(g.game_id),
          provider: 'mobygames',
          providerLabel: 'MobyGames',
          type: 'Game',
          title: String(g.title),
          creator: '',
          year: yr,
          genre: genres || 'Game',
          description: stripHtml(String(g.description || '')).slice(0, 320),
          poster,
          banner: poster,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(g.moby_url || ''),
          score: typeof g.moby_score === 'number' ? Number(g.moby_score.toFixed(1)) : null,
        };
      });
    return { source: 'MobyGames', results, hasMore: false };
  } catch {
    return { source: 'MobyGames', results: [], hasMore: false };
  }
}

async function fetchMusicBrainzAlbums(query: string, offset = 0): Promise<ProviderBatch> {
  const q = query.trim();
  if (!q) return { source: 'MusicBrainz', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=20&offset=${offset}`,
      { headers: { 'User-Agent': VB_UA } },
      6500
    );
    const groups = asArray<any>(data?.['release-groups']);
    const results: CatalogResult[] = groups
      .filter((g) => g?.id && g?.title)
      .map((g) => {
        const artist = asArray<any>(g['artist-credit']).map((a) => a?.name).filter(Boolean).join(', ');
        const rel = String(g['first-release-date'] || '');
        const yr = rel ? Number(rel.slice(0, 4)) || null : null;
        const tag = asArray<any>(g.tags).map((t) => t?.name).filter(Boolean).slice(0, 2).join(', ');
        const cover = `https://coverartarchive.org/release-group/${g.id}/front-500`;
        return {
          id: String(g.id),
          provider: 'musicbrainz',
          providerLabel: 'MusicBrainz',
          type: 'Music',
          title: String(g.title),
          creator: artist || 'Unknown Artist',
          year: yr,
          genre: tag || String(g['primary-type'] || 'Album'),
          description: '',
          poster: cover,
          banner: cover,
          totalUnits: null,
          progressUnit: 'tracks',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: `https://musicbrainz.org/release-group/${g.id}`,
          score: null,
        };
      });
    const total = Number(data?.count) || 0;
    return { source: 'MusicBrainz', results, hasMore: offset + groups.length < total };
  } catch {
    return { source: 'MusicBrainz', results: [], hasMore: false };
  }
}

async function fetchDiscogsMusicBatch(query: string): Promise<ProviderBatch> {
  const token = (process.env.DISCOGS_TOKEN || '').trim();
  const q = query.trim();
  if (!token || !q) return { source: 'Discogs', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://api.discogs.com/database/search?q=${encodeURIComponent(q)}&type=release&per_page=20&token=${encodeURIComponent(token)}`,
      { headers: { 'User-Agent': VB_UA } },
      6500
    );
    const rows = asArray<any>(data?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.title)
      .map((r) => {
        const parts = String(r.title).split(' - ');
        const creator = parts.length > 1 ? parts[0].trim() : '';
        const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : String(r.title);
        const poster = safeHttps(r.cover_image || r.thumb || '');
        const yr = parseInt(String(r.year || ''), 10);
        return {
          id: String(r.id),
          provider: 'discogs',
          providerLabel: 'Discogs',
          type: 'Music',
          title,
          creator,
          year: Number.isFinite(yr) ? yr : null,
          genre: asArray<string>(r.genre).slice(0, 2).join(', ') || 'Album',
          description: asArray<string>(r.style).slice(0, 3).join(', '),
          poster,
          banner: poster,
          totalUnits: null,
          progressUnit: 'tracks',
          releaseDate: Number.isFinite(yr) ? `${yr}-01-01` : '',
          externalUrl: r.uri ? `https://www.discogs.com${r.uri}` : '',
          score: null,
        };
      });
    return { source: 'Discogs', results, hasMore: false };
  } catch {
    return { source: 'Discogs', results: [], hasMore: false };
  }
}

async function fetchLastFmMusicBatch(query: string): Promise<ProviderBatch> {
  const key = (process.env.LASTFM_API_KEY || '').trim();
  const q = query.trim();
  if (!key || !q) return { source: 'Last.fm', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://ws.audioscrobbler.com/2.0/?method=album.search&album=${encodeURIComponent(q)}&api_key=${encodeURIComponent(key)}&format=json&limit=20`,
      undefined,
      6500
    );
    const albums = asArray<any>(data?.results?.albummatches?.album);
    const results: CatalogResult[] = albums
      .filter((a) => a?.name)
      .map((a, idx) => {
        const imgs = asArray<any>(a.image);
        const bestImg = imgs.find((i) => i?.size === 'extralarge')?.['#text'] || imgs[imgs.length - 1]?.['#text'] || '';
        return {
          id: String(a.mbid || `${a.artist}-${a.name}-${idx}`),
          provider: 'lastfm',
          providerLabel: 'Last.fm',
          type: 'Music',
          title: String(a.name),
          creator: String(a.artist || ''),
          year: null,
          genre: 'Album',
          description: '',
          poster: safeHttps(bestImg),
          banner: safeHttps(bestImg),
          totalUnits: null,
          progressUnit: 'tracks',
          releaseDate: '',
          externalUrl: safeHttps(a.url || ''),
          score: null,
        };
      });
    return { source: 'Last.fm', results, hasMore: false };
  } catch {
    return { source: 'Last.fm', results: [], hasMore: false };
  }
}

async function fetchComicVineBatch(query: string): Promise<ProviderBatch> {
  const key = (process.env.COMIC_VINE_API_KEY || '').trim();
  const q = query.trim();
  if (!key || !q) return { source: 'Comic Vine', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://comicvine.gamespot.com/api/search/?api_key=${encodeURIComponent(key)}&format=json&resources=volume&query=${encodeURIComponent(q)}&limit=20`,
      { headers: { 'User-Agent': VB_UA } },
      6500
    );
    const rows = asArray<any>(data?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.name)
      .map((r) => {
        const poster = safeHttps(r?.image?.super_url || r?.image?.medium_url || '');
        const yr = parseInt(String(r.start_year || ''), 10);
        return {
          id: String(r.id),
          provider: 'comicvine',
          providerLabel: 'Comic Vine',
          type: 'Comic',
          title: String(r.name),
          creator: String(r?.publisher?.name || ''),
          year: Number.isFinite(yr) ? yr : null,
          genre: 'Comic Series',
          description: stripHtml(String(r.deck || r.description || '')).slice(0, 320),
          poster,
          banner: poster,
          totalUnits: typeof r.count_of_issues === 'number' ? r.count_of_issues : null,
          progressUnit: 'issues',
          releaseDate: Number.isFinite(yr) ? `${yr}-01-01` : '',
          externalUrl: safeHttps(r.site_detail_url || ''),
          score: null,
        };
      });
    return { source: 'Comic Vine', results, hasMore: false };
  } catch {
    return { source: 'Comic Vine', results: [], hasMore: false };
  }
}

async function fetchHardcoverBooksBatch(query: string): Promise<ProviderBatch> {
  const key = (process.env.HARDCOVER_API_KEY || '').trim();
  const q = query.trim();
  if (!key || !q) return { source: 'Hardcover', results: [], hasMore: false };
  try {
    const gql = {
      query: `query($q: String!) { search(query: $q, query_type: "Book", per_page: 20, page: 1) { results } }`,
      variables: { q },
    };
    const data = await fetchJson(
      'https://api.hardcover.app/v1/graphql',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: key.startsWith('Bearer ') ? key : `Bearer ${key}` },
        body: JSON.stringify(gql),
      },
      6500
    );
    const hits = asArray<any>(data?.data?.search?.results?.hits);
    const results: CatalogResult[] = hits
      .map((h) => h?.document)
      .filter((d) => d?.id && d?.title)
      .map((d) => ({
        id: String(d.id),
        provider: 'hardcover',
        providerLabel: 'Hardcover',
        type: 'Book',
        title: String(d.title),
        creator: asArray<string>(d.author_names).slice(0, 2).join(', '),
        year: typeof d.release_year === 'number' ? d.release_year : null,
        genre: asArray<string>(d.genres).slice(0, 3).join(', ') || 'Book',
        description: stripHtml(String(d.description || '')).slice(0, 320),
        poster: safeHttps(d?.image?.url || ''),
        banner: '',
        totalUnits: typeof d.pages === 'number' ? d.pages : null,
        progressUnit: 'pages',
        releaseDate: d.release_year ? `${d.release_year}-01-01` : '',
        externalUrl: d.slug ? `https://hardcover.app/books/${d.slug}` : '',
        score: typeof d.rating === 'number' ? Number((d.rating * 2).toFixed(1)) : null,
      }));
    return { source: 'Hardcover', results, hasMore: false };
  } catch {
    return { source: 'Hardcover', results: [], hasMore: false };
  }
}

async function fetchNytBestsellersBatch(): Promise<ProviderBatch> {
  const key = (process.env.NYT_BOOKS_API_KEY || '').trim();
  if (!key) return { source: 'NYT Books', results: [], hasMore: false };
  try {
    const data = await fetchJson(
      `https://api.nytimes.com/svc/books/v3/lists/current/hardcover-fiction.json?api-key=${encodeURIComponent(key)}`,
      undefined,
      6500
    );
    const books = asArray<any>(data?.results?.books);
    const results: CatalogResult[] = books
      .filter((b) => b?.title)
      .map((b) => ({
        id: String(b.primary_isbn13 || b.title),
        provider: 'nyt-books',
        providerLabel: 'NYT Bestsellers',
        type: 'Book',
        title: String(b.title),
        creator: String(b.author || ''),
        year: new Date().getFullYear(),
        genre: 'Bestseller',
        description: String(b.description || '').slice(0, 320),
        poster: safeHttps(b.book_image || ''),
        banner: '',
        totalUnits: null,
        progressUnit: 'pages',
        releaseDate: String(data?.results?.published_date || ''),
        externalUrl: safeHttps(b.amazon_product_url || ''),
        score: null,
      }));
    return { source: 'NYT Bestsellers', results, hasMore: false };
  } catch {
    return { source: 'NYT Bestsellers', results: [], hasMore: false };
  }
}

async function fetchPodcastIndexBatch(query: string): Promise<ProviderBatch> {
  const key = (process.env.PODCASTINDEX_KEY || '').trim();
  const secret = (process.env.PODCASTINDEX_SECRET || '').trim();
  const q = query.trim();
  if (!key || !secret || !q) return { source: 'Podcast Index', results: [], hasMore: false };
  try {
    const ts = Math.floor(Date.now() / 1000);
    const auth = crypto.createHash('sha1').update(`${key}${secret}${ts}`).digest('hex');
    const data = await fetchJson(
      `https://api.podcastindex.org/api/1.0/search/byterm?q=${encodeURIComponent(q)}&max=25`,
      {
        headers: {
          'User-Agent': VB_UA,
          'X-Auth-Key': key,
          'X-Auth-Date': String(ts),
          Authorization: auth,
        },
      },
      6500
    );
    const feeds = asArray<any>(data?.feeds);
    const results: CatalogResult[] = feeds
      .filter((f) => f?.id && f?.title)
      .map((f) => ({
        id: String(f.id),
        provider: 'podcastindex',
        providerLabel: 'Podcast Index',
        type: 'Podcast',
        title: String(f.title),
        creator: String(f.author || f.ownerName || ''),
        year: null,
        genre: Object.values(f.categories || {}).slice(0, 2).join(', ') || 'Podcast',
        description: stripHtml(String(f.description || '')).slice(0, 320),
        poster: safeHttps(f.image || f.artwork || ''),
        banner: '',
        totalUnits: typeof f.episodeCount === 'number' ? f.episodeCount : null,
        progressUnit: 'episodes',
        releaseDate: '',
        externalUrl: safeHttps(f.link || f.url || ''),
        score: null,
      }));
    return { source: 'Podcast Index', results, hasMore: false };
  } catch {
    return { source: 'Podcast Index', results: [], hasMore: false };
  }
}

async function fetchMoviesWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  const hasTmdb = Boolean((process.env.TMDB_API_KEY || '').trim());
  const hasOmdb = Boolean((process.env.OMDB_API_KEY || '').trim());
  const hasTrakt = Boolean((process.env.TRAKT_CLIENT_ID || '').trim());
  if (q) {
    if (wave === 0) {
      const batches = await Promise.all([
        hasTmdb ? fetchTmdbBatch('Movie', q, mode, 1) : Promise.resolve<ProviderBatch>({ source: 'TMDB', results: [], hasMore: false }),
        hasOmdb ? fetchOmdbSearchBatch('Movie', q) : Promise.resolve<ProviderBatch>({ source: 'OMDb', results: [], hasMore: false }),
        hasTrakt ? fetchTraktSearchBatch('Movie', q) : Promise.resolve<ProviderBatch>({ source: 'Trakt', results: [], hasMore: false }),
        fetchImdbMovies(q),
        fetchItunesMovieSearch(q, 50),
        fetchArchiveMediaBatch('Movie', q, 16),
      ]);
      const merged = interleaveAndDedupe(batches, 'search');
      return { ...merged, exhausted: false, hasEndlessPages: hasTmdb };
    }
    // Expand narrow queries with genre/related suffixes once on wave 1
    if (wave === 1) {
      const batches = await Promise.all([
        fetchItunesMovieSearch(`${q} movie`, 50),
        fetchItunesMovieSearch(`${q} film`, 50),
      ]);
      const merged = interleaveAndDedupe(batches, 'search');
      return { ...merged, exhausted: true, hasEndlessPages: false };
    }
    return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
  }

  if (wave === 0) {
    if (mode === 'trending') {
      const [scifi, action, drama] = await Promise.all([
        fetchItunesMovieRss('topmovies', 'Apple Sci-Fi & Fantasy', 'us', '4413'),
        fetchItunesMovieRss('topmovies', 'Apple Action Charts', 'us', '4401'),
        fetchItunesMovieRss('topmovies', 'Apple UK Top Movies', 'gb'),
      ]);
      return { ...interleaveAndDedupe([scifi, action, drama], 'trending'), exhausted: false, hasEndlessPages: true };
    }
    if (mode === 'new') {
      const [usTop, ukTop, rentals] = await Promise.all([
        fetchItunesMovieRss('topmovies', 'Apple Top Movies', 'us'),
        fetchItunesMovieRss('topmovies', 'Apple UK Top Movies', 'gb'),
        fetchItunesMovieRss('topvideorentals', 'Apple Top Rentals', 'us'),
      ]);
      return { ...interleaveAndDedupe([usTop, ukTop, rentals], 'new'), exhausted: false, hasEndlessPages: true };
    }
    const [tmdbTop, usTop, caTop] = await Promise.all([
      hasTmdb ? fetchTmdbBatch('Movie', '', 'popular', 1) : Promise.resolve<ProviderBatch>({ source: 'TMDB', results: [], hasMore: false }),
      fetchItunesMovieRss('topmovies', 'Apple US Top Movies', 'us'),
      fetchItunesMovieRss('topmovies', 'Apple CA Top Movies', 'ca'),
    ]);
    return { ...interleaveAndDedupe([tmdbTop, usTop, caTop], 'popular'), exhausted: false, hasEndlessPages: true };
  }

  // Subsequent waves pull pairs of RSS genre/region feeds, then curated film search waves
  const rssStart = (wave - 1) * 2;
  if (rssStart < MOVIE_RSS_WAVES.length) {
    const slice = MOVIE_RSS_WAVES.slice(rssStart, rssStart + 2);
    const batches = await Promise.all(
      slice.map((cfg) => fetchItunesMovieRss('topmovies', cfg.label, cfg.country, cfg.genreId))
    );
    return { ...interleaveAndDedupe(batches, mode), exhausted: false, hasEndlessPages: true };
  }

  const searchIdx = (wave - 1) * 2 - MOVIE_RSS_WAVES.length;
  if (searchIdx < MOVIE_SEARCH_WAVES.length) {
    const terms = MOVIE_SEARCH_WAVES.slice(searchIdx, searchIdx + 2);
    const batches = await Promise.all(terms.map((t) => fetchItunesMovieSearch(t, 50)));
    return { ...interleaveAndDedupe(batches, mode), exhausted: searchIdx + 2 >= MOVIE_SEARCH_WAVES.length, hasEndlessPages: true };
  }

  return { results: [], sources: [], exhausted: true, hasEndlessPages: true };
}

// 2) TV — TVmaze Shows + Web Schedule (trending/recent) + US Schedule + Search
function mapTvMazeShow(show: any, sourceLabel = 'TVmaze'): CatalogResult {
  const network = String(show.network?.name || show.webChannel?.name || '');
  return {
    id: String(show.id),
    provider: 'tvmaze',
    providerLabel: sourceLabel,
    type: 'TV',
    title: String(show.name || ''),
    creator: network,
    studio: network,
    language: String(show.language || ''),
    year: show.premiered ? Number(String(show.premiered).slice(0, 4)) || null : null,
    genre: Array.isArray(show.genres) ? show.genres.slice(0, 3).join(', ') : '',
    description: stripHtml(show.summary).slice(0, 360),
    poster: safeHttps(show.image?.medium || show.image?.original),
    banner: safeHttps(show.image?.original || show.image?.medium),
    totalUnits: null,
    progressUnit: 'episodes',
    releaseDate: typeof show.premiered === 'string' ? show.premiered : '',
    externalUrl: safeHttps(show.url),
    score: typeof show.rating?.average === 'number' ? show.rating.average : null,
  };
}

async function fetchTVWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  if (q) {
    if (wave === 0) {
      const [tvMazeRes, appleTvRes] = await Promise.allSettled([
        fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`),
        fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=tvShow&entity=tvSeason&country=US&limit=40`),
      ]);
      const tvmRows = tvMazeRes.status === 'fulfilled' ? asArray<any>(tvMazeRes.value) : [];
      const tvmResults = tvmRows.filter((r) => r?.show?.id && r?.show?.name).map((r) => mapTvMazeShow(r.show, 'TVmaze'));
      const appleRows = appleTvRes.status === 'fulfilled' ? asArray<any>(appleTvRes.value?.results) : [];
      const appleResults: CatalogResult[] = appleRows
        .filter((e) => e?.collectionId && e?.collectionName)
        .map((e) => {
          const rel = String(e.releaseDate || '');
          return {
            id: String(e.collectionId),
            provider: 'itunes',
            providerLabel: 'Apple TV',
            type: 'TV',
            title: String(e.collectionName).replace(/,?\s*Season\s*\d+$/i, '').trim(),
            creator: String(e.artistName || ''),
            year: rel ? Number(rel.slice(0, 4)) || null : null,
            genre: String(e.primaryGenreName || 'TV'),
            description: stripHtml(e.longDescription || e.shortDescription || '').slice(0, 360),
            poster: upgradeAppleArt(e.artworkUrl100, '600x900'),
            banner: upgradeAppleArt(e.artworkUrl100, '600x900'),
            totalUnits: typeof e.trackCount === 'number' ? e.trackCount : null,
            progressUnit: 'episodes',
            releaseDate: rel ? rel.slice(0, 10) : '',
            externalUrl: safeHttps(e.collectionViewUrl || ''),
            score: null,
          };
        });
      const [tmdbTv, omdbTv, traktTv, imdbTv] = await Promise.all([
        process.env.TMDB_API_KEY ? fetchTmdbBatch('TV', q, mode, 1) : Promise.resolve<ProviderBatch>({ source: 'TMDB', results: [] }),
        process.env.OMDB_API_KEY ? fetchOmdbSearchBatch('TV', q) : Promise.resolve<ProviderBatch>({ source: 'OMDb', results: [] }),
        process.env.TRAKT_CLIENT_ID ? fetchTraktSearchBatch('TV', q) : Promise.resolve<ProviderBatch>({ source: 'Trakt', results: [] }),
        fetchImdbSuggestByType(q, 'TV'),
      ]);
      const merged = interleaveAndDedupe(
        [
          tmdbTv,
          omdbTv,
          traktTv,
          imdbTv,
          { source: 'TVmaze', results: tvmResults },
          { source: 'Apple TV', results: appleResults },
        ],
        'search'
      );
      return { ...merged, exhausted: true, hasEndlessPages: false };
    }
    return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
  }

  // TVmaze has 300+ pages × 250 shows = 75,000+ shows!
  const pA = wave * 2;
  const pB = wave * 2 + 1;
  const requests: Promise<any>[] = [
    fetchJson(`https://api.tvmaze.com/shows?page=${pA}`),
    fetchJson(`https://api.tvmaze.com/shows?page=${pB}`),
  ];
  if (wave === 0) {
    requests.push(fetchJson('https://api.tvmaze.com/schedule/web'));
    requests.push(fetchJson('https://api.tvmaze.com/schedule?country=US'));
  }

  const settled = await Promise.allSettled(requests);
  const toList = (res: PromiseSettledResult<any> | undefined) =>
    res && res.status === 'fulfilled' ? asArray<any>(res.value) : [];

  const allShows = [...toList(settled[0]), ...toList(settled[1])].filter((s) => s?.id && s?.name && s?.image?.medium);
  if (allShows.length === 0 && wave > 0) {
    return { results: [], sources: [], exhausted: true, hasEndlessPages: true };
  }

  if (wave === 0) {
    const airingWeb = toList(settled[2]).map((ep) => ep?._embedded?.show).filter((s) => s?.id && s?.name && s?.image?.medium);
    const airingUs = toList(settled[3]).map((ep) => ep?.show).filter((s) => s?.id && s?.name && s?.image?.medium);

    if (mode === 'trending') {
      const byWeight = [...allShows].sort((a, b) => (b.weight || 0) - (a.weight || 0));
      return {
        ...interleaveAndDedupe(
          [
            { source: 'TVmaze Airing Today', results: [...airingWeb, ...airingUs].map((s) => mapTvMazeShow(s, 'TVmaze Airing')) },
            { source: 'TVmaze Trending', results: byWeight.map((s) => mapTvMazeShow(s, 'TVmaze')) },
          ],
          'trending'
        ),
        exhausted: false,
        hasEndlessPages: true,
      };
    }
    if (mode === 'new') {
      const recent = [...allShows, ...airingWeb, ...airingUs]
        .filter((s) => s.premiered)
        .sort((a, b) => String(b.premiered).localeCompare(String(a.premiered)));
      return {
        ...interleaveAndDedupe([{ source: 'TVmaze Premieres', results: recent.map((s) => mapTvMazeShow(s, 'TVmaze')) }], 'new'),
        exhausted: false,
        hasEndlessPages: true,
      };
    }
  }

  const ordered =
    mode === 'new'
      ? [...allShows].sort((a, b) => String(b.premiered || '').localeCompare(String(a.premiered || '')))
      : mode === 'trending'
        ? [...allShows].sort((a, b) => (b.weight || 0) - (a.weight || 0))
        : [...allShows].sort(
            (a, b) =>
              (b.weight || 0) * 0.6 + (b.rating?.average || 0) * 10 -
              ((a.weight || 0) * 0.6 + (a.rating?.average || 0) * 10)
          );

  return {
    ...interleaveAndDedupe([{ source: 'TVmaze Catalog', results: ordered.map((s) => mapTvMazeShow(s, 'TVmaze')) }], mode),
    exhausted: pB >= 300,
    hasEndlessPages: true,
  };
}

// 3) ANIME & MANGA — AniList GraphQL + Kitsu Public API merged
async function fetchAniListBatch(
  mediaType: 'ANIME' | 'MANGA',
  query: string,
  mode: string,
  page = 1,
  opts?: { genre?: string; country?: string }
): Promise<ProviderBatch> {
  try {
    const isSearch = Boolean(query.trim());
    const sort = isSearch
      ? 'SEARCH_MATCH'
      : mode === 'trending'
        ? 'TRENDING_DESC'
        : mode === 'new'
          ? 'START_DATE_DESC'
          : 'POPULARITY_DESC';

    const gql = `
      query ($page: Int, $perPage: Int, $search: String, $type: MediaType, $sort: [MediaSort], $genre: String, $countryOfOrigin: CountryCode) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { hasNextPage }
          media(search: $search, type: $type, sort: $sort, genre: $genre, countryOfOrigin: $countryOfOrigin, isAdult: false) {
            id
            title { english romaji }
            coverImage { extraLarge large }
            bannerImage
            genres
            countryOfOrigin
            episodes
            chapters
            volumes
            averageScore
            description(asHtml: false)
            startDate { year month day }
            studios(sort: [SEARCH_MATCH]) { nodes { name isAnimationStudio } }
            siteUrl
          }
        }
      }
    `;
    const currentYear = new Date().getFullYear();
    const variables: Record<string, unknown> = { page, perPage: 50, type: mediaType, sort: [sort] };
    if (isSearch) variables.search = query.trim();
    if (opts?.genre) variables.genre = opts.genre;
    if (opts?.country && /^[A-Z]{2}$/.test(opts.country)) variables.countryOfOrigin = opts.country;

    const json = await fetchJson('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: gql, variables }),
    });
    const hasMore = Boolean(json?.data?.Page?.pageInfo?.hasNextPage);
    const media = asArray<any>(json?.data?.Page?.media).filter(
      (m) => !(mode === 'new' && m.startDate?.year && m.startDate.year > currentYear + 1)
    );
    const typeLabel = mediaType === 'ANIME' ? 'Anime' : 'Manga';
    const results: CatalogResult[] = media.map((m) => {
      const y = m.startDate?.year || null;
      const mo = m.startDate?.month ? String(m.startDate.month).padStart(2, '0') : '01';
      const d = m.startDate?.day ? String(m.startDate.day).padStart(2, '0') : '01';
      const studioNodes = asArray<any>(m.studios?.nodes);
      const animationStudios = studioNodes.filter((n) => n?.isAnimationStudio && n?.name).map((n) => String(n.name));
      const allStudios = Array.from(new Set([...animationStudios, ...studioNodes.map((n) => String(n?.name || '')).filter(Boolean)]));
      const studioStr = allStudios.slice(0, 3).join(', ');
      const langName = isoToLanguageName(m.countryOfOrigin) || (mediaType === 'ANIME' ? 'Japanese' : '');
      return {
        id: String(m.id),
        provider: 'anilist',
        providerLabel: 'AniList',
        type: typeLabel,
        title: String(m.title?.english || m.title?.romaji || 'Untitled'),
        creator: allStudios[0] || '',
        studio: studioStr,
        language: langName,
        year: y,
        genre: Array.isArray(m.genres) ? m.genres.slice(0, 4).join(', ') : '',
        description: stripHtml(m.description).slice(0, 360),
        poster: safeHttps(m.coverImage?.extraLarge || m.coverImage?.large),
        banner: safeHttps(m.bannerImage),
        totalUnits: mediaType === 'ANIME' ? m.episodes || null : m.chapters || m.volumes || null,
        progressUnit: mediaType === 'ANIME' ? 'episodes' : m.chapters ? 'chapters' : 'volumes',
        releaseDate: y ? `${y}-${mo}-${d}` : '',
        externalUrl: safeHttps(m.siteUrl),
        score: typeof m.averageScore === 'number' ? Number((m.averageScore / 10).toFixed(1)) : null,
      };
    });
    return { source: 'AniList', results, hasMore };
  } catch {
    return { source: 'AniList', results: [], hasMore: false };
  }
}

async function fetchAniListStudioBatch(
  mediaType: 'ANIME' | 'MANGA',
  studioName: string,
  page = 1
): Promise<ProviderBatch> {
  try {
    const gql = `
      query ($search: String, $page: Int, $perPage: Int) {
        Studio(search: $search) {
          name
          media(page: $page, perPage: $perPage, sort: POPULARITY_DESC, isMain: false) {
            pageInfo { hasNextPage }
            nodes {
              id
              type
              title { english romaji }
              coverImage { extraLarge large }
              bannerImage
              genres
              countryOfOrigin
              episodes
              chapters
              volumes
              averageScore
              description(asHtml: false)
              startDate { year month day }
              siteUrl
            }
          }
        }
      }
    `;
    const json = await fetchJson('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: gql, variables: { search: studioName.trim(), page, perPage: 36 } }),
    });
    const studioObj = json?.data?.Studio;
    if (!studioObj) return { source: 'AniList Studios', results: [], hasMore: false };
    const matchedName = String(studioObj.name || studioName);
    const hasMore = Boolean(studioObj.media?.pageInfo?.hasNextPage);
    const nodes = asArray<any>(studioObj.media?.nodes).filter((m) => m?.type === mediaType);
    const typeLabel = mediaType === 'ANIME' ? 'Anime' : 'Manga';
    const results: CatalogResult[] = nodes.map((m) => {
      const y = m.startDate?.year || null;
      const mo = m.startDate?.month ? String(m.startDate.month).padStart(2, '0') : '01';
      const d = m.startDate?.day ? String(m.startDate.day).padStart(2, '0') : '01';
      return {
        id: String(m.id),
        provider: 'anilist',
        providerLabel: 'AniList',
        type: typeLabel,
        title: String(m.title?.english || m.title?.romaji || 'Untitled'),
        creator: matchedName,
        studio: matchedName,
        language: isoToLanguageName(m.countryOfOrigin) || (mediaType === 'ANIME' ? 'Japanese' : ''),
        year: y,
        genre: Array.isArray(m.genres) ? m.genres.slice(0, 4).join(', ') : '',
        description: stripHtml(m.description).slice(0, 360),
        poster: safeHttps(m.coverImage?.extraLarge || m.coverImage?.large),
        banner: safeHttps(m.bannerImage),
        totalUnits: mediaType === 'ANIME' ? m.episodes || null : m.chapters || m.volumes || null,
        progressUnit: mediaType === 'ANIME' ? 'episodes' : m.chapters ? 'chapters' : 'volumes',
        releaseDate: y ? `${y}-${mo}-${d}` : '',
        externalUrl: safeHttps(m.siteUrl),
        score: typeof m.averageScore === 'number' ? Number((m.averageScore / 10).toFixed(1)) : null,
      };
    });
    return { source: 'AniList Studios', results, hasMore };
  } catch {
    return { source: 'AniList Studios', results: [], hasMore: false };
  }
}

async function fetchKitsuBatch(
  mediaType: 'anime' | 'manga',
  query: string,
  mode: string,
  offset = 0
): Promise<ProviderBatch> {
  try {
    let url: string;
    if (query.trim()) {
      url = `https://kitsu.io/api/edge/${mediaType}?filter[text]=${encodeURIComponent(query.trim())}&page[limit]=20&page[offset]=${offset}`;
    } else if (mode === 'trending' && offset === 0) {
      url = `https://kitsu.io/api/edge/trending/${mediaType}`;
    } else if (mode === 'trending') {
      url = `https://kitsu.io/api/edge/${mediaType}?sort=-userCount&page[limit]=20&page[offset]=${offset}`;
    } else if (mode === 'new') {
      url = `https://kitsu.io/api/edge/${mediaType}?sort=-startDate&filter[status]=current&page[limit]=20&page[offset]=${offset}`;
    } else {
      url = `https://kitsu.io/api/edge/${mediaType}?sort=popularityRank&page[limit]=20&page[offset]=${offset}`;
    }
    const json = await fetchJson(url, undefined, 10000);
    const rows = asArray<any>(json?.data);
    const hasMore = rows.length >= 20 || Boolean(json?.links?.next);
    const typeLabel = mediaType === 'anime' ? 'Anime' : 'Manga';
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.attributes)
      .map((r) => {
        const a = r.attributes;
        const title = String(a.titles?.en || a.titles?.en_jp || a.canonicalTitle || '').trim();
        const rel = String(a.startDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(r.id),
          provider: 'kitsu',
          providerLabel: 'Kitsu',
          type: typeLabel,
          title,
          creator: '',
          year,
          genre: String(a.subtype || typeLabel),
          description: stripHtml(a.synopsis || '').slice(0, 360),
          poster: safeHttps(a.posterImage?.large || a.posterImage?.medium || a.posterImage?.original),
          banner: safeHttps(a.coverImage?.large || a.coverImage?.original),
          totalUnits: mediaType === 'anime' ? a.episodeCount || null : a.chapterCount || a.volumeCount || null,
          progressUnit: mediaType === 'anime' ? 'episodes' : a.chapterCount ? 'chapters' : 'volumes',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: `https://kitsu.io/${mediaType}/${a.slug || r.id}`,
          score: a.averageRating ? Number((Number(a.averageRating) / 10).toFixed(1)) : null,
        };
      })
      .filter((x) => Boolean(x.title));
    return { source: 'Kitsu', results, hasMore };
  } catch {
    return { source: 'Kitsu', results: [], hasMore: false };
  }
}

async function fetchMangaDexBatch(query: string, mode: string, offset = 0): Promise<ProviderBatch> {
  try {
    const orderParam =
      mode === 'new'
        ? 'order[latestUploadedChapter]=desc'
        : mode === 'trending'
          ? 'order[rating]=desc'
          : 'order[followedCount]=desc';
    const titleFilter = query.trim() ? `&title=${encodeURIComponent(query.trim())}` : '';
    const url = `https://api.mangadex.org/manga?limit=24&offset=${offset}&includes[]=cover_art&includes[]=author&contentRating[]=safe&contentRating[]=suggestive&${orderParam}${titleFilter}`;
    const json = await fetchJson(url, undefined, 9000);
    const rows = asArray<any>(json?.data);
    const results: CatalogResult[] = rows
      .filter((m) => m?.id && m?.attributes?.title)
      .map((m) => {
        const attr = m.attributes;
        const title = String(attr.title?.en || Object.values(attr.title || {})[0] || '').trim();
        const coverRel = asArray<any>(m.relationships).find((r) => r?.type === 'cover_art');
        const fileName = coverRel?.attributes?.fileName;
        const authorRel = asArray<any>(m.relationships).find((r) => r?.type === 'author');
        const year = Number(attr.year) || null;
        const desc = String(attr.description?.en || Object.values(attr.description || {})[0] || '');
        const tags = asArray<any>(attr.tags)
          .map((t) => t?.attributes?.name?.en)
          .filter(Boolean)
          .slice(0, 3)
          .join(', ');
        return {
          id: String(m.id),
          provider: 'mangadex',
          providerLabel: 'MangaDex',
          type: 'Manga',
          title,
          creator: String(authorRel?.attributes?.name || ''),
          year,
          genre: tags || 'Manga',
          language: isoToLanguageName(attr.originalLanguage),
          description: stripHtml(desc).slice(0, 320),
          poster: fileName ? `/api/image-proxy?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${m.id}/${fileName}.512.jpg`)}` : '',
          banner: fileName ? `/api/image-proxy?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${m.id}/${fileName}.512.jpg`)}` : '',
          totalUnits: Number(attr.lastChapter) || null,
          progressUnit: 'chapters',
          releaseDate: year ? `${year}-01-01` : '',
          externalUrl: `https://mangadex.org/title/${m.id}`,
          score: null,
        };
      })
      .filter((x) => Boolean(x.title));

    // Fetch real Manga-only Bayesian ratings in ONE batch request (never leaks Anime scores)
    if (results.length > 0) {
      try {
        const qs = results.map((r) => `manga[]=${encodeURIComponent(r.id)}`).join('&');
        const stats = await fetchJson(`https://api.mangadex.org/statistics/manga?${qs}`, undefined, 4500);
        const map = stats?.statistics || {};
        for (const r of results) {
          const bayes = Number(map?.[r.id]?.rating?.bayesian ?? map?.[r.id]?.rating?.average);
          if (Number.isFinite(bayes) && bayes > 0) {
            r.score = Number(Math.max(1, Math.min(10, bayes)).toFixed(1));
          }
        }
      } catch {
        // Non-fatal: keep Manga entries without rating if statistics endpoint is slow
      }
    }

    const total = Number(json?.total) || 0;
    return { source: 'MangaDex', results, hasMore: offset + rows.length < total };
  } catch {
    return { source: 'MangaDex', results: [], hasMore: false };
  }
}

async function fetchAniMangaWave(
  kind: 'ANIME' | 'MANGA',
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const tasks: Promise<ProviderBatch>[] = [
    fetchAniListBatch(kind, query, mode, wave + 1),
    fetchKitsuBatch(kind === 'ANIME' ? 'anime' : 'manga', query, mode, wave * 20),
  ];
  if (kind === 'MANGA') {
    tasks.push(fetchMangaDexBatch(query, mode, wave * 24));
  }
  const batches = await Promise.all(tasks);
  const anyMore = batches.some((b) => Boolean(b.hasMore));
  return {
    ...interleaveAndDedupe(batches, mode),
    exhausted: !anyMore && batches.every((b) => b.results.length === 0),
    hasEndlessPages: !query.trim() || anyMore,
  };
}

// 4) GAMES — Steam Store + CheapShark (Metacritic / Steam Ratings) + FreeToGame
async function fetchSteamGames(query: string, mode: string): Promise<ProviderBatch> {
  try {
    if (query.trim()) {
      const json = await fetchJson(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query.trim())}&l=english&cc=US`
      );
      const items = asArray<any>(json?.items);
      const results: CatalogResult[] = items.map((item) => {
        const id = String(item.id);
        return {
          id,
          provider: 'steam',
          providerLabel: 'Steam Store',
          type: 'Game',
          title: String(item.name || ''),
          creator: '',
          year: null,
          genre: 'PC Game',
          description: item.metascore ? `Metascore ${item.metascore} on Steam.` : 'Steam catalog entry.',
          poster: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`,
          banner: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: '',
          externalUrl: `https://store.steampowered.com/app/${id}/`,
          score: item.metascore ? Number((Number(item.metascore) / 10).toFixed(1)) : null,
        };
      });
      return { source: 'Steam Store', results };
    }

    const json = await fetchJson('https://store.steampowered.com/api/featuredcategories/?cc=US&l=english');
    const primary =
      mode === 'new'
        ? asArray<any>(json?.new_releases?.items)
        : mode === 'trending'
          ? [...asArray<any>(json?.top_sellers?.items), ...asArray<any>(json?.specials?.items)]
          : [...asArray<any>(json?.top_sellers?.items), ...asArray<any>(json?.coming_soon?.items)];
    const results: CatalogResult[] = primary
      .filter((item) => item?.id && item?.name)
      .map((item) => {
        const id = String(item.id);
        return {
          id,
          provider: 'steam',
          providerLabel: 'Steam Store',
          type: 'Game',
          title: String(item.name),
          creator: '',
          year: null,
          genre: 'PC Game',
          description: item.discount_percent ? `Highlighted on Steam (${item.discount_percent}% off).` : 'Featured on Steam.',
          poster: safeHttps(item.large_capsule_image || item.header_image || `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`),
          banner: safeHttps(item.header_image || `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`),
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: '',
          externalUrl: `https://store.steampowered.com/app/${id}/`,
          score: null,
        };
      });
    return { source: 'Steam Store', results };
  } catch {
    return { source: 'Steam Store', results: [] };
  }
}

const STEAM_GENRE_WAVES = [
  'rpg', 'action', 'indie', 'strategy', 'adventure', 'roguelike', 'horror', 'puzzle',
  'shooter', 'simulation', 'platformer', 'cyberpunk', 'fantasy', 'survival', 'racing',
  'mystery', 'co-op', 'tactical', 'open world', 'metroidvania', 'souls', 'stealth',
  'building', 'space', 'sports', 'anime', 'retro', 'vr', 'card', 'rhythm',
  'farming', 'detective', 'zombies', 'sandbox', 'turn based', 'deckbuilder', 'visual novel',
  'tower defense', 'fighting', 'exploration',
];

async function fetchCheapSharkGames(query: string, mode: string, pageNumber = 0): Promise<ProviderBatch> {
  try {
    const sortBy = mode === 'new' ? 'Release' : mode === 'trending' ? 'Recent' : 'Metacritic';
    const url = query.trim()
      ? `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(query.trim())}&sortBy=Metacritic&pageSize=40&pageNumber=${pageNumber}`
      : `https://www.cheapshark.com/api/1.0/deals?sortBy=${sortBy}&pageSize=60&pageNumber=${pageNumber}`;
    const rows = asArray<any>(await fetchJson(url));
    const results: CatalogResult[] = rows
      .filter((r) => r?.title && r?.steamAppID)
      .map((r) => {
        const appId = String(r.steamAppID);
        const rel = r.releaseDate && Number(r.releaseDate) > 0 ? new Date(Number(r.releaseDate) * 1000).toISOString().slice(0, 10) : '';
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const score =
          Number(r.metacriticScore) > 0
            ? Number((Number(r.metacriticScore) / 10).toFixed(1))
            : Number(r.steamRatingPercent) > 0
              ? Number((Number(r.steamRatingPercent) / 10).toFixed(1))
              : null;
        return {
          id: appId,
          provider: 'cheapshark',
          providerLabel: 'Metacritic / Steam',
          type: 'Game',
          title: String(r.title),
          creator: '',
          year,
          genre: r.steamRatingText ? String(r.steamRatingText) : 'PC Game',
          description: r.metacriticScore && Number(r.metacriticScore) > 0
            ? `Metacritic ${r.metacriticScore}/100${r.steamRatingPercent ? ` · Steam ${r.steamRatingPercent}% positive` : ''}.`
            : 'Tracked PC game catalog entry.',
          poster: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
          banner: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: rel,
          externalUrl: `https://store.steampowered.com/app/${appId}/`,
          score,
        };
      });
    return { source: 'Metacritic / Steam', results, hasMore: rows.length >= 30 };
  } catch {
    return { source: 'Metacritic / Steam', results: [], hasMore: false };
  }
}

async function fetchFreeToGameBatch(query: string, mode: string, wave = 0): Promise<ProviderBatch> {
  try {
    const sortBy = mode === 'new' ? 'release-date' : mode === 'trending' ? 'relevance' : 'popularity';
    const rawKey = `ftg-raw|${sortBy}`;
    let rows = getCached<any[]>(rawKey);
    if (!rows) {
      rows = asArray<any>(await fetchJson(`https://www.freetogame.com/api/games?sort-by=${sortBy}`));
      setCached(rawKey, rows);
    }
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter((g) => String(g.title || '').toLowerCase().includes(q) || String(g.genre || '').toLowerCase().includes(q))
      : rows;
    const slice = filtered.slice(wave * 30, wave * 30 + 30);
    const results: CatalogResult[] = slice.map((g) => ({
      id: String(g.id),
      provider: 'freetogame',
      providerLabel: 'FreeToGame',
      type: 'Game',
      title: String(g.title),
      creator: String(g.developer || g.publisher || ''),
      year: g.release_date ? Number(String(g.release_date).slice(0, 4)) || null : null,
      genre: String(g.genre || 'Game'),
      description: stripHtml(g.short_description || '').slice(0, 320),
      poster: safeHttps(g.thumbnail),
      banner: safeHttps(g.thumbnail),
      totalUnits: null,
      progressUnit: 'hours',
      releaseDate: typeof g.release_date === 'string' ? g.release_date.slice(0, 10) : '',
      externalUrl: safeHttps(g.freetogame_profile_url || g.game_url),
      score: null,
    }));
    return { source: 'FreeToGame', results, hasMore: (wave + 1) * 30 < filtered.length };
  } catch {
    return { source: 'FreeToGame', results: [], hasMore: false };
  }
}

type GamePlatformKey =
  | 'all'
  | 'pc'
  | 'playstation'
  | 'nintendo'
  | 'gameboy'
  | 'xbox'
  | 'android'
  | 'ios'
  | 'retro';

const GAME_PLATFORM_CONFIG: Record<
  GamePlatformKey,
  {
    label: string;
    rawgPlatforms: string;
    wikidataIds: string[];
    archiveCollection: string;
    searchHint: string;
  }
> = {
  all: {
    label: 'All Platforms',
    rawgPlatforms: '',
    wikidataIds: ['Q10683', 'Q1406', 'Q19610114', 'Q132020', 'Q13361286', 'Q1410467', 'Q94', 'Q48493'],
    archiveCollection: 'softwarelibrary_msdos_games OR consolelivingroom',
    searchHint: '',
  },
  pc: {
    label: 'PC / Steam',
    rawgPlatforms: '4',
    wikidataIds: ['Q1406'],
    archiveCollection: 'softwarelibrary_msdos_games',
    searchHint: 'PC',
  },
  playstation: {
    label: 'PlayStation',
    rawgPlatforms: '187,18,16,15,27,17,19',
    wikidataIds: ['Q10683', 'Q10680', 'Q10677', 'Q10681', 'Q63184502', 'Q170325', 'Q188808'],
    archiveCollection: 'softwarelibrary_ps1 OR consolelivingroom',
    searchHint: 'PlayStation',
  },
  nintendo: {
    label: 'Nintendo',
    rawgPlatforms: '7,8,9,10,11,13,83,105,79,49',
    wikidataIds: ['Q19610114', 'Q133585', 'Q8079', 'Q182172', 'Q184839', 'Q183259', 'Q172742', 'Q170323', 'Q203597'],
    archiveCollection: 'softwarelibrary_snes OR consolelivingroom',
    searchHint: 'Nintendo',
  },
  gameboy: {
    label: 'Game Boy',
    rawgPlatforms: '24,43,26',
    wikidataIds: ['Q186437', 'Q203992', 'Q188642'],
    archiveCollection: 'softwarelibrary_gb OR consolelivingroom',
    searchHint: 'Game Boy',
  },
  xbox: {
    label: 'Xbox',
    rawgPlatforms: '186,1,14,80',
    wikidataIds: ['Q13361286', 'Q132020', 'Q1410467', 'Q64513817'],
    archiveCollection: 'consolelivingroom',
    searchHint: 'Xbox',
  },
  android: {
    label: 'Android',
    rawgPlatforms: '21',
    wikidataIds: ['Q94'],
    archiveCollection: 'softwarelibrary_android',
    searchHint: 'Android',
  },
  ios: {
    label: 'iOS',
    rawgPlatforms: '3',
    wikidataIds: ['Q48493'],
    archiveCollection: 'consolelivingroom',
    searchHint: 'iOS',
  },
  retro: {
    label: 'Retro',
    rawgPlatforms: '107,119,167,106,74,166,77,12,55,49,79,83,26,43,24',
    wikidataIds: ['Q172742', 'Q183259', 'Q184839', 'Q186437', 'Q188642', 'Q10677', 'Q10680', 'Q206261'],
    archiveCollection: 'consolelivingroom OR internetarcade',
    searchHint: 'retro',
  },
};

function normalizeGamePlatform(raw: string): GamePlatformKey {
  const key = raw.trim().toLowerCase();
  if (key in GAME_PLATFORM_CONFIG) return key as GamePlatformKey;
  if (key === 'ps' || key.startsWith('ps')) return 'playstation';
  if (key === 'switch' || key === 'wii' || key === 'ds' || key === '3ds' || key === 'n64' || key === 'snes' || key === 'nes') return 'nintendo';
  if (key === 'gb' || key === 'gbc' || key === 'gba') return 'gameboy';
  if (key === 'mobile') return 'ios';
  if (key === 'steam') return 'pc';
  return 'all';
}

async function fetchRawgGames(
  query: string,
  mode: string,
  platform: GamePlatformKey,
  page = 1
): Promise<ProviderBatch> {
  const apiKey = (process.env.RAWG_API_KEY || '').trim();
  if (!apiKey) return { source: 'RAWG', results: [], hasMore: false };
  try {
    const cfg = GAME_PLATFORM_CONFIG[platform];
    const params = new URLSearchParams({
      key: apiKey,
      page: String(page),
      page_size: '30',
    });
    if (query.trim()) params.set('search', query.trim());
    else if (mode === 'new') params.set('ordering', '-released');
    else if (mode === 'trending') params.set('ordering', '-added');
    else params.set('ordering', '-rating');
    if (cfg.rawgPlatforms) params.set('platforms', cfg.rawgPlatforms);
    const json = await fetchJson(`https://api.rawg.io/api/games?${params.toString()}`, undefined, 10000);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((g) => g?.id && g?.name)
      .map((g) => {
        const rel = String(g.released || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const platforms = asArray<any>(g.platforms)
          .map((p) => p?.platform?.name)
          .filter(Boolean)
          .slice(0, 3)
          .join(', ');
        const genres = asArray<any>(g.genres)
          .map((x) => x?.name)
          .filter(Boolean)
          .slice(0, 2)
          .join(', ');
        return {
          id: String(g.id),
          provider: 'rawg',
          providerLabel: `RAWG · ${cfg.label}`,
          type: 'Game',
          title: String(g.name),
          creator: platforms || cfg.label,
          year,
          genre: genres || cfg.label,
          description: platforms ? `Platforms: ${platforms}.` : `${cfg.label} game catalog entry.`,
          poster: safeHttps(g.background_image || ''),
          banner: safeHttps(g.background_image || ''),
          totalUnits: Number(g.playtime) > 0 ? Number(g.playtime) : null,
          progressUnit: 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: g.slug ? `https://rawg.io/games/${g.slug}` : '',
          score: typeof g.metacritic === 'number' && g.metacritic > 0
            ? Number((g.metacritic / 10).toFixed(1))
            : typeof g.rating === 'number' && g.rating > 0
              ? Number((g.rating * 2).toFixed(1))
              : null,
        };
      });
    return { source: `RAWG (${cfg.label})`, results, hasMore: Boolean(json?.next) };
  } catch {
    return { source: 'RAWG', results: [], hasMore: false };
  }
}

async function fetchAppleIosGames(query: string, limit = 40): Promise<ProviderBatch> {
  try {
    const term = query.trim() || 'game';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=software&entity=software&genreId=6014&country=US&limit=${limit}`;
    const json = await fetchJson(url, undefined, 9000);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.trackId && r?.trackName && (r.artworkUrl512 || r.artworkUrl100))
      .map((r) => {
        const rel = String(r.releaseDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const art = upgradeAppleArt(r.artworkUrl512 || r.artworkUrl100, '600x600');
        return {
          id: String(r.trackId),
          provider: 'apple-ios-games',
          providerLabel: 'App Store (iOS)',
          type: 'Game',
          title: String(r.trackName),
          creator: String(r.sellerName || r.artistName || 'iOS'),
          year,
          genre: asArray<string>(r.genres).filter((g) => g && g !== 'Games').slice(0, 2).join(', ') || 'iOS Game',
          description: stripHtml(r.description || '').slice(0, 320),
          poster: art,
          banner: art,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(r.trackViewUrl || ''),
          score: typeof r.averageUserRating === 'number' && r.averageUserRating > 0
            ? Number((r.averageUserRating * 2).toFixed(1))
            : null,
        };
      });
    return { source: 'App Store (iOS)', results, hasMore: false };
  } catch {
    return { source: 'App Store (iOS)', results: [], hasMore: false };
  }
}

async function fetchWikidataConsoleGames(
  platform: GamePlatformKey,
  query: string,
  offset = 0
): Promise<ProviderBatch> {
  try {
    const cfg = GAME_PLATFORM_CONFIG[platform];
    const values = cfg.wikidataIds.map((id) => `wd:${id}`).join(' ');
    const safeQ = query.trim().replace(/["\\\n\r]/g, ' ').slice(0, 60);
    const filterClause = safeQ ? `FILTER(CONTAINS(LCASE(STR(?gameLabel)), "${safeQ.toLowerCase()}"))` : '';
    const sparql = `
SELECT DISTINCT ?game ?gameLabel (SAMPLE(?platLabel) AS ?platformName) (MIN(YEAR(?date)) AS ?releaseYear) (SAMPLE(?img) AS ?image) WHERE {
  VALUES ?plat { ${values} }
  ?game wdt:P31 wd:Q7889; wdt:P400 ?plat.
  ?plat rdfs:label ?platLabel. FILTER(LANG(?platLabel) = "en")
  ?game rdfs:label ?gameLabel. FILTER(LANG(?gameLabel) = "en")
  OPTIONAL { ?game wdt:P577 ?date. }
  OPTIONAL { ?game wdt:P18 ?img. }
  ${filterClause}
}
GROUP BY ?game ?gameLabel
ORDER BY DESC(?releaseYear)
LIMIT 30 OFFSET ${offset}`.trim();
    const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
    const json = await fetchJson(
      url,
      { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'Vastbound/1.0' } },
      10000
    );
    const bindings = asArray<any>(json?.results?.bindings);
    const results: CatalogResult[] = bindings
      .filter((b) => b?.game?.value && b?.gameLabel?.value)
      .map((b) => {
        const uri = String(b.game.value);
        const qid = uri.split('/').pop() || uri;
        const year = Number(b.releaseYear?.value) || null;
        const rawImg = b.image?.value ? String(b.image.value) : '';
        const poster = rawImg && rawImg.startsWith('http') ? safeHttps(rawImg) : '';
        const platName = String(b.platformName?.value || cfg.label);
        return {
          id: qid,
          provider: 'wikidata',
          providerLabel: `Wikidata · ${platName}`,
          type: 'Game',
          title: String(b.gameLabel.value),
          creator: platName,
          year,
          genre: cfg.label,
          description: `${platName} game entry from Wikidata.`,
          poster,
          banner: poster,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: year ? `${year}-01-01` : '',
          externalUrl: `https://www.wikidata.org/wiki/${qid}`,
          score: null,
        };
      });
    return { source: `Wikidata (${cfg.label})`, results, hasMore: bindings.length >= 30 };
  } catch {
    return { source: 'Wikidata Games', results: [], hasMore: false };
  }
}

async function fetchArchiveRetroGames(
  platform: GamePlatformKey,
  query: string,
  page = 1
): Promise<ProviderBatch> {
  try {
    const cfg = GAME_PLATFORM_CONFIG[platform];
    const qParts = [`(${cfg.archiveCollection})`, 'mediatype:software'];
    if (query.trim()) qParts.push(`title:(${query.trim().replace(/[^\w\s-]/g, ' ')})`);
    else if (cfg.searchHint && platform !== 'pc' && platform !== 'retro') {
      qParts.push(`(${cfg.searchHint})`);
    }
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qParts.join(' AND '))}&fl[]=identifier,title,year,creator,description&rows=24&page=${page}&output=json&sort[]=downloads+desc`;
    const json = await fetchJson(url, undefined, 9000);
    const docs = asArray<any>(json?.response?.docs);
    const results: CatalogResult[] = docs
      .filter((d) => d?.identifier && d?.title)
      .map((d) => {
        const id = String(d.identifier);
        const year = Number(d.year) || null;
        return {
          id,
          provider: 'internet-archive',
          providerLabel: `Internet Archive · ${cfg.label}`,
          type: 'Game',
          title: String(d.title),
          creator: Array.isArray(d.creator) ? d.creator.slice(0, 2).join(', ') : String(d.creator || cfg.label),
          year,
          genre: cfg.label,
          description: stripHtml(Array.isArray(d.description) ? d.description[0] : String(d.description || '')).slice(0, 300),
          poster: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          banner: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: year ? `${year}-01-01` : '',
          externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          score: null,
        };
      });
    return { source: 'Internet Archive', results, hasMore: docs.length >= 24 };
  } catch {
    return { source: 'Internet Archive', results: [], hasMore: false };
  }
}

async function fetchGamesWave(
  query: string,
  mode: string,
  wave: number,
  platformRaw = 'all'
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  const platform = normalizeGamePlatform(platformRaw);
  const hasRawg = Boolean((process.env.RAWG_API_KEY || '').trim());

  // Platform-specific console & mobile discovery
  if (platform === 'ios') {
    const batches = await Promise.all([
      hasRawg ? fetchRawgGames(q, mode, 'ios', wave + 1) : Promise.resolve<ProviderBatch>({ source: 'RAWG', results: [], hasMore: false }),
      wave === 0 ? fetchAppleIosGames(q, 50) : Promise.resolve<ProviderBatch>({ source: 'App Store (iOS)', results: [], hasMore: false }),
      fetchWikidataConsoleGames('ios', q, wave * 30),
    ]);
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { ...interleaveAndDedupe(batches, mode), exhausted: !anyMore && wave > 0, hasEndlessPages: !q };
  }

  if (platform !== 'all' && platform !== 'pc') {
    const batches = await Promise.all([
      hasRawg ? fetchRawgGames(q, mode, platform, wave + 1) : Promise.resolve<ProviderBatch>({ source: 'RAWG', results: [], hasMore: false }),
      fetchWikidataConsoleGames(platform, q, wave * 30),
      fetchArchiveRetroGames(platform, q, wave + 1),
    ]);
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { ...interleaveAndDedupe(batches, mode), exhausted: !anyMore, hasEndlessPages: !q };
  }

  if (q) {
    const batches = await Promise.all([
      hasRawg ? fetchRawgGames(q, mode, platform, wave + 1) : Promise.resolve<ProviderBatch>({ source: 'RAWG', results: [], hasMore: false }),
      wave === 0 && process.env.MOBYGAMES_API_KEY ? fetchMobyGamesBatch(q) : Promise.resolve<ProviderBatch>({ source: 'MobyGames', results: [], hasMore: false }),
      fetchCheapSharkGames(q, mode, wave),
      wave === 0 ? fetchSteamGames(q, mode) : Promise.resolve<ProviderBatch>({ source: 'Steam Store', results: [], hasMore: false }),
      fetchGogGamesBatch(q, wave + 1),
      fetchFreeToGameBatch(q, mode, wave),
      wave === 0 && platform === 'all' ? fetchAppleIosGames(q, 16) : Promise.resolve<ProviderBatch>({ source: 'App Store (iOS)', results: [], hasMore: false }),
    ]);
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { ...interleaveAndDedupe(batches, mode), exhausted: !anyMore && wave > 0, hasEndlessPages: false };
  }

  const steamTerm = wave > 0 && wave - 1 < STEAM_GENRE_WAVES.length ? STEAM_GENRE_WAVES[wave - 1] : '';
  const batches = await Promise.all([
    hasRawg ? fetchRawgGames('', mode, platform, wave + 1) : Promise.resolve<ProviderBatch>({ source: 'RAWG', results: [], hasMore: false }),
    fetchCheapSharkGames('', mode, wave),
    fetchGogGamesBatch('', wave + 1),
    wave === 0
      ? fetchSteamGames('', mode)
      : steamTerm
        ? fetchSteamGames(steamTerm, mode)
        : Promise.resolve<ProviderBatch>({ source: 'Steam Store', results: [], hasMore: false }),
    fetchFreeToGameBatch('', mode, wave),
  ]);
  const anyMore = batches.some((b) => Boolean(b.hasMore)) || wave < STEAM_GENRE_WAVES.length;
  return { ...interleaveAndDedupe(batches, mode), exhausted: !anyMore, hasEndlessPages: true };
}

// 5) BOOKS — Apple Books Top Paid/Free Charts + Open Library Trending/Search + Gutendex Classics
async function fetchAppleBooksRss(feed: 'top-paid' | 'top-free', label: string): Promise<ProviderBatch> {
  try {
    const json = await fetchJson(`https://rss.applemarketingtools.com/api/v2/us/books/${feed}/50/books.json`);
    const rows = asArray<any>(json?.feed?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.name)
      .map((r) => {
        const rel = String(r.releaseDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(r.id),
          provider: 'apple-books',
          providerLabel: label,
          type: 'Book',
          title: String(r.name),
          creator: String(r.artistName || ''),
          year,
          genre: asArray<any>(r.genres)
            .map((g) => g?.name)
            .filter((n) => n && n !== 'Books')
            .slice(0, 2)
            .join(', ') || 'Book',
          description: r.artistName ? `By ${r.artistName}.` : '',
          poster: upgradeAppleArt(r.artworkUrl100, '600x900'),
          banner: '',
          totalUnits: null,
          progressUnit: 'pages',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(r.url || ''),
          score: null,
        };
      });
    return { source: label, results };
  } catch {
    return { source: label, results: [] };
  }
}

async function fetchOpenLibTrending(window: 'daily' | 'weekly'): Promise<ProviderBatch> {
  try {
    const json = await fetchJson(`https://openlibrary.org/trending/${window}.json?limit=40`);
    const works = asArray<any>(json?.works);
    const results: CatalogResult[] = works
      .filter((w) => w?.key && w?.title && w?.cover_i)
      .map((w) => ({
        id: String(w.key),
        provider: 'openlibrary',
        providerLabel: 'Open Library',
        type: 'Book',
        title: String(w.title),
        creator: asArray<string>(w.author_name).slice(0, 2).join(', '),
        year: typeof w.first_publish_year === 'number' ? w.first_publish_year : null,
        genre: 'Trending Read',
        description: asArray<string>(w.author_name).length > 0 ? `By ${asArray<string>(w.author_name).slice(0, 2).join(', ')}.` : '',
        poster: `https://covers.openlibrary.org/b/id/${w.cover_i}-L.jpg`,
        banner: '',
        totalUnits: null,
        progressUnit: 'pages',
        releaseDate: typeof w.first_publish_year === 'number' ? `${w.first_publish_year}-01-01` : '',
        externalUrl: `https://openlibrary.org${w.key}`,
        score: null,
      }));
    return { source: 'Open Library', results };
  } catch {
    return { source: 'Open Library', results: [] };
  }
}

async function fetchOpenLibSearch(type: 'Book' | 'Comic', query: string, sort?: string): Promise<ProviderBatch> {
  try {
    const q = query.trim() || (type === 'Comic' ? 'subject:comics OR subject:graphic_novels' : 'fiction');
    const finalQ = type === 'Comic' && query.trim() ? `${q} comic` : q;
    const sortParam = sort ? `&sort=${encodeURIComponent(sort)}` : '';
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(finalQ)}${sortParam}&limit=45&fields=key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median`;
    const json = await fetchJson(url);
    const docs = asArray<any>(json?.docs);
    const results: CatalogResult[] = docs
      .filter((d) => d?.key && d?.title)
      .map((d) => ({
        id: String(d.key),
        provider: 'openlibrary',
        providerLabel: 'Open Library',
        type,
        title: String(d.title),
        creator: asArray<string>(d.author_name).slice(0, 2).join(', '),
        year: typeof d.first_publish_year === 'number' ? d.first_publish_year : null,
        genre: asArray<string>(d.subject).slice(0, 3).join(', ') || type,
        description: asArray<string>(d.author_name).length > 0 ? `By ${asArray<string>(d.author_name).slice(0, 2).join(', ')}.` : '',
        poster: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
        banner: '',
        totalUnits: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : null,
        progressUnit: type === 'Comic' ? 'issues' : 'pages',
        releaseDate: typeof d.first_publish_year === 'number' ? `${d.first_publish_year}-01-01` : '',
        externalUrl: `https://openlibrary.org${d.key}`,
        score: null,
      }));
    return { source: 'Open Library', results };
  } catch {
    return { source: 'Open Library', results: [] };
  }
}

async function fetchGutendexBooks(query: string, page = 1): Promise<ProviderBatch> {
  try {
    const url = query.trim()
      ? `https://gutendex.com/books/?search=${encodeURIComponent(query.trim())}&page=${page}`
      : `https://gutendex.com/books/?sort=popular&page=${page}`;
    const json = await fetchJson(url);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((b) => b?.id && b?.title && b?.formats?.['image/jpeg'])
      .map((b) => ({
        id: String(b.id),
        provider: 'gutendex',
        providerLabel: 'Project Gutenberg',
        type: 'Book',
        title: String(b.title),
        creator: asArray<any>(b.authors).map((a) => a?.name).filter(Boolean).slice(0, 2).join(', '),
        year: null,
        genre: asArray<string>(b.subjects).slice(0, 2).join(', ') || 'Classic Literature',
        description: b.download_count ? `Public-domain classic (${b.download_count.toLocaleString()} downloads).` : 'Public-domain classic.',
        poster: safeHttps(b.formats['image/jpeg']),
        banner: '',
        totalUnits: null,
        progressUnit: 'pages',
        releaseDate: '',
        externalUrl: `https://www.gutenberg.org/ebooks/${b.id}`,
        score: null,
      }));
    return { source: 'Project Gutenberg', results, hasMore: Boolean(json?.next) };
  } catch {
    return { source: 'Project Gutenberg', results: [], hasMore: false };
  }
}

async function fetchAppleEbooksSearch(
  type: 'Book' | 'Comic',
  term: string,
  label: string
): Promise<ProviderBatch> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=ebook&entity=ebook&country=US&limit=30`;
    const json = await fetchJson(url);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.trackId && r?.trackName && r?.artworkUrl100)
      .map((r) => {
        const rel = String(r.releaseDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const genres = asArray<string>(r.genres)
          .filter((g) => g && g !== 'Books' && g !== 'Fiction')
          .slice(0, 3)
          .join(', ');
        return {
          id: String(r.trackId),
          provider: 'apple-books',
          providerLabel: label,
          type,
          title: String(r.trackName),
          creator: String(r.artistName || ''),
          year,
          genre: genres || type,
          description: stripHtml(r.description || '').slice(0, 360),
          poster: upgradeAppleArt(r.artworkUrl100, '600x900'),
          banner: upgradeAppleArt(r.artworkUrl100, '600x900'),
          totalUnits: null,
          progressUnit: type === 'Comic' ? 'issues' : 'pages',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(r.trackViewUrl || ''),
          score: typeof r.averageUserRating === 'number' && r.averageUserRating > 0
            ? Number((r.averageUserRating * 2).toFixed(1))
            : null,
        };
      });
    return { source: label, results };
  } catch {
    return { source: label, results: [] };
  }
}

const BOOK_TOPIC_WAVES = [
  'science fiction', 'fantasy novel', 'mystery', 'thriller', 'history', 'biography',
  'philosophy', 'psychology', 'memoir', 'romance', 'horror', 'classics',
  'business', 'economics', 'astronomy', 'poetry', 'essays', 'literary fiction',
  'dystopian', 'adventure', 'mythology', 'design', 'architecture', 'nature',
  'politics', 'sociology', 'neuroscience', 'humor', 'travel', 'cooking',
];

async function fetchGoogleBooksBatch(query: string, startIndex = 0): Promise<ProviderBatch> {
  const apiKey = (process.env.GOOGLE_BOOKS_API_KEY || '').trim();
  if (!apiKey) return { source: 'Google Books', results: [], hasMore: false };
  try {
    const q = query.trim() || 'subject:fiction';
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&startIndex=${startIndex}&maxResults=25&key=${encodeURIComponent(apiKey)}`;
    const json = await fetchJson(url, undefined, 9000);
    const items = asArray<any>(json?.items);
    const results: CatalogResult[] = items
      .filter((it) => it?.id && it?.volumeInfo?.title)
      .map((it) => {
        const v = it.volumeInfo;
        const rel = String(v.publishedDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const rawImg = v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '';
        const poster = rawImg ? safeHttps(rawImg.replace('http://', 'https://')) : '';
        return {
          id: String(it.id),
          provider: 'google-books',
          providerLabel: 'Google Books',
          type: 'Book',
          title: String(v.title),
          creator: asArray<string>(v.authors).slice(0, 2).join(', '),
          year,
          genre: asArray<string>(v.categories).slice(0, 2).join(', ') || 'Book',
          description: stripHtml(v.description || '').slice(0, 320),
          poster,
          banner: poster,
          totalUnits: Number(v.pageCount) || null,
          progressUnit: 'pages',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(v.infoLink || ''),
          score: typeof v.averageRating === 'number' && v.averageRating > 0 ? Number((v.averageRating * 2).toFixed(1)) : null,
        };
      });
    return { source: 'Google Books', results, hasMore: items.length >= 25 };
  } catch {
    return { source: 'Google Books', results: [], hasMore: false };
  }
}

async function fetchBooksWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  const hasGoogleBooks = Boolean((process.env.GOOGLE_BOOKS_API_KEY || '').trim());
  if (q) {
    const batches = await Promise.all([
      hasGoogleBooks ? fetchGoogleBooksBatch(q, wave * 25) : Promise.resolve<ProviderBatch>({ source: 'Google Books', results: [], hasMore: false }),
      wave === 0 && process.env.HARDCOVER_API_KEY ? fetchHardcoverBooksBatch(q) : Promise.resolve<ProviderBatch>({ source: 'Hardcover', results: [], hasMore: false }),
      wave === 0 ? fetchAppleEbooksSearch('Book', q, 'Apple Books') : Promise.resolve<ProviderBatch>({ source: 'Apple Books', results: [], hasMore: false }),
      fetchGutendexBooks(q, wave + 1),
      wave === 0 ? fetchOpenLibSearch('Book', q) : Promise.resolve<ProviderBatch>({ source: 'Open Library', results: [], hasMore: false }),
    ]);
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { ...interleaveAndDedupe(batches, 'search'), exhausted: !anyMore && wave > 0, hasEndlessPages: anyMore };
  }

  if (wave === 0) {
    if (mode === 'trending') {
      const batches = await Promise.all([
        process.env.NYT_BOOKS_API_KEY ? fetchNytBestsellersBatch() : Promise.resolve<ProviderBatch>({ source: 'NYT Books', results: [], hasMore: false }),
        fetchAppleBooksRss('top-paid', 'Apple Top Books'),
        fetchAppleBooksRss('top-free', 'Apple Free Charts'),
        fetchGutendexBooks('', 1),
      ]);
      return { ...interleaveAndDedupe(batches, 'trending'), exhausted: false, hasEndlessPages: true };
    }
    if (mode === 'new') {
      const batches = await Promise.all([
        process.env.NYT_BOOKS_API_KEY ? fetchNytBestsellersBatch() : Promise.resolve<ProviderBatch>({ source: 'NYT Books', results: [], hasMore: false }),
        fetchAppleBooksRss('top-paid', 'Apple New & Top Books'),
        fetchAppleEbooksSearch('Book', 'bestseller 2025 novel', 'Apple Books'),
        fetchGutendexBooks('', 1),
      ]);
      return { ...interleaveAndDedupe(batches, 'new'), exhausted: false, hasEndlessPages: true };
    }
    const batches = await Promise.all([
      process.env.NYT_BOOKS_API_KEY ? fetchNytBestsellersBatch() : Promise.resolve<ProviderBatch>({ source: 'NYT Books', results: [], hasMore: false }),
      fetchAppleBooksRss('top-paid', 'Apple Top Books'),
      fetchGutendexBooks('', 1),
      fetchAppleEbooksSearch('Book', 'bestselling fiction novel', 'Apple Books'),
    ]);
    return { ...interleaveAndDedupe(batches, 'popular'), exhausted: false, hasEndlessPages: true };
  }

  // Subsequent waves paginate Gutendex (75,000+ books!) + rotate Apple Books topic queries
  const topic = BOOK_TOPIC_WAVES[(wave - 1) % BOOK_TOPIC_WAVES.length];
  const batches = await Promise.all([
    fetchGutendexBooks('', wave + 1),
    wave - 1 < BOOK_TOPIC_WAVES.length
      ? fetchAppleEbooksSearch('Book', topic, 'Apple Books')
      : Promise.resolve({ source: 'Apple Books', results: [] }),
  ]);
  const hasMoreGutenberg = batches[0].hasMore;
  return { ...interleaveAndDedupe(batches, mode), exhausted: !hasMoreGutenberg && batches.every((b) => b.results.length === 0), hasEndlessPages: true };
}

// 6) COMICS — Deep curated single-franchise waves on fast Apple Books CDN
const COMIC_WAVE_LIST: Array<{ term: string; label: string }> = [
  { term: 'watchmen', label: 'Classic Graphic Novels' },
  { term: 'sandman', label: 'Vertigo Classics' },
  { term: 'hellboy', label: 'Dark Horse Comics' },
  { term: 'batman', label: 'DC Comics' },
  { term: 'spider-man', label: 'Marvel Comics' },
  { term: 'invincible', label: 'Image Comics' },
  { term: 'daredevil', label: 'Marvel Comics' },
  { term: 'x-men', label: 'Marvel Comics' },
  { term: 'superman', label: 'DC Comics' },
  { term: 'avengers', label: 'Marvel Comics' },
  { term: 'wonder woman', label: 'DC Comics' },
  { term: 'swamp thing', label: 'Vertigo Classics' },
  { term: 'preacher', label: 'Vertigo Classics' },
  { term: 'fables', label: 'Vertigo Classics' },
  { term: 'walking dead', label: 'Image Comics' },
  { term: 'saga', label: 'Image Comics' },
  { term: 'spawn', label: 'Image Comics' },
  { term: 'akira', label: 'Classic Graphic Novels' },
  { term: 'green lantern', label: 'DC Comics' },
  { term: 'flash', label: 'DC Comics' },
  { term: 'iron man', label: 'Marvel Comics' },
  { term: 'thor', label: 'Marvel Comics' },
  { term: 'deadpool', label: 'Marvel Comics' },
  { term: 'wolverine', label: 'Marvel Comics' },
  { term: 'fantastic four', label: 'Marvel Comics' },
  { term: 'moon knight', label: 'Marvel Comics' },
  { term: 'hawkeye', label: 'Marvel Comics' },
  { term: 'punisher', label: 'Marvel Comics' },
  { term: 'catwoman', label: 'DC Comics' },
  { term: 'joker', label: 'DC Comics' },
  { term: 'nightwing', label: 'DC Comics' },
  { term: 'aquaman', label: 'DC Comics' },
  { term: 'teen titans', label: 'DC Comics' },
  { term: 'justice league', label: 'DC Comics' },
  { term: 'black panther', label: 'Marvel Comics' },
  { term: 'doctor strange', label: 'Marvel Comics' },
  { term: 'venom', label: 'Marvel Comics' },
  { term: 'silver surfer', label: 'Marvel Comics' },
  { term: 'judge dredd', label: '2000 AD' },
  { term: 'transformers', label: 'IDW Comics' },
  { term: 'conan', label: 'Dark Horse Comics' },
  { term: 'witcher', label: 'Dark Horse Comics' },
  { term: 'bone', label: 'Graphic Novels' },
  { term: 'persepolis', label: 'Graphic Novels' },
  { term: 'maus', label: 'Classic Graphic Novels' },
  { term: 'transmetropolitan', label: 'Vertigo Classics' },
];

async function fetchComicsWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  const filterClassics = (batch: ProviderBatch): ProviderBatch => ({
    ...batch,
    results: batch.results.filter(
      (item) =>
        !/wuthering|hamlet|scarlet letter|alquimista|hobbit|wimpy kid|sapiens|étranger|pride and prejudice|gatsby|macbeth|dracula|frankenstein/i.test(
          item.title
        )
    ),
  });

  if (q) {
    if (wave === 0) {
      const batches = await Promise.all([
        process.env.COMIC_VINE_API_KEY ? fetchComicVineBatch(q) : Promise.resolve<ProviderBatch>({ source: 'Comic Vine', results: [], hasMore: false }),
        fetchAppleEbooksSearch('Comic', `${q} comic`, 'Apple Comics'),
        fetchAppleEbooksSearch('Comic', q, 'Apple Books'),
        fetchArchiveMediaBatch('Comic', q, 18),
      ]);
      return { ...interleaveAndDedupe(batches, 'search'), exhausted: false, hasEndlessPages: false };
    }
    if (wave === 1) {
      const batch = await fetchAppleEbooksSearch('Comic', `${q} graphic novel`, 'Apple Comics');
      return { ...interleaveAndDedupe([batch], 'search'), exhausted: true, hasEndlessPages: false };
    }
    return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
  }

  const ordered =
    mode === 'trending'
      ? [...COMIC_WAVE_LIST.slice(4), ...COMIC_WAVE_LIST.slice(0, 4)]
      : mode === 'new'
        ? [...COMIC_WAVE_LIST.slice(8), ...COMIC_WAVE_LIST.slice(0, 8)]
        : COMIC_WAVE_LIST;

  const start = wave * 2;
  if (start >= ordered.length) {
    return { results: [], sources: [], exhausted: true, hasEndlessPages: true };
  }
  const slice = ordered.slice(start, start + 2);
  const batches = await Promise.all(slice.map((c) => fetchAppleEbooksSearch('Comic', c.term, c.label)));
  return {
    ...interleaveAndDedupe(batches.map(filterClassics), mode),
    exhausted: start + 2 >= ordered.length,
    hasEndlessPages: true,
  };
}

// 7) MUSIC — Apple Most-Played Albums RSS + iTunes Top Albums RSS + Deezer Chart Albums + Search
async function fetchAppleMusicRss(): Promise<ProviderBatch> {
  try {
    const json = await fetchJson('https://rss.applemarketingtools.com/api/v2/us/music/most-played/50/albums.json');
    const rows = asArray<any>(json?.feed?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.name)
      .map((r) => {
        const rel = String(r.releaseDate || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        return {
          id: String(r.id),
          provider: 'apple-music',
          providerLabel: 'Apple Music Charts',
          type: 'Music',
          title: String(r.name),
          creator: String(r.artistName || ''),
          year,
          genre: asArray<any>(r.genres).map((g) => g?.name).filter((n) => n && n !== 'Music').slice(0, 2).join(', ') || 'Album',
          description: r.artistName ? `Album by ${r.artistName}.` : '',
          poster: upgradeAppleArt(r.artworkUrl100, '600x600'),
          banner: upgradeAppleArt(r.artworkUrl100, '600x600'),
          totalUnits: null,
          progressUnit: 'tracks',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(r.url || ''),
          score: null,
        };
      });
    return { source: 'Apple Music Charts', results };
  } catch {
    return { source: 'Apple Music Charts', results: [] };
  }
}

async function fetchItunesTopAlbumsRss(): Promise<ProviderBatch> {
  try {
    const json = await fetchJson('https://itunes.apple.com/us/rss/topalbums/limit=60/json');
    const entries = asArray<any>(json?.feed?.entry);
    const results: CatalogResult[] = entries
      .filter((e) => e?.['im:name']?.label && e?.id?.attributes?.['im:id'])
      .map((e) => {
        const imgs = asArray<any>(e['im:image']);
        const bestImg = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
        const rel = String(e['im:releaseDate']?.label || '');
        return {
          id: String(e.id.attributes['im:id']),
          provider: 'itunes',
          providerLabel: 'iTunes Top Albums',
          type: 'Music',
          title: String(e['im:name'].label),
          creator: String(e['im:artist']?.label || ''),
          year: rel ? Number(rel.slice(0, 4)) || null : null,
          genre: String(e.category?.attributes?.label || 'Music'),
          description: e['im:itemCount']?.label ? `${e['im:itemCount'].label} tracks.` : '',
          poster: upgradeAppleArt(bestImg, '600x600'),
          banner: upgradeAppleArt(bestImg, '600x600'),
          totalUnits: Number(e['im:itemCount']?.label) || null,
          progressUnit: 'tracks',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(e.id?.label || ''),
          score: null,
        };
      });
    return { source: 'iTunes Top Albums', results };
  } catch {
    return { source: 'iTunes Top Albums', results: [] };
  }
}

async function fetchDeezerAlbums(query: string, index = 0, limit = 40): Promise<ProviderBatch> {
  try {
    const url = query.trim()
      ? `https://api.deezer.com/search/album?q=${encodeURIComponent(query.trim())}&index=${index}&limit=${limit}`
      : `https://api.deezer.com/chart/0/albums?index=${index}&limit=${limit}`;
    const json = await fetchJson(url);
    const rows = asArray<any>(json?.data);
    const results: CatalogResult[] = rows
      .filter((a) => a?.id && a?.title && (a.cover_xl || a.cover_big || a.cover_medium))
      .map((a) => ({
        id: String(a.id),
        provider: 'deezer',
        providerLabel: 'Deezer',
        type: 'Music',
        title: String(a.title),
        creator: String(a.artist?.name || ''),
        year: null,
        genre: a.record_type ? String(a.record_type) : 'Album',
        description: a.artist?.name ? `Album by ${a.artist.name}.` : '',
        poster: safeHttps(a.cover_xl || a.cover_big || a.cover_medium),
        banner: safeHttps(a.cover_xl || a.cover_big),
        totalUnits: typeof a.nb_tracks === 'number' ? a.nb_tracks : null,
        progressUnit: 'tracks',
        releaseDate: '',
        externalUrl: safeHttps(a.link || ''),
        score: null,
      }));
    return { source: 'Deezer', results, hasMore: Boolean(json?.next) || rows.length >= limit };
  } catch {
    return { source: 'Deezer', results: [], hasMore: false };
  }
}

async function fetchItunesSearch(
  type: 'Music' | 'Podcast' | 'Audiobook',
  query: string,
  limit = 45
): Promise<ProviderBatch> {
  try {
    const mediaParam =
      type === 'Music' ? 'media=music&entity=album' : type === 'Podcast' ? 'media=podcast' : 'media=audiobook';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&${mediaParam}&country=US&limit=${limit}`;
    const json = await fetchJson(url);
    const items = asArray<any>(json?.results);
    const results: CatalogResult[] = items
      .filter((entry) => entry?.collectionName || entry?.trackName)
      .map((entry) => {
        const art = upgradeAppleArt(entry.artworkUrl100, '600x600');
        const rel = String(entry.releaseDate || '');
        return {
          id: String(entry.collectionId || entry.trackId || Math.random()),
          provider: 'itunes',
          providerLabel: 'Apple Catalog',
          type,
          title: String(entry.collectionName || entry.trackName),
          creator: String(entry.artistName || ''),
          year: rel ? Number(rel.slice(0, 4)) || null : null,
          genre: String(entry.primaryGenreName || type),
          description: stripHtml(entry.description || (entry.trackCount ? `${entry.trackCount} tracks/episodes.` : '')).slice(0, 320),
          poster: art,
          banner: art,
          totalUnits: typeof entry.trackCount === 'number' ? entry.trackCount : null,
          progressUnit: type === 'Music' ? 'tracks' : type === 'Podcast' ? 'episodes' : 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(entry.collectionViewUrl || entry.trackViewUrl),
          score: null,
        };
      });
    return { source: 'Apple Catalog', results };
  } catch {
    return { source: 'Apple Catalog', results: [] };
  }
}

const MUSIC_GENRE_WAVES = [
  'rock', 'hip hop', 'jazz', 'electronic', 'indie', 'pop', 'r&b', 'classical',
  'metal', 'folk', 'soul', 'blues', 'ambient', 'punk', 'funk', 'country',
  'latin', 'soundtrack', 'alternative', 'reggae', 'house', 'techno', 'synthwave',
  'disco', 'acoustic', 'lo-fi', 'post-rock', 'shoegaze', 'dream pop', 'prog rock',
];

async function fetchMusicWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([
      fetchDeezerAlbums(q, wave * 40, 40),
      fetchMusicBrainzAlbums(q, wave * 20),
      wave === 0 ? fetchItunesSearch('Music', q, 45) : Promise.resolve({ source: 'Apple Catalog', results: [] }),
      wave === 0 && process.env.DISCOGS_TOKEN ? fetchDiscogsMusicBatch(q) : Promise.resolve<ProviderBatch>({ source: 'Discogs', results: [], hasMore: false }),
      wave === 0 && process.env.LASTFM_API_KEY ? fetchLastFmMusicBatch(q) : Promise.resolve<ProviderBatch>({ source: 'Last.fm', results: [], hasMore: false }),
    ]);
    return {
      ...interleaveAndDedupe(batches, 'search'),
      exhausted: !batches[0].hasMore && !batches[1].hasMore && batches[0].results.length === 0 && batches[1].results.length === 0,
      hasEndlessPages: Boolean(batches[0].hasMore || batches[1].hasMore),
    };
  }
  if (wave === 0) {
    const [appleChart, itunesTop, deezer] = await Promise.all([
      fetchAppleMusicRss(),
      fetchItunesTopAlbumsRss(),
      fetchDeezerAlbums('', 0, 50),
    ]);
    const batches = mode === 'trending' ? [deezer, appleChart, itunesTop] : [appleChart, itunesTop, deezer];
    return { ...interleaveAndDedupe(batches, mode), exhausted: false, hasEndlessPages: true };
  }

  const genreIdx = (wave - 1) % MUSIC_GENRE_WAVES.length;
  const pageInGenre = Math.floor((wave - 1) / MUSIC_GENRE_WAVES.length);
  const genre = MUSIC_GENRE_WAVES[genreIdx];
  const batches = await Promise.all([
    fetchDeezerAlbums(genre, pageInGenre * 40, 40),
    pageInGenre === 0 ? fetchItunesSearch('Music', genre, 40) : Promise.resolve({ source: 'Apple Catalog', results: [] }),
  ]);
  return { ...interleaveAndDedupe(batches, mode), exhausted: wave > 120, hasEndlessPages: true };
}

// 8) PODCASTS & AUDIOBOOKS — Apple Marketing Tools Top Charts + iTunes Top RSS + Search
async function fetchAppleMarketingAudio(
  kind: 'podcasts' | 'audio-books',
  type: 'Podcast' | 'Audiobook',
  label: string
): Promise<ProviderBatch> {
  try {
    const url =
      kind === 'podcasts'
        ? 'https://rss.applemarketingtools.com/api/v2/us/podcasts/top/60/podcasts.json'
        : 'https://rss.applemarketingtools.com/api/v2/us/audio-books/top/60/audio-books.json';
    const json = await fetchJson(url);
    const rows = asArray<any>(json?.feed?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && r?.name)
      .map((r) => {
        const rel = String(r.releaseDate || '');
        return {
          id: String(r.id),
          provider: kind === 'podcasts' ? 'apple-podcasts' : 'apple-audiobooks',
          providerLabel: label,
          type,
          title: String(r.name),
          creator: String(r.artistName || ''),
          year: rel ? Number(rel.slice(0, 4)) || null : null,
          genre: asArray<any>(r.genres).map((g) => g?.name).filter((n) => n && n !== 'Podcasts' && n !== 'Audiobooks').slice(0, 2).join(', ') || type,
          description: r.artistName ? `By ${r.artistName}.` : '',
          poster: upgradeAppleArt(r.artworkUrl100, '600x600'),
          banner: upgradeAppleArt(r.artworkUrl100, '600x600'),
          totalUnits: null,
          progressUnit: type === 'Podcast' ? 'episodes' : 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(r.url || ''),
          score: null,
        };
      });
    return { source: label, results };
  } catch {
    return { source: label, results: [] };
  }
}

async function fetchItunesAudioRss(feed: 'toppodcasts' | 'topaudiobooks', type: 'Podcast' | 'Audiobook', label: string): Promise<ProviderBatch> {
  try {
    const json = await fetchJson(`https://itunes.apple.com/us/rss/${feed}/limit=60/json`);
    const entries = asArray<any>(json?.feed?.entry);
    const results: CatalogResult[] = entries
      .filter((e) => e?.['im:name']?.label && e?.id?.attributes?.['im:id'])
      .map((e) => {
        const imgs = asArray<any>(e['im:image']);
        const bestImg = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
        const rel = String(e['im:releaseDate']?.label || '');
        return {
          id: String(e.id.attributes['im:id']),
          provider: 'itunes',
          providerLabel: label,
          type,
          title: String(e['im:name'].label),
          creator: String(e['im:artist']?.label || ''),
          year: rel ? Number(rel.slice(0, 4)) || null : null,
          genre: String(e.category?.attributes?.label || type),
          description: stripHtml(e.summary?.label || '').slice(0, 320),
          poster: upgradeAppleArt(bestImg, '600x600'),
          banner: upgradeAppleArt(bestImg, '600x600'),
          totalUnits: null,
          progressUnit: type === 'Podcast' ? 'episodes' : 'hours',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: safeHttps(e.id?.label || ''),
          score: null,
        };
      });
    return { source: label, results };
  } catch {
    return { source: label, results: [] };
  }
}

const PODCAST_TOPICS = [
  'history', 'science', 'technology', 'comedy', 'news', 'business', 'true crime', 'fiction',
  'health', 'music', 'design', 'philosophy', 'sports', 'film', 'books', 'gaming',
  'space', 'nature', 'economics', 'psychology', 'travel', 'culture', 'education', 'society', 'investing',
];

const AUDIOBOOK_TOPICS = [
  'fiction', 'sci-fi', 'fantasy', 'mystery', 'thriller', 'biography', 'history', 'psychology',
  'business', 'self help', 'philosophy', 'science', 'memoir', 'romance', 'horror', 'classics',
  'adventure', 'humor', 'leadership', 'economics', 'mindfulness', 'politics', 'true crime', 'productivity', 'nature',
];

async function fetchPodcastsWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  if (q) {
    if (wave > 0) return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
    const [itunes, pidx] = await Promise.all([
      fetchItunesSearch('Podcast', q, 50),
      process.env.PODCASTINDEX_KEY && process.env.PODCASTINDEX_SECRET
        ? fetchPodcastIndexBatch(q)
        : Promise.resolve<ProviderBatch>({ source: 'Podcast Index', results: [], hasMore: false }),
    ]);
    return { ...interleaveAndDedupe([itunes, pidx], 'search'), exhausted: true, hasEndlessPages: false };
  }
  if (wave === 0) {
    const [a, b] = await Promise.all([
      fetchAppleMarketingAudio('podcasts', 'Podcast', 'Apple Podcasts Chart'),
      fetchItunesAudioRss('toppodcasts', 'Podcast', 'iTunes Top Podcasts'),
    ]);
    return { ...interleaveAndDedupe(mode === 'trending' ? [b, a] : [a, b], mode), exhausted: false, hasEndlessPages: true };
  }
  const idx = wave - 1;
  if (idx >= PODCAST_TOPICS.length) return { results: [], sources: [], exhausted: true, hasEndlessPages: true };
  const b = await fetchItunesSearch('Podcast', PODCAST_TOPICS[idx], 50);
  return { ...interleaveAndDedupe([b], mode), exhausted: idx + 1 >= PODCAST_TOPICS.length, hasEndlessPages: true };
}

async function fetchLibriVoxAudiobooks(query: string, offset = 0): Promise<ProviderBatch> {
  try {
    const qParam = query.trim() ? `&title=${encodeURIComponent('^' + query.trim())}` : '';
    const url = `https://librivox.org/api/feed/audiobooks?format=json&limit=25&offset=${offset}${qParam}`;
    const json = await fetchJson(url, undefined, 9000);
    const books = asArray<any>(json?.books);
    const results: CatalogResult[] = books
      .filter((b) => b?.id && b?.title)
      .map((b) => {
        const authors = asArray<any>(b.authors)
          .map((a) => `${a?.first_name || ''} ${a?.last_name || ''}`.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(', ');
        return {
          id: String(b.id),
          provider: 'librivox',
          providerLabel: 'LibriVox',
          type: 'Audiobook',
          title: String(b.title),
          creator: authors || 'Public Domain',
          year: Number(b.copyright_year) || null,
          genre: 'Free Audiobook',
          description: stripHtml(b.description || '').slice(0, 300),
          poster: '',
          banner: '',
          totalUnits: null,
          progressUnit: 'hours',
          releaseDate: b.copyright_year ? `${b.copyright_year}-01-01` : '',
          externalUrl: safeHttps(b.url_librivox || ''),
          score: null,
        };
      });
    return { source: 'LibriVox', results, hasMore: books.length >= 25 };
  } catch {
    return { source: 'LibriVox', results: [], hasMore: false };
  }
}

async function fetchAudiobooksWave(
  query: string,
  mode: string,
  wave: number
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([
      wave === 0 ? fetchItunesSearch('Audiobook', q, 50) : Promise.resolve<ProviderBatch>({ source: 'Apple Catalog', results: [], hasMore: false }),
      fetchLibriVoxAudiobooks(q, wave * 25),
      wave === 0 ? fetchArchiveMediaBatch('Audiobook', q, 16) : Promise.resolve<ProviderBatch>({ source: 'Internet Archive', results: [], hasMore: false }),
    ]);
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { ...interleaveAndDedupe(batches, 'search'), exhausted: !anyMore && wave > 0, hasEndlessPages: false };
  }
  if (wave === 0) {
    const [a, b, lv] = await Promise.all([
      fetchAppleMarketingAudio('audio-books', 'Audiobook', 'Apple Audiobooks Chart'),
      fetchItunesAudioRss('topaudiobooks', 'Audiobook', 'iTunes Top Audiobooks'),
      fetchLibriVoxAudiobooks('', 0),
    ]);
    return { ...interleaveAndDedupe(mode === 'trending' ? [b, a, lv] : [a, b, lv], mode), exhausted: false, hasEndlessPages: true };
  }
  const idx = wave - 1;
  if (idx >= AUDIOBOOK_TOPICS.length) return { results: [], sources: [], exhausted: true, hasEndlessPages: true };
  const [b, lv] = await Promise.all([
    fetchItunesSearch('Audiobook', AUDIOBOOK_TOPICS[idx], 50),
    fetchLibriVoxAudiobooks('', wave * 25),
  ]);
  return { ...interleaveAndDedupe([b, lv], mode), exhausted: idx + 1 >= AUDIOBOOK_TOPICS.length, hasEndlessPages: true };
}

interface CatalogPoolState {
  results: CatalogResult[];
  seenKeys: string[];
  sources: string[];
  nextWave: number;
  exhausted: boolean;
  hasEndlessPages: boolean;
}

async function fetchCatalogWave(type: string, query: string, mode: string, wave: number, platform = 'all') {
  switch (type) {
    case 'Movie':
      return fetchMoviesWave(query, mode, wave);
    case 'TV':
      return fetchTVWave(query, mode, wave);
    case 'Anime':
      return fetchAniMangaWave('ANIME', query, mode, wave);
    case 'Manga':
      return fetchAniMangaWave('MANGA', query, mode, wave);
    case 'Game':
      return fetchGamesWave(query, mode, wave, platform);
    case 'Book':
      return fetchBooksWave(query, mode, wave);
    case 'Comic':
      return fetchComicsWave(query, mode, wave);
    case 'Music':
      return fetchMusicWave(query, mode, wave);
    case 'Podcast':
      return fetchPodcastsWave(query, mode, wave);
    case 'Audiobook':
      return fetchAudiobooksWave(query, mode, wave);
    default:
      return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
  }
}

async function fetchTmdbDiscover(
  mediaType: 'Movie' | 'TV',
  filters: CatalogFilters,
  page = 1
): Promise<ProviderBatch> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) return { source: 'TMDB Discover', results: [], hasMore: false };
  try {
    const kind = mediaType === 'TV' ? 'tv' : 'movie';
    const params = new URLSearchParams({
      api_key: apiKey,
      page: String(page),
      include_adult: 'false',
      sort_by: 'popularity.desc',
    });

    if (filters.genre?.trim()) {
      const needles = genreNeedles(filters.genre);
      const matchedIds = Object.entries(TMDB_GENRE_MAP)
        .filter(([, name]) => needles.some((nd) => name.toLowerCase().includes(nd)))
        .map(([id]) => id);
      if (matchedIds.length > 0) params.set('with_genres', matchedIds.slice(0, 2).join('|'));
    }

    if (filters.language?.trim()) {
      const lang = resolveLanguageInfo(filters.language);
      if (lang) params.set('with_original_language', lang.iso);
    }

    if (filters.cast?.trim() && kind === 'movie') {
      const pJson = await fetchJson(
        `https://api.themoviedb.org/3/search/person?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(filters.cast.trim())}`
      );
      const pid = pJson?.results?.[0]?.id;
      if (pid) params.set('with_cast', String(pid));
    }

    if (filters.studio?.trim()) {
      const cJson = await fetchJson(
        `https://api.themoviedb.org/3/search/company?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(filters.studio.trim())}`
      );
      const cid = cJson?.results?.[0]?.id;
      if (cid) params.set('with_companies', String(cid));
    }

    if (typeof filters.minScore === 'number' && filters.minScore > 0) {
      params.set('vote_average.gte', String(filters.minScore));
      params.set('vote_count.gte', '50');
    }

    const json = await fetchJson(`https://api.themoviedb.org/3/discover/${kind}?${params.toString()}`, undefined, 9000);
    const rows = asArray<any>(json?.results);
    const results: CatalogResult[] = rows
      .filter((r) => r?.id && (r?.title || r?.name))
      .map((r) => {
        const rel = String(r.release_date || r.first_air_date || '');
        const year = rel ? Number(rel.slice(0, 4)) || null : null;
        const genreNames = asArray<number>(r.genre_ids)
          .map((gid) => TMDB_GENRE_MAP[gid])
          .filter(Boolean)
          .slice(0, 3)
          .join(', ');
        return {
          id: String(r.id),
          provider: 'tmdb',
          providerLabel: 'TMDB',
          type: mediaType,
          title: String(r.title || r.name),
          creator: '',
          studio: filters.studio?.trim() || '',
          cast: filters.cast?.trim() || '',
          year,
          genre: genreNames || filters.genre?.trim() || mediaType,
          language: isoToLanguageName(r.original_language) || resolveLanguageInfo(filters.language)?.name || '',
          description: String(r.overview || '').slice(0, 360),
          poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : '',
          banner: r.backdrop_path ? `https://image.tmdb.org/t/p/w1280${r.backdrop_path}` : '',
          totalUnits: null,
          progressUnit: mediaType === 'TV' ? 'episodes' : 'minutes',
          releaseDate: rel ? rel.slice(0, 10) : '',
          externalUrl: `https://www.themoviedb.org/${kind}/${r.id}`,
          score: typeof r.vote_average === 'number' && r.vote_average > 0 ? Number(r.vote_average.toFixed(1)) : null,
          tmdbRating: typeof r.vote_average === 'number' && r.vote_average > 0 ? Number(r.vote_average.toFixed(1)) : null,
        };
      });
    const totalPages = Number(json?.total_pages) || 1;
    return { source: 'TMDB Discover', results, hasMore: page < totalPages };
  } catch {
    return { source: 'TMDB Discover', results: [], hasMore: false };
  }
}

async function fetchTvMazeActorShows(actorName: string): Promise<ProviderBatch> {
  try {
    const people = asArray<any>(await fetchJson(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(actorName.trim())}`));
    const topPeople = people.filter((p) => p?.person?.id).slice(0, 2);
    if (topPeople.length === 0) return { source: 'TVmaze Cast', results: [], hasMore: false };
    const creditsAll = await Promise.allSettled(
      topPeople.map(async (p) => {
        const name = String(p.person.name || actorName.trim());
        const credits = asArray<any>(await fetchJson(`https://api.tvmaze.com/people/${p.person.id}/castcredits?embed=show`));
        return credits
          .map((c) => c?._embedded?.show)
          .filter((s) => s?.id && s?.name)
          .map((s) => ({ ...mapTvMazeShow(s, 'TVmaze Cast'), cast: name }));
      })
    );
    const results: CatalogResult[] = [];
    for (const r of creditsAll) {
      if (r.status === 'fulfilled') results.push(...r.value);
    }
    return { source: 'TVmaze Cast', results, hasMore: false };
  } catch {
    return { source: 'TVmaze Cast', results: [], hasMore: false };
  }
}

async function fetchWikidataMovies(opts: {
  actor?: string;
  studio?: string;
  language?: string;
  genre?: string;
  offset?: number;
}): Promise<ProviderBatch> {
  const cleanLabel = (raw?: string) =>
    (raw || '')
      .replace(/["'\\<>^{}|`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

  const actor = cleanLabel(opts.actor);
  const studio = cleanLabel(opts.studio);
  const langInfo = resolveLanguageInfo(opts.language);
  const offset = Math.max(0, opts.offset || 0);

  if (!actor && !studio && !langInfo) return { source: 'Wikidata Cinema', results: [], hasMore: false };

  const patterns: string[] = ['?film wdt:P31 wd:Q11424 .', '?film wdt:P577 ?date .', '?film wdt:P345 ?imdb .'];
  if (actor) {
    // Match exact English label (title-cased fallback)
    const cap = actor.replace(/\b\w/g, (m) => m.toUpperCase());
    patterns.push(`?actor rdfs:label "${cap}"@en . ?film wdt:P161 ?actor .`);
  }
  if (studio) {
    const preset = resolveStudioPreset(studio);
    const sLabel = cleanLabel(preset?.display || studio);
    patterns.push(`?company rdfs:label "${sLabel}"@en . ?film wdt:P272 ?company .`);
  }
  if (langInfo) {
    // Map common language names to Wikidata Q-IDs for ultra-fast indexed lookup
    const langQidMap: Record<string, string> = {
      en: 'Q1860',
      ja: 'Q5287',
      ko: 'Q9176',
      hi: 'Q1568',
      ta: 'Q5885',
      te: 'Q8097',
      ml: 'Q36236',
      es: 'Q1321',
      fr: 'Q150',
      de: 'Q188',
      zh: 'Q7850',
      it: 'Q652',
      pt: 'Q5146',
      ru: 'Q7737',
      tr: 'Q256',
      th: 'Q9217',
      sv: 'Q9027',
      da: 'Q9035',
      no: 'Q9043',
      pl: 'Q809',
      ar: 'Q13955',
      nl: 'Q7411',
      fa: 'Q9168',
    };
    const qid = langQidMap[langInfo.iso];
    if (qid) patterns.push(`?film wdt:P364 wd:${qid} .`);
  }

  // Order by year desc (and sitelink count if filtering by language alone so famous films come first)
  const needsPopularity = Boolean(langInfo && !actor && !studio);
  const selectExtras = needsPopularity ? '?links' : '';
  const popTriple = needsPopularity ? '?film wikibase:sitelinks ?links . FILTER(?links > 15)' : '';
  const orderBy = needsPopularity ? 'DESC(?links) DESC(?year)' : 'DESC(?year)';
  const currentYear = new Date().getFullYear() + 1;

  const sparql = `
    SELECT DISTINCT ?film ?filmLabel ?year ?imdb ${selectExtras} WHERE {
      ${patterns.join('\n      ')}
      ${popTriple}
      BIND(YEAR(?date) AS ?year)
      FILTER(?year <= ${currentYear})
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }
    ORDER BY ${orderBy}
    LIMIT 30
    OFFSET ${offset}
  `;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, {
      headers: { 'User-Agent': 'Vastbound/1.0 (media archive)', Accept: 'application/sparql-results+json' },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return { source: 'Wikidata Cinema', results: [], hasMore: false };
    const json = await res.json();
    const bindings = asArray<any>(json?.results?.bindings);
    const results: CatalogResult[] = [];
    for (const b of bindings) {
      const title = String(b?.filmLabel?.value || '').trim();
      const imdb = String(b?.imdb?.value || '').trim();
      if (!title || /^Q\d+$/.test(title)) continue;
      const year = Number(b?.year?.value) || null;
      results.push({
        id: imdb || String(b?.film?.value || '').split('/').pop() || title,
        provider: imdb ? 'imdb-public' : 'wikidata',
        providerLabel: 'Wikidata Cinema',
        type: 'Movie',
        title,
        creator: studio ? resolveStudioPreset(studio)?.display || studio : '',
        studio: studio ? resolveStudioPreset(studio)?.display || studio : '',
        cast: actor || '',
        language: langInfo ? langInfo.name : '',
        year,
        genre: opts.genre?.trim() || 'Feature Film',
        description: [
          actor ? `Featuring ${actor}` : '',
          studio ? `Studio: ${resolveStudioPreset(studio)?.display || studio}` : '',
          langInfo ? `Original language: ${langInfo.name}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        poster: '', // PosterArt resolves crisp high-res posters via /api/catalog/poster automatically
        banner: '',
        totalUnits: 1,
        progressUnit: 'custom',
        releaseDate: year ? `${year}-01-01` : '',
        externalUrl: imdb ? `https://www.imdb.com/title/${imdb}/` : safeHttps(b?.film?.value || ''),
        score: null,
        externalIds: imdb ? { imdb } : undefined,
      });
    }
    return { source: 'Wikidata Cinema', results, hasMore: bindings.length >= 25 };
  } catch {
    return { source: 'Wikidata Cinema', results: [], hasMore: false };
  }
}

async function fetchFilteredCatalogWave(
  type: string,
  query: string,
  mode: string,
  wave: number,
  platform: string,
  filters: CatalogFilters
): Promise<{ results: CatalogResult[]; sources: string[]; exhausted: boolean; hasEndlessPages: boolean }> {
  const g = (filters.genre || '').trim();
  const s = (filters.studio || '').trim();
  const c = (filters.cast || '').trim();
  const l = (filters.language || '').trim();
  const langInfo = resolveLanguageInfo(l);

  // 1) ANIME & MANGA — native AniList GraphQL studio/genre/country filtering!
  if (type === 'Anime' || type === 'Manga') {
    const aniType: 'ANIME' | 'MANGA' = type === 'Anime' ? 'ANIME' : 'MANGA';
    const aniGenre = resolveAniListGenre(g);
    const batches: ProviderBatch[] = [];
    let studioMatched = false;
    if (s) {
      const studioBatch = await fetchAniListStudioBatch(aniType, s, wave + 1);
      if (studioBatch.results.length > 0) {
        studioMatched = true;
        batches.push(studioBatch);
      }
    }
    // Only run the general AniList query when no studio match locked in the results (prevents mixing WIT STUDIO under MAPPA!)
    if (!studioMatched) {
      const baseQuery = query.trim() || c || (!aniGenre && g ? g : '');
      batches.push(
        await fetchAniListBatch(aniType, baseQuery, mode, wave + 1, {
          genre: aniGenre,
          country: langInfo?.aniCountry,
        })
      );
      if (type === 'Manga' && wave === 0 && (query.trim() || s || c)) {
        batches.push(await fetchMangaDexBatch([query, s, c].filter(Boolean).join(' '), mode, 0));
      }
    }
    const merged = interleaveAndDedupe(batches, mode);
    const filtered = merged.results.filter((item) => {
      const secondary: CatalogFilters = {
        genre: studioMatched ? g : aniGenre ? undefined : g,
        studio: studioMatched ? undefined : s,
        cast: c,
        language: langInfo?.aniCountry ? undefined : l,
        minScore: filters.minScore,
      };
      return itemMatchesFilters(item, secondary);
    });
    const anyMore = batches.some((b) => Boolean(b.hasMore));
    return { results: filtered, sources: merged.sources, exhausted: !anyMore || wave >= 3, hasEndlessPages: anyMore };
  }

  // 2) TV — TVmaze Cast Credits + TVmaze 250-show pages (has real genres, studio/network, and language!) + TMDB Discover
  if (type === 'TV') {
    const hasTmdb = Boolean((process.env.TMDB_API_KEY || '').trim());
    const batches: ProviderBatch[] = [];
    if (wave === 0) {
      const jobs: Promise<ProviderBatch>[] = [];
      if (hasTmdb) jobs.push(fetchTmdbDiscover('TV', filters, 1));
      if (c) jobs.push(fetchTvMazeActorShows(c));
      if (query.trim() || s || g) {
        const searchTerm = query.trim() || s || '';
        if (searchTerm) {
          jobs.push(
            fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(searchTerm)}`)
              .then((rows) => ({
                source: 'TVmaze Search',
                results: asArray<any>(rows).filter((r) => r?.show?.id).map((r) => mapTvMazeShow(r.show, 'TVmaze')),
              }))
              .catch(() => ({ source: 'TVmaze Search', results: [] }))
          );
        }
      }
      // Pull two TVmaze pages (500 rich shows with real genres/language/network!)
      jobs.push(
        Promise.allSettled([
          fetchJson('https://api.tvmaze.com/shows?page=0'),
          fetchJson('https://api.tvmaze.com/shows?page=1'),
        ]).then((res) => {
          const all: CatalogResult[] = [];
          for (const r of res) {
            if (r.status === 'fulfilled') {
              for (const show of asArray<any>(r.value)) {
                if (show?.id && show?.name && show?.image?.medium) all.push(mapTvMazeShow(show, 'TVmaze'));
              }
            }
          }
          return { source: 'TVmaze Index', results: all, hasMore: true };
        })
      );
      batches.push(...(await Promise.all(jobs)));
    } else {
      const pA = wave * 2;
      const pB = wave * 2 + 1;
      const res = await Promise.allSettled([
        hasTmdb ? fetchTmdbDiscover('TV', filters, wave + 1) : Promise.resolve({ source: 'TMDB Discover', results: [], hasMore: false }),
        fetchJson(`https://api.tvmaze.com/shows?page=${pA}`).then((rows) => ({
          source: 'TVmaze Index',
          results: asArray<any>(rows).filter((x) => x?.id && x?.name).map((x) => mapTvMazeShow(x, 'TVmaze')),
          hasMore: asArray<any>(rows).length > 0,
        })).catch(() => ({ source: 'TVmaze Index', results: [], hasMore: false })),
        fetchJson(`https://api.tvmaze.com/shows?page=${pB}`).then((rows) => ({
          source: 'TVmaze Index',
          results: asArray<any>(rows).filter((x) => x?.id && x?.name).map((x) => mapTvMazeShow(x, 'TVmaze')),
          hasMore: asArray<any>(rows).length > 0,
        })).catch(() => ({ source: 'TVmaze Index', results: [], hasMore: false })),
      ]);
      for (const r of res) if (r.status === 'fulfilled') batches.push(r.value);
    }

    const merged = interleaveAndDedupe(batches, mode);
    const filtered = merged.results
      .filter((item) => itemMatchesFilters(item, filters))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return {
      results: filtered,
      sources: merged.sources,
      exhausted: wave >= 6,
      hasEndlessPages: true,
    };
  }

  // 3) MOVIE — TMDB Discover (when configured) + Keyless Wikidata SPARQL (Actor/Studio/Language!) + IMDb Index + Apple Genre RSS
  if (type === 'Movie') {
    const hasTmdb = Boolean((process.env.TMDB_API_KEY || '').trim());
    if (wave > 2 && !hasTmdb) {
      return { results: [], sources: [], exhausted: true, hasEndlessPages: false };
    }
    const jobs: Promise<ProviderBatch>[] = [];
    if (hasTmdb) {
      jobs.push(fetchTmdbDiscover('Movie', filters, wave + 1));
    }

    // Wikidata SPARQL gives genuine, keyless movie filmographies by Actor, Studio, AND Original Language!
    if (c || s || l) {
      jobs.push(
        fetchWikidataMovies({
          actor: c,
          studio: s,
          language: l,
          genre: g,
          offset: wave * 30,
        })
      );
    }

    if (wave === 0) {
      // Cast / Actor boost from IMDb suggestion index (entry.s holds real cast)
      if (c) {
        jobs.push(fetchImdbMovies(c));
      }

      // Studio / Director boost from ALL franchise terms on IMDb Index (Apple Search throttles bursts with 403)
      if (s) {
        const preset = resolveStudioPreset(s);
        if (preset) {
          for (const term of preset.searchTerms.slice(0, 4)) {
            jobs.push(
              fetchImdbMovies(term).then((batch) => ({
                ...batch,
                source: preset.display,
                results: batch.results.map((r) => ({ ...r, studio: r.studio || preset.display })),
              }))
            );
          }
        } else {
          jobs.push(fetchImdbMovies(s));
        }
      }

      // Genre filter via Apple Movies official genre RSS feed (reliable HTTP 200!)
      if (g) {
        const gn = g.toLowerCase();
        const appleGenre = APPLE_MOVIE_GENRE_IDS.find((cfg) =>
          cfg.terms.some((t) => t === gn || gn.includes(t) || t.includes(gn))
        );
        if (appleGenre && !l && !c && !s) {
          jobs.push(
            fetchItunesMovieRss('topmovies', `Apple ${appleGenre.label}`, 'us', appleGenre.id).then((batch) => ({
              ...batch,
              results: batch.results.map((r) => ({
                ...r,
                genre: r.genre && r.genre !== 'Film' ? r.genre : appleGenre.label,
              })),
            }))
          );
        }
      }

      if (query.trim()) {
        jobs.push(fetchImdbMovies(query.trim()));
      }

      // Fallback general Apple Movies RSS chart if only minScore is set
      if (!g && !s && !c && !l && !query.trim()) {
        jobs.push(fetchItunesMovieRss('topmovies', 'Apple Top Movies', 'us'));
      }
    }

    const batches = await Promise.all(jobs);
    const merged = interleaveAndDedupe(batches, mode);

    // First keep strict metadata matches; if cast/studio/language came directly from a targeted provider query
    // (like IMDb/Apple actor search or Apple studio preset) and strict filtering would drop everything, keep verified hits!
    const strict = merged.results.filter((item) => itemMatchesFilters(item, filters));
    const relaxed =
      strict.length > 0
        ? strict
        : merged.results.filter((item) => {
            if (typeof filters.minScore === 'number' && filters.minScore > 0) {
              if (!itemMatchesFilters(item, { minScore: filters.minScore })) return false;
            }
            if (g) {
              const needles = genreNeedles(g);
              const hay = `${item.genre || ''} ${item.description || ''}`.toLowerCase();
              if (!needles.some((nd) => hay.includes(nd))) return false;
            }
            return true;
          });
    // Sort exact studio/cast/genre matches ahead of broader provider hits
    const ranked = relaxed.sort((a, b) => {
      const am = itemMatchesFilters(a, filters) ? 1 : 0;
      const bm = itemMatchesFilters(b, filters) ? 1 : 0;
      return bm - am;
    });
    return { results: ranked, sources: merged.sources, exhausted: !hasTmdb && wave >= 1, hasEndlessPages: hasTmdb };
  }

  // 4) ALL OTHER MEDIA (Games, Books, Comics, Music, Podcasts, Audiobooks)
  // Run targeted upstream search combining query + active filter keywords, then rank strict matches first
  const combinedQuery = [query.trim(), s, c, g, l].filter(Boolean).join(' ').trim();
  const baseWave = await fetchCatalogWave(type, combinedQuery, mode, wave, platform);
  const strict = baseWave.results.filter((item) => itemMatchesFilters(item, filters));
  const useResults =
    strict.length > 0
      ? strict
      : baseWave.results.filter((item) =>
          typeof filters.minScore === 'number' && filters.minScore > 0
            ? itemMatchesFilters(item, { minScore: filters.minScore })
            : true
        );
  return {
    results: useResults,
    sources: baseWave.sources,
    exhausted: baseWave.exhausted || wave >= 1,
    hasEndlessPages: false,
  };
}

async function runCatalogQuery(
  type: string,
  query: string,
  mode: string,
  offset: number,
  limit: number,
  coversOnly: boolean,
  platform = 'all',
  filters?: CatalogFilters
) {
  const normPlatform = type === 'Game' ? normalizeGamePlatform(platform) : 'all';
  const rawQuery = query.trim();
  const activeFilter = hasAnyFilter(filters);
  const filterKey = activeFilter
    ? `|f:${(filters?.genre || '').trim().toLowerCase()}|${(filters?.studio || '').trim().toLowerCase()}|${(filters?.cast || '').trim().toLowerCase()}|${(filters?.language || '').trim().toLowerCase()}|${filters?.minScore ?? ''}`
    : '';
  const expanded = rawQuery ? expandSearchQuery(rawQuery) : { primary: '', alternates: [], isAliasHit: false };
  const effectiveQuery = expanded.isAliasHit ? expanded.primary : rawQuery;
  const poolKey = `pool-v5|${type}|${normPlatform}|${mode}|${rawQuery.toLowerCase()}${filterKey}`;
  let pool = getCached<CatalogPoolState>(poolKey);
  if (!pool) {
    pool = {
      results: [],
      seenKeys: [],
      sources: [],
      nextWave: 0,
      exhausted: false,
      hasEndlessPages: !rawQuery && !activeFilter,
    };
  }

  const seen = new Set(pool.seenKeys);
  const sourceSet = new Set(pool.sources);
  const countMatching = () =>
    coversOnly ? pool!.results.filter((r) => Boolean(r.poster)).length : pool!.results.length;

  // Automatically fetch upstream waves until the requested slice is filled or we hit a safety cap
  let wavesFetched = 0;
  const MAX_WAVES_PER_REQ = activeFilter ? 3 : 3;
  while (countMatching() < offset + limit && !pool.exhausted && wavesFetched < MAX_WAVES_PER_REQ && pool.results.length < 3500) {
    const wave = activeFilter
      ? await fetchFilteredCatalogWave(type, effectiveQuery, mode, pool.nextWave, normPlatform, filters!)
      : await fetchCatalogWave(type, effectiveQuery, mode, pool.nextWave, normPlatform);
    pool.nextWave += 1;
    wavesFetched += 1;
    if (wave.exhausted) pool.exhausted = true;
    if (wave.hasEndlessPages) pool.hasEndlessPages = true;
    for (const src of wave.sources) sourceSet.add(src);
    for (const item of wave.results) {
      const norm = normalizeTitleKey(item.title);
      if (!norm) continue;
      const key = `${item.type}|${norm}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pool.results.push(item);
    }
    if (wave.results.length === 0 && wave.exhausted) break;
  }

  // Re-rank search results with acronym/initialism + alias + fuzzy relevance so "rdr" puts Red Dead Redemption first
  if (rawQuery && pool.results.length > 1) {
    pool.results.sort((a, b) => {
      const sa = scoreSmartMatch(rawQuery, a);
      const sb = scoreSmartMatch(rawQuery, b);
      if (sb !== sa) return sb - sa;
      const ra = a.score ?? 0;
      const rb = b.score ?? 0;
      return rb - ra;
    });
  }

  pool.seenKeys = Array.from(seen);
  pool.sources = Array.from(sourceSet);
  setCached(poolKey, pool);

  const filtered = coversOnly ? pool.results.filter((r) => Boolean(r.poster)) : pool.results;
  const pageItems = filtered.slice(offset, offset + limit);
  const sources = pool.sources;
  const nextOffset = offset + pageItems.length;
  const hasMore = nextOffset < filtered.length || (!pool.exhausted && pool.results.length < 3500);

  return {
    results: pageItems,
    provider: sources.length > 0 ? sources.join(' · ') : type,
    sources,
    total: pool.hasEndlessPages && !pool.exhausted ? null : filtered.length,
    loadedTotal: filtered.length,
    offset,
    nextOffset,
    hasMore,
    expandedFrom: expanded.isAliasHit ? expanded.primary : undefined,
  };
}

// --- Atomic Multi-Vault Server Persistence ---
interface ServerVaultProfile {
  id: string;
  name: string;
  subtitle?: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

const VAULT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(VAULTS_DIR)) {
    fs.mkdirSync(VAULTS_DIR, { recursive: true });
  }
}

function normalizeVaultId(raw: unknown): string | null {
  const cleaned = String(raw ?? 'main').trim().toLowerCase();
  if (!cleaned || cleaned === 'main') return 'main';
  if (!VAULT_ID_PATTERN.test(cleaned)) return null;
  return cleaned;
}

function resolveVaultFilePath(vaultId: string): string | null {
  if (vaultId === 'main') return VAULT_FILE;
  if (!VAULT_ID_PATTERN.test(vaultId)) return null;
  const resolved = path.resolve(VAULTS_DIR, `${vaultId}.json`);
  if (!resolved.startsWith(VAULTS_DIR + path.sep)) return null;
  return resolved;
}

function readVaultRegistry(): ServerVaultProfile[] {
  const defaultMain: ServerVaultProfile = {
    id: 'main',
    name: 'Main Archive',
    subtitle: 'Primary personal universe',
    accentColor: '#e2a355',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  try {
    if (!fs.existsSync(VAULTS_INDEX_FILE)) {
      return [defaultMain];
    }
    const parsed = JSON.parse(fs.readFileSync(VAULTS_INDEX_FILE, 'utf8'));
    if (!Array.isArray(parsed) || parsed.length === 0) return [defaultMain];
    const valid: ServerVaultProfile[] = parsed
      .filter((p: any) => p && typeof p.id === 'string' && (p.id === 'main' || VAULT_ID_PATTERN.test(p.id)))
      .map((p: any) => ({
        id: String(p.id),
        name: String(p.name || 'Archive').slice(0, 60),
        subtitle: p.subtitle ? String(p.subtitle).slice(0, 100) : '',
        accentColor: typeof p.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.accentColor) ? p.accentColor : '#e2a355',
        createdAt: String(p.createdAt || new Date().toISOString()),
        updatedAt: String(p.updatedAt || new Date().toISOString()),
      }));
    if (!valid.some((v) => v.id === 'main')) {
      valid.unshift(defaultMain);
    }
    return valid;
  } catch {
    return [defaultMain];
  }
}

function writeVaultRegistry(profiles: ServerVaultProfile[]): void {
  ensureDataDir();
  const tempFile = `${VAULTS_INDEX_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(profiles, null, 2), 'utf8');
  fs.renameSync(tempFile, VAULTS_INDEX_FILE);
}

function readServerVault(vaultId = 'main'): unknown | null {
  try {
    const filePath = resolveVaultFilePath(vaultId);
    if (!filePath || !fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeServerVault(payload: unknown, vaultId = 'main'): void {
  ensureDataDir();
  const filePath = resolveVaultFilePath(vaultId);
  if (!filePath) throw new Error('Invalid vault identifier.');
  const tempFile = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tempFile, filePath);

  // Touch registry timestamp
  const registry = readVaultRegistry();
  const idx = registry.findIndex((v) => v.id === vaultId);
  const nowIso = new Date().toISOString();
  if (idx >= 0) {
    registry[idx].updatedAt = nowIso;
    writeVaultRegistry(registry);
  }
}

// ---------------------------------------------------------------------------
// Local Account Auth & 48-Hour Sliding Session Security
// ---------------------------------------------------------------------------
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const SESSION_COOKIE_NAME = 'vb_session';
const SESSION_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours after last visit/activity
const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const SESSION_TOUCH_DEBOUNCE_MS = 5 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 12;

interface AuthSessionRecord {
  tokenHash: string;
  createdAt: string;
  lastActiveAt: string;
  userAgent: string;
}

interface AuthStore {
  username: string;
  salt: string;
  passwordHash: string;
  sessions: AuthSessionRecord[];
  updatedAt: string;
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneAuthRateBuckets(): void {
  const now = Date.now();
  for (const [k, v] of authRateBuckets.entries()) {
    if (now > v.resetAt) authRateBuckets.delete(k);
  }
}

setInterval(pruneAuthRateBuckets, 1000 * 60 * 10).unref?.();

function getClientIp(req: express.Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

function checkAuthRateLimit(req: express.Request, res: express.Response): boolean {
  const key = getClientIp(req);
  const now = Date.now();
  let bucket = authRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + AUTH_WINDOW_MS };
    authRateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > AUTH_MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
    return false;
  }
  return true;
}

function clearAuthRateLimit(req: express.Request): void {
  authRateBuckets.delete(getClientIp(req));
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt, hash: derived.toString('hex') };
}

function verifyPassword(password: string, saltHex: string, storedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 });
    const stored = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function readAuthStore(): AuthStore | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.username !== 'string' ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.passwordHash !== 'string'
    ) {
      return null;
    }
    return {
      username: parsed.username,
      salt: parsed.salt,
      passwordHash: parsed.passwordHash,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

function writeAuthStore(store: AuthStore): void {
  ensureDataDir();
  const tempFile = `${AUTH_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempFile, AUTH_FILE);
  try {
    fs.chmodSync(AUTH_FILE, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
}

function deleteAuthStore(): void {
  if (fs.existsSync(AUTH_FILE)) {
    fs.unlinkSync(AUTH_FILE);
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (req.secure) return true;
  const origin = String(req.headers.origin || '').toLowerCase();
  return origin.startsWith('https://');
}

function setSessionCookie(req: express.Request, res: express.Response, rawToken: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function isSafeCsrfRequest(req: express.Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (String(req.headers['x-requested-with'] || '').toLowerCase() === 'vastbound') return true;
  const origin = String(req.headers.origin || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function pruneExpiredSessions(store: AuthStore): boolean {
  const now = Date.now();
  const before = store.sessions.length;
  store.sessions = store.sessions.filter((s) => {
    const lastMs = Date.parse(s.lastActiveAt);
    return Number.isFinite(lastMs) && now - lastMs < SESSION_TTL_MS;
  });
  return store.sessions.length !== before;
}

function getAuthenticatedSession(
  req: express.Request,
  res: express.Response,
  options?: { touch?: boolean }
): { store: AuthStore; session: AuthSessionRecord } | null {
  const store = readAuthStore();
  if (!store) return null;
  const pruned = pruneExpiredSessions(store);
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) {
    if (pruned) writeAuthStore(store);
    return null;
  }
  const tokenHash = hashSessionToken(rawToken);
  const session = store.sessions.find((s) => {
    const a = Buffer.from(s.tokenHash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!session) {
    if (pruned) writeAuthStore(store);
    return null;
  }

  const now = Date.now();
  const lastMs = Date.parse(session.lastActiveAt);
  if (!Number.isFinite(lastMs) || now - lastMs >= SESSION_TTL_MS) {
    store.sessions = store.sessions.filter((s) => s !== session);
    writeAuthStore(store);
    clearSessionCookie(req, res);
    return null;
  }

  if (options?.touch !== false && now - lastMs > SESSION_TOUCH_DEBOUNCE_MS) {
    session.lastActiveAt = new Date(now).toISOString();
    store.updatedAt = session.lastActiveAt;
    writeAuthStore(store);
    setSessionCookie(req, res, rawToken);
  } else if (pruned) {
    writeAuthStore(store);
  }

  return { store, session };
}

function buildAuthStatusPayload(req: express.Request, res: express.Response) {
  const store = readAuthStore();
  if (!store) {
    return {
      configured: false,
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    };
  }
  const auth = getAuthenticatedSession(req, res, { touch: true });
  if (!auth) {
    return {
      configured: true,
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    };
  }
  const lastMs = Date.parse(auth.session.lastActiveAt);
  return {
    configured: true,
    authenticated: true,
    username: auth.store.username,
    lastActiveAt: auth.session.lastActiveAt,
    expiresAt: new Date(lastMs + SESSION_TTL_MS).toISOString(),
    activeSessionCount: auth.store.sessions.length,
    sessionTtlHours: 48,
  };
}

function issueNewSession(req: express.Request, res: express.Response, store: AuthStore): AuthSessionRecord {
  pruneExpiredSessions(store);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const nowIso = new Date().toISOString();
  const session: AuthSessionRecord = {
    tokenHash: hashSessionToken(rawToken),
    createdAt: nowIso,
    lastActiveAt: nowIso,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 120),
  };
  store.sessions.push(session);
  if (store.sessions.length > MAX_ACTIVE_SESSIONS) {
    store.sessions = store.sessions.slice(-MAX_ACTIVE_SESSIONS);
  }
  store.updatedAt = nowIso;
  writeAuthStore(store);
  setSessionCookie(req, res, rawToken);
  return session;
}

function validateUsernamePassword(rawUser: unknown, rawPass: unknown): { username?: string; password?: string; error?: string } {
  const username = String(rawUser ?? '').trim();
  const password = String(rawPass ?? '');
  if (username.length < 3 || username.length > 40) {
    return { error: 'Username must be between 3 and 40 characters.' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return { error: 'Username may only use letters, numbers, dots, underscores, and hyphens.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { error: 'Password must be between 8 and 128 characters.' };
  }
  return { username, password };
}

function requireAuthWhenConfigured(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const store = readAuthStore();
  if (!store) {
    next();
    return;
  }
  if (!isSafeCsrfRequest(req)) {
    res.status(403).json({ error: 'Cross-site request rejected.' });
    return;
  }
  const auth = getAuthenticatedSession(req, res, { touch: true });
  if (!auth) {
    res.status(401).json({ error: 'Sign in required. Your session may have expired after 48 hours of inactivity.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vastbound', vaultExists: fs.existsSync(VAULT_FILE) });
  });

  // Real App Version & Safe Update Endpoints
  const readAppPackageMeta = () => {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
      return {
        name: String(pkg?.name || 'vastbound'),
        version: String(pkg?.version || '0.12.24'),
      };
    } catch {
      return { name: 'vastbound', version: '0.12.24' };
    }
  };

  const computeAppBuildId = (version: string): string => {
    const hash = crypto.createHash('sha256');
    hash.update(version);
    const probePaths = [
      path.resolve(__dirname, 'package.json'),
      path.resolve(__dirname, 'server.ts'),
      path.resolve(__dirname, 'src', 'App.tsx'),
      path.resolve(__dirname, 'dist', 'index.html'),
    ];
    for (const p of probePaths) {
      try {
        const stat = fs.statSync(p);
        hash.update(`|${path.basename(p)}:${stat.size}:${Math.floor(stat.mtimeMs)}`);
      } catch {
        // File absent in this runtime mode
      }
    }
    return hash.digest('hex').slice(0, 12);
  };

  app.get('/api/system/version', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const pkg = readAppPackageMeta();
    const buildId = computeAppBuildId(pkg.version);
    let commit = '';
    let branch = '';
    try {
      const [{ stdout: sha }, { stdout: br }] = await Promise.all([
        execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname, timeout: 2500 }),
        execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: __dirname, timeout: 2500 }),
      ]);
      commit = sha.trim();
      branch = br.trim();
    } catch {
      // Container build without .git directory
    }
    res.json({
      name: pkg.name,
      version: pkg.version,
      buildId,
      commit: commit || null,
      branch: branch || null,
      serverStartedAt: new Date(Date.now() - Math.floor(process.uptime() * 1000)).toISOString(),
      cacheEntries: catalogCache.size,
    });
  });

  app.post('/api/system/check-update', requireAuthWhenConfigured, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const pkg = readAppPackageMeta();
    const buildId = computeAppBuildId(pkg.version);
    const clientBuildId =
      typeof req.body?.clientBuildId === 'string' && req.body.clientBuildId.trim()
        ? req.body.clientBuildId.trim()
        : null;
    const clientVersion =
      typeof req.body?.clientVersion === 'string' && req.body.clientVersion.trim()
        ? req.body.clientVersion.trim()
        : null;
    const checkedAt = new Date().toISOString();
    let updateAvailable = false;
    let remoteCommit: string | null = null;
    let localCommit: string | null = null;
    let behindCount = 0;
    let buildChanged = false;
    let source: 'git' | 'build' | 'service-worker' = 'build';
    let message = `You are up to date on v${pkg.version}.`;

    if (clientBuildId && clientBuildId !== buildId) {
      buildChanged = true;
      updateAvailable = true;
      source = 'build';
      message =
        clientVersion && clientVersion !== pkg.version
          ? `New version ready: v${pkg.version} (currently loaded v${clientVersion}).`
          : `New app build detected (${buildId}). Reload to apply changes.`;
    }

    try {
      const { stdout: sha } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], {
        cwd: __dirname,
        timeout: 2500,
      });
      localCommit = sha.trim();
      const { stdout: br } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: __dirname,
        timeout: 2500,
      });
      const branch = br.trim();
      if (branch && branch !== 'HEAD') {
        await execFileAsync('git', ['fetch', '--quiet', 'origin', branch], {
          cwd: __dirname,
          timeout: 6000,
        });
        const { stdout: rSha } = await execFileAsync('git', ['rev-parse', '--short', `origin/${branch}`], {
          cwd: __dirname,
          timeout: 2500,
        });
        remoteCommit = rSha.trim();
        const { stdout: cnt } = await execFileAsync('git', ['rev-list', '--count', `HEAD..origin/${branch}`], {
          cwd: __dirname,
          timeout: 2500,
        });
        behindCount = Number(cnt.trim()) || 0;
        if (behindCount > 0) {
          updateAvailable = true;
          source = 'git';
          message = `${behindCount} newer update${behindCount === 1 ? '' : 's'} available on origin/${branch}.`;
        } else if (!buildChanged) {
          source = 'git';
          message = `Up to date on v${pkg.version} (${localCommit}).`;
        }
      }
    } catch {
      // No git remote reachable or containerized environment — buildId & browser SW handle updates cleanly.
    }

    res.json({
      ok: true,
      version: pkg.version,
      buildId,
      buildChanged,
      checkedAt,
      source,
      localCommit,
      remoteCommit,
      behindCount,
      updateAvailable,
      message,
    });
  });

  app.post('/api/system/apply-update', requireAuthWhenConfigured, (_req, res) => {
    const pkg = readAppPackageMeta();
    const buildId = computeAppBuildId(pkg.version);
    const pruned = pruneExpiredCache();
    catalogCache.clear();
    res.json({
      ok: true,
      version: pkg.version,
      buildId,
      clearedCacheEntries: pruned,
      reloadRecommended: true,
      appliedAt: new Date().toISOString(),
      message: `Refreshed to v${pkg.version}. Reloading app…`,
    });
  });

  // Account Auth & 48-hour Sliding Sessions
  app.get('/api/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildAuthStatusPayload(req, res));
  });

  app.post('/api/auth/setup', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;
    if (readAuthStore()) {
      res.status(409).json({ error: 'An account is already configured. Sign in to change it.' });
      return;
    }
    const { username, password, error } = validateUsernamePassword(req.body?.username, req.body?.password);
    if (error || !username || !password) {
      res.status(400).json({ error: error || 'Invalid credentials.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const store: AuthStore = {
      username,
      salt,
      passwordHash: hash,
      sessions: [],
      updatedAt: new Date().toISOString(),
    };
    const session = issueNewSession(req, res, store);
    clearAuthRateLimit(req);
    const lastMs = Date.parse(session.lastActiveAt);
    res.status(201).json({
      configured: true,
      authenticated: true,
      username: store.username,
      lastActiveAt: session.lastActiveAt,
      expiresAt: new Date(lastMs + SESSION_TTL_MS).toISOString(),
      activeSessionCount: store.sessions.length,
      sessionTtlHours: 48,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;
    const store = readAuthStore();
    if (!store) {
      res.status(400).json({ error: 'No account is configured yet.' });
      return;
    }
    const rawUser = String(req.body?.username ?? '').trim();
    const rawPass = String(req.body?.password ?? '');
    const userMatch = rawUser.toLowerCase() === store.username.toLowerCase();
    const passMatch = verifyPassword(rawPass, store.salt, store.passwordHash);
    if (!userMatch || !passMatch) {
      res.status(401).json({ error: 'Incorrect username or password.' });
      return;
    }
    const session = issueNewSession(req, res, store);
    clearAuthRateLimit(req);
    const lastMs = Date.parse(session.lastActiveAt);
    res.json({
      configured: true,
      authenticated: true,
      username: store.username,
      lastActiveAt: session.lastActiveAt,
      expiresAt: new Date(lastMs + SESSION_TTL_MS).toISOString(),
      activeSessionCount: store.sessions.length,
      sessionTtlHours: 48,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    const store = readAuthStore();
    if (store) {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        const tokenHash = hashSessionToken(rawToken);
        store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
        store.updatedAt = new Date().toISOString();
        writeAuthStore(store);
      }
    }
    clearSessionCookie(req, res);
    res.json({
      configured: Boolean(store),
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    });
  });

  app.post('/api/auth/logout-all', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    const auth = getAuthenticatedSession(req, res, { touch: false });
    if (!auth) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    auth.store.sessions = [];
    auth.store.updatedAt = new Date().toISOString();
    writeAuthStore(auth.store);
    clearSessionCookie(req, res);
    res.json({
      configured: true,
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    });
  });

  app.post('/api/auth/update', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;
    const auth = getAuthenticatedSession(req, res, { touch: false });
    if (!auth) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    if (!verifyPassword(currentPassword, auth.store.salt, auth.store.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextUsernameRaw = req.body?.newUsername;
    const nextPasswordRaw = req.body?.newPassword;
    let nextUsername = auth.store.username;
    let nextPassword = '';

    if (typeof nextUsernameRaw === 'string' && nextUsernameRaw.trim()) {
      const cleaned = nextUsernameRaw.trim();
      if (cleaned.length < 3 || cleaned.length > 40 || !/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
        res.status(400).json({ error: 'Username must be 3–40 chars (letters, numbers, dots, underscores, hyphens).' });
        return;
      }
      nextUsername = cleaned;
    }

    if (typeof nextPasswordRaw === 'string' && nextPasswordRaw.length > 0) {
      if (nextPasswordRaw.length < 8 || nextPasswordRaw.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
        return;
      }
      nextPassword = nextPasswordRaw;
    }

    auth.store.username = nextUsername;
    if (nextPassword) {
      const { salt, hash } = hashPassword(nextPassword);
      auth.store.salt = salt;
      auth.store.passwordHash = hash;
      // Rotate sessions when password changes so old stolen sessions are invalidated
      auth.store.sessions = [];
    }
    const session = nextPassword ? issueNewSession(req, res, auth.store) : auth.session;
    if (!nextPassword) {
      session.lastActiveAt = new Date().toISOString();
      auth.store.updatedAt = session.lastActiveAt;
      writeAuthStore(auth.store);
    }
    clearAuthRateLimit(req);
    const lastMs = Date.parse(session.lastActiveAt);
    res.json({
      configured: true,
      authenticated: true,
      username: auth.store.username,
      lastActiveAt: session.lastActiveAt,
      expiresAt: new Date(lastMs + SESSION_TTL_MS).toISOString(),
      activeSessionCount: auth.store.sessions.length,
      sessionTtlHours: 48,
    });
  });

  app.post('/api/auth/disable', (req, res) => {
    if (!isSafeCsrfRequest(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;
    const auth = getAuthenticatedSession(req, res, { touch: false });
    if (!auth) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    if (!verifyPassword(currentPassword, auth.store.salt, auth.store.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    deleteAuthStore();
    clearSessionCookie(req, res);
    clearAuthRateLimit(req);
    res.json({
      configured: false,
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    });
  });

  // Protect personal vault endpoints whenever an account lock is configured
  app.use('/api/vault', requireAuthWhenConfigured);
  app.use('/api/vaults', requireAuthWhenConfigured);

  // Multi-Vault Profiles Registry
  app.get('/api/vaults', (_req, res) => {
    const profiles = readVaultRegistry().map((p) => {
      const data: any = readServerVault(p.id);
      return {
        ...p,
        itemCount: Array.isArray(data?.items) ? data.items.length : 0,
        updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : p.updatedAt,
      };
    });
    res.json({ vaults: profiles });
  });

  app.post('/api/vaults', (req, res) => {
    const rawName = String(req.body?.name || '').trim().slice(0, 60);
    if (!rawName) {
      res.status(400).json({ error: 'Vault name is required.' });
      return;
    }
    const subtitle = String(req.body?.subtitle || '').trim().slice(0, 100);
    const accentColor =
      typeof req.body?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accentColor)
        ? req.body.accentColor
        : '#e2a355';
    const slugBase = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'vault';
    const requestedId =
      typeof req.body?.id === 'string' && VAULT_ID_PATTERN.test(req.body.id.trim().toLowerCase()) && req.body.id !== 'main'
        ? req.body.id.trim().toLowerCase()
        : `${slugBase}-${Date.now().toString(36).slice(-4)}`;

    const registry = readVaultRegistry();
    if (registry.some((v) => v.id === requestedId)) {
      res.status(409).json({ error: 'A vault with this ID already exists.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const profile: ServerVaultProfile = {
      id: requestedId,
      name: rawName,
      subtitle,
      accentColor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      if (req.body?.initialState && typeof req.body.initialState === 'object' && Array.isArray(req.body.initialState.items)) {
        writeServerVault(req.body.initialState, requestedId);
      }
      registry.push(profile);
      writeVaultRegistry(registry);
      res.status(201).json({ vault: profile });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Could not create vault.' });
    }
  });

  app.patch('/api/vaults/:id', (req, res) => {
    const vaultId = normalizeVaultId(req.params.id);
    if (!vaultId) {
      res.status(400).json({ error: 'Invalid vault ID.' });
      return;
    }
    const registry = readVaultRegistry();
    const idx = registry.findIndex((v) => v.id === vaultId);
    if (idx === -1) {
      res.status(404).json({ error: 'Vault not found.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      registry[idx].name = req.body.name.trim().slice(0, 60);
    }
    if (typeof req.body?.subtitle === 'string') {
      registry[idx].subtitle = req.body.subtitle.trim().slice(0, 100);
    }
    if (typeof req.body?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accentColor)) {
      registry[idx].accentColor = req.body.accentColor;
    }
    registry[idx].updatedAt = new Date().toISOString();
    writeVaultRegistry(registry);
    res.json({ vault: registry[idx] });
  });

  app.delete('/api/vaults/:id', (req, res) => {
    const vaultId = normalizeVaultId(req.params.id);
    if (!vaultId || vaultId === 'main') {
      res.status(400).json({ error: 'The Main Archive cannot be deleted.' });
      return;
    }
    const registry = readVaultRegistry();
    const next = registry.filter((v) => v.id !== vaultId);
    if (next.length === registry.length) {
      res.status(404).json({ error: 'Vault not found.' });
      return;
    }
    try {
      const filePath = resolveVaultFilePath(vaultId);
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      writeVaultRegistry(next);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to delete vault.' });
    }
  });

  // Server-side local JSON vault (atomic write, zero cloud lock-in)
  app.get('/api/vault', (req, res) => {
    const vaultId = normalizeVaultId(req.query.vaultId);
    if (!vaultId) {
      res.status(400).json({ error: 'Invalid vault identifier.' });
      return;
    }
    const data = readServerVault(vaultId);
    if (!data) {
      res.status(200).json({ exists: false, state: null, vaultId });
      return;
    }
    res.json({ exists: true, state: data, vaultId });
  });

  app.put('/api/vault', (req, res) => {
    const vaultId = normalizeVaultId(req.query.vaultId);
    if (!vaultId) {
      res.status(400).json({ error: 'Invalid vault identifier.' });
      return;
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || !Array.isArray(body.items) || !Array.isArray(body.events)) {
      res.status(400).json({ error: 'Invalid Vastbound vault payload.' });
      return;
    }
    try {
      writeServerVault(body, vaultId);
      res.json({ ok: true, vaultId, savedAt: new Date().toISOString() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to write server vault.' });
    }
  });

  // Read-only catalog source & optional .env API key status (never exposes secret values)
  app.get('/api/integrations/sources', (_req, res) => {
    res.json({
      keylessSources: [
        { name: 'Apple Top Movies & Rentals', formats: ['Movie', 'TV'] },
        { name: 'IMDb Suggest', formats: ['Movie', 'TV'] },
        { name: 'TVmaze', formats: ['TV'] },
        { name: 'AniList', formats: ['Anime', 'Manga'] },
        { name: 'Kitsu', formats: ['Anime', 'Manga'] },
        { name: 'MangaDex', formats: ['Manga'] },
        { name: 'Steam Store & CheapShark', formats: ['Game (PC)'] },
        { name: 'GOG Catalog', formats: ['Game (PC)'] },
        { name: 'FreeToGame', formats: ['Game (PC)'] },
        { name: 'Apple App Store', formats: ['Game (iOS)'] },
        { name: 'Wikidata SPARQL', formats: ['Movie', 'Game (PlayStation, Nintendo, Game Boy, Xbox, Android, iOS, Retro)'] },
        { name: 'Internet Archive', formats: ['Movie (Public Domain)', 'Comic', 'Audiobook', 'Game (Retro & Consoles)'] },
        { name: 'Apple Books & Open Library', formats: ['Book', 'Comic'] },
        { name: 'Project Gutenberg (Gutendex)', formats: ['Book'] },
        { name: 'MusicBrainz & Cover Art Archive', formats: ['Music'] },
        { name: 'Apple Music & Deezer', formats: ['Music'] },
        { name: 'Apple Podcasts', formats: ['Podcast'] },
        { name: 'Apple Audiobooks & LibriVox', formats: ['Audiobook'] },
      ],
      optionalEnvKeys: [
        { envVar: 'TMDB_API_KEY', label: 'TMDB', formats: 'Movies & TV shows', signupUrl: 'https://www.themoviedb.org/settings/api', active: true, configured: Boolean((process.env.TMDB_API_KEY || '').trim()) },
        { envVar: 'OMDB_API_KEY', label: 'OMDb', formats: 'Movies & TV shows (IMDb/RT ratings)', signupUrl: 'https://www.omdbapi.com/apikey.aspx', active: true, configured: Boolean((process.env.OMDB_API_KEY || '').trim()) },
        { envVar: 'TRAKT_CLIENT_ID', label: 'Trakt', formats: 'Movies & TV shows', signupUrl: 'https://trakt.tv/oauth/applications', active: true, configured: Boolean((process.env.TRAKT_CLIENT_ID || '').trim()) },
        { envVar: 'RAWG_API_KEY', label: 'RAWG.io', formats: 'All consoles, Android, iOS, PC games', signupUrl: 'https://rawg.io/apidocs', active: true, configured: Boolean((process.env.RAWG_API_KEY || '').trim()) },
        { envVar: 'MOBYGAMES_API_KEY', label: 'MobyGames', formats: 'Retro & modern games', signupUrl: 'https://www.mobygames.com/info/api/', active: true, configured: Boolean((process.env.MOBYGAMES_API_KEY || '').trim()) },
        { envVar: 'GOOGLE_BOOKS_API_KEY', label: 'Google Books', formats: 'Books & ISBN search', signupUrl: 'https://console.cloud.google.com/apis/library/books.googleapis.com', active: true, configured: Boolean((process.env.GOOGLE_BOOKS_API_KEY || '').trim()) },
        { envVar: 'HARDCOVER_API_KEY', label: 'Hardcover', formats: 'Books (GraphQL community catalog)', signupUrl: 'https://hardcover.app/account/api', active: true, configured: Boolean((process.env.HARDCOVER_API_KEY || '').trim()) },
        { envVar: 'NYT_BOOKS_API_KEY', label: 'NYT Books', formats: 'Bestseller book charts', signupUrl: 'https://developer.nytimes.com/get-started', active: true, configured: Boolean((process.env.NYT_BOOKS_API_KEY || '').trim()) },
        { envVar: 'COMIC_VINE_API_KEY', label: 'Comic Vine', formats: 'Comics & graphic novels', signupUrl: 'https://comicvine.gamespot.com/api/', active: true, configured: Boolean((process.env.COMIC_VINE_API_KEY || '').trim()) },
        { envVar: 'DISCOGS_TOKEN', label: 'Discogs', formats: 'Music releases, vinyl & pressings', signupUrl: 'https://www.discogs.com/settings/developers', active: true, configured: Boolean((process.env.DISCOGS_TOKEN || '').trim()) },
        { envVar: 'LASTFM_API_KEY', label: 'Last.fm', formats: 'Music album search', signupUrl: 'https://www.last.fm/api/account/create', active: true, configured: Boolean((process.env.LASTFM_API_KEY || '').trim()) },
        { envVar: 'PODCASTINDEX_KEY', label: 'Podcast Index', formats: 'Podcasts (requires PODCASTINDEX_SECRET)', signupUrl: 'https://api.podcastindex.org/', active: true, configured: Boolean((process.env.PODCASTINDEX_KEY || '').trim() && (process.env.PODCASTINDEX_SECRET || '').trim()) },
        { envVar: 'TVDB_API_KEY', label: 'TheTVDB', formats: 'TV shows (reserved optional)', signupUrl: 'https://thetvdb.com/api-information', active: false, configured: Boolean((process.env.TVDB_API_KEY || '').trim()) },
        { envVar: 'IGDB_CLIENT_ID', label: 'IGDB (Twitch)', formats: 'Games (reserved optional)', signupUrl: 'https://api-docs.igdb.com/#account-creation', active: false, configured: Boolean((process.env.IGDB_CLIENT_ID || '').trim() && (process.env.IGDB_CLIENT_SECRET || '').trim()) },
        { envVar: 'SPOTIFY_CLIENT_ID', label: 'Spotify', formats: 'Music & Podcasts (reserved optional)', signupUrl: 'https://developer.spotify.com/dashboard', active: false, configured: Boolean((process.env.SPOTIFY_CLIENT_ID || '').trim() && (process.env.SPOTIFY_CLIENT_SECRET || '').trim()) },
        { envVar: 'FANART_API_KEY', label: 'Fanart.tv', formats: 'Extra HD artwork (reserved optional)', signupUrl: 'https://fanart.tv/get-an-api-key/', active: false, configured: Boolean((process.env.FANART_API_KEY || '').trim()) },
        { envVar: 'SIMKL_CLIENT_ID', label: 'Simkl', formats: 'Anime, TV & Movies (reserved optional)', signupUrl: 'https://simkl.com/settings/developer/', active: false, configured: Boolean((process.env.SIMKL_CLIENT_ID || '').trim()) },
      ],
    });
  });

  // Public profile / username importer (NO passwords, strictly allowlisted public hosts)
  app.post('/api/import/profile', requireAuthWhenConfigured, async (req, res) => {
    const rawSource = String(req.body?.source || 'auto').trim().toLowerCase();
    const rawInput = String(req.body?.input || '').trim();
    const rawKinds = String(req.body?.kinds || 'both').trim().toLowerCase(); // 'anime' | 'manga' | 'both'

    if (!rawInput || rawInput.length > 300) {
      res.status(400).json({ error: 'Please enter a valid username or public profile link.' });
      return;
    }

    const fetchWithAbort = async (url: string, init?: RequestInit, timeoutMs = 15000): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, {
          ...init,
          signal: controller.signal,
          headers: {
            'User-Agent': 'Vastbound/1.0 (Personal Media Archive Importer)',
            ...(init?.headers || {}),
          },
        });
      } finally {
        clearTimeout(timer);
      }
    };

    const decodeXmlEntities = (s: string): string =>
      s
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
        .trim();

    const extractTag = (block: string, tag: string): string => {
      const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
      const match = block.match(re);
      return match ? decodeXmlEntities(match[1]) : '';
    };

    const stripHtml = (s: string): string => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    const safeUsername = (u: string): string => u.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60);

    // Detect source from profile URL if auto
    let source = rawSource;
    let identifier = rawInput;
    if (source === 'auto' || /^https?:\/\//i.test(rawInput)) {
      if (/anilist\.co\/user\/([^/?#]+)/i.test(rawInput)) {
        source = 'anilist';
        identifier = RegExp.$1;
      } else if (/kitsu\.(?:io|app)\/users\/([^/?#]+)/i.test(rawInput)) {
        source = 'kitsu';
        identifier = RegExp.$1;
      } else if (/myanimelist\.net\/(?:profile|animelist|mangalist)\/([^/?#]+)/i.test(rawInput)) {
        source = 'mal';
        identifier = RegExp.$1;
      } else if (/letterboxd\.com\/([^/?#]+)/i.test(rawInput)) {
        source = 'letterboxd';
        identifier = RegExp.$1;
      } else if (/goodreads\.com\/(?:review\/list_rss|user\/show)\/(\d+)/i.test(rawInput)) {
        source = 'goodreads';
        identifier = RegExp.$1;
      } else if (/anime-planet\.com\/users\//i.test(rawInput)) {
        res.status(400).json({
          error:
            'Anime-Planet does not offer a public list API. Sign in at anime-planet.com/users/export_list.php, save your JSON export file, and drop it into the Smart Importer right above — it auto-detects Anime-Planet JSON!',
        });
        return;
      } else if (source === 'auto') {
        res.status(400).json({
          error:
            'Could not recognize that site link. Pick a tracker below (AniList, Kitsu, MyAnimeList, Letterboxd, or Goodreads) and enter your username or profile URL.',
        });
        return;
      }
    }

    const candidates: Array<{
      title: string;
      type: string;
      status: string;
      creator: string;
      year: number | null;
      rating: number | null;
      progress: number;
      progressCurrent: number | null;
      progressTotal: number | null;
      genre: string;
      shelves: string;
      note: string;
      releaseDate: string;
      provider: string;
      providerId?: string;
      poster?: string;
      banner?: string;
      externalUrl: string;
      externalIds?: Record<string, string>;
    }> = [];

    try {
      if (source === 'anilist') {
        const userName = safeUsername(identifier);
        if (!userName) {
          res.status(400).json({ error: 'Invalid AniList username.' });
          return;
        }
        const mediaTypes = rawKinds === 'anime' ? ['ANIME'] : rawKinds === 'manga' ? ['MANGA'] : ['ANIME', 'MANGA'];
        const query = `query ($userName: String, $type: MediaType) {
          MediaListCollection(userName: $userName, type: $type) {
            lists {
              entries {
                status
                score(format: POINT_10_DECIMAL)
                progress
                notes
                media {
                  id
                  title { english romaji }
                  seasonYear
                  startDate { year month day }
                  episodes
                  chapters
                  genres
                  coverImage { large extraLarge }
                  bannerImage
                  siteUrl
                  studios(isMain: true) { nodes { name } }
                }
              }
            }
          }
        }`;
        const mapStatus = (s: string) =>
          s === 'COMPLETED'
            ? 'Completed'
            : s === 'CURRENT' || s === 'REPEATING'
              ? 'In progress'
              : s === 'PAUSED'
                ? 'Paused'
                : s === 'DROPPED'
                  ? 'Dropped'
                  : 'Planning';
        for (const mType of mediaTypes) {
          const r = await fetchWithAbort('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ query, variables: { userName, type: mType } }),
          });
          if (!r.ok) {
            if (r.status === 404) {
              res.status(404).json({ error: `AniList user "${userName}" not found or profile is private.` });
              return;
            }
            continue;
          }
          const json: any = await r.json();
          const lists = json?.data?.MediaListCollection?.lists || [];
          const seen = new Set<number>();
          for (const list of lists) {
            for (const entry of list?.entries || []) {
              const media = entry?.media;
              if (!media?.id || seen.has(media.id)) continue;
              seen.add(media.id);
              const title = String(media.title?.english || media.title?.romaji || '').trim();
              if (!title) continue;
              const status = mapStatus(String(entry.status || 'PLANNING'));
              const total = Number(mType === 'ANIME' ? media.episodes : media.chapters) || null;
              const current = Number(entry.progress) || null;
              const progress =
                status === 'Completed'
                  ? 100
                  : total && current
                    ? Math.min(100, Math.round((current / total) * 100))
                    : 0;
              const scoreNum = Number(entry.score);
              const rating = Number.isFinite(scoreNum) && scoreNum > 0 ? Number(scoreNum.toFixed(1)) : null;
              const sd = media.startDate || {};
              const releaseDate =
                sd.year && sd.month && sd.day
                  ? `${sd.year}-${String(sd.month).padStart(2, '0')}-${String(sd.day).padStart(2, '0')}`
                  : '';
              candidates.push({
                title,
                type: mType === 'MANGA' ? 'Manga' : 'Anime',
                status,
                creator: String(media.studios?.nodes?.[0]?.name || ''),
                year: Number(media.seasonYear || sd.year) || null,
                rating,
                progress,
                progressCurrent: current,
                progressTotal: total,
                genre: Array.isArray(media.genres) ? media.genres.slice(0, 3).join(', ') : '',
                shelves: `AniList (${userName})`,
                note: String(entry.notes || ''),
                releaseDate,
                provider: 'anilist-import',
                providerId: String(media.id),
                poster: String(media.coverImage?.extraLarge || media.coverImage?.large || ''),
                banner: String(media.bannerImage || ''),
                externalUrl: String(media.siteUrl || ''),
                externalIds: { anilist: String(media.id) },
              });
            }
          }
        }
        res.json({ sourceLabel: `AniList (@${userName})`, candidates });
        return;
      }

      if (source === 'kitsu') {
        const slug = safeUsername(identifier);
        if (!slug) {
          res.status(400).json({ error: 'Invalid Kitsu username.' });
          return;
        }
        const userRes = await fetchWithAbort(`https://kitsu.io/api/edge/users?filter[slug]=${encodeURIComponent(slug)}`);
        if (!userRes.ok) {
          res.status(502).json({ error: 'Could not reach Kitsu right now.' });
          return;
        }
        const userJson: any = await userRes.json();
        const userId = userJson?.data?.[0]?.id;
        if (!userId) {
          res.status(404).json({ error: `Kitsu user "${slug}" not found.` });
          return;
        }
        const kinds = rawKinds === 'anime' ? ['anime'] : rawKinds === 'manga' ? ['manga'] : ['anime', 'manga'];
        const mapStatus = (s: string) =>
          s === 'completed'
            ? 'Completed'
            : s === 'current'
              ? 'In progress'
              : s === 'on_hold'
                ? 'Paused'
                : s === 'dropped'
                  ? 'Dropped'
                  : 'Planning';
        for (const kind of kinds) {
          let nextUrl = `https://kitsu.io/api/edge/users/${encodeURIComponent(userId)}/library-entries?filter[kind]=${kind}&include=${kind}&page[limit]=100`;
          for (let page = 0; page < 4 && nextUrl; page++) {
            const lr = await fetchWithAbort(nextUrl);
            if (!lr.ok) break;
            const ljson: any = await lr.json();
            const includedMap = new Map<string, any>();
            for (const inc of ljson?.included || []) {
              includedMap.set(`${inc.type}:${inc.id}`, inc);
            }
            for (const entry of ljson?.data || []) {
              const rel = entry?.relationships?.[kind]?.data;
              const media = rel ? includedMap.get(`${rel.type}:${rel.id}`) : null;
              const attr = media?.attributes;
              if (!attr) continue;
              const title = String(attr.canonicalTitle || attr.titles?.en || attr.titles?.en_jp || '').trim();
              if (!title) continue;
              const eAttr = entry.attributes || {};
              const status = mapStatus(String(eAttr.status || 'planned'));
              const total = Number(kind === 'anime' ? attr.episodeCount : attr.chapterCount) || null;
              const current = Number(eAttr.progress) || null;
              const progress =
                status === 'Completed'
                  ? 100
                  : total && current
                    ? Math.min(100, Math.round((current / total) * 100))
                    : 0;
              const ratingTwenty = Number(eAttr.ratingTwenty);
              const rating =
                Number.isFinite(ratingTwenty) && ratingTwenty > 0 ? Number((ratingTwenty / 2).toFixed(1)) : null;
              const yearMatch = String(attr.startDate || '').match(/^(\d{4})/);
              candidates.push({
                title,
                type: kind === 'manga' ? 'Manga' : 'Anime',
                status,
                creator: '',
                year: yearMatch ? Number(yearMatch[1]) : null,
                rating,
                progress,
                progressCurrent: current,
                progressTotal: total,
                genre: '',
                shelves: `Kitsu (${slug})`,
                note: String(eAttr.notes || ''),
                releaseDate: String(attr.startDate || ''),
                provider: 'kitsu-import',
                providerId: String(media.id),
                poster: String(attr.posterImage?.large || attr.posterImage?.medium || ''),
                banner: String(attr.coverImage?.large || attr.coverImage?.original || ''),
                externalUrl: `https://kitsu.io/${kind}/${attr.slug || media.id}`,
                externalIds: { kitsu: String(media.id) },
              });
            }
            const nextLink = String(ljson?.links?.next || '');
            nextUrl = nextLink.startsWith('https://kitsu.io/') ? nextLink : '';
          }
        }
        res.json({ sourceLabel: `Kitsu (@${slug})`, candidates });
        return;
      }

      if (source === 'mal') {
        const userName = safeUsername(identifier);
        if (!userName) {
          res.status(400).json({ error: 'Invalid MyAnimeList username.' });
          return;
        }
        const kinds: Array<'anime' | 'manga'> =
          rawKinds === 'anime' ? ['anime'] : rawKinds === 'manga' ? ['manga'] : ['anime', 'manga'];
        const mapMalStatus = (code: number) =>
          code === 2
            ? 'Completed'
            : code === 1
              ? 'In progress'
              : code === 3
                ? 'Paused'
                : code === 4
                  ? 'Dropped'
                  : 'Planning';
        for (const kind of kinds) {
          let loaded = false;
          // Primary: MyAnimeList public load.json (fast, reliable pagination)
          for (let offset = 0; offset <= 600; offset += 300) {
            const url = `https://myanimelist.net/${kind}list/${encodeURIComponent(userName)}/load.json?offset=${offset}&status=7`;
            const r = await fetchWithAbort(url).catch(() => null);
            if (!r || !r.ok) break;
            const list: any = await r.json().catch(() => null);
            if (!Array.isArray(list)) break;
            loaded = true;
            for (const row of list) {
              const title = String(kind === 'anime' ? row.anime_title : row.manga_title || row.anime_title || '').trim();
              if (!title) continue;
              const status = mapMalStatus(Number(row.status));
              const total = Number(kind === 'anime' ? row.anime_num_episodes : row.manga_num_chapters) || null;
              const current = Number(kind === 'anime' ? row.num_watched_episodes : row.num_read_chapters) || null;
              const progress =
                status === 'Completed'
                  ? 100
                  : total && current
                    ? Math.min(100, Math.round((current / total) * 100))
                    : 0;
              const score = Number(row.score);
              const rating = Number.isFinite(score) && score > 0 ? Number(score.toFixed(1)) : null;
              const yearRaw = String(kind === 'anime' ? row.anime_start_date_string : row.manga_start_date_string || '');
              const ym = yearRaw.match(/(\d{2,4})$/);
              let year: number | null = null;
              if (ym) {
                const n = Number(ym[1]);
                year = n < 100 ? (n >= 50 ? 1900 + n : 2000 + n) : n;
              }
              const rawImg = String(kind === 'anime' ? row.anime_image_path : row.manga_image_path || '');
              candidates.push({
                title,
                type: kind === 'manga' ? 'Manga' : 'Anime',
                status,
                creator: '',
                year,
                rating,
                progress,
                progressCurrent: current,
                progressTotal: total,
                genre: '',
                shelves: `MyAnimeList (${userName})`,
                note: String(row.comments || ''),
                releaseDate: '',
                provider: 'mal-import',
                providerId: String(kind === 'anime' ? row.anime_id : row.manga_id || ''),
                poster: rawImg.startsWith('http') ? rawImg : '',
                externalUrl: `https://myanimelist.net/${kind}/${kind === 'anime' ? row.anime_id : row.manga_id}`,
              });
            }
            if (list.length < 300) break;
          }
          // Fallback: Jikan v4 public API
          if (!loaded) {
            const jRes = await fetchWithAbort(`https://api.jikan.moe/v4/users/${encodeURIComponent(userName)}/${kind}list`).catch(() => null);
            if (jRes?.ok) {
              const jJson: any = await jRes.json().catch(() => null);
              for (const row of jJson?.data || []) {
                const title = String(row?.entry?.title || '').trim();
                if (!title) continue;
                candidates.push({
                  title,
                  type: kind === 'manga' ? 'Manga' : 'Anime',
                  status: 'Planning',
                  creator: '',
                  year: null,
                  rating: Number(row?.score) > 0 ? Number(row.score) : null,
                  progress: 0,
                  progressCurrent: null,
                  progressTotal: null,
                  genre: '',
                  shelves: `MyAnimeList (${userName})`,
                  note: '',
                  releaseDate: '',
                  provider: 'mal-import',
                  providerId: String(row?.entry?.mal_id || ''),
                  poster: String(row?.entry?.images?.jpg?.large_image_url || row?.entry?.images?.jpg?.image_url || ''),
                  externalUrl: String(row?.entry?.url || ''),
                });
              }
            }
          }
        }
        if (candidates.length === 0) {
          res.status(404).json({
            error: `No public entries found for MyAnimeList user "${userName}". Make sure the list is set to Public, or export XML from MAL and drop it above.`,
          });
          return;
        }
        res.json({ sourceLabel: `MyAnimeList (@${userName})`, candidates });
        return;
      }

      if (source === 'letterboxd') {
        const userName = safeUsername(identifier.replace(/^@/, ''));
        if (!userName) {
          res.status(400).json({ error: 'Invalid Letterboxd username.' });
          return;
        }
        const r = await fetchWithAbort(`https://letterboxd.com/${encodeURIComponent(userName)}/rss/`);
        if (!r.ok) {
          res.status(404).json({ error: `Could not load Letterboxd RSS feed for "${userName}". Check the username and public privacy setting.` });
          return;
        }
        const xml = await r.text();
        const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        for (const item of items) {
          const title = extractTag(item, 'letterboxd:filmTitle') || extractTag(item, 'title').replace(/,\s*\d{4}.*$/, '').trim();
          if (!title) continue;
          const year = Number(extractTag(item, 'letterboxd:filmYear')) || null;
          const memberRating = Number(extractTag(item, 'letterboxd:memberRating'));
          const rating = Number.isFinite(memberRating) && memberRating > 0 ? Number((memberRating * 2).toFixed(1)) : null;
          const watchedDate = extractTag(item, 'letterboxd:watchedDate');
          const desc = extractTag(item, 'description');
          const imgMatch = desc.match(/<img[^>]+src="([^"]+)"/i);
          const poster = imgMatch ? imgMatch[1] : '';
          const link = extractTag(item, 'link');
          candidates.push({
            title,
            type: 'Movie',
            status: 'Completed',
            creator: '',
            year,
            rating,
            progress: 100,
            progressCurrent: 1,
            progressTotal: 1,
            genre: '',
            shelves: `Letterboxd (@${userName})`,
            note: stripHtml(desc).slice(0, 400),
            releaseDate: watchedDate,
            provider: 'letterboxd-rss',
            poster,
            externalUrl: link,
          });
        }
        res.json({ sourceLabel: `Letterboxd RSS (@${userName})`, candidates });
        return;
      }

      if (source === 'goodreads') {
        const idMatch = identifier.match(/(\d+)/);
        const userId = idMatch ? idMatch[1] : '';
        if (!userId) {
          res.status(400).json({ error: 'Please paste your Goodreads profile URL (e.g. goodreads.com/user/show/123456) or numeric user ID.' });
          return;
        }
        const r = await fetchWithAbort(`https://www.goodreads.com/review/list_rss/${encodeURIComponent(userId)}?shelf=%23ALL%23`);
        if (!r.ok) {
          res.status(404).json({ error: `Could not load Goodreads RSS feed for user ID ${userId}. Make sure your shelves are public.` });
          return;
        }
        const xml = await r.text();
        const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        for (const item of items) {
          const title = extractTag(item, 'title');
          if (!title) continue;
          const author = extractTag(item, 'author_name');
          const year = Number(extractTag(item, 'book_published')) || null;
          const userRating = Number(extractTag(item, 'user_rating'));
          const rating = Number.isFinite(userRating) && userRating > 0 ? Number((userRating * 2).toFixed(1)) : null;
          const shelves = extractTag(item, 'user_shelves');
          const lowerShelf = shelves.toLowerCase();
          const status = lowerShelf.includes('currently-reading')
            ? 'In progress'
            : lowerShelf.includes('to-read')
              ? 'Planning'
              : 'Completed';
          const poster = extractTag(item, 'book_large_image_url') || extractTag(item, 'book_image_url');
          const link = extractTag(item, 'link');
          candidates.push({
            title,
            type: 'Book',
            status,
            creator: author,
            year,
            rating,
            progress: status === 'Completed' ? 100 : 0,
            progressCurrent: null,
            progressTotal: null,
            genre: '',
            shelves: shelves ? `Goodreads, ${shelves}` : 'Goodreads RSS',
            note: stripHtml(extractTag(item, 'user_review')).slice(0, 400),
            releaseDate: '',
            provider: 'goodreads-rss',
            poster,
            externalUrl: link,
          });
        }
        res.json({ sourceLabel: `Goodreads RSS (#${userId})`, candidates });
        return;
      }

      res.status(400).json({ error: `Unsupported profile importer "${source}".` });
    } catch (err: any) {
      const msg = err?.name === 'AbortError' ? 'The tracker took too long to respond. Please try again.' : (err?.message || 'Failed to import profile.');
      res.status(502).json({ error: msg });
    }
  });

  // Jellyfin & Self-Host Integration Status
  app.get('/api/integrations/status', (req, res) => {
    const host = req.headers.host || `localhost:${PORT}`;
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    res.json({
      jellyfinWebhookUrl: `${proto}://${host}/api/integrations/jellyfin`,
      secretProtected: Boolean(process.env.JELLYFIN_WEBHOOK_SECRET),
      vaultPath: '.vastbound-data/vault.json',
      vaultExists: fs.existsSync(VAULT_FILE),
    });
  });

  // Canonical Jellyfin Inbound Webhook (PlaybackStop / ItemMarkedPlayed)
  app.post('/api/integrations/jellyfin', (req, res) => {
    const expectedSecret = process.env.JELLYFIN_WEBHOOK_SECRET;
    if (expectedSecret) {
      const provided = String(req.headers['x-vastbound-secret'] || req.query.secret || '');
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(expectedSecret, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid webhook secret.' });
        return;
      }
    }

    const vaultId = normalizeVaultId(req.query.vaultId || req.body?.vaultId);
    if (!vaultId) {
      res.status(400).json({ error: 'Invalid vault identifier.' });
      return;
    }

    const payload = req.body || {};
    const rawTitle = String(payload.SeriesName || payload.Name || payload.title || '').trim();
    if (!rawTitle) {
      res.status(400).json({ error: 'Missing media title (Name or SeriesName).' });
      return;
    }

    const rawKind = String(payload.ItemType || payload.type || 'Movie').toLowerCase();
    const mappedType =
      rawKind.includes('episode') || rawKind.includes('series')
        ? 'TV'
        : rawKind.includes('audio') || rawKind.includes('music')
          ? 'Music'
          : rawKind.includes('book')
            ? 'Book'
            : 'Movie';

    const runtimeTicks = Number(payload.RunTimeTicks || 0);
    const playbackTicks = Number(payload.PlaybackPositionTicks || 0);
    const minutesLogged = Math.max(
      1,
      Math.min(
        600,
        Math.round(
          Number(payload.minutes) ||
            (playbackTicks > 0 ? playbackTicks / 600_000_000 : runtimeTicks > 0 ? runtimeTicks / 600_000_000 : 45)
        )
      )
    );
    const playedToCompletion =
      Boolean(payload.PlayedToCompletion) ||
      String(payload.NotificationType || '').toLowerCase().includes('markedplayed') ||
      (runtimeTicks > 0 && playbackTicks / runtimeTicks >= 0.85);

    const vault: any = readServerVault(vaultId) || {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      items: [],
      events: [],
      customRules: [],
      settings: {},
    };

    const nowIso = new Date().toISOString();
    const existingIdx = vault.items.findIndex(
      (i: any) =>
        String(i.title || '').toLowerCase() === rawTitle.toLowerCase() &&
        (String(i.type || '') === mappedType || (mappedType === 'TV' && String(i.type || '') === 'Anime'))
    );

    let targetId: string;
    if (existingIdx >= 0) {
      const existing = vault.items[existingIdx];
      targetId = existing.id;
      const nextCurrent =
        mappedType === 'TV' && typeof payload.EpisodeNumber === 'number'
          ? Math.max(Number(existing.progressCurrent) || 0, payload.EpisodeNumber)
          : playedToCompletion && existing.progressTotal
            ? existing.progressTotal
            : existing.progressCurrent;
      const nextStatus = playedToCompletion && mappedType === 'Movie' ? 'Completed' : existing.status === 'Planning' ? 'In progress' : existing.status;
      const nextProgress =
        nextStatus === 'Completed'
          ? 100
          : nextCurrent && existing.progressTotal
            ? Math.min(100, Math.round((nextCurrent / existing.progressTotal) * 100))
            : Math.max(existing.progress || 0, 25);

      vault.items[existingIdx] = {
        ...existing,
        status: nextStatus,
        progress: nextProgress,
        progressCurrent: nextCurrent,
        updatedAt: nowIso,
        completedAt: nextStatus === 'Completed' ? existing.completedAt || nowIso : existing.completedAt,
      };
    } else {
      targetId = `w_jf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
      vault.items.unshift({
        id: targetId,
        title: rawTitle,
        type: mappedType,
        status: playedToCompletion && mappedType === 'Movie' ? 'Completed' : 'In progress',
        genre: String(payload.Genres || ''),
        creator: '',
        year: Number(payload.Year) || null,
        rating: null,
        progress: playedToCompletion && mappedType === 'Movie' ? 100 : 25,
        progressCurrent: mappedType === 'TV' ? Number(payload.EpisodeNumber) || 1 : playedToCompletion ? 1 : 0,
        progressTotal: mappedType === 'Movie' ? 1 : null,
        progressUnit: mappedType === 'TV' ? 'episodes' : 'custom',
        shelves: 'Jellyfin Synced',
        tags: 'Jellyfin',
        favorite: false,
        releaseDate: payload.Year ? `${payload.Year}-01-01` : '',
        note: '',
        description: String(payload.Overview || '').slice(0, 400),
        poster: '',
        banner: '',
        provider: 'jellyfin',
        providerId: String(payload.ItemId || targetId),
        externalUrl: '',
        connections: [],
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: playedToCompletion && mappedType === 'Movie' ? nowIso : '',
      });
    }

    vault.events.unshift({
      id: `ev_jf_${Date.now().toString(36)}`,
      itemId: targetId,
      action: 'session',
      minutes: minutesLogged,
      at: nowIso,
      note: payload.EpisodeTitle ? `Jellyfin · ${payload.EpisodeTitle}` : 'Synced via Jellyfin webhook',
    });
    vault.updatedAt = nowIso;

    try {
      writeServerVault(vault, vaultId);
      res.json({ ok: true, vaultId, title: rawTitle, type: mappedType, minutesLogged, syncedId: targetId });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to persist Jellyfin webhook.' });
    }
  });

  // One-Click Jellyfin Library Pull (fetches Movies & Series from user's Ubuntu Jellyfin server into canonical vault)
  app.post('/api/integrations/jellyfin/pull', async (req, res) => {
    const rawServerUrl = String(req.body?.serverUrl || '').trim().replace(/\/+$/, '');
    const apiKey = String(req.body?.apiKey || '').trim();
    const vaultId = normalizeVaultId(req.body?.vaultId || req.query.vaultId);
    if (!vaultId) {
      res.status(400).json({ error: 'Invalid vault identifier.' });
      return;
    }

    if (!rawServerUrl || !apiKey) {
      res.status(400).json({ error: 'Provide both your Jellyfin server URL and API key.' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawServerUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'Jellyfin URL must start with http:// or https://' });
        return;
      }
      const host = parsedUrl.hostname.toLowerCase();
      if (
        host === '169.254.169.254' ||
        host.startsWith('169.254.') ||
        host === '0.0.0.0' ||
        host === '::' ||
        host === '[::]'
      ) {
        res.status(400).json({ error: 'Blocked reserved link-local or unspecified address.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Invalid Jellyfin server URL.' });
      return;
    }

    const baseUrl = `${parsedUrl.origin}${parsedUrl.pathname.replace(/\/+$/, '')}`;
    const jfHeaders = { 'X-Emby-Token': apiKey, Accept: 'application/json' };

    try {
      const users = await fetchJson(`${baseUrl}/Users`, { headers: jfHeaders }, 9000);
      const userId = String(req.body?.userId || users?.[0]?.Id || '').trim();
      if (!userId) {
        res.status(404).json({ error: 'Connected to Jellyfin, but no user profiles were returned.' });
        return;
      }

      const itemsResp = await fetchJson(
        `${baseUrl}/Users/${encodeURIComponent(userId)}/Items?IncludeItemTypes=Movie,Series&Recursive=true&Fields=Overview,Genres,ProductionYear,UserData&Limit=250`,
        { headers: jfHeaders },
        12000
      );
      const jfItems: any[] = Array.isArray(itemsResp?.Items) ? itemsResp.Items : [];

      const vault: any = readServerVault(vaultId) || {
        schemaVersion: 2,
        updatedAt: new Date().toISOString(),
        items: [],
        events: [],
        customRules: [],
        settings: {},
      };
      if (!Array.isArray(vault.items)) vault.items = [];
      if (!Array.isArray(vault.events)) vault.events = [];

      const nowIso = new Date().toISOString();
      let added = 0;
      let updated = 0;

      for (const jf of jfItems) {
        const title = String(jf?.Name || '').trim();
        if (!title) continue;
        const mappedType = jf?.Type === 'Series' ? 'TV' : 'Movie';
        const played = Boolean(jf?.UserData?.Played);
        const pct = typeof jf?.UserData?.PlayedPercentage === 'number' ? Math.round(jf.UserData.PlayedPercentage) : 0;
        const status = played ? 'Completed' : pct > 0 ? 'In progress' : 'Planning';
        const progress = status === 'Completed' ? 100 : pct;
        const posterUrl = jf?.Id ? `${baseUrl}/Items/${encodeURIComponent(String(jf.Id))}/Images/Primary?maxHeight=600` : '';

        const existingIdx = vault.items.findIndex(
          (i: any) =>
            String(i?.title || '').toLowerCase() === title.toLowerCase() &&
            String(i?.type || '') === mappedType
        );

        if (existingIdx !== -1) {
          const existing = vault.items[existingIdx];
          vault.items[existingIdx] = {
            ...existing,
            status: existing.status === 'Completed' ? 'Completed' : status,
            progress: Math.max(existing.progress || 0, progress),
            poster: existing.poster || posterUrl,
            genre: existing.genre || (Array.isArray(jf?.Genres) ? jf.Genres.slice(0, 3).join(', ') : ''),
            year: existing.year || (Number(jf?.ProductionYear) || null),
            updatedAt: nowIso,
          };
          updated++;
        } else {
          vault.items.unshift({
            id: `w_jfp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            type: mappedType,
            status,
            genre: Array.isArray(jf?.Genres) ? jf.Genres.slice(0, 3).join(', ') : '',
            creator: '',
            year: Number(jf?.ProductionYear) || null,
            rating: null,
            progress,
            progressCurrent: status === 'Completed' && mappedType === 'Movie' ? 1 : null,
            progressTotal: mappedType === 'Movie' ? 1 : null,
            progressUnit: mappedType === 'TV' ? 'episodes' : 'custom',
            shelves: 'Jellyfin Library',
            tags: 'Jellyfin',
            favorite: Boolean(jf?.UserData?.IsFavorite),
            releaseDate: jf?.ProductionYear ? `${jf.ProductionYear}-01-01` : '',
            note: '',
            description: stripHtml(jf?.Overview).slice(0, 400),
            poster: posterUrl,
            banner: '',
            provider: 'jellyfin',
            providerId: String(jf?.Id || ''),
            externalUrl: '',
            connections: [],
            createdAt: nowIso,
            updatedAt: nowIso,
            completedAt: status === 'Completed' ? nowIso : '',
          });
          added++;
        }
      }

      vault.updatedAt = nowIso;
      writeServerVault(vault, vaultId);
      res.json({ ok: true, vaultId, added, updated, totalFetched: jfItems.length });
    } catch (err: any) {
      res.status(502).json({
        error: `Could not reach Jellyfin at ${baseUrl} (${err?.message || 'network unreachable'}). Make sure Vastbound runs on the same network or container bridge as Jellyfin.`,
      });
    }
  });

  // Keyless Federated Multi-Source Catalog Search & Explore
  app.get('/api/catalog/search', async (req, res) => {
    const type = String(req.query.type || 'Movie');
    const q = String(req.query.q || '').slice(0, 140);
    const mode = String(req.query.mode || 'popular');
    const limit = Math.max(4, Math.min(60, Number(req.query.limit) || 15));
    const hasOffset = req.query.offset !== undefined;
    const page = Math.max(1, Math.min(5000, Number(req.query.page) || 1));
    const offset = hasOffset ? Math.max(0, Math.min(100000, Number(req.query.offset) || 0)) : (page - 1) * limit;
    const coversOnlyRaw = String(req.query.coversOnly || 'false').toLowerCase();
    const coversOnly = coversOnlyRaw === 'true' || coversOnlyRaw === '1';
    const platform = String(req.query.platform || 'all');
    const minScoreRaw = req.query.minScore !== undefined && String(req.query.minScore).trim() !== ''
      ? Number(req.query.minScore)
      : null;
    const filters: CatalogFilters = {
      genre: String(req.query.genre || '').slice(0, 60),
      studio: String(req.query.studio || '').slice(0, 80),
      cast: String(req.query.cast || '').slice(0, 80),
      language: String(req.query.language || '').slice(0, 40),
      minScore: minScoreRaw !== null && Number.isFinite(minScoreRaw) ? minScoreRaw : null,
    };

    try {
      const data = await runCatalogQuery(type, q, mode, offset, limit, coversOnly, platform, filters);
      res.json(data);
    } catch (err: any) {
      res.status(502).json({
        results: [],
        sources: [],
        total: 0,
        offset,
        provider: type,
        hasMore: false,
        error: `Live metadata sources are temporarily unreachable (${err?.message || 'network error'}). You can still add titles manually anytime.`,
      });
    }
  });

  // Opt-in extended details for Discovery Dossier
  app.get('/api/catalog/details', async (req, res) => {
    const provider = String(req.query.provider || '');
    const id = String(req.query.id || '').slice(0, 120);
    const cacheKey = `details|${provider}|${id}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      if (provider === 'tvmaze' && /^\d+$/.test(id)) {
        const show = await fetchJson(`https://api.tvmaze.com/shows/${id}?embed=episodes`);
        const episodes = Array.isArray(show?._embedded?.episodes) ? show._embedded.episodes.length : null;
        const payload = {
          description: stripHtml(show.summary),
          totalUnits: episodes,
          progressUnit: 'episodes',
          statusLabel: show.status || '',
          runtime: show.averageRuntime ? `${show.averageRuntime} min / ep` : '',
          network: show.network?.name || show.webChannel?.name || '',
          officialSite: safeHttps(show.officialSite || show.url),
          genres: Array.isArray(show.genres) ? show.genres.join(', ') : '',
        };
        setCached(cacheKey, payload);
        res.json(payload);
        return;
      }

      if ((provider === 'steam' || provider === 'cheapshark') && /^\d+$/.test(id)) {
        const [rawRes, playtimeRes] = await Promise.allSettled([
          fetchJson(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english`),
          fetchGamePlaytime(id, String(req.query.title || '')),
        ]);
        const entry = rawRes.status === 'fulfilled' ? rawRes.value?.[id]?.data : null;
        const playtime = playtimeRes.status === 'fulfilled' ? playtimeRes.value : null;
        if (entry || playtime) {
          const payload = {
            description: entry ? stripHtml(entry.short_description || entry.about_the_game).slice(0, 600) : '',
            creator: entry && Array.isArray(entry.developers) ? entry.developers.join(', ') : '',
            genres: entry && Array.isArray(entry.genres) ? entry.genres.map((g: any) => g.description).slice(0, 4).join(', ') : '',
            releaseDate: entry?.release_date?.date || '',
            banner: entry ? safeHttps(entry.background_raw || entry.header_image) : '',
            officialSite: `https://store.steampowered.com/app/${id}/`,
            ...(playtime
              ? {
                  runtimeMinutes: playtime.runtimeMinutes,
                  runtime: `${playtime.mainStoryHours} hr main${playtime.extrasHours ? ` (${playtime.extrasHours} hr + extras)` : ''} · HLTB`,
                  playtimeMainHours: playtime.mainStoryHours,
                  playtimeExtrasHours: playtime.extrasHours,
                  playtimeCompletionistHours: playtime.completionistHours,
                  playtimeSource: 'HowLongToBeat',
                }
              : {}),
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      }

      if (
        (provider === 'apple-books' ||
          provider === 'apple-movies' ||
          provider === 'apple-music' ||
          provider === 'apple-podcasts' ||
          provider === 'apple-audiobooks' ||
          provider === 'itunes') &&
        /^\d+$/.test(id)
      ) {
        const raw = await fetchJson(`https://itunes.apple.com/lookup?id=${id}&country=US`);
        const entry = asArray<any>(raw?.results)[0];
        if (entry) {
          const runtimeMinutes =
            typeof entry.trackTimeMillis === 'number' && entry.trackTimeMillis > 0
              ? Math.round(entry.trackTimeMillis / 60000)
              : null;
          const payload = {
            description: stripHtml(entry.longDescription || entry.description || entry.shortDescription || '').slice(0, 700),
            creator: String(entry.artistName || ''),
            genres: Array.isArray(entry.genres) ? entry.genres.slice(0, 4).join(', ') : String(entry.primaryGenreName || ''),
            totalUnits: typeof entry.trackCount === 'number' ? entry.trackCount : null,
            releaseDate: typeof entry.releaseDate === 'string' ? entry.releaseDate.slice(0, 10) : '',
            runtime: runtimeMinutes ? `${runtimeMinutes} min` : '',
            ...(runtimeMinutes ? { runtimeMinutes } : {}),
            officialSite: safeHttps(entry.trackViewUrl || entry.collectionViewUrl || ''),
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      }

      if (provider === 'openlibrary' && /^\/works\/OL\d+W$/i.test(id)) {
        const work = await fetchJson(`https://openlibrary.org${id}.json`);
        const desc =
          typeof work?.description === 'string'
            ? work.description
            : typeof work?.description?.value === 'string'
              ? work.description.value
              : '';
        const payload = {
          description: stripHtml(desc).slice(0, 600),
          genres: Array.isArray(work?.subjects) ? work.subjects.slice(0, 4).join(', ') : '',
        };
        setCached(cacheKey, payload);
        res.json(payload);
        return;
      }

      res.json({ summaryOnly: true });
    } catch {
      res.json({ summaryOnly: true });
    }
  });

  // --- HowLongToBeat Average Game Playtime Lookup (via public Steam AppID proxy) ---
  interface GamePlaytimeInfo {
    mainStoryHours: number;
    extrasHours: number | null;
    completionistHours: number | null;
    runtimeMinutes: number;
    matchedTitle: string;
    steamAppId: string;
    source: 'HowLongToBeat';
  }

  const CLASSIC_STEAM_APP_IDS: Record<string, string> = {
    'grand theft auto v': '271590',
    'grand theft auto 5': '271590',
    'gta v': '271590',
    'gta 5': '271590',
    'grand theft auto iv': '12210',
    'grand theft auto 4': '12210',
    'grand theft auto san andreas': '12120',
    'grand theft auto vice city': '12110',
    'grand theft auto iii': '12100',
    'grand theft auto 3': '12100',
    'red dead redemption 2': '1174180',
    'red dead redemption': '2668510',
    'the elder scrolls v skyrim': '72850',
    'skyrim': '72850',
  };

  function cleanGameEditionTitle(rawTitle: string): string {
    return String(rawTitle || '')
      .replace(/[\u2013\u2014]/g, ' ')
      .replace(/\(.*?\)/g, ' ')
      .replace(/[:\-]?\s*(the\s+)?(enhanced|definitive edition|complete edition|remastered|special edition|anniversary edition|goty|game of the year( edition)?|director'?s cut|ultimate edition|deluxe edition|classic|expanded)\b/gi, ' ')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function queryHltbBySteamId(appId: string): Promise<GamePlaytimeInfo | null> {
    if (!appId || !/^\d+$/.test(appId)) return null;
    const key = `hltb|steam|${appId}`;
    const hit = getCached<GamePlaytimeInfo | { miss: true }>(key);
    if (hit) return 'miss' in hit ? null : hit;

    try {
      const res = await fetch(`https://hltbapi.codepotatoes.de/steam/${appId}`, {
        headers: { 'User-Agent': 'Vastbound/1.0 (Personal Media Archive)', Accept: 'application/json' },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) {
        setCached(key, { miss: true });
        return null;
      }
      const data: any = await res.json();
      const main = Number(data?.mainStory);
      if (!Number.isFinite(main) || main <= 0) {
        setCached(key, { miss: true });
        return null;
      }
      const extras = Number(data?.mainStoryWithExtras);
      const comp = Number(data?.completionist);
      const info: GamePlaytimeInfo = {
        mainStoryHours: Math.round(main * 10) / 10,
        extrasHours: Number.isFinite(extras) && extras > 0 ? Math.round(extras * 10) / 10 : null,
        completionistHours: Number.isFinite(comp) && comp > 0 ? Math.round(comp * 10) / 10 : null,
        runtimeMinutes: Math.max(30, Math.round(main * 60)),
        matchedTitle: String(data?.title || ''),
        steamAppId: appId,
        source: 'HowLongToBeat',
      };
      setCached(key, info);
      return info;
    } catch {
      return null;
    }
  }

  async function fetchGamePlaytime(steamAppId?: string, title?: string): Promise<GamePlaytimeInfo | null> {
    const cleanTitle = cleanGameEditionTitle(title || '');
    const titleKey = cleanTitle.toLowerCase();
    const cacheKey = `hltb|resolve|${steamAppId || ''}|${titleKey}`;
    const cached = getCached<GamePlaytimeInfo | { miss: true }>(cacheKey);
    if (cached) return 'miss' in cached ? null : cached;

    // 1. Direct Steam AppID match
    if (steamAppId && /^\d+$/.test(steamAppId)) {
      const direct = await queryHltbBySteamId(steamAppId);
      if (direct) {
        setCached(cacheKey, direct);
        return direct;
      }
    }

    // 2. Known classic base AppID fallback (covers Enhanced / Definitive Edition releases whose new AppID isn't indexed yet)
    if (titleKey && CLASSIC_STEAM_APP_IDS[titleKey]) {
      const classicHit = await queryHltbBySteamId(CLASSIC_STEAM_APP_IDS[titleKey]);
      if (classicHit) {
        setCached(cacheKey, classicHit);
        return classicHit;
      }
    }

    // 3. Clean title search on Steam store to resolve base AppID, then query HLTB
    if (cleanTitle) {
      try {
        const sr = await fetchJson(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(cleanTitle)}&l=english&cc=US`,
          undefined,
          5000
        );
        const candidates = asArray<any>(sr?.items)
          .map((item) => String(item?.id || ''))
          .filter((cid) => /^\d+$/.test(cid) && cid !== steamAppId)
          .slice(0, 5);
        for (const cid of candidates) {
          const hit = await queryHltbBySteamId(cid);
          if (hit) {
            setCached(cacheKey, hit);
            return hit;
          }
        }
      } catch {
        // ignore fallback lookup error
      }
    }

    setCached(cacheKey, { miss: true });
    return null;
  }

  app.post('/api/catalog/playtimes', async (req, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 40) : [];
    const results: Record<string, GamePlaytimeInfo> = {};

    // Run in small parallel batches to stay fast and polite to the community endpoint
    const BATCH_SIZE = 5;
    for (let i = 0; i < rawItems.length; i += BATCH_SIZE) {
      const chunk = rawItems.slice(i, i + BATCH_SIZE);
      await Promise.all(
        chunk.map(async (entry: any) => {
          const itemId = String(entry?.id || '');
          const title = String(entry?.title || '').trim();
          const provider = String(entry?.provider || '');
          const providerId = String(entry?.providerId || '');
          if (!itemId || !title) return;
          const steamId = provider === 'steam' || provider === 'cheapshark' ? providerId : undefined;
          const hit = await fetchGamePlaytime(steamId, title);
          if (hit) results[itemId] = hit;
        })
      );
    }

    res.json({ playtimes: results });
  });

  // --- Safe Allowlisted Image Proxy (bypasses CDN hotlink/403/CORP blocks for verified media covers) ---
  const imageProxyCache = new Map<string, { data: Buffer; contentType: string; expiresAt: number }>();
  const ALLOWED_IMAGE_HOST_SUFFIXES = [
    'uploads.mangadex.org',
    '.mzstatic.com',
    'covers.openlibrary.org',
    '.archive.org',
    'upload.wikimedia.org',
    'media.kitsu.app',
    'media.kitsu.io',
    's4.anilist.co',
    'shared.fastly.steamstatic.com',
    'shared.akamai.steamstatic.com',
    'cdn.cloudflare.steamstatic.com',
    'images.gog-statics.com',
    'www.freetogame.com',
    'static.tvmaze.com',
    'm.media-amazon.com',
    'image.tmdb.org',
    'cdn-images.dzcdn.net',
    'coverartarchive.org',
    'www.gutenberg.org',
  ];
  const isAllowedImageHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    return ALLOWED_IMAGE_HOST_SUFFIXES.some((s) => (s.startsWith('.') ? h.endsWith(s) : h === s));
  };

  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 1000) {
      res.status(400).end();
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).end();
      return;
    }
    if (parsed.protocol !== 'https:' || !isAllowedImageHost(parsed.hostname)) {
      res.status(403).end();
      return;
    }

    const now = Date.now();
    const cached = imageProxyCache.get(rawUrl);
    if (cached && cached.expiresAt > now) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.send(cached.data);
      return;
    }

    try {
      // MangaDex rejects spoofed Mozilla User-Agents from datacenters; use a neutral UA there
      const isMangaDex = parsed.hostname.toLowerCase() === 'uploads.mangadex.org';
      const upstream = await fetch(parsed.toString(), {
        headers: isMangaDex ? { Accept: 'image/*' } : { 'User-Agent': 'Vastbound/1.0', Accept: 'image/*' },
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).end();
        return;
      }
      try {
        const finalUrl = new URL(upstream.url);
        if (finalUrl.protocol !== 'https:' || !isAllowedImageHost(finalUrl.hostname)) {
          res.status(403).end();
          return;
        }
      } catch {
        res.status(502).end();
        return;
      }
      const ct = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ct.startsWith('image/')) {
        res.status(415).end();
        return;
      }
      const arr = await upstream.arrayBuffer();
      if (arr.byteLength < 64 || arr.byteLength > 4 * 1024 * 1024) {
        res.status(502).end();
        return;
      }
      const buf = Buffer.from(arr);
      if (buf.byteLength <= 900 * 1024) {
        if (imageProxyCache.size >= 120) {
          const oldestKey = imageProxyCache.keys().next().value;
          if (oldestKey) imageProxyCache.delete(oldestKey);
        }
        imageProxyCache.set(rawUrl, { data: buf, contentType: ct, expiresAt: now + 1000 * 60 * 60 });
      }
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // --- Universal Year- & Title-Strict Poster Resolver (never mixes sequels/wrong years) ---
  app.get('/api/catalog/poster', async (req, res) => {
    const rawType = String(req.query.type || 'Movie').trim();
    const title = String(req.query.title || '').trim().slice(0, 140);
    const yearNum = Number(req.query.year);
    const year = Number.isFinite(yearNum) && yearNum > 1850 && yearNum < 2100 ? Math.round(yearNum) : null;
    if (!title) {
      res.json({ poster: '', banner: '', candidates: [] });
      return;
    }
    const cacheKey = `poster-v4|${rawType}|${normalizeTitleKey(title)}|${year || ''}`;
    const cached = getCached<{ poster: string; banner: string; candidates: string[] }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const needle = normalizeTitleKey(title);
    const needleNoThe = needle.replace(/^the\s+/, '');
    const needleTokens = needleNoThe.split(/\s+/).filter(Boolean);
    // Print/audio formats routinely return newer edition/reprint years (e.g. Dune 1965 -> 2020 edition)
    const allowEditionYearDrift = ['Book', 'Comic', 'Audiobook', 'Podcast', 'Music'].includes(rawType);

    const scoreCandidate = (candTitle: string, candYear: number | null | undefined): number => {
      const cNorm = normalizeTitleKey(candTitle);
      if (!cNorm) return -1;
      const cNoThe = cNorm.replace(/^the\s+/, '');
      const exactTitle = cNorm === needle || (needleNoThe.length >= 2 && cNoThe === needleNoThe);

      // Compute year compatibility
      const hasCandYear = typeof candYear === 'number' && Number.isFinite(candYear) && candYear > 1850 && candYear < 2100;
      const yearDiff = year && hasCandYear ? Math.abs(Math.round(candYear) - year) : null;

      // Hard-reject clear wrong-year entries for Movie/TV/Anime/Game (e.g. Spider-Man 2026 for Spider-Man 2001/2002)
      if (!allowEditionYearDrift && yearDiff !== null && yearDiff >= 2) {
        return -1;
      }

      if (exactTitle) {
        if (yearDiff === 0) return 1000;
        if (yearDiff === 1) return 880;
        if (allowEditionYearDrift) return yearDiff === null ? 760 : Math.max(620, 820 - Math.min(yearDiff, 60) * 3);
        return 600;
      }

      // Allow creator-prefixed exact titles for Podcasts/Music (e.g. "Dan Carlin's Hardcore History" for "Hardcore History")
      if ((rawType === 'Podcast' || rawType === 'Music' || rawType === 'Audiobook') && needleNoThe.length >= 4) {
        if (cNoThe.endsWith(` ${needleNoThe}`) || cNoThe.includes(` ${needleNoThe} `)) {
          return 720;
        }
      }

      // Reject sequel/subtitle expansions when the user asked for the base title
      // (e.g. "Spider-Man: Brand New Day" or "Spider-Man Homecoming" for "Spider-Man")
      const cTokens = cNoThe.split(/\s+/).filter(Boolean);
      const isPrefixExpansion =
        cTokens.length > needleTokens.length &&
        needleTokens.length > 0 &&
        needleTokens.every((t, idx) => cTokens[idx] === t);

      if (isPrefixExpansion) {
        if (year && yearDiff === 0) return 480;
        if (allowEditionYearDrift && needleTokens.length >= 2) return 420;
        if (!year && needleTokens.length >= 2) return 220;
        return -1;
      }

      // Allow shorter base title match when query has a subtitle (e.g. "Dune: Part One" -> "Dune" with matching year)
      const isQueryExpansion =
        needleTokens.length > cTokens.length &&
        cTokens.length >= 1 &&
        cTokens.every((t, idx) => needleTokens[idx] === t);
      if (isQueryExpansion && ((year && yearDiff !== null && yearDiff <= 1) || allowEditionYearDrift)) {
        return 350;
      }

      // Token overlap check for minor spelling/roman numeral variants (only with strong overlap)
      const cSet = new Set(cTokens);
      const overlap = needleTokens.filter((t) => cSet.has(t)).length;
      const ratio = needleTokens.length > 0 ? overlap / Math.max(needleTokens.length, cTokens.length) : 0;
      if (ratio >= 0.8 && needleTokens.length >= 2) {
        if (yearDiff === 0) return 500;
        if (yearDiff === 1) return 380;
        if (!year || allowEditionYearDrift) return 260;
      }

      return -1;
    };

    const collectFromResults = (
      list: Array<{ title: string; year?: number | null; poster?: string; banner?: string }>,
      bestScoreRef: { value: number },
      out: string[],
      seen: Set<string>
    ) => {
      const scored = list
        .map((r) => ({ r, score: scoreCandidate(r.title, r.year) }))
        .filter((x) => x.score > 0 && (x.r.poster || x.r.banner))
        .sort((a, b) => b.score - a.score);

      if (scored.length === 0) return;

      const topScore = scored[0].score;
      if (topScore > bestScoreRef.value) bestScoreRef.value = topScore;

      // Only pull artwork from results matching the top tier (never pollute exact hits with weaker guesses)
      const minAcceptable = topScore >= 800 ? 750 : topScore >= 600 ? 550 : Math.max(200, topScore - 100);
      for (const { r, score } of scored) {
        if (score < minAcceptable) break;
        for (const rawUrl of [r.poster, r.banner]) {
          const u = safeHttps(rawUrl || '');
          if (u && !seen.has(u)) {
            seen.add(u);
            out.push(u);
          }
          if (out.length >= 6) return;
        }
      }
    };

    const fetchImdbExactPoster = async (queryText: string): Promise<Array<{ title: string; year?: number | null; poster?: string; banner?: string }>> => {
      try {
        const clean = queryText.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        if (!clean) return [];
        const first = clean[0] || 'a';
        const data = await fetchJson(`https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(first)}/${encodeURIComponent(clean)}.json`);
        const rows = Array.isArray(data?.d) ? data.d : [];
        return rows
          .filter((d: any) => {
            const qid = String(d?.qid || '').toLowerCase();
            if (rawType === 'Movie') return qid === 'movie' || qid === 'tvmovie' || qid === 'short' || qid === 'video' || !qid;
            if (rawType === 'TV' || rawType === 'Anime') return qid.includes('tv') || qid === 'miniseries' || !qid;
            if (rawType === 'Game') return qid.includes('game');
            return true;
          })
          .map((d: any) => ({
            title: String(d?.l || ''),
            year: typeof d?.y === 'number' ? d.y : null,
            poster: upgradeImdbArt(d?.i?.imageUrl),
            banner: '',
          }));
      } catch {
        return [];
      }
    };

    const fetchOpenLibraryCovers = async (queryText: string): Promise<Array<{ title: string; year?: number | null; poster?: string; banner?: string }>> => {
      try {
        const data = await fetchJson(
          `https://openlibrary.org/search.json?title=${encodeURIComponent(queryText)}&limit=10&fields=title,first_publish_year,cover_i`
        );
        const docs = Array.isArray(data?.docs) ? data.docs : [];
        return docs
          .filter((d: any) => d?.cover_i)
          .map((d: any) => ({
            title: String(d?.title || ''),
            year: typeof d?.first_publish_year === 'number' ? d.first_publish_year : null,
            poster: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,
            banner: '',
          }));
      } catch {
        return [];
      }
    };

    try {
      const candidates: string[] = [];
      const seen = new Set<string>();
      const bestScoreRef = { value: -1 };

      // 1) Run primary catalog search IN PARALLEL with direct exact source lookup (IMDb or Open Library)
      const isVisualType = ['Movie', 'TV', 'Anime', 'Game'].includes(rawType);
      const isPrintOrAudio = ['Book', 'Comic', 'Audiobook', 'Manga'].includes(rawType);

      const [primary, directImdbRows, directOlRows] = await Promise.all([
        runCatalogQuery(rawType, title, 'search', 0, 12, true, 'all'),
        isVisualType ? fetchImdbExactPoster(title) : Promise.resolve([]),
        isPrintOrAudio ? fetchOpenLibraryCovers(title) : Promise.resolve([]),
      ]);

      collectFromResults(Array.isArray(primary?.results) ? primary.results : [], bestScoreRef, candidates, seen);

      if (directImdbRows.length > 0) {
        const imdbCands: string[] = [];
        const imdbSeen = new Set<string>();
        const prevBest = bestScoreRef.value;
        collectFromResults(directImdbRows, bestScoreRef, imdbCands, imdbSeen);
        if (bestScoreRef.value > prevBest && imdbCands.length > 0) {
          candidates.splice(0, candidates.length, ...imdbCands);
          seen.clear();
          imdbCands.forEach((u) => seen.add(u));
        } else if (imdbCands.length > 0 && bestScoreRef.value === prevBest && candidates.length < 6) {
          for (const u of imdbCands) {
            if (!seen.has(u) && candidates.length < 6) {
              seen.add(u);
              candidates.push(u);
            }
          }
        }
      }

      if (directOlRows.length > 0 && candidates.length < 3) {
        collectFromResults(directOlRows, bestScoreRef, candidates, seen);
      }

      // 2) Year-augmented search ONLY when release year is known and exact title+year hit wasn't found yet
      if (!allowEditionYearDrift && year && bestScoreRef.value < 850) {
        const yearQuery = await runCatalogQuery(rawType, `${title} ${year}`, 'search', 0, 10, true, 'all');
        const nextCands: string[] = [];
        const nextSeen = new Set<string>();
        const prevBest = bestScoreRef.value;
        collectFromResults(Array.isArray(yearQuery?.results) ? yearQuery.results : [], bestScoreRef, nextCands, nextSeen);
        if (bestScoreRef.value > prevBest && nextCands.length > 0) {
          candidates.splice(0, candidates.length, ...nextCands);
          seen.clear();
          nextCands.forEach((u) => seen.add(u));
        } else if (candidates.length === 0 && nextCands.length > 0) {
          nextCands.forEach((u) => {
            if (!seen.has(u)) {
              seen.add(u);
              candidates.push(u);
            }
          });
        }
      }

      // 4) Subtitle-cleaned retry ONLY when we still have 0 verified matches
      const simplified = title
        .replace(/[’‘`]/g, "'")
        .split(/[:\-–—]/)[0]
        .replace(/\s+/g, ' ')
        .trim();
      if (candidates.length === 0 && simplified && simplified.toLowerCase() !== title.toLowerCase()) {
        const secondary = await runCatalogQuery(rawType, simplified, 'search', 0, 10, true, 'all');
        collectFromResults(Array.isArray(secondary?.results) ? secondary.results : [], bestScoreRef, candidates, seen);
      }

      // 5) Cross-type fallback ONLY when still 0 matches (strict title+year gate still applies)
      if (candidates.length === 0) {
        const fallbackType =
          rawType === 'Comic'
            ? 'Book'
            : rawType === 'Manga'
              ? 'Book'
              : rawType === 'Book'
                ? 'Audiobook'
                : rawType === 'Movie'
                  ? 'TV'
                  : rawType === 'TV'
                    ? 'Movie'
                    : rawType === 'Anime'
                      ? 'Manga'
                      : '';
        if (fallbackType) {
          const fb = await runCatalogQuery(fallbackType, title, 'search', 0, 8, true, 'all');
          collectFromResults(Array.isArray(fb?.results) ? fb.results : [], bestScoreRef, candidates, seen);
        }
      }

      const result = {
        poster: candidates[0] || '',
        banner: candidates[1] || candidates[0] || '',
        candidates,
      };
      // Short TTL for empty results so transient rate limits heal automatically within seconds
      setCached(cacheKey, result, candidates.length > 0 ? CACHE_TTL_MS : EMPTY_CACHE_TTL_MS);
      res.json(result);
    } catch {
      res.json({ poster: '', banner: '', candidates: [] });
    }
  });

  // --- Lightweight Keyless Trailer Preview Endpoint (HLS + YouTube + MP4) ---
  app.get('/api/catalog/trailer', async (req, res) => {
    const provider = String(req.query.provider || '').toLowerCase();
    const id = String(req.query.id || '').slice(0, 64);
    const title = String(req.query.title || '').trim().slice(0, 140);
    const type = String(req.query.type || 'Movie').trim();
    if (!['Movie', 'TV', 'Anime', 'Game'].includes(type)) {
      res.json({ videoUrl: '', posterUrl: '', searchUrl: '' });
      return;
    }
    const year = String(req.query.year || '').trim().slice(0, 8);
    const searchQuery = [title, year, type === 'Game' ? 'gameplay trailer' : 'official trailer']
      .filter(Boolean)
      .join(' ');
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;

    const cacheKey = `trailer-v3|${provider}|${id}|${type}|${title.toLowerCase()}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const extractSteamTrailer = async (steamAppId: string) => {
      const raw = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${steamAppId}&filters=movies,basic&l=english`);
      const entry = raw?.[steamAppId]?.data;
      const movies: any[] = Array.isArray(entry?.movies) ? entry.movies : [];
      const movie = movies.find((m) => m?.highlight) || movies[0];
      if (!movie) return null;
      const hlsUrl = safeHttps(movie?.hls_h264 || '');
      const mp4Url = safeHttps(movie?.mp4?.['480'] || movie?.mp4?.max || movie?.webm?.['480'] || movie?.webm?.max || '');
      const posterUrl = safeHttps(movie?.thumbnail || entry?.header_image || '');
      if (hlsUrl || mp4Url) {
        return {
          videoUrl: mp4Url || hlsUrl,
          streamType: mp4Url ? 'mp4' : 'hls',
          posterUrl,
          searchUrl,
        };
      }
      return posterUrl ? { videoUrl: '', posterUrl, searchUrl } : null;
    };

    const sanitizeYtId = (rawId: unknown): string => {
      const cleaned = String(rawId || '').trim();
      return /^[A-Za-z0-9_-]{6,16}$/.test(cleaned) ? cleaned : '';
    };

    let fallbackPosterUrl = '';

    const fetchYoutubeTrailerId = async (q: string): Promise<string> => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const r = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!r.ok) return '';
        const html = await r.text();
        const matches = html.match(/"videoId":"([A-Za-z0-9_-]{11})"/g) || [];
        for (const m of matches) {
          const idMatch = m.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
          if (idMatch?.[1]) return idMatch[1];
        }
        return '';
      } catch {
        return '';
      }
    };

    try {
      // 1) Direct Steam App ID lookup — return MP4/HLS immediately (never block on YouTube scraping!)
      if ((provider === 'steam' || provider === 'cheapshark') && /^\d+$/.test(id)) {
        const hit = await extractSteamTrailer(id);
        if (hit?.videoUrl) {
          setCached(cacheKey, hit);
          res.json(hit);
          return;
        }
        if (hit?.posterUrl) fallbackPosterUrl = hit.posterUrl;
      }

      // 2) For ANY Game without direct Steam trailer, search Steam Store by title
      if (type === 'Game' && title) {
        const steamSearch = await fetchJson(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=US`
        );
        const candidates: any[] = Array.isArray(steamSearch?.items) ? steamSearch.items : [];
        const needle = normalizeTitleKey(title);
        const best =
          candidates.find((c) => normalizeTitleKey(c?.name || '') === needle) ||
          candidates.find((c) => normalizeTitleKey(c?.name || '').includes(needle) || needle.includes(normalizeTitleKey(c?.name || ''))) ||
          candidates[0];
        if (best?.id && /^\d+$/.test(String(best.id))) {
          const hit = await extractSteamTrailer(String(best.id));
          if (hit?.videoUrl) {
            setCached(cacheKey, hit);
            res.json(hit);
            return;
          }
          if (hit?.posterUrl && !fallbackPosterUrl) fallbackPosterUrl = hit.posterUrl;
        }
      }

      // 3) AniList YouTube trailer (direct ID for AniList, or title search for any Anime)
      if (provider === 'anilist' && /^\d+$/.test(id)) {
        const ql = `query ($id: Int) { Media(id: $id) { trailer { id site } bannerImage } }`;
        const json = await fetchJson('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: ql, variables: { id: Number(id) } }),
        });
        const ytId = json?.data?.Media?.trailer?.site === 'youtube' ? sanitizeYtId(json?.data?.Media?.trailer?.id) : '';
        if (ytId) {
          const payload = {
            videoUrl: '',
            posterUrl: safeHttps(json?.data?.Media?.bannerImage || ''),
            youtubeId: ytId,
            searchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`,
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      } else if (type === 'Anime' && title) {
        const ql = `query ($search: String) { Media(search: $search, type: ANIME) { trailer { id site } bannerImage } }`;
        const json = await fetchJson('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: ql, variables: { search: title } }),
        });
        const ytId = json?.data?.Media?.trailer?.site === 'youtube' ? sanitizeYtId(json?.data?.Media?.trailer?.id) : '';
        if (ytId) {
          const payload = {
            videoUrl: '',
            posterUrl: safeHttps(json?.data?.Media?.bannerImage || ''),
            youtubeId: ytId,
            searchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`,
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      }

      // 4) Optional server-side TMDB trailer for Movies/TV when TMDB_API_KEY is configured
      const tmdbKey = process.env.TMDB_API_KEY;
      if (tmdbKey && (type === 'Movie' || type === 'TV')) {
        const mediaKind = type === 'Movie' ? 'movie' : 'tv';
        let tmdbId = provider === 'tmdb' && /^\d+$/.test(id) ? id : '';
        if (!tmdbId && title) {
          const s = await fetchJson(
            `https://api.themoviedb.org/3/search/${mediaKind}?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(title)}${year ? `&year=${encodeURIComponent(year)}` : ''}`
          );
          tmdbId = s?.results?.[0]?.id ? String(s.results[0].id) : '';
        }
        if (tmdbId) {
          const vids = await fetchJson(
            `https://api.themoviedb.org/3/${mediaKind}/${tmdbId}/videos?api_key=${encodeURIComponent(tmdbKey)}`
          );
          const list: any[] = Array.isArray(vids?.results) ? vids.results : [];
          const picked =
            list.find((v) => v?.site === 'YouTube' && v?.type === 'Trailer' && v?.official) ||
            list.find((v) => v?.site === 'YouTube' && v?.type === 'Trailer') ||
            list.find((v) => v?.site === 'YouTube');
          const ytId = sanitizeYtId(picked?.key);
          if (ytId) {
            const payload = {
              videoUrl: '',
              posterUrl: fallbackPosterUrl,
              youtubeId: ytId,
              searchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`,
            };
            setCached(cacheKey, payload);
            res.json(payload);
            return;
          }
        }
      }

      // 5) Keyless YouTube official trailer fallback for Movies, TV, Anime & non-Steam Games
      if (title) {
        const ytId = await fetchYoutubeTrailerId(searchQuery);
        if (ytId) {
          const payload = {
            videoUrl: '',
            posterUrl: fallbackPosterUrl,
            youtubeId: ytId,
            searchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`,
          };
          setCached(cacheKey, payload);
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall back cleanly to searchUrl
    }

    const payload = { videoUrl: '', posterUrl: fallbackPosterUrl, searchUrl };
    setCached(cacheKey, payload);
    res.json(payload);
  });

  // --- Jellyfin / Kodi-Style "Identify" Poster & Metadata Matcher ---
  app.post('/api/catalog/identify', async (req, res) => {
    const type = String(req.body?.type || 'Movie').trim();
    const name = String(req.body?.name || '').trim().slice(0, 140);
    const yearNum = Number(req.body?.year);
    const yearFilter = Number.isFinite(yearNum) && yearNum > 1880 && yearNum < 2100 ? yearNum : null;
    const imdbId = String(req.body?.imdbId || '').trim().slice(0, 24);
    const tmdbId = String(req.body?.tmdbId || '').trim().slice(0, 24);
    const tvdbId = String(req.body?.tvdbId || '').trim().slice(0, 24);
    const anilistId = String(req.body?.anilistId || '').trim().slice(0, 24);
    const kitsuId = String(req.body?.kitsuId || '').trim().slice(0, 24);
    const steamId = String(req.body?.steamId || '').trim().slice(0, 24);

    const out: CatalogResult[] = [];
    const seen = new Set<string>();
    const pushUnique = (item: CatalogResult) => {
      if (!item || !item.title) return;
      const key = `${item.provider}:${item.id}:${item.poster}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    };

    try {
      const jobs: Promise<void>[] = [];

      // 1) Direct TVmaze lookup by IMDb or TVDB ID (keyless!)
      if (imdbId && /^tt\d+$/i.test(imdbId)) {
        jobs.push(
          fetchJson(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`)
            .then((show) => {
              if (show?.id) {
                const mapped = mapTvMazeShow(show, 'TVmaze (IMDb)');
                mapped.externalIds = {
                  imdb: show.externals?.imdb || imdbId,
                  tvdb: show.externals?.thetvdb ? String(show.externals.thetvdb) : undefined,
                };
                mapped.language = String(show.language || '');
                mapped.studio = show.network?.name || show.webChannel?.name || '';
                pushUnique(mapped);
              }
            })
            .catch(() => {})
        );
      }

      if (tvdbId && /^\d+$/.test(tvdbId)) {
        jobs.push(
          fetchJson(`https://api.tvmaze.com/lookup/shows?thetvdb=${encodeURIComponent(tvdbId)}`)
            .then((show) => {
              if (show?.id) {
                const mapped = mapTvMazeShow(show, 'TVmaze (TVDB)');
                mapped.externalIds = {
                  imdb: show.externals?.imdb || undefined,
                  tvdb: String(tvdbId),
                };
                mapped.language = String(show.language || '');
                mapped.studio = show.network?.name || show.webChannel?.name || '';
                pushUnique(mapped);
              }
            })
            .catch(() => {})
        );
      }

      // 2) Optional server-side OMDb lookup by IMDb ID (provides IMDb + Rotten Tomatoes!)
      const omdbKey = (process.env.OMDB_API_KEY || '').trim();
      if (omdbKey && (imdbId || name)) {
        const omdbUrl = imdbId
          ? `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&i=${encodeURIComponent(imdbId)}&plot=full`
          : `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=${encodeURIComponent(name)}${yearFilter ? `&y=${yearFilter}` : ''}&plot=full`;
        jobs.push(
          fetchJson(omdbUrl)
            .then((d) => {
              if (d && d.Response !== 'False' && d.Title) {
                const rtRaw = Array.isArray(d.Ratings)
                  ? d.Ratings.find((r: any) => String(r.Source).includes('Rotten Tomatoes'))?.Value
                  : '';
                const rtNum = rtRaw ? parseInt(String(rtRaw).replace('%', ''), 10) : null;
                const imdbVal = d.imdbRating && d.imdbRating !== 'N/A' ? Number(d.imdbRating) : null;
                pushUnique({
                  id: String(d.imdbID || d.Title),
                  provider: 'omdb',
                  providerLabel: 'OMDb / IMDb',
                  type: d.Type === 'series' ? 'TV' : 'Movie',
                  title: String(d.Title),
                  creator: String(d.Director && d.Director !== 'N/A' ? d.Director : d.Writer || ''),
                  studio: String(d.Production && d.Production !== 'N/A' ? d.Production : ''),
                  cast: String(d.Actors && d.Actors !== 'N/A' ? d.Actors : ''),
                  language: String(d.Language && d.Language !== 'N/A' ? d.Language : ''),
                  year: Number(String(d.Year || '').slice(0, 4)) || null,
                  genre: String(d.Genre && d.Genre !== 'N/A' ? d.Genre : ''),
                  description: String(d.Plot && d.Plot !== 'N/A' ? d.Plot : ''),
                  poster: safeHttps(d.Poster && d.Poster !== 'N/A' ? d.Poster : ''),
                  banner: safeHttps(d.Poster && d.Poster !== 'N/A' ? d.Poster : ''),
                  totalUnits: d.totalSeasons ? Number(d.totalSeasons) : 1,
                  progressUnit: d.Type === 'series' ? 'episodes' : 'custom',
                  releaseDate: '',
                  externalUrl: d.imdbID ? `https://www.imdb.com/title/${d.imdbID}/` : '',
                  score: imdbVal,
                  imdbRating: imdbVal,
                  rottenTomatoes: Number.isFinite(rtNum) ? rtNum : null,
                  externalIds: d.imdbID ? { imdb: String(d.imdbID) } : undefined,
                });
              }
            })
            .catch(() => {})
        );
      }

      // 3) Optional server-side TMDB lookup by ID
      const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
      if (tmdbKey && tmdbId && /^\d+$/.test(tmdbId)) {
        const endpoint = type === 'TV' || type === 'Anime' ? 'tv' : 'movie';
        jobs.push(
          fetchJson(`https://api.themoviedb.org/3/${endpoint}/${tmdbId}?api_key=${encodeURIComponent(tmdbKey)}&append_to_response=credits`)
            .then((m) => {
              if (!m?.id) return;
              const castList = asArray<any>(m.credits?.cast)
                .slice(0, 6)
                .map((c) => c.name)
                .filter(Boolean)
                .join(', ');
              const studioList = asArray<any>(m.production_companies)
                .slice(0, 3)
                .map((p) => p.name)
                .filter(Boolean)
                .join(', ');
              const poster = m.poster_path ? `https://image.tmdb.org/t/p/w780${m.poster_path}` : '';
              const banner = m.backdrop_path ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}` : poster;
              pushUnique({
                id: String(m.id),
                provider: 'tmdb',
                providerLabel: 'TMDB',
                type: endpoint === 'tv' ? 'TV' : 'Movie',
                title: String(m.title || m.name || ''),
                creator: studioList,
                studio: studioList,
                cast: castList,
                language: String(m.original_language || '').toUpperCase(),
                year: Number(String(m.release_date || m.first_air_date || '').slice(0, 4)) || null,
                genre: asArray<any>(m.genres).map((g) => g.name).filter(Boolean).join(', '),
                description: String(m.overview || ''),
                poster,
                banner,
                totalUnits: endpoint === 'tv' ? m.number_of_episodes || null : 1,
                progressUnit: endpoint === 'tv' ? 'episodes' : 'custom',
                releaseDate: String(m.release_date || m.first_air_date || ''),
                externalUrl: `https://www.themoviedb.org/${endpoint}/${m.id}`,
                score: typeof m.vote_average === 'number' ? Number(m.vote_average.toFixed(1)) : null,
                tmdbRating: typeof m.vote_average === 'number' ? Number(m.vote_average.toFixed(1)) : null,
                externalIds: { tmdb: String(m.id), imdb: m.imdb_id || undefined },
              });
            })
            .catch(() => {})
        );
      }

      // 4) Direct AniList ID lookup (keyless!)
      if (anilistId && /^\d+$/.test(anilistId)) {
        const ql = `query ($id: Int) { Media(id: $id) { id type title { english romaji } description(asHtml: false) genres averageScore episodes chapters seasonYear coverImage { extraLarge large } bannerImage siteUrl studios(isMain: true) { nodes { name } } } }`;
        jobs.push(
          fetchJson('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: ql, variables: { id: Number(anilistId) } }),
          })
            .then((json) => {
              const m = json?.data?.Media;
              if (!m) return;
              pushUnique({
                id: String(m.id),
                provider: 'anilist',
                providerLabel: 'AniList',
                type: m.type === 'MANGA' ? 'Manga' : 'Anime',
                title: String(m.title?.english || m.title?.romaji || ''),
                creator: m.studios?.nodes?.[0]?.name || '',
                studio: m.studios?.nodes?.[0]?.name || '',
                language: 'Japanese',
                year: m.seasonYear || null,
                genre: asArray<string>(m.genres).join(', '),
                description: stripHtml(m.description).slice(0, 500),
                poster: safeHttps(m.coverImage?.extraLarge || m.coverImage?.large || ''),
                banner: safeHttps(m.bannerImage || m.coverImage?.extraLarge || ''),
                totalUnits: m.episodes || m.chapters || null,
                progressUnit: m.type === 'MANGA' ? 'chapters' : 'episodes',
                releaseDate: m.seasonYear ? `${m.seasonYear}-01-01` : '',
                externalUrl: safeHttps(m.siteUrl || ''),
                score: typeof m.averageScore === 'number' ? Number((m.averageScore / 10).toFixed(1)) : null,
                externalIds: { anilist: String(m.id) },
              });
            })
            .catch(() => {})
        );
      }

      // 5) Direct Kitsu ID lookup (keyless!)
      if (kitsuId && /^\d+$/.test(kitsuId)) {
        const endpoint = type === 'Manga' ? 'manga' : 'anime';
        jobs.push(
          fetchJson(`https://kitsu.io/api/edge/${endpoint}/${kitsuId}`)
            .then((json) => {
              const d = json?.data;
              const a = d?.attributes;
              if (!a) return;
              pushUnique({
                id: String(d.id),
                provider: 'kitsu',
                providerLabel: 'Kitsu',
                type: endpoint === 'manga' ? 'Manga' : 'Anime',
                title: String(a.canonicalTitle || a.titles?.en || ''),
                creator: '',
                year: Number(String(a.startDate || '').slice(0, 4)) || null,
                genre: '',
                description: stripHtml(a.synopsis).slice(0, 500),
                poster: safeHttps(a.posterImage?.large || a.posterImage?.original || ''),
                banner: safeHttps(a.coverImage?.large || a.posterImage?.large || ''),
                totalUnits: a.episodeCount || a.chapterCount || null,
                progressUnit: endpoint === 'manga' ? 'chapters' : 'episodes',
                releaseDate: String(a.startDate || ''),
                externalUrl: `https://kitsu.io/${endpoint}/${a.slug || d.id}`,
                score: a.averageRating ? Number((Number(a.averageRating) / 10).toFixed(1)) : null,
                externalIds: { kitsu: String(d.id) },
              });
            })
            .catch(() => {})
        );
      }

      // 6) Direct Steam App ID lookup (keyless!)
      if (steamId && /^\d+$/.test(steamId)) {
        jobs.push(
          fetchJson(`https://store.steampowered.com/api/appdetails?appids=${steamId}&l=english`)
            .then((json) => {
              const entry = json?.[steamId]?.data;
              if (!entry) return;
              pushUnique({
                id: String(steamId),
                provider: 'steam',
                providerLabel: 'Steam Store',
                type: 'Game',
                title: String(entry.name || ''),
                creator: asArray<string>(entry.developers).join(', '),
                studio: asArray<string>(entry.developers).join(', '),
                language: stripHtml(entry.supported_languages).split(',')[0] || 'English',
                year: Number(String(entry.release_date?.date || '').match(/\d{4}/)?.[0]) || null,
                genre: asArray<any>(entry.genres).map((g) => g.description).slice(0, 4).join(', '),
                description: stripHtml(entry.short_description).slice(0, 500),
                poster: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_600x900_2x.jpg`,
                banner: safeHttps(entry.header_image || entry.background_raw || ''),
                totalUnits: null,
                progressUnit: 'hours',
                releaseDate: '',
                externalUrl: `https://store.steampowered.com/app/${steamId}/`,
                score: typeof entry.metacritic?.score === 'number' ? Number((entry.metacritic.score / 10).toFixed(1)) : null,
                externalIds: { steam: String(steamId) },
              });
            })
            .catch(() => {})
        );
      }

      // 7) Federated multi-provider name search across Vastbound's catalog sources
      if (name) {
        jobs.push(
          runCatalogQuery(type, name, 'search', 0, 24, false, 'all')
            .then((data) => {
              for (const r of data.results || []) {
                if (yearFilter && r.year && Math.abs(r.year - yearFilter) > 1) continue;
                pushUnique(r);
              }
            })
            .catch(() => {})
        );
      }

      await Promise.allSettled(jobs);

      // Rank matches so exact name + matching year + artwork rise to top
      out.sort((a, b) => {
        const posterBonusA = a.poster ? 80 : 0;
        const posterBonusB = b.poster ? 80 : 0;
        const yearBonusA = yearFilter && a.year === yearFilter ? 140 : 0;
        const yearBonusB = yearFilter && b.year === yearFilter ? 140 : 0;
        const sa = (name ? scoreSmartMatch(name, a) : 100) + posterBonusA + yearBonusA;
        const sb = (name ? scoreSmartMatch(name, b) : 100) + posterBonusB + yearBonusB;
        return sb - sa;
      });

      res.json({ results: out.slice(0, 36), total: out.length });
    } catch (err: any) {
      res.status(502).json({ results: [], error: `Identify lookup failed (${err?.message || 'network error'}).` });
    }
  });

  // --- Universal Live Playback / Reading / Playtime Webhook (Plex, Jellyfin, Kodi, Launchers, Scripts) ---
  app.post('/api/tracking/scrobble', (req, res) => {
    try {
      const vaultId = normalizeVaultId(req.query.vault || req.body?.vaultId || 'main');
      if (!vaultId) {
        res.status(400).json({ error: 'Invalid vault identifier.' });
        return;
      }

      const body = req.body || {};
      const title = String(body.title || body.Name || body.itemTitle || '').trim().slice(0, 180);
      if (!title) {
        res.status(400).json({ error: 'Missing required field: title.' });
        return;
      }

      const allowedTypes = new Set(['Movie', 'TV', 'Anime', 'Manga', 'Game', 'Book', 'Comic', 'Music', 'Podcast', 'Audiobook']);
      const rawType = String(body.type || 'TV');
      const mediaType = allowedTypes.has(rawType) ? rawType : 'TV';
      const source = String(body.source || body.platform || 'Webhook').trim().slice(0, 60);
      const actionRaw = String(body.state || body.event || 'watching').toLowerCase();
      const playbackState =
        actionRaw.includes('pause')
          ? 'paused'
          : actionRaw.includes('play') && mediaType === 'Game'
            ? 'playing'
            : actionRaw.includes('read')
              ? 'reading'
              : actionRaw.includes('listen')
                ? 'listening'
                : actionRaw.includes('stop') || actionRaw.includes('complete')
                  ? 'idle'
                  : 'watching';

      const season = Number.isFinite(Number(body.season)) && Number(body.season) > 0 ? Math.floor(Number(body.season)) : null;
      const episode = Number.isFinite(Number(body.episode)) && Number(body.episode) > 0 ? Math.floor(Number(body.episode)) : null;
      const epPctRaw = body.episodeProgressPct ?? body.progressPct ?? body.progress;
      const episodeProgressPct =
        epPctRaw !== undefined && Number.isFinite(Number(epPctRaw))
          ? Math.max(0, Math.min(100, Math.round(Number(epPctRaw))))
          : null;
      const hoursRaw = body.hoursPlayed ?? body.playtimeHours;
      const hoursPlayed =
        hoursRaw !== undefined && Number.isFinite(Number(hoursRaw)) && Number(hoursRaw) >= 0
          ? Math.round(Number(hoursRaw) * 10) / 10
          : null;
      const markPrevSeasons = body.markPreviousSeasonsWatched !== false && season !== null && season > 1;
      const isComplete = actionRaw.includes('complete') || (episodeProgressPct !== null && episodeProgressPct >= 95 && mediaType === 'Movie');

      const vault: Record<string, any> = (readServerVault(vaultId) as Record<string, any> | null) || {
        schemaVersion: 2,
        updatedAt: new Date().toISOString(),
        items: [],
        events: [],
        customRules: [],
        settings: {},
      };
      const items: any[] = Array.isArray(vault.items) ? vault.items : [];
      const normNeedle = normalizeTitleKey(title);
      let existing = items.find((i) => normalizeTitleKey(i.title) === normNeedle);
      const nowIso = new Date().toISOString();

      if (existing) {
        existing.trackingSource = source;
        existing.platform = existing.platform || source;
        existing.playbackState = playbackState;
        existing.lastSyncedAt = nowIso;
        existing.updatedAt = nowIso;
        if (season !== null) existing.currentSeason = season;
        if (episode !== null) existing.currentEpisode = episode;
        if (episodeProgressPct !== null) existing.episodeProgressPct = episodeProgressPct;
        if (markPrevSeasons && season !== null) {
          const prev = Array.isArray(existing.seasonsWatched) ? existing.seasonsWatched : [];
          const nextSet = new Set<number>(prev);
          for (let s = 1; s < season; s++) nextSet.add(s);
          existing.seasonsWatched = Array.from(nextSet).sort((a, b) => a - b);
        }
        if (hoursPlayed !== null) {
          existing.hoursPlayed = hoursPlayed;
          existing.progressCurrent = hoursPlayed;
          if (existing.progressTotal && existing.progressTotal > 0) {
            existing.progress = Math.max(0, Math.min(100, Math.round((hoursPlayed / existing.progressTotal) * 100)));
          }
        }
        if (isComplete) {
          existing.status = 'Completed';
          existing.progress = 100;
          existing.completedAt = existing.completedAt || nowIso;
        } else if (existing.status === 'Planning' || existing.status === 'Backlog') {
          existing.status = 'In progress';
        }
      } else {
        const seasonsWatched =
          markPrevSeasons && season !== null ? Array.from({ length: season - 1 }, (_, i) => i + 1) : [];
        existing = {
          id: `w_scrobble_${Date.now().toString(36)}`,
          title,
          type: mediaType,
          status: isComplete ? 'Completed' : 'In progress',
          genre: '',
          creator: '',
          year: Number(body.year) || null,
          rating: null,
          progress: isComplete ? 100 : episodeProgressPct ?? 0,
          progressCurrent: hoursPlayed ?? episode ?? null,
          progressTotal: mediaType === 'Movie' ? 1 : null,
          progressUnit: mediaType === 'Game' ? 'hours' : mediaType === 'Book' ? 'pages' : 'episodes',
          shelves: '',
          tags: '',
          favorite: false,
          platform: source,
          trackingSource: source,
          playbackState,
          currentSeason: season,
          currentEpisode: episode,
          episodeProgressPct,
          seasonsWatched,
          hoursPlayed,
          lastSyncedAt: nowIso,
          releaseDate: '',
          note: '',
          description: '',
          poster: safeHttps(body.poster || ''),
          banner: '',
          provider: 'scrobble',
          providerId: '',
          externalUrl: '',
          connections: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          completedAt: isComplete ? nowIso : '',
        };
        items.unshift(existing);
        vault.items = items;
      }

      vault.updatedAt = nowIso;
      writeServerVault(vault, vaultId);
      res.json({ ok: true, vaultId, itemId: existing.id, title: existing.title, playbackState, lastSyncedAt: nowIso });
    } catch (err: any) {
      res.status(500).json({ error: `Could not process tracking event (${err?.message || 'error'}).` });
    }
  });

  // --- Layer 3: Outbound Event Webhooks & Lifecycle Hooks ---
  type WebhookHook = {
    id: string;
    name: string;
    url: string;
    events: string[];
    enabled: boolean;
    createdAt: string;
  };

  function readWebhooks(): WebhookHook[] {
    try {
      if (!fs.existsSync(WEBHOOKS_FILE)) return [];
      const raw = JSON.parse(fs.readFileSync(WEBHOOKS_FILE, 'utf8'));
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function writeWebhooks(hooks: WebhookHook[]): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(WEBHOOKS_FILE, JSON.stringify(hooks, null, 2), 'utf8');
  }

  app.get('/api/webhooks', (_req, res) => {
    res.json({ webhooks: readWebhooks() });
  });

  app.post('/api/webhooks', (req, res) => {
    const name = String(req.body?.name || 'Webhook').trim().slice(0, 60);
    const url = String(req.body?.url || '').trim();
    const events = Array.isArray(req.body?.events)
      ? req.body.events.map((e: unknown) => String(e)).filter(Boolean).slice(0, 8)
      : ['vault.saved'];
    if (!/^https?:\/\/.+/i.test(url)) {
      res.status(400).json({ error: 'Webhook URL must start with http:// or https://.' });
      return;
    }
    const hooks = readWebhooks();
    const hook: WebhookHook = {
      id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      name,
      url,
      events: events.length > 0 ? events : ['vault.saved'],
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    hooks.push(hook);
    writeWebhooks(hooks);
    res.status(201).json({ ok: true, webhook: hook });
  });

  app.delete('/api/webhooks/:id', (req, res) => {
    const hooks = readWebhooks();
    const next = hooks.filter((h) => h.id !== req.params.id);
    writeWebhooks(next);
    res.json({ ok: true, removed: hooks.length - next.length });
  });

  app.post('/api/webhooks/test', async (req, res) => {
    const targetUrl = String(req.body?.url || '').trim();
    const eventName = String(req.body?.event || 'vault.test').slice(0, 40);
    if (!/^https?:\/\/.+/i.test(targetUrl)) {
      res.status(400).json({ error: 'Provide a valid http:// or https:// webhook URL.' });
      return;
    }
    try {
      const resp = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Vastbound-Event': eventName },
        body: JSON.stringify({
          event: eventName,
          source: 'vastbound',
          timestamp: new Date().toISOString(),
          sample: true,
          message: 'Test lifecycle event from Vastbound.',
        }),
        signal: AbortSignal.timeout(5000),
      });
      res.json({ ok: resp.ok, status: resp.status });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'Could not reach webhook endpoint.' });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vastbound server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
