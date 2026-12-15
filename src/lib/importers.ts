import { upsertWorld } from './core';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  type MediaStatus,
  type MediaType,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';

export interface ParsedImportCandidate {
  title: string;
  type: MediaType;
  status: MediaStatus;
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
  externalUrl: string;
}

export interface ImportPreviewReport {
  sourceLabel: string;
  candidates: ParsedImportCandidate[];
  newCount: number;
  mergeCount: number;
  error?: string;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

function normalizeStatus(raw: string): MediaStatus {
  const s = raw.trim().toLowerCase();
  if (!s) return 'Planning';
  const exact = MEDIA_STATUSES.find((m) => m.toLowerCase() === s);
  if (exact) return exact;
  if (s.includes('complet') || s.includes('read') && !s.includes('to-read') && !s.includes('currently') || s.includes('finish') || s.includes('played') || s.includes('watched')) {
    return 'Completed';
  }
  if (s.includes('watch') || s.includes('play') || s.includes('currently') || s.includes('progress') || s.includes('reading')) {
    return 'In progress';
  }
  if (s.includes('hold') || s.includes('pause')) return 'Paused';
  if (s.includes('drop') || s.includes('abandon')) return 'Dropped';
  return 'Planning';
}

function normalizeType(raw: string, fallback: MediaType = 'Movie'): MediaType {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  const exact = MEDIA_TYPES.find((t) => t.toLowerCase() === s);
  if (exact) return exact;
  if (s.includes('film') || s.includes('movie')) return 'Movie';
  if (s.includes('tv') || s.includes('show') || s.includes('series')) return 'TV';
  if (s.includes('anime')) return 'Anime';
  if (s.includes('manga')) return 'Manga';
  if (s.includes('game') || s.includes('videogame')) return 'Game';
  if (s.includes('book') || s.includes('novel')) return 'Book';
  if (s.includes('comic') || s.includes('graphic')) return 'Comic';
  if (s.includes('music') || s.includes('album')) return 'Music';
  if (s.includes('podcast')) return 'Podcast';
  if (s.includes('audio')) return 'Audiobook';
  return fallback;
}

function scaleRatingToTen(raw: string, maxScale: 5 | 10 | 100 = 10): number | null {
  const n = Number(raw);
  if (!raw || Number.isNaN(n) || n <= 0) return null;
  if (maxScale === 5) return Math.min(10, Number((n * 2).toFixed(1)));
  if (maxScale === 100) return Math.min(10, Number((n / 10).toFixed(1)));
  return Math.min(10, Number(n.toFixed(1)));
}

function xmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

function parseMalXml(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[] } {
  const isManga = /<manga>/i.test(text) && !/<anime>/i.test(text);
  const tag = isManga ? 'manga' : 'anime';
  const blocks = text.match(new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'gi')) || [];

  const candidates: ParsedImportCandidate[] = [];
  for (const b of blocks) {
    const title = xmlTag(b, isManga ? 'manga_title' : 'series_title');
    if (!title) continue;
    const status = normalizeStatus(xmlTag(b, 'my_status'));
    const cur = Number(xmlTag(b, isManga ? 'my_read_chapters' : 'my_watched_episodes')) || 0;
    const total = Number(xmlTag(b, isManga ? 'manga_chapters' : 'series_episodes')) || null;
    const score = scaleRatingToTen(xmlTag(b, 'my_score'), 10);
    const pct = status === 'Completed' ? 100 : total && total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 0;

    candidates.push({
      title,
      type: isManga ? 'Manga' : 'Anime',
      status,
      creator: '',
      year: null,
      rating: score,
      progress: pct,
      progressCurrent: cur,
      progressTotal: total,
      genre: '',
      shelves: 'MAL Import',
      note: xmlTag(b, 'my_comments'),
      releaseDate: '',
      provider: 'mal-import',
      externalUrl: '',
    });
  }
  return { sourceLabel: isManga ? 'MyAnimeList Manga XML' : 'MyAnimeList Anime XML', candidates };
}

function parseJsonExport(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[] } {
  const parsed = JSON.parse(text);
  const candidates: ParsedImportCandidate[] = [];

  // AniList JSON export (lists -> entries)
  if (Array.isArray(parsed?.lists) || Array.isArray(parsed?.data?.MediaListCollection?.lists)) {
    const lists = parsed.lists || parsed.data.MediaListCollection.lists;
    for (const list of lists) {
      for (const entry of list?.entries || []) {
        const media = entry?.media;
        const title = media?.title?.english || media?.title?.romaji || media?.title?.userPreferred;
        if (!title) continue;
        const type: MediaType = String(media?.type).toUpperCase() === 'MANGA' ? 'Manga' : 'Anime';
        const status = normalizeStatus(String(entry.status || list.name || 'Planning'));
        const total = type === 'Anime' ? media?.episodes || null : media?.chapters || null;
        const cur = Number(entry.progress) || 0;
        const rawScore = Number(entry.score) || 0;
        const rating = rawScore > 10 ? scaleRatingToTen(String(rawScore), 100) : scaleRatingToTen(String(rawScore), 10);
        candidates.push({
          title: String(title),
          type,
          status,
          creator: '',
          year: media?.seasonYear || media?.startDate?.year || null,
          rating,
          progress: status === 'Completed' ? 100 : total ? Math.min(100, Math.round((cur / total) * 100)) : 0,
          progressCurrent: cur,
          progressTotal: total,
          genre: Array.isArray(media?.genres) ? media.genres.slice(0, 3).join(', ') : '',
          shelves: 'AniList Import',
          note: String(entry.notes || ''),
          releaseDate: '',
          provider: 'anilist-import',
          externalUrl: String(media?.siteUrl || ''),
        });
      }
    }
    return { sourceLabel: 'AniList JSON Export', candidates };
  }

  // Yamtrack / Generic array JSON export
  const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.media) ? parsed.media : Array.isArray(parsed?.items) ? parsed.items : [];
  for (const row of arr) {
    const title = String(row?.title || row?.name || '').trim();
    if (!title) continue;
    const type = normalizeType(String(row?.media_type || row?.type || row?.category || ''), 'Movie');
    const status = normalizeStatus(String(row?.status || 'Planning'));
    const rawScore = Number(row?.score ?? row?.rating);
    const rating = !Number.isNaN(rawScore) && rawScore > 0 ? (rawScore > 10 ? Number((rawScore / 10).toFixed(1)) : Number(rawScore.toFixed(1))) : null;
    candidates.push({
      title,
      type,
      status,
      creator: String(row?.creator || row?.author || row?.director || ''),
      year: Number(row?.year) || null,
      rating,
      progress: status === 'Completed' ? 100 : Number(row?.progress) || 0,
      progressCurrent: null,
      progressTotal: null,
      genre: Array.isArray(row?.genres) ? row.genres.join(', ') : String(row?.genre || ''),
      shelves: 'Yamtrack Import',
      note: String(row?.notes || row?.note || ''),
      releaseDate: String(row?.release_date || row?.releaseDate || ''),
      provider: 'yamtrack-import',
      externalUrl: '',
    });
  }
  return { sourceLabel: 'Yamtrack / JSON Library', candidates };
}

function parseSmartCsv(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[] } {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return { sourceLabel: 'CSV File', candidates: [] };
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const has = (name: string) => headers.includes(name);
  const col = (r: string[], names: string[]): string => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx !== -1 && r[idx] !== undefined) return r[idx].trim();
    }
    return '';
  };

  const isLetterboxd = has('letterboxd uri') || (has('name') && has('year') && has('date'));
  const isGoodreads = has('exclusive shelf') || has('book id') || (has('author') && has('my rating'));
  const isBackloggd = has('platforms') || has('backloggd') || (has('name') && has('release date') && !isLetterboxd);

  const sourceLabel = isLetterboxd
    ? 'Letterboxd CSV'
    : isGoodreads
      ? 'Goodreads CSV'
      : isBackloggd
        ? 'Backloggd / Games CSV'
        : 'Generic Media CSV';

  const candidates: ParsedImportCandidate[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = col(r, ['title', 'name', 'media', 'book title']);
    if (!title) continue;

    if (isLetterboxd) {
      const rating = scaleRatingToTen(col(r, ['rating']), 5);
      const year = Number(col(r, ['year'])) || null;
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
        shelves: 'Letterboxd Import',
        note: col(r, ['review', 'tags']),
        releaseDate: year ? `${year}-01-01` : '',
        provider: 'letterboxd',
        externalUrl: col(r, ['letterboxd uri']),
      });
      continue;
    }

    if (isGoodreads) {
      const shelf = col(r, ['exclusive shelf', 'bookshelves']);
      const status = normalizeStatus(shelf);
      const rating = scaleRatingToTen(col(r, ['my rating']), 5);
      const pages = Number(col(r, ['number of pages'])) || null;
      const year = Number(col(r, ['original publication year', 'year published'])) || null;
      candidates.push({
        title,
        type: 'Book',
        status,
        creator: col(r, ['author']),
        year,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: status === 'Completed' ? pages : 0,
        progressTotal: pages,
        genre: '',
        shelves: 'Goodreads Import',
        note: col(r, ['my review']),
        releaseDate: year ? `${year}-01-01` : '',
        provider: 'goodreads',
        externalUrl: '',
      });
      continue;
    }

    if (isBackloggd) {
      const rawRating = col(r, ['rating', 'score']);
      const ratingNum = Number(rawRating);
      const rating =
        rawRating && !Number.isNaN(ratingNum) && ratingNum > 0
          ? ratingNum <= 5
            ? scaleRatingToTen(rawRating, 5)
            : scaleRatingToTen(rawRating, 10)
          : null;
      const status = normalizeStatus(col(r, ['status', 'played', 'state']) || 'Completed');
      const rel = col(r, ['release date', 'year']);
      const yearMatch = rel.match(/\d{4}/);
      candidates.push({
        title,
        type: 'Game',
        status,
        creator: col(r, ['developer', 'studio', 'platforms']),
        year: yearMatch ? Number(yearMatch[0]) : null,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: null,
        progressTotal: null,
        genre: col(r, ['genres', 'genre']),
        shelves: 'Backloggd Import',
        note: col(r, ['review', 'notes']),
        releaseDate: '',
        provider: 'backloggd',
        externalUrl: '',
      });
      continue;
    }

    const type = normalizeType(col(r, ['type', 'media_type', 'category']), 'Movie');
    const status = normalizeStatus(col(r, ['status', 'state']));
    const rating = scaleRatingToTen(col(r, ['rating', 'score']), 10);
    candidates.push({
      title,
      type,
      status,
      creator: col(r, ['creator', 'author', 'director', 'studio']),
      year: Number(col(r, ['year'])) || null,
      rating,
      progress: status === 'Completed' ? 100 : Number(col(r, ['progress', 'percent'])) || 0,
      progressCurrent: null,
      progressTotal: null,
      genre: col(r, ['genre', 'genres']),
      shelves: col(r, ['shelves', 'lists']) || 'CSV Import',
      note: col(r, ['notes', 'note', 'review']),
      releaseDate: col(r, ['release date', 'release_date']),
      provider: 'csv-import',
      externalUrl: '',
    });
  }

  return { sourceLabel, candidates };
}

export function previewSmartImport(state: VastboundState, fileName: string, rawText: string): ImportPreviewReport {
  try {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { sourceLabel: fileName, candidates: [], newCount: 0, mergeCount: 0, error: 'File is empty.' };
    }

    let parsed: { sourceLabel: string; candidates: ParsedImportCandidate[] };
    if (trimmed.startsWith('<')) {
      parsed = parseMalXml(trimmed);
    } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      parsed = parseJsonExport(trimmed);
    } else {
      parsed = parseSmartCsv(trimmed);
    }

    if (parsed.candidates.length === 0) {
      return {
        sourceLabel: parsed.sourceLabel,
        candidates: [],
        newCount: 0,
        mergeCount: 0,
        error: `Recognized ${parsed.sourceLabel}, but found 0 importable titles.`,
      };
    }

    const existingKeys = new Set(state.items.map((i) => `${i.title.toLowerCase()}|${i.type}`));
    let newCount = 0;
    let mergeCount = 0;
    for (const c of parsed.candidates) {
      if (existingKeys.has(`${c.title.toLowerCase()}|${c.type}`)) mergeCount++;
      else newCount++;
    }

    return {
      sourceLabel: parsed.sourceLabel,
      candidates: parsed.candidates,
      newCount,
      mergeCount,
    };
  } catch (err: any) {
    return {
      sourceLabel: fileName,
      candidates: [],
      newCount: 0,
      mergeCount: 0,
      error: err?.message || 'Could not parse file.',
    };
  }
}

export function commitSmartImport(
  state: VastboundState,
  candidates: ParsedImportCandidate[]
): { state: VastboundState; added: number; merged: number } {
  let next = state;
  let added = 0;
  let merged = 0;

  const byKey = new Map<string, WorldItem>();
  for (const item of state.items) {
    byKey.set(`${item.title.toLowerCase()}|${item.type}`, item);
  }

  for (const c of candidates) {
    const key = `${c.title.toLowerCase()}|${c.type}`;
    const existing = byKey.get(key);
    const res = upsertWorld(next, {
      id: existing?.id,
      title: c.title,
      type: c.type,
      status: existing?.status === 'Completed' ? 'Completed' : c.status,
      creator: c.creator || existing?.creator,
      year: c.year ?? existing?.year,
      rating: c.rating ?? existing?.rating,
      progress: Math.max(existing?.progress ?? 0, c.progress),
      progressCurrent: c.progressCurrent ?? existing?.progressCurrent,
      progressTotal: c.progressTotal ?? existing?.progressTotal,
      genre: c.genre || existing?.genre,
      shelves: existing?.shelves
        ? existing.shelves.toLowerCase().includes(c.shelves.toLowerCase())
          ? existing.shelves
          : `${existing.shelves}, ${c.shelves}`
        : c.shelves,
      note: c.note || existing?.note,
      releaseDate: c.releaseDate || existing?.releaseDate,
      provider: existing?.provider || c.provider,
      externalUrl: c.externalUrl || existing?.externalUrl,
    });
    next = res.state;
    byKey.set(key, res.item);
    if (res.isNew) added++;
    else merged++;
  }

  return { state: next, added, merged };
}
