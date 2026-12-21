import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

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
}

// Bounded in-memory public metadata cache (never stores private user data)
const catalogCache = new Map<string, { expires: number; data: unknown }>();
const CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes
const MAX_CACHE_ENTRIES = 180;

function getCached<T>(key: string): T | null {
  const hit = catalogCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    catalogCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(key: string, data: unknown) {
  if (catalogCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = catalogCache.keys().next().value;
    if (firstKey) catalogCache.delete(firstKey);
  }
  catalogCache.set(key, { expires: Date.now() + CACHE_TTL_MS, data });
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
  return s.replace(/\/\d+x\d+bb[^/]*\.(png|jpg|jpeg|webp)$/i, `/${size}bb.jpg`);
}

function upgradeImdbArt(url: unknown): string {
  const s = safeHttps(url);
  if (!s) return '';
  return s.replace(/\._V1_[^.]*\.jpg$/i, '._V1_UX600_.jpg');
}

function normalizeTitleKey(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*(unabridged|abridged|deluxe|remaster|edition|anniversary|soundtrack|vol\.?\s*\d+|original motion picture|directors? cut|extended)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[-:–—]\s*(deluxe|special|expanded|collector'?s|complete|anniversary|remastered|original soundtrack).*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mergeCatalogEntries(base: CatalogResult, extra: CatalogResult): CatalogResult {
  return {
    ...base,
    poster: base.poster || extra.poster,
    banner: base.banner || extra.banner,
    creator: base.creator || extra.creator,
    year: base.year ?? extra.year,
    genre: base.genre && base.genre.length >= extra.genre.length ? base.genre : extra.genre,
    description:
      base.description && base.description.length >= extra.description.length
        ? base.description
        : extra.description,
    totalUnits: base.totalUnits ?? extra.totalUnits,
    releaseDate: base.releaseDate || extra.releaseDate,
    score: base.score ?? extra.score,
    externalUrl: base.externalUrl || extra.externalUrl,
  };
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

async function fetchItunesMovieSearch(query: string): Promise<ProviderBatch> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&country=US&limit=40`;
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

async function fetchMoviesPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([fetchImdbMovies(q), fetchItunesMovieSearch(q)]);
    return interleaveAndDedupe(batches, 'search');
  }
  if (mode === 'trending') {
    const [scifi, action, drama] = await Promise.all([
      fetchItunesMovieRss('topmovies', 'Apple Sci-Fi & Fantasy', 'us', '4413'),
      fetchItunesMovieRss('topmovies', 'Apple Action Charts', 'us', '4401'),
      fetchItunesMovieRss('topmovies', 'Apple UK Top Movies', 'gb'),
    ]);
    return interleaveAndDedupe([scifi, action, drama], 'trending');
  }
  if (mode === 'new') {
    const [usTop, ukTop, comedy, drama] = await Promise.all([
      fetchItunesMovieRss('topmovies', 'Apple Top Movies', 'us'),
      fetchItunesMovieRss('topmovies', 'Apple UK Top Movies', 'gb'),
      fetchItunesMovieRss('topmovies', 'Apple Comedy Charts', 'us', '4404'),
      fetchItunesMovieRss('topmovies', 'Apple Drama Charts', 'us', '4406'),
    ]);
    return interleaveAndDedupe([usTop, ukTop, comedy, drama], 'new');
  }
  const [usTop, caTop] = await Promise.all([
    fetchItunesMovieRss('topmovies', 'Apple US Top Movies', 'us'),
    fetchItunesMovieRss('topmovies', 'Apple CA Top Movies', 'ca'),
  ]);
  return interleaveAndDedupe([usTop, caTop], 'popular');
}

// 2) TV — TVmaze Shows + Web Schedule (trending/recent) + US Schedule + Search
function mapTvMazeShow(show: any, sourceLabel = 'TVmaze'): CatalogResult {
  return {
    id: String(show.id),
    provider: 'tvmaze',
    providerLabel: sourceLabel,
    type: 'TV',
    title: String(show.name || ''),
    creator: String(show.network?.name || show.webChannel?.name || ''),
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

async function fetchTVPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const json = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
    const rows = asArray<any>(json);
    const results = rows.filter((r) => r?.show?.id && r?.show?.name).map((r) => mapTvMazeShow(r.show, 'TVmaze'));
    return interleaveAndDedupe([{ source: 'TVmaze', results }], 'search');
  }

  const [shows0, shows1, webSched, usSched] = await Promise.allSettled([
    fetchJson('https://api.tvmaze.com/shows?page=0'),
    fetchJson('https://api.tvmaze.com/shows?page=1'),
    fetchJson('https://api.tvmaze.com/schedule/web'),
    fetchJson('https://api.tvmaze.com/schedule?country=US'),
  ]);

  const toList = (res: PromiseSettledResult<any>) => (res.status === 'fulfilled' ? asArray<any>(res.value) : []);
  const allShows = [...toList(shows0), ...toList(shows1)].filter((s) => s?.id && s?.name && s?.image?.medium);
  const airingWeb = toList(webSched).map((ep) => ep?._embedded?.show).filter((s) => s?.id && s?.name && s?.image?.medium);
  const airingUs = toList(usSched).map((ep) => ep?.show).filter((s) => s?.id && s?.name && s?.image?.medium);

  if (mode === 'trending') {
    const byWeight = [...allShows].sort((a, b) => (b.weight || 0) - (a.weight || 0)).slice(0, 60);
    return interleaveAndDedupe(
      [
        { source: 'TVmaze Airing Today', results: [...airingWeb, ...airingUs].map((s) => mapTvMazeShow(s, 'TVmaze Airing')) },
        { source: 'TVmaze Trending', results: byWeight.map((s) => mapTvMazeShow(s, 'TVmaze')) },
      ],
      'trending'
    );
  }
  if (mode === 'new') {
    const recent = [...allShows, ...airingWeb, ...airingUs]
      .filter((s) => s.premiered)
      .sort((a, b) => String(b.premiered).localeCompare(String(a.premiered)))
      .slice(0, 90);
    return interleaveAndDedupe([{ source: 'TVmaze Premieres', results: recent.map((s) => mapTvMazeShow(s, 'TVmaze')) }], 'new');
  }
  const popular = [...allShows]
    .sort((a, b) => (b.weight || 0) * 0.6 + (b.rating?.average || 0) * 10 - ((a.weight || 0) * 0.6 + (a.rating?.average || 0) * 10))
    .slice(0, 100);
  return interleaveAndDedupe([{ source: 'TVmaze Popular', results: popular.map((s) => mapTvMazeShow(s, 'TVmaze')) }], 'popular');
}

// 3) ANIME & MANGA — AniList GraphQL + Kitsu Public API merged
async function fetchAniListBatch(
  mediaType: 'ANIME' | 'MANGA',
  query: string,
  mode: string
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
      query ($page: Int, $perPage: Int, $search: String, $type: MediaType, $sort: [MediaSort]) {
        Page(page: $page, perPage: $perPage) {
          media(search: $search, type: $type, sort: $sort, isAdult: false) {
            id
            title { english romaji }
            coverImage { extraLarge large }
            bannerImage
            genres
            episodes
            chapters
            volumes
            averageScore
            description(asHtml: false)
            startDate { year month day }
            studios(isMain: true) { nodes { name } }
            siteUrl
          }
        }
      }
    `;
    const currentYear = new Date().getFullYear();
    const variables: Record<string, unknown> = { page: 1, perPage: 50, type: mediaType, sort: [sort] };
    if (isSearch) variables.search = query.trim();

    const json = await fetchJson('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: gql, variables }),
    });
    const media = asArray<any>(json?.data?.Page?.media).filter(
      (m) => !(mode === 'new' && m.startDate?.year && m.startDate.year > currentYear + 1)
    );
    const typeLabel = mediaType === 'ANIME' ? 'Anime' : 'Manga';
    const results: CatalogResult[] = media.map((m) => {
      const y = m.startDate?.year || null;
      const mo = m.startDate?.month ? String(m.startDate.month).padStart(2, '0') : '01';
      const d = m.startDate?.day ? String(m.startDate.day).padStart(2, '0') : '01';
      return {
        id: String(m.id),
        provider: 'anilist',
        providerLabel: 'AniList',
        type: typeLabel,
        title: String(m.title?.english || m.title?.romaji || 'Untitled'),
        creator: String(m.studios?.nodes?.[0]?.name || ''),
        year: y,
        genre: Array.isArray(m.genres) ? m.genres.slice(0, 3).join(', ') : '',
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
    return { source: 'AniList', results };
  } catch {
    return { source: 'AniList', results: [] };
  }
}

async function fetchKitsuBatch(
  mediaType: 'anime' | 'manga',
  query: string,
  mode: string
): Promise<ProviderBatch> {
  try {
    let url: string;
    if (query.trim()) {
      url = `https://kitsu.io/api/edge/${mediaType}?filter[text]=${encodeURIComponent(query.trim())}&page[limit]=20`;
    } else if (mode === 'trending') {
      url = `https://kitsu.io/api/edge/trending/${mediaType}`;
    } else if (mode === 'new') {
      url = `https://kitsu.io/api/edge/${mediaType}?sort=-startDate&filter[status]=current&page[limit]=20`;
    } else {
      url = `https://kitsu.io/api/edge/${mediaType}?sort=popularityRank&page[limit]=20`;
    }
    const json = await fetchJson(url, undefined, 10000);
    const rows = asArray<any>(json?.data);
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
    return { source: 'Kitsu', results };
  } catch {
    return { source: 'Kitsu', results: [] };
  }
}

async function fetchAniMangaPool(
  kind: 'ANIME' | 'MANGA',
  query: string,
  mode: string
): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const batches = await Promise.all([
    fetchAniListBatch(kind, query, mode),
    fetchKitsuBatch(kind === 'ANIME' ? 'anime' : 'manga', query, mode),
  ]);
  return interleaveAndDedupe(batches, mode);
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

async function fetchCheapSharkGames(query: string, mode: string): Promise<ProviderBatch> {
  try {
    const sortBy = mode === 'new' ? 'Release' : mode === 'trending' ? 'Recent' : 'Metacritic';
    const url = query.trim()
      ? `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(query.trim())}&sortBy=Metacritic&pageSize=30`
      : `https://www.cheapshark.com/api/1.0/deals?sortBy=${sortBy}&pageSize=60`;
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
    return { source: 'Metacritic / Steam', results };
  } catch {
    return { source: 'Metacritic / Steam', results: [] };
  }
}

async function fetchFreeToGameBatch(query: string, mode: string): Promise<ProviderBatch> {
  try {
    const sortBy = mode === 'new' ? 'release-date' : mode === 'trending' ? 'relevance' : 'popularity';
    const rows = asArray<any>(await fetchJson(`https://www.freetogame.com/api/games?sort-by=${sortBy}`));
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter((g) => String(g.title || '').toLowerCase().includes(q) || String(g.genre || '').toLowerCase().includes(q))
      : rows.slice(0, 30);
    const results: CatalogResult[] = filtered.slice(0, 30).map((g) => ({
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
    return { source: 'FreeToGame', results };
  } catch {
    return { source: 'FreeToGame', results: [] };
  }
}

async function fetchGamesPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const batches = await Promise.all([
    fetchCheapSharkGames(query, mode),
    fetchSteamGames(query, mode),
    fetchFreeToGameBatch(query, mode),
  ]);
  return interleaveAndDedupe(batches, mode);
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

async function fetchGutendexBooks(query: string): Promise<ProviderBatch> {
  try {
    const url = query.trim()
      ? `https://gutendex.com/books/?search=${encodeURIComponent(query.trim())}`
      : 'https://gutendex.com/books/?sort=popular';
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
    return { source: 'Project Gutenberg', results };
  } catch {
    return { source: 'Project Gutenberg', results: [] };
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

async function fetchBooksPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([
      fetchAppleEbooksSearch('Book', q, 'Apple Books'),
      fetchGutendexBooks(q),
      fetchOpenLibSearch('Book', q),
    ]);
    return interleaveAndDedupe(batches, 'search');
  }
  if (mode === 'trending') {
    const batches = await Promise.all([
      fetchAppleBooksRss('top-paid', 'Apple Top Books'),
      fetchAppleBooksRss('top-free', 'Apple Free Charts'),
      fetchGutendexBooks(''),
    ]);
    return interleaveAndDedupe(batches, 'trending');
  }
  if (mode === 'new') {
    const batches = await Promise.all([
      fetchAppleBooksRss('top-paid', 'Apple New & Top Books'),
      fetchAppleEbooksSearch('Book', 'bestseller 2025 2026 novel', 'Apple Books'),
    ]);
    return interleaveAndDedupe(batches, 'new');
  }
  const batches = await Promise.all([
    fetchAppleBooksRss('top-paid', 'Apple Top Books'),
    fetchGutendexBooks(''),
    fetchAppleEbooksSearch('Book', 'bestselling fiction novel', 'Apple Books'),
  ]);
  return interleaveAndDedupe(batches, 'popular');
}

// 6) COMICS — Fast Apple Books Graphic Novels CDN first (avoids slow Open Library timeouts)
async function fetchComicsPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([
      fetchAppleEbooksSearch('Comic', `${q} comic graphic novel`, 'Apple Comics'),
      fetchAppleEbooksSearch('Comic', q, 'Apple Books'),
    ]);
    return interleaveAndDedupe(batches, 'search');
  }
  const filterClassics = (batch: ProviderBatch): ProviderBatch => ({
    ...batch,
    results: batch.results.filter(
      (item) =>
        !/wuthering|hamlet|scarlet letter|alquimista|hobbit|wimpy kid|sapiens|étranger|pride and prejudice|gatsby|macbeth|dracula|frankenstein/i.test(
          item.title
        )
    ),
  });
  if (mode === 'trending') {
    const batches = await Promise.all([
      fetchAppleEbooksSearch('Comic', 'batman', 'DC Comics'),
      fetchAppleEbooksSearch('Comic', 'spider-man', 'Marvel Comics'),
      fetchAppleEbooksSearch('Comic', 'invincible', 'Image Comics'),
      fetchAppleEbooksSearch('Comic', 'daredevil', 'Marvel Comics'),
    ]);
    return interleaveAndDedupe(batches.map(filterClassics), 'trending');
  }
  if (mode === 'new') {
    const batches = await Promise.all([
      fetchAppleEbooksSearch('Comic', 'absolute batman', 'DC New Releases'),
      fetchAppleEbooksSearch('Comic', 'ultimate spider-man', 'Marvel New Releases'),
      fetchAppleEbooksSearch('Comic', 'saga comic', 'Image Comics'),
      fetchAppleEbooksSearch('Comic', 'x-men', 'Marvel Comics'),
    ]);
    return interleaveAndDedupe(batches.map(filterClassics), 'new');
  }
  const batches = await Promise.all([
    fetchAppleEbooksSearch('Comic', 'watchmen', 'Classic Graphic Novels'),
    fetchAppleEbooksSearch('Comic', 'sandman', 'Vertigo Classics'),
    fetchAppleEbooksSearch('Comic', 'hellboy', 'Dark Horse Comics'),
    fetchAppleEbooksSearch('Comic', 'batman', 'DC Comics'),
  ]);
  return interleaveAndDedupe(batches.map(filterClassics), 'popular');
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

async function fetchDeezerAlbums(query: string): Promise<ProviderBatch> {
  try {
    const url = query.trim()
      ? `https://api.deezer.com/search/album?q=${encodeURIComponent(query.trim())}&limit=30`
      : 'https://api.deezer.com/chart/0/albums?limit=50';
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
    return { source: 'Deezer', results };
  } catch {
    return { source: 'Deezer', results: [] };
  }
}

async function fetchItunesSearch(
  type: 'Music' | 'Podcast' | 'Audiobook',
  query: string
): Promise<ProviderBatch> {
  try {
    const mediaParam =
      type === 'Music' ? 'media=music&entity=album' : type === 'Podcast' ? 'media=podcast' : 'media=audiobook';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&${mediaParam}&country=US&limit=40`;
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

async function fetchMusicPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const batches = await Promise.all([fetchDeezerAlbums(q), fetchItunesSearch('Music', q)]);
    return interleaveAndDedupe(batches, 'search');
  }
  const [appleChart, itunesTop, deezer] = await Promise.all([
    fetchAppleMusicRss(),
    fetchItunesTopAlbumsRss(),
    fetchDeezerAlbums(''),
  ]);
  const batches = mode === 'trending' ? [deezer, appleChart, itunesTop] : [appleChart, itunesTop, deezer];
  return interleaveAndDedupe(batches, mode);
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

async function fetchPodcastsPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const b = await fetchItunesSearch('Podcast', q);
    return interleaveAndDedupe([b], 'search');
  }
  const [a, b] = await Promise.all([
    fetchAppleMarketingAudio('podcasts', 'Podcast', 'Apple Podcasts Chart'),
    fetchItunesAudioRss('toppodcasts', 'Podcast', 'iTunes Top Podcasts'),
  ]);
  return interleaveAndDedupe(mode === 'trending' ? [b, a] : [a, b], mode);
}

async function fetchAudiobooksPool(query: string, mode: string): Promise<{ results: CatalogResult[]; sources: string[] }> {
  const q = query.trim();
  if (q) {
    const b = await fetchItunesSearch('Audiobook', q);
    return interleaveAndDedupe([b], 'search');
  }
  const [a, b] = await Promise.all([
    fetchAppleMarketingAudio('audio-books', 'Audiobook', 'Apple Audiobooks Chart'),
    fetchItunesAudioRss('topaudiobooks', 'Audiobook', 'iTunes Top Audiobooks'),
  ]);
  return interleaveAndDedupe(mode === 'trending' ? [b, a] : [a, b], mode);
}

async function runCatalogQuery(
  type: string,
  query: string,
  mode: string,
  offset: number,
  limit: number,
  coversOnly: boolean
) {
  const poolKey = `pool|${type}|${mode}|${query.trim().toLowerCase()}`;
  let pool = getCached<{ results: CatalogResult[]; sources: string[] }>(poolKey);

  if (!pool) {
    switch (type) {
      case 'Movie':
        pool = await fetchMoviesPool(query, mode);
        break;
      case 'TV':
        pool = await fetchTVPool(query, mode);
        break;
      case 'Anime':
        pool = await fetchAniMangaPool('ANIME', query, mode);
        break;
      case 'Manga':
        pool = await fetchAniMangaPool('MANGA', query, mode);
        break;
      case 'Game':
        pool = await fetchGamesPool(query, mode);
        break;
      case 'Book':
        pool = await fetchBooksPool(query, mode);
        break;
      case 'Comic':
        pool = await fetchComicsPool(query, mode);
        break;
      case 'Music':
        pool = await fetchMusicPool(query, mode);
        break;
      case 'Podcast':
        pool = await fetchPodcastsPool(query, mode);
        break;
      case 'Audiobook':
        pool = await fetchAudiobooksPool(query, mode);
        break;
      default:
        pool = { results: [], sources: [] };
    }
    setCached(poolKey, pool);
  }

  const filtered = coversOnly ? pool.results.filter((r) => Boolean(r.poster)) : pool.results;
  const pageItems = filtered.slice(offset, offset + limit);
  const sources = pool.sources;

  return {
    results: pageItems,
    provider: sources.length > 0 ? sources.join(' · ') : type,
    sources,
    total: filtered.length,
    offset,
    hasMore: offset + pageItems.length < filtered.length,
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vastbound', vaultExists: fs.existsSync(VAULT_FILE) });
  });

  // Multi-Vault Profiles Registry (zero-login household / mood vaults)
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
    const page = Math.max(1, Math.min(20, Number(req.query.page) || 1));
    const offset = hasOffset ? Math.max(0, Math.min(500, Number(req.query.offset) || 0)) : (page - 1) * limit;
    const coversOnlyRaw = String(req.query.coversOnly || 'false').toLowerCase();
    const coversOnly = coversOnlyRaw === 'true' || coversOnlyRaw === '1';

    try {
      const data = await runCatalogQuery(type, q, mode, offset, limit, coversOnly);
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
        const raw = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english`);
        const entry = raw?.[id]?.data;
        if (entry) {
          const payload = {
            description: stripHtml(entry.short_description || entry.about_the_game).slice(0, 600),
            creator: Array.isArray(entry.developers) ? entry.developers.join(', ') : '',
            genres: Array.isArray(entry.genres) ? entry.genres.map((g: any) => g.description).slice(0, 4).join(', ') : '',
            releaseDate: entry.release_date?.date || '',
            banner: safeHttps(entry.background_raw || entry.header_image),
            officialSite: `https://store.steampowered.com/app/${id}/`,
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
          const payload = {
            description: stripHtml(entry.longDescription || entry.description || entry.shortDescription || '').slice(0, 700),
            creator: String(entry.artistName || ''),
            genres: Array.isArray(entry.genres) ? entry.genres.slice(0, 4).join(', ') : String(entry.primaryGenreName || ''),
            totalUnits: typeof entry.trackCount === 'number' ? entry.trackCount : null,
            releaseDate: typeof entry.releaseDate === 'string' ? entry.releaseDate.slice(0, 10) : '',
            runtime:
              typeof entry.trackTimeMillis === 'number' && entry.trackTimeMillis > 0
                ? `${Math.round(entry.trackTimeMillis / 60000)} min`
                : '',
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
