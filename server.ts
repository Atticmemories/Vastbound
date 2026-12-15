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

// --- Keyless Public Metadata Providers ---

async function searchMovies(query: string): Promise<{ results: CatalogResult[]; provider: string }> {
  const q = query.trim();
  if (!q) return { results: [], provider: 'IMDb Public Index' };
  const cleaned = q.toLowerCase().replace(/[^a-z0-9]/g, '');
  const first = cleaned[0] || 'a';
  const url = `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(first)}/${encodeURIComponent(q)}.json`;
  const json = await fetchJson(url);
  const items: any[] = Array.isArray(json?.d) ? json.d : [];
  const results: CatalogResult[] = items
    .filter((entry) => entry?.id && String(entry.id).startsWith('tt') && entry?.l && (!entry.qid || entry.qid === 'movie' || entry.qid === 'tvMovie' || entry.qid === 'short'))
    .slice(0, 20)
    .map((entry) => ({
      id: String(entry.id),
      provider: 'imdb-public',
      providerLabel: 'IMDb Public Index',
      type: 'Movie',
      title: String(entry.l),
      creator: String(entry.s || ''),
      year: typeof entry.y === 'number' ? entry.y : null,
      genre: entry.q ? String(entry.q) : 'Feature Film',
      description: entry.s ? `Featuring ${entry.s}.` : '',
      poster: safeHttps(entry.i?.imageUrl),
      banner: '',
      totalUnits: 1,
      progressUnit: 'custom',
      releaseDate: typeof entry.y === 'number' ? `${entry.y}-01-01` : '',
      externalUrl: `https://www.imdb.com/title/${encodeURIComponent(String(entry.id))}/`,
      score: null,
    }));
  return { results, provider: 'IMDb Public Index' };
}

async function searchTV(query: string, page = 1): Promise<{ results: CatalogResult[]; provider: string; hasMore: boolean }> {
  if (!query.trim()) {
    const pageIndex = Math.max(0, page - 1);
    const json = await fetchJson(`https://api.tvmaze.com/shows?page=${pageIndex}`);
    const shows: any[] = Array.isArray(json) ? json : [];
    const sorted = [...shows].sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0)).slice(0, 24);
    return {
      provider: 'TVmaze',
      hasMore: shows.length >= 200,
      results: sorted.map(mapTvMazeShow),
    };
  }
  const json = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query.trim())}`);
  const rows: any[] = Array.isArray(json) ? json : [];
  return {
    provider: 'TVmaze',
    hasMore: false,
    results: rows
      .filter((r) => r?.show?.id && r?.show?.name)
      .slice(0, 24)
      .map((r) => mapTvMazeShow(r.show)),
  };
}

function mapTvMazeShow(show: any): CatalogResult {
  return {
    id: String(show.id),
    provider: 'tvmaze',
    providerLabel: 'TVmaze',
    type: 'TV',
    title: String(show.name || ''),
    creator: String(show.network?.name || show.webChannel?.name || ''),
    year: show.premiered ? Number(String(show.premiered).slice(0, 4)) || null : null,
    genre: Array.isArray(show.genres) ? show.genres.slice(0, 3).join(', ') : '',
    description: stripHtml(show.summary).slice(0, 360),
    poster: safeHttps(show.image?.original || show.image?.medium),
    banner: safeHttps(show.image?.original),
    totalUnits: null,
    progressUnit: 'episodes',
    releaseDate: typeof show.premiered === 'string' ? show.premiered : '',
    externalUrl: safeHttps(show.url),
    score: typeof show.rating?.average === 'number' ? show.rating.average : null,
  };
}

async function searchAniList(
  mediaType: 'ANIME' | 'MANGA',
  query: string,
  mode: string,
  page = 1
): Promise<{ results: CatalogResult[]; provider: string; hasMore: boolean }> {
  const isSearch = Boolean(query.trim());
  const sort =
    isSearch
      ? 'SEARCH_MATCH'
      : mode === 'trending'
        ? 'TRENDING_DESC'
        : mode === 'new'
          ? 'START_DATE_DESC'
          : 'POPULARITY_DESC';

  const gql = `
    query ($page: Int, $perPage: Int, $search: String, $type: MediaType, $sort: [MediaSort]) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { hasNextPage }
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

  const variables: Record<string, unknown> = {
    page,
    perPage: 20,
    type: mediaType,
    sort: [sort],
  };
  if (isSearch) variables.search = query.trim();

  const json = await fetchJson('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: gql, variables }),
  });

  const media: any[] = json?.data?.Page?.media || [];
  const hasMore = Boolean(json?.data?.Page?.pageInfo?.hasNextPage);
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
      description: stripHtml(m.description).slice(0, 380),
      poster: safeHttps(m.coverImage?.extraLarge || m.coverImage?.large),
      banner: safeHttps(m.bannerImage),
      totalUnits: mediaType === 'ANIME' ? m.episodes || null : m.chapters || m.volumes || null,
      progressUnit: mediaType === 'ANIME' ? 'episodes' : m.chapters ? 'chapters' : 'volumes',
      releaseDate: y ? `${y}-${mo}-${d}` : '',
      externalUrl: safeHttps(m.siteUrl),
      score: typeof m.averageScore === 'number' ? Number((m.averageScore / 10).toFixed(1)) : null,
    };
  });

  return { results, provider: 'AniList', hasMore };
}

async function searchGames(query: string, mode = 'search'): Promise<{ results: CatalogResult[]; provider: string; hasMore: boolean }> {
  const q = query.trim();
  if (!q) {
    const json = await fetchJson('https://store.steampowered.com/api/featuredcategories/?cc=US&l=english');
    const bucket =
      mode === 'new'
        ? json?.new_releases?.items
        : mode === 'trending'
          ? json?.specials?.items
          : json?.top_sellers?.items;
    const raw: any[] = Array.isArray(bucket) ? bucket : [];
    const seen = new Set<string>();
    const results: CatalogResult[] = [];
    for (const item of raw) {
      const id = String(item?.id || '');
      if (!id || seen.has(id) || !item?.name) continue;
      seen.add(id);
      results.push({
        id,
        provider: 'steam',
        providerLabel: 'Steam Store',
        type: 'Game',
        title: String(item.name),
        creator: '',
        year: null,
        genre: 'PC Game',
        description: item.discount_percent ? `Featured on Steam (${item.discount_percent}% seasonal highlight).` : 'Featured game on the Steam catalog.',
        poster: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
        banner: safeHttps(item.large_capsule_image || item.header_image),
        totalUnits: null,
        progressUnit: 'hours',
        releaseDate: '',
        externalUrl: `https://store.steampowered.com/app/${id}/`,
        score: null,
      });
    }
    return { results: results.slice(0, 20), provider: 'Steam Store', hasMore: false };
  }

  const json = await fetchJson(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=english&cc=US`
  );
  const items: any[] = Array.isArray(json?.items) ? json.items : [];
  const results: CatalogResult[] = items.slice(0, 20).map((item) => {
    const id = String(item.id);
    return {
      id,
      provider: 'steam',
      providerLabel: 'Steam Store',
      type: 'Game',
      title: String(item.name || ''),
      creator: '',
      year: null,
      genre: 'Video Game',
      description: item.metascore ? `Metascore ${item.metascore} · Steam catalog entry.` : 'Steam catalog entry.',
      poster: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
      banner: safeHttps(item.tiny_image),
      totalUnits: null,
      progressUnit: 'hours',
      releaseDate: '',
      externalUrl: `https://store.steampowered.com/app/${id}/`,
      score: item.metascore ? Number((Number(item.metascore) / 10).toFixed(1)) : null,
    };
  });
  return { results, provider: 'Steam Store', hasMore: false };
}

async function searchOpenLibrary(
  type: 'Book' | 'Comic',
  query: string,
  page = 1
): Promise<{ results: CatalogResult[]; provider: string; hasMore: boolean }> {
  const q = query.trim() || (type === 'Comic' ? 'graphic novel' : 'science fiction');
  const subjectParam = type === 'Comic' && query.trim() ? `${q} comic` : q;
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(subjectParam)}&page=${page}&limit=20&fields=key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median`;
  const json = await fetchJson(url);
  const docs: any[] = Array.isArray(json?.docs) ? json.docs : [];
  const results: CatalogResult[] = docs
    .filter((d) => d?.key && d?.title)
    .map((d) => ({
      id: String(d.key),
      provider: 'openlibrary',
      providerLabel: 'Open Library',
      type,
      title: String(d.title),
      creator: Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ') : '',
      year: typeof d.first_publish_year === 'number' ? d.first_publish_year : null,
      genre: Array.isArray(d.subject) ? d.subject.slice(0, 3).join(', ') : type,
      description: Array.isArray(d.author_name) ? `By ${d.author_name.slice(0, 2).join(', ')}.` : '',
      poster: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
      banner: '',
      totalUnits: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : null,
      progressUnit: type === 'Comic' ? 'issues' : 'pages',
      releaseDate: typeof d.first_publish_year === 'number' ? `${d.first_publish_year}-01-01` : '',
      externalUrl: `https://openlibrary.org${d.key}`,
      score: null,
    }));
  return { results, provider: 'Open Library', hasMore: (json?.numFound || 0) > page * 20 };
}

async function searchItunes(
  type: 'Music' | 'Podcast' | 'Audiobook',
  query: string
): Promise<{ results: CatalogResult[]; provider: string; hasMore: boolean }> {
  const defaultTerm =
    type === 'Music' ? 'soundtrack' : type === 'Podcast' ? 'storytelling' : 'classic novel';
  const q = query.trim() || defaultTerm;
  const mediaParam =
    type === 'Music'
      ? 'media=music&entity=album'
      : type === 'Podcast'
        ? 'media=podcast'
        : 'media=audiobook';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&${mediaParam}&country=US&limit=20`;
  const json = await fetchJson(url);
  const items: any[] = Array.isArray(json?.results) ? json.results : [];
  const results: CatalogResult[] = items
    .filter((entry) => entry?.collectionName || entry?.trackName)
    .map((entry) => {
      const art = safeHttps(entry.artworkUrl100).replace('100x100bb', '600x600bb');
      const year = entry.releaseDate ? Number(String(entry.releaseDate).slice(0, 4)) || null : null;
      return {
        id: String(entry.collectionId || entry.trackId || Math.random()),
        provider: 'itunes',
        providerLabel: 'Apple Catalog',
        type,
        title: String(entry.collectionName || entry.trackName),
        creator: String(entry.artistName || ''),
        year,
        genre: String(entry.primaryGenreName || type),
        description: stripHtml(entry.description || (entry.trackCount ? `${entry.trackCount} tracks/episodes.` : '')).slice(0, 320),
        poster: art,
        banner: art,
        totalUnits: typeof entry.trackCount === 'number' ? entry.trackCount : null,
        progressUnit: type === 'Music' ? 'tracks' : type === 'Podcast' ? 'episodes' : 'hours',
        releaseDate: typeof entry.releaseDate === 'string' ? entry.releaseDate.slice(0, 10) : '',
        externalUrl: safeHttps(entry.collectionViewUrl || entry.trackViewUrl),
        score: null,
      };
    });
  return { results, provider: 'Apple Catalog', hasMore: false };
}

// Curated cinema seed for browsing Movies without a search query
const CURATED_MOVIE_QUERIES = ['dune', 'arrival', 'spirited away', 'interstellar', 'blade runner', 'parasite'];

async function runCatalogQuery(type: string, query: string, mode: string, page: number) {
  const cacheKey = `${type}|${mode}|${page}|${query.trim().toLowerCase()}`;
  const cached = getCached<{ results: CatalogResult[]; provider: string; hasMore: boolean }>(cacheKey);
  if (cached) return cached;

  let out: { results: CatalogResult[]; provider: string; hasMore: boolean };
  switch (type) {
    case 'Movie': {
      if (!query.trim()) {
        const seedTerm = CURATED_MOVIE_QUERIES[(page - 1) % CURATED_MOVIE_QUERIES.length];
        const res = await searchMovies(seedTerm);
        out = { ...res, hasMore: true };
      } else {
        const res = await searchMovies(query);
        out = { ...res, hasMore: false };
      }
      break;
    }
    case 'TV':
      out = await searchTV(query, page);
      break;
    case 'Anime':
      out = await searchAniList('ANIME', query, mode, page);
      break;
    case 'Manga':
      out = await searchAniList('MANGA', query, mode, page);
      break;
    case 'Game':
      out = await searchGames(query, mode);
      break;
    case 'Book':
      out = await searchOpenLibrary('Book', query, page);
      break;
    case 'Comic':
      out = await searchOpenLibrary('Comic', query, page);
      break;
    case 'Music':
      out = await searchItunes('Music', query);
      break;
    case 'Podcast':
      out = await searchItunes('Podcast', query);
      break;
    case 'Audiobook':
      out = await searchItunes('Audiobook', query);
      break;
    default:
      out = { results: [], provider: 'Local', hasMore: false };
  }

  setCached(cacheKey, out);
  return out;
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
  const tempFile = `${VAULTS_INDEX_FILE}.${Date.now()}.tmp`;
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
  const tempFile = `${filePath}.${Date.now()}.tmp`;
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
      if (provided !== expectedSecret) {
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
        (String(i.type || '') === mappedType || mappedType === 'TV')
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
      targetId = `w_jf_${Date.now().toString(36)}`;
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

  // Keyless Federated Catalog Search & Explore
  app.get('/api/catalog/search', async (req, res) => {
    const type = String(req.query.type || 'Movie');
    const q = String(req.query.q || '').slice(0, 140);
    const mode = String(req.query.mode || 'search');
    const page = Math.max(1, Math.min(20, Number(req.query.page) || 1));

    try {
      const data = await runCatalogQuery(type, q, mode, page);
      res.json(data);
    } catch (err: any) {
      res.status(502).json({
        results: [],
        provider: type,
        hasMore: false,
        error: `Live metadata provider is temporarily unreachable (${err?.message || 'network error'}). You can still add titles manually anytime.`,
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

      if (provider === 'steam' && /^\d+$/.test(id)) {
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

      if (provider === 'openlibrary' && id.startsWith('/works/')) {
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
