import { findMatchingWorldItem, upsertWorld } from './core';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  PROGRESS_UNITS,
  type MediaStatus,
  type MediaType,
  type ProgressUnit,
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
  providerId?: string;
  poster?: string;
  banner?: string;
  externalIds?: WorldItem['externalIds'];
  extra?: Partial<WorldItem>;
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
  // Check planning / queue phrases BEFORE completed/in-progress so "reading list" or "to-read" never becomes "Completed"
  if (
    s.includes('to-read') ||
    s.includes('to read') ||
    s.includes('reading list') ||
    s.includes('want to') ||
    s.includes('plan to') ||
    s.includes('watchlist') ||
    s.includes('watch list') ||
    s.includes('listen list') ||
    s.includes('wishlist') ||
    s.includes('backlog') ||
    s === 'planning' ||
    s === 'ptw' ||
    s === 'ptr'
  ) {
    return 'Planning';
  }
  if (s.includes('drop') || s.includes('abandon') || s === 'dnf') return 'Dropped';
  if (s.includes('hold') || s.includes('pause') || s.includes('hiatus')) return 'Paused';
  if (
    s.includes('currently') ||
    s.includes('watching') ||
    s.includes('playing') ||
    s.includes('reading') ||
    s.includes('listening') ||
    s.includes('progress') ||
    s === 'current' ||
    s === 'active'
  ) {
    return 'In progress';
  }
  if (
    s.includes('complet') ||
    s.includes('finish') ||
    s.includes('watched') ||
    s.includes('played') ||
    s.includes('listened') ||
    s === 'read' ||
    s === 'done'
  ) {
    return 'Completed';
  }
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

function parseRssXml(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[] } {
  const isLetterboxd = /letterboxd:/i.test(text) || /letterboxd\.com/i.test(text);
  const isGoodreads = /goodreads\.com/i.test(text) || /<author_name>/i.test(text);
  const blocks = text.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const decode = (s: string) =>
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .trim();
  const candidates: ParsedImportCandidate[] = [];
  for (const b of blocks) {
    const title = decode(
      xmlTag(b, 'letterboxd:filmTitle') ||
        xmlTag(b, 'title').replace(/,\s*\d{4}.*$/, '')
    );
    if (!title) continue;
    if (isLetterboxd) {
      const year = Number(xmlTag(b, 'letterboxd:filmYear')) || null;
      const rating = scaleRatingToTen(xmlTag(b, 'letterboxd:memberRating'), 5);
      const desc = decode(xmlTag(b, 'description'));
      const imgMatch = desc.match(/<img[^>]+src="([^"]+)"/i);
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
        shelves: 'Letterboxd RSS Import',
        note: desc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
        releaseDate: xmlTag(b, 'letterboxd:watchedDate'),
        provider: 'letterboxd-rss',
        poster: imgMatch ? imgMatch[1] : '',
        externalUrl: xmlTag(b, 'link'),
      });
    } else if (isGoodreads) {
      const shelves = decode(xmlTag(b, 'user_shelves'));
      const status = normalizeStatus(shelves || 'Completed');
      candidates.push({
        title,
        type: 'Book',
        status,
        creator: decode(xmlTag(b, 'author_name')),
        year: Number(xmlTag(b, 'book_published')) || null,
        rating: scaleRatingToTen(xmlTag(b, 'user_rating'), 5),
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: null,
        progressTotal: null,
        genre: '',
        shelves: shelves ? `Goodreads, ${shelves}` : 'Goodreads RSS Import',
        note: decode(xmlTag(b, 'user_review')).replace(/<[^>]+>/g, ' ').trim().slice(0, 300),
        releaseDate: '',
        provider: 'goodreads-rss',
        poster: xmlTag(b, 'book_large_image_url') || xmlTag(b, 'book_image_url'),
        externalUrl: xmlTag(b, 'link'),
      });
    } else {
      candidates.push({
        title,
        type: 'Movie',
        status: 'Planning',
        creator: '',
        year: null,
        rating: null,
        progress: 0,
        progressCurrent: null,
        progressTotal: null,
        genre: '',
        shelves: 'RSS Import',
        note: decode(xmlTag(b, 'description')).replace(/<[^>]+>/g, ' ').trim().slice(0, 240),
        releaseDate: '',
        provider: 'rss-import',
        externalUrl: xmlTag(b, 'link'),
      });
    }
  }
  return {
    sourceLabel: isLetterboxd ? 'Letterboxd RSS XML' : isGoodreads ? 'Goodreads RSS XML' : 'RSS / Atom XML Feed',
    candidates,
  };
}

function collectObjectArrays(root: any, maxDepth = 3): Array<{ key: string; rows: any[] }> {
  const found: Array<{ key: string; rows: any[] }> = [];
  const visit = (node: any, key: string, depth: number) => {
    if (!node || depth > maxDepth) return;
    if (Array.isArray(node)) {
      if (node.length > 0 && node.some((el) => el && typeof el === 'object' && !Array.isArray(el))) {
        found.push({ key, rows: node });
      }
      return;
    }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        visit(v, k, depth + 1);
      }
    }
  };
  visit(root, 'root', 0);
  return found;
}

function extractEntryTitle(row: any): string {
  const direct =
    row?.title ||
    row?.name ||
    row?.Name ||
    row?.Title ||
    row?.series_title ||
    row?.anime_title ||
    row?.manga_title ||
    row?.media_title ||
    row?.book_title ||
    row?.display_name ||
    row?.english ||
    row?.romaji ||
    row?.slug;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  if (direct && typeof direct === 'object') {
    const nested = direct.english || direct.romaji || direct.userPreferred || direct.native || direct.en || direct.en_jp;
    if (typeof nested === 'string' && nested.trim()) return nested.trim();
  }
  const nestedMedia = row?.media || row?.anime || row?.manga || row?.show || row?.movie || row?.entry || row?.item || row?.book;
  if (nestedMedia && typeof nestedMedia === 'object' && nestedMedia !== row) {
    return extractEntryTitle(nestedMedia);
  }
  return '';
}

function parseJsonExport(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[]; debugHint?: string } {
  const parsed = JSON.parse(text);
  const candidates: ParsedImportCandidate[] = [];

  // Vastbound self-export / full backup JSON ({ kind: 'vastbound-full-backup', state: { items } } OR { state: { items } } OR { vault: { items } } OR Vastbound-shaped items array)
  const vbItems: any[] | null =
    parsed?.kind === 'vastbound-full-backup' && Array.isArray(parsed?.state?.items)
      ? parsed.state.items
      : Array.isArray(parsed?.state?.items)
        ? parsed.state.items
        : Array.isArray(parsed?.vault?.items)
          ? parsed.vault.items
          : Array.isArray(parsed?.items) &&
              parsed.items.some(
                (r: any) =>
                  r &&
                  typeof r.title === 'string' &&
                  ('progressUnit' in r ||
                    'providerId' in r ||
                    'hallOfFame' in r ||
                    'rubricScores' in r ||
                    'shelves' in r ||
                    'externalIds' in r)
              )
            ? parsed.items
            : Array.isArray(parsed) &&
                parsed.some(
                  (r: any) =>
                    r &&
                    typeof r.title === 'string' &&
                    ('progressUnit' in r ||
                      'providerId' in r ||
                      'hallOfFame' in r ||
                      'rubricScores' in r ||
                      'externalIds' in r)
                )
              ? parsed
              : null;

  if (vbItems) {
    for (const row of vbItems) {
      const title = String(row?.title || '').trim();
      if (!title) continue;
      const type = normalizeType(String(row?.type || 'Movie'), 'Movie');
      const status = normalizeStatus(String(row?.status || 'Planning'));
      const rawYear = Number(row?.year);
      const year = Number.isFinite(rawYear) && rawYear > 1800 && rawYear < 2100 ? Math.round(rawYear) : null;
      const rawRating = row?.rating !== null && row?.rating !== undefined && row?.rating !== '' ? Number(row.rating) : NaN;
      const rating = Number.isFinite(rawRating) ? Math.max(0, Math.min(10, Number(rawRating.toFixed(1)))) : null;
      const progressCurrent =
        row?.progressCurrent !== null && row?.progressCurrent !== undefined && !Number.isNaN(Number(row.progressCurrent))
          ? Number(row.progressCurrent)
          : null;
      const progressTotal =
        row?.progressTotal !== null && row?.progressTotal !== undefined && Number(row.progressTotal) > 0
          ? Number(row.progressTotal)
          : null;
      const unit = PROGRESS_UNITS.find((u) => u.toLowerCase() === String(row?.progressUnit || '').toLowerCase()) as
        | ProgressUnit
        | undefined;
      candidates.push({
        title,
        type,
        status,
        creator: String(row?.creator || ''),
        year,
        rating,
        progress: status === 'Completed' ? 100 : Math.max(0, Math.min(100, Math.round(Number(row?.progress) || 0))),
        progressCurrent,
        progressTotal,
        genre: String(row?.genre || ''),
        shelves: String(row?.shelves || ''),
        note: String(row?.note || ''),
        releaseDate: String(row?.releaseDate || ''),
        provider: String(row?.provider || 'manual'),
        providerId: String(row?.providerId || ''),
        externalUrl: String(row?.externalUrl || ''),
        poster: typeof row?.poster === 'string' ? row.poster : '',
        banner: typeof row?.banner === 'string' ? row.banner : '',
        externalIds: row?.externalIds && typeof row.externalIds === 'object' ? row.externalIds : undefined,
        extra: {
          tags: String(row?.tags || ''),
          favorite: Boolean(row?.favorite),
          hallOfFame: Boolean(row?.hallOfFame),
          withWho: String(row?.withWho || ''),
          eraId: String(row?.eraId || ''),
          watchFormat: String(row?.watchFormat || ''),
          versionTag: String(row?.versionTag || ''),
          platform: String(row?.platform || ''),
          studio: String(row?.studio || ''),
          cast: String(row?.cast || ''),
          language: String(row?.language || ''),
          imdbRating:
            row?.imdbRating !== null && row?.imdbRating !== undefined && Number.isFinite(Number(row.imdbRating))
              ? Number(row.imdbRating)
              : null,
          rottenTomatoes:
            row?.rottenTomatoes !== null &&
            row?.rottenTomatoes !== undefined &&
            Number.isFinite(Number(row.rottenTomatoes))
              ? Number(row.rottenTomatoes)
              : null,
          tmdbRating:
            row?.tmdbRating !== null && row?.tmdbRating !== undefined && Number.isFinite(Number(row.tmdbRating))
              ? Number(row.tmdbRating)
              : null,
          runtimeMinutes:
            row?.runtimeMinutes !== null && row?.runtimeMinutes !== undefined && Number(row.runtimeMinutes) > 0
              ? Math.round(Number(row.runtimeMinutes))
              : null,
          watchContext: row?.watchContext,
          dropReason: String(row?.dropReason || ''),
          spoilerShield: Boolean(row?.spoilerShield),
          isPrivate: Boolean(row?.isPrivate),
          description: String(row?.description || ''),
          moods: Array.isArray(row?.moods) ? row.moods.map(String) : undefined,
          memorableQuote: String(row?.memorableQuote || ''),
          rubricScores: row?.rubricScores && typeof row.rubricScores === 'object' ? row.rubricScores : undefined,
          progressUnit: unit,
          completedUnits: Array.isArray(row?.completedUnits) ? row.completedUnits.map(Number) : undefined,
          revisits: Array.isArray(row?.revisits) ? row.revisits : undefined,
          scrapbook: Array.isArray(row?.scrapbook) ? row.scrapbook : undefined,
          trackingSource: String(row?.trackingSource || ''),
          playbackState: row?.playbackState,
          currentSeason:
            row?.currentSeason !== null && row?.currentSeason !== undefined && Number.isFinite(Number(row.currentSeason))
              ? Number(row.currentSeason)
              : null,
          currentEpisode:
            row?.currentEpisode !== null &&
            row?.currentEpisode !== undefined &&
            Number.isFinite(Number(row.currentEpisode))
              ? Number(row.currentEpisode)
              : null,
          episodeProgressPct:
            row?.episodeProgressPct !== null &&
            row?.episodeProgressPct !== undefined &&
            Number.isFinite(Number(row.episodeProgressPct))
              ? Number(row.episodeProgressPct)
              : null,
          seasonsWatched: Array.isArray(row?.seasonsWatched) ? row.seasonsWatched.map(Number) : undefined,
          hoursPlayed:
            row?.hoursPlayed !== null && row?.hoursPlayed !== undefined && Number.isFinite(Number(row.hoursPlayed))
              ? Number(row.hoursPlayed)
              : null,
          lastSyncedAt: String(row?.lastSyncedAt || ''),
        },
      });
    }
    return { sourceLabel: 'Vastbound JSON Library Export', candidates };
  }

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
        const mediaId = media?.id ? String(media.id) : '';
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
          provider: mediaId ? 'anilist' : 'anilist-import',
          providerId: mediaId || undefined,
          poster: media?.coverImage?.extraLarge || media?.coverImage?.large || '',
          banner: media?.bannerImage || '',
          externalIds: mediaId ? { anilist: mediaId } : undefined,
          externalUrl: String(media?.siteUrl || ''),
        });
      }
    }
    return { sourceLabel: 'AniList JSON Export', candidates };
  }

  // Trakt JSON export (watched/watchlist/history array or object)
  const traktCandidate = Array.isArray(parsed)
    ? parsed.some((r: any) => r?.movie?.title || r?.show?.title || r?.episode?.title)
    : Array.isArray(parsed?.movies) || Array.isArray(parsed?.shows);
  if (traktCandidate) {
    const pushTraktItem = (row: any, fallbackType: MediaType, defaultStatus: MediaStatus) => {
      const media = row?.movie || row?.show || row;
      const title = String(media?.title || media?.name || '').trim();
      if (!title) return;
      const type: MediaType = row?.show || fallbackType === 'TV' ? 'TV' : 'Movie';
      const rawScore = Number(row?.rating ?? media?.rating);
      const rating = !Number.isNaN(rawScore) && rawScore > 0 ? scaleRatingToTen(String(rawScore), 10) : null;
      const status = row?.watched_at || row?.last_watched_at || row?.plays > 0 ? 'Completed' : defaultStatus;
      candidates.push({
        title,
        type,
        status,
        creator: '',
        year: Number(media?.year) || null,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: null,
        progressTotal: null,
        genre: Array.isArray(media?.genres) ? media.genres.slice(0, 3).join(', ') : '',
        shelves: 'Trakt Import',
        note: '',
        releaseDate: media?.year ? `${media.year}-01-01` : '',
        provider: 'trakt-import',
        externalIds:
          media?.ids?.imdb || media?.ids?.tmdb
            ? {
                ...(media.ids.imdb ? { imdb: String(media.ids.imdb) } : {}),
                ...(media.ids.tmdb ? { tmdb: String(media.ids.tmdb) } : {}),
              }
            : undefined,
        externalUrl: media?.ids?.slug
          ? `https://trakt.tv/${type === 'TV' ? 'shows' : 'movies'}/${media.ids.slug}`
          : '',
      });
    };
    if (Array.isArray(parsed)) {
      for (const row of parsed) pushTraktItem(row, row?.show ? 'TV' : 'Movie', 'Completed');
    } else {
      for (const row of parsed?.movies || []) pushTraktItem(row, 'Movie', 'Completed');
      for (const row of parsed?.shows || []) pushTraktItem(row, 'TV', 'Completed');
      for (const row of parsed?.watchlist || []) pushTraktItem(row, row?.show ? 'TV' : 'Movie', 'Planning');
    }
    if (candidates.length > 0) return { sourceLabel: 'Trakt JSON Export', candidates };
  }

  // Steam Owned Games JSON export (response.games or games array with appid)
  const steamGames = Array.isArray(parsed?.response?.games)
    ? parsed.response.games
    : Array.isArray(parsed?.games) && parsed.games.some((g: any) => g?.appid || g?.playtime_forever !== undefined)
      ? parsed.games
      : Array.isArray(parsed) && parsed.some((g: any) => g?.appid && (g?.name || g?.playtime_forever !== undefined))
        ? parsed
        : null;
  if (steamGames) {
    for (const g of steamGames) {
      const title = String(g?.name || '').trim();
      if (!title) continue;
      const mins = Number(g?.playtime_forever) || 0;
      const status: MediaStatus = mins > 0 ? 'In progress' : 'Backlog';
      candidates.push({
        title,
        type: 'Game',
        status,
        creator: 'Steam / PC',
        year: null,
        rating: null,
        progress: 0,
        progressCurrent: mins > 0 ? Math.max(1, Math.round(mins / 60)) : 0,
        progressTotal: null,
        genre: 'PC Game',
        shelves: 'Steam Library',
        note: mins > 0 ? `Imported from Steam (${Math.round(mins / 60)}h played)` : 'Imported from Steam',
        releaseDate: '',
        provider: 'steam',
        providerId: g?.appid ? String(g.appid) : undefined,
        externalIds: g?.appid ? { steam: String(g.appid) } : undefined,
        externalUrl: g?.appid ? `https://store.steampowered.com/app/${g.appid}/` : '',
      });
    }
    if (candidates.length > 0) return { sourceLabel: 'Steam Owned Games JSON', candidates };
  }

  // Tachiyomi / Mihon Backup JSON (backupManga array)
  if (Array.isArray(parsed?.backupManga)) {
    for (const m of parsed.backupManga) {
      const title = String(m?.title || '').trim();
      if (!title) continue;
      const chapters = Array.isArray(m?.chapters) ? m.chapters : [];
      const readCount = chapters.filter((c: any) => c?.read).length;
      const total = chapters.length > 0 ? chapters.length : null;
      const status: MediaStatus =
        total && readCount >= total ? 'Completed' : readCount > 0 ? 'In progress' : 'Planning';
      candidates.push({
        title,
        type: 'Manga',
        status,
        creator: String(m?.author || m?.artist || ''),
        year: null,
        rating: null,
        progress: total ? Math.min(100, Math.round((readCount / total) * 100)) : 0,
        progressCurrent: readCount,
        progressTotal: total,
        genre: Array.isArray(m?.genre) ? m.genre.slice(0, 3).join(', ') : '',
        shelves: 'Tachiyomi / Mihon Import',
        note: String(m?.description || '').slice(0, 260),
        releaseDate: '',
        provider: 'tachiyomi-import',
        externalUrl: '',
      });
    }
    if (candidates.length > 0) return { sourceLabel: 'Tachiyomi / Mihon Backup JSON', candidates };
  }

  // Simkl JSON export (anime/tv/movies keys)
  if (parsed?.anime || parsed?.tv || (parsed?.movies && !parsed?.backupManga)) {
    const simklBuckets: Array<[any[], MediaType]> = [
      [Array.isArray(parsed.anime) ? parsed.anime : [], 'Anime'],
      [Array.isArray(parsed.tv) ? parsed.tv : [], 'TV'],
      [Array.isArray(parsed.movies) ? parsed.movies : [], 'Movie'],
    ];
    let matchedSimkl = false;
    for (const [bucket, mType] of simklBuckets) {
      for (const row of bucket) {
        const media = row?.show || row?.movie || row?.anime || row;
        const title = String(media?.title || media?.name || '').trim();
        if (!title) continue;
        matchedSimkl = true;
        const status = normalizeStatus(String(row?.status || 'Completed'));
        candidates.push({
          title,
          type: mType,
          status,
          creator: '',
          year: Number(media?.year) || null,
          rating: scaleRatingToTen(String(row?.user_rating ?? row?.rating ?? ''), 10),
          progress: status === 'Completed' ? 100 : 0,
          progressCurrent: Number(row?.watched_episodes_count) || null,
          progressTotal: Number(row?.total_episodes_count) || null,
          genre: '',
          shelves: 'Simkl Import',
          note: '',
          releaseDate: media?.year ? `${media.year}-01-01` : '',
          provider: 'simkl-import',
          externalIds:
            media?.ids?.imdb || media?.ids?.tmdb
              ? {
                  ...(media.ids.imdb ? { imdb: String(media.ids.imdb) } : {}),
                  ...(media.ids.tmdb ? { tmdb: String(media.ids.tmdb) } : {}),
                }
              : undefined,
          externalUrl: '',
        });
      }
    }
    if (matchedSimkl && candidates.length > 0) return { sourceLabel: 'Simkl JSON Export', candidates };
  }

  // Anime-Planet JSON export (supports anime_list, manga_list, entries array, status-keyed maps, relative /anime/ or /manga/ URLs, and nested user/entries exports)
  const apBuckets: Array<{ rows: any[]; defaultType: MediaType; fallbackStatus?: MediaStatus }> = [];
  const pushIfArray = (val: any, defaultType: MediaType, fallbackStatus?: MediaStatus) => {
    if (Array.isArray(val) && val.length > 0) apBuckets.push({ rows: val, defaultType, fallbackStatus });
  };
  const apStatusMap = (k: string): MediaStatus | undefined => {
    const l = k.toLowerCase();
    if (l.includes('watched') || l.includes('completed') || l === 'read') return 'Completed';
    if (l.includes('watching') || l.includes('reading') || l.includes('current')) return 'In progress';
    if (l.includes('stalled') || l.includes('hold') || l.includes('pause')) return 'Paused';
    if (l.includes('dropped') || l.includes("won't") || l.includes('wont')) return 'Dropped';
    if (l.includes('want') || l.includes('plan')) return 'Planning';
    return undefined;
  };
  pushIfArray(parsed?.anime_list, 'Anime');
  pushIfArray(parsed?.manga_list, 'Manga');
  pushIfArray(parsed?.entries, parsed?.type === 'manga' || parsed?.kind === 'manga' ? 'Manga' : 'Anime');
  if (parsed?.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries)) {
    for (const [k, v] of Object.entries(parsed.entries)) {
      pushIfArray(v, k.toLowerCase().includes('manga') ? 'Manga' : 'Anime', apStatusMap(k));
    }
  }
  if (Array.isArray(parsed?.anime) || Array.isArray(parsed?.manga)) {
    pushIfArray(parsed?.anime, 'Anime');
    pushIfArray(parsed?.manga, 'Manga');
  }
  if (Array.isArray(parsed?.data?.entries)) {
    pushIfArray(parsed.data.entries, 'Anime');
  }
  if (Array.isArray(parsed?.data?.anime_list)) pushIfArray(parsed.data.anime_list, 'Anime');
  if (Array.isArray(parsed?.data?.manga_list)) pushIfArray(parsed.data.manga_list, 'Manga');
  if (Array.isArray(parsed?.list)) pushIfArray(parsed.list, 'Anime');
  if (Array.isArray(parsed)) pushIfArray(parsed, 'Anime');

  const apAllRows = apBuckets.flatMap((b) => b.rows);
  const looksAnimePlanet =
    Boolean(parsed?.anime_list || parsed?.manga_list) ||
    (parsed?.user && parsed?.entries) ||
    (apAllRows.length > 0 &&
      apAllRows.some((r: any) => {
        if (!r || typeof r !== 'object') return false;
        const u = String(r.url || r.link || r.href || '');
        const st = String(r.status || r.watch_status || r.list_status || '').trim();
        return (
          u.includes('anime-planet.com') ||
          /^\/(?:anime|manga)\//i.test(u) ||
          (/^(watched|watching|want to watch|won't watch|wont watch|stalled|dropped|reading|want to read|won't read|read)$/i.test(st) &&
            (r.name !== undefined || r.title !== undefined || r.eps !== undefined || r.chapters !== undefined || r.watched !== undefined || r.total_episodes !== undefined || r.score !== undefined || r.rating !== undefined))
        );
      }));
  if (looksAnimePlanet) {
    for (const bucket of apBuckets) {
      for (const row of bucket.rows) {
        if (!row || typeof row !== 'object') continue;
        const title = extractEntryTitle(row);
        if (!title) continue;
        const urlStr = String(row.url || row.link || row.href || '');
        const inferredType: MediaType =
          urlStr.includes('/manga/') ||
          row.chapters !== undefined ||
          row.chaps_read !== undefined ||
          row.total_chapters !== undefined
            ? 'Manga'
            : urlStr.includes('/anime/') ||
                row.eps !== undefined ||
                row.total_episodes !== undefined ||
                row.eps_watched !== undefined
              ? 'Anime'
              : bucket.defaultType;
        const rawStatus = String(row.status || row.watch_status || row.list_status || '').trim().toLowerCase();
        const status: MediaStatus =
          rawStatus === 'watched' || rawStatus === 'read' || rawStatus === 'completed' || rawStatus === '1'
            ? 'Completed'
            : rawStatus === 'watching' || rawStatus === 'reading' || rawStatus === '2'
              ? 'In progress'
              : rawStatus === 'stalled' || rawStatus === 'on hold' || rawStatus === 'paused' || rawStatus === '5'
                ? 'Paused'
                : rawStatus === 'dropped' || rawStatus === "won't watch" || rawStatus === "wont watch" || rawStatus === "won't read" || rawStatus === '3'
                  ? 'Dropped'
                  : rawStatus === 'want to watch' || rawStatus === 'want to read' || rawStatus === 'plan to watch' || rawStatus === '4'
                    ? 'Planning'
                    : bucket.fallbackStatus || normalizeStatus(rawStatus || 'Planning');
        const rawScore = Number(row.rating ?? row.score ?? row.my_rating ?? row.user_rating);
        const rating =
          Number.isFinite(rawScore) && rawScore > 0
            ? Number((rawScore <= 5 ? rawScore * 2 : rawScore > 10 ? rawScore / 10 : rawScore).toFixed(1))
            : null;
        const current =
          Number(row.eps ?? row.eps_watched ?? row.watched ?? row.progress ?? row.chapters ?? row.chaps_read ?? row.read) || null;
        const total = Number(row.total_episodes ?? row.total_chapters ?? row.episodes ?? row.total) || null;
        const progress =
          status === 'Completed'
            ? 100
            : total && current
              ? Math.min(100, Math.round((current / total) * 100))
              : 0;
        const fullUrl = urlStr.startsWith('http')
          ? urlStr
          : urlStr.startsWith('/')
            ? `https://www.anime-planet.com${urlStr}`
            : '';
        candidates.push({
          title,
          type: inferredType,
          status,
          creator: String(row.studio || row.author || ''),
          year: Number(row.year) || null,
          rating,
          progress,
          progressCurrent: current,
          progressTotal: total,
          genre: Array.isArray(row.tags || row.genres) ? (row.tags || row.genres).slice(0, 3).join(', ') : '',
          shelves: 'Anime-Planet Import',
          note: String(row.notes || row.note || row.comments || ''),
          releaseDate: '',
          provider: 'anime-planet-import',
          externalUrl: fullUrl,
        });
      }
    }
    if (candidates.length > 0) return { sourceLabel: 'Anime-Planet JSON Export', candidates };
  }

  // Playnite / Yamtrack / Generic resilient JSON export (handles nested arrays under any common key)
  const knownArrays = [
    { key: 'root', rows: Array.isArray(parsed) ? parsed : [] },
    { key: 'media', rows: Array.isArray(parsed?.media) ? parsed.media : [] },
    { key: 'items', rows: Array.isArray(parsed?.items) ? parsed.items : [] },
    { key: 'entries', rows: Array.isArray(parsed?.entries) ? parsed.entries : [] },
    { key: 'games', rows: Array.isArray(parsed?.games) ? parsed.games : [] },
    { key: 'library', rows: Array.isArray(parsed?.library) ? parsed.library : [] },
    { key: 'data', rows: Array.isArray(parsed?.data) ? parsed.data : [] },
    { key: 'list', rows: Array.isArray(parsed?.list) ? parsed.list : [] },
    { key: 'results', rows: Array.isArray(parsed?.results) ? parsed.results : [] },
    { key: 'records', rows: Array.isArray(parsed?.records) ? parsed.records : [] },
    { key: 'movies', rows: Array.isArray(parsed?.movies) ? parsed.movies : [] },
    { key: 'shows', rows: Array.isArray(parsed?.shows) ? parsed.shows : [] },
    { key: 'books', rows: Array.isArray(parsed?.books) ? parsed.books : [] },
    { key: 'anime', rows: Array.isArray(parsed?.anime) ? parsed.anime : [] },
    { key: 'manga', rows: Array.isArray(parsed?.manga) ? parsed.manga : [] },
    { key: 'anime_list', rows: Array.isArray(parsed?.anime_list) ? parsed.anime_list : [] },
    { key: 'manga_list', rows: Array.isArray(parsed?.manga_list) ? parsed.manga_list : [] },
  ].filter((b) => b.rows.length > 0);

  const bucketsToParse = knownArrays.length > 0 ? knownArrays : collectObjectArrays(parsed, 3);
  const allRows = bucketsToParse.flatMap((b) => b.rows);
  const looksPlaynite = allRows.some((r: any) => r?.CompletionStatus || r?.Playtime !== undefined || r?.PlatformIds);

  const inferBucketType = (bucketKey: string, row: any): MediaType => {
    const kl = bucketKey.toLowerCase();
    const fallback: MediaType = looksPlaynite
      ? 'Game'
      : kl.includes('manga')
        ? 'Manga'
        : kl.includes('anime')
          ? 'Anime'
          : kl.includes('book')
            ? 'Book'
            : kl.includes('game')
              ? 'Game'
              : kl.includes('show') || kl.includes('tv')
                ? 'TV'
                : kl.includes('comic')
                  ? 'Comic'
                  : kl.includes('music') || kl.includes('album')
                    ? 'Music'
                    : 'Movie';
    return normalizeType(String(row?.media_type || row?.type || row?.category || ''), fallback);
  };

  for (const bucket of bucketsToParse) {
    for (const row of bucket.rows) {
      if (!row || typeof row !== 'object') continue;
      const title = extractEntryTitle(row);
      if (!title) continue;
      const type = inferBucketType(bucket.key, row);
      const status = normalizeStatus(String(row?.status || row?.CompletionStatus || row?.state || 'Planning'));
      const rawScore = Number(row?.score ?? row?.rating ?? row?.UserScore ?? row?.user_rating);
      const rating =
        Number.isFinite(rawScore) && rawScore > 0
          ? Number((rawScore > 10 ? rawScore / 10 : rawScore <= 5 && String(row?.url || '').includes('anime-planet') ? rawScore * 2 : rawScore).toFixed(1))
          : null;
      candidates.push({
        title,
        type,
        status,
        creator: String(row?.creator || row?.author || row?.director || row?.Developers || row?.studio || ''),
        year: Number(row?.year || row?.ReleaseYear) || null,
        rating,
        progress: status === 'Completed' ? 100 : Number(row?.progress) || 0,
        progressCurrent: Number(row?.progressCurrent ?? row?.eps ?? row?.watched ?? row?.chapters) || null,
        progressTotal: Number(row?.progressTotal ?? row?.total_episodes ?? row?.total_chapters) || null,
        genre: Array.isArray(row?.genres || row?.Genres)
          ? (row.genres || row.Genres).slice(0, 3).join(', ')
          : String(row?.genre || ''),
        shelves: String(row?.shelves || (looksPlaynite ? 'Playnite Import' : 'JSON Import')),
        note: String(row?.notes || row?.note || row?.Notes || row?.comments || ''),
        releaseDate: String(row?.release_date || row?.releaseDate || ''),
        provider: String(row?.provider || (looksPlaynite ? 'playnite-import' : 'json-import')),
        providerId: row?.providerId ? String(row.providerId) : undefined,
        poster: typeof row?.poster === 'string' ? row.poster : typeof row?.image === 'string' ? row.image : '',
        banner: typeof row?.banner === 'string' ? row.banner : '',
        externalIds: row?.externalIds && typeof row.externalIds === 'object' ? row.externalIds : undefined,
        externalUrl: String(row?.url || row?.externalUrl || ''),
      });
    }
  }
  const topKeys = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed).slice(0, 8) : [];
  return {
    sourceLabel: looksPlaynite ? 'Playnite Games JSON' : 'JSON Library',
    candidates,
    debugHint: topKeys.length > 0 ? `Top-level keys found: ${topKeys.join(', ')}` : undefined,
  };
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
  const isImdb = has('const') && (has('title type') || has('imdb rating') || has('your rating'));
  const isStoryGraph = has('read status') && (has('authors') || has('star rating'));
  const isGoodreads = !isStoryGraph && (has('exclusive shelf') || has('book id') || (has('author') && has('my rating')));
  const isSteamCsv = has('appid') || (has('game') && (has('playtime') || has('hours played')));
  const isComicCsv = has('series') && (has('issue') || has('publisher'));
  const isMusicCsv = (has('artist') && (has('album') || has('track name') || has('track'))) || has('last.fm');
  const isBackloggd =
    !isSteamCsv && (has('platforms') || has('backloggd') || has('howlongtobeat') || (has('name') && has('release date') && !isLetterboxd));

  const sourceLabel = isLetterboxd
    ? 'Letterboxd CSV'
    : isImdb
      ? 'IMDb Ratings / Watchlist CSV'
      : isStoryGraph
        ? 'The StoryGraph CSV'
        : isGoodreads
          ? 'Goodreads CSV'
          : isSteamCsv
            ? 'Steam Games CSV'
            : isComicCsv
              ? 'Comic Library CSV'
              : isMusicCsv
                ? 'Music / Spotify / Last.fm CSV'
                : isBackloggd
                  ? 'Backloggd / HLTB / Games CSV'
                  : 'Generic Media CSV';

  const candidates: ParsedImportCandidate[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = col(r, ['title', 'name', 'game', 'album', 'track name', 'track', 'series', 'media', 'book title']);
    if (!title) continue;

    if (isLetterboxd) {
      const rating = scaleRatingToTen(col(r, ['rating']), 5);
      const year = Number(col(r, ['year'])) || null;
      const watchedDate = col(r, ['watched date']);
      const hasRatingCol = has('rating');
      const status: MediaStatus = watchedDate || rating !== null || hasRatingCol ? 'Completed' : 'Planning';
      candidates.push({
        title,
        type: 'Movie',
        status,
        creator: '',
        year,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: status === 'Completed' ? 1 : 0,
        progressTotal: 1,
        genre: '',
        shelves: status === 'Completed' ? 'Letterboxd Import' : 'Letterboxd Watchlist',
        note: col(r, ['review', 'tags']),
        releaseDate: year ? `${year}-01-01` : '',
        provider: 'letterboxd',
        externalUrl: col(r, ['letterboxd uri']),
      });
      continue;
    }

    if (isImdb) {
      const imdbId = col(r, ['const']);
      const type = normalizeType(col(r, ['title type']), 'Movie');
      const rawRating = col(r, ['your rating', 'rating']);
      const rating = scaleRatingToTen(rawRating, 10);
      const status: MediaStatus = rating !== null ? 'Completed' : 'Planning';
      const year = Number(col(r, ['year'])) || null;
      candidates.push({
        title,
        type,
        status,
        creator: col(r, ['directors', 'director']),
        year,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: null,
        progressTotal: null,
        genre: col(r, ['genres', 'genre']),
        shelves: 'IMDb Import',
        note: '',
        releaseDate: col(r, ['release date']) || (year ? `${year}-01-01` : ''),
        provider: imdbId ? 'imdb' : 'imdb-import',
        providerId: imdbId || undefined,
        externalIds: imdbId ? { imdb: imdbId } : undefined,
        externalUrl: col(r, ['url']) || (imdbId ? `https://www.imdb.com/title/${imdbId}/` : ''),
      });
      continue;
    }

    if (isStoryGraph) {
      const status = normalizeStatus(col(r, ['read status']));
      const rating = scaleRatingToTen(col(r, ['star rating']), 5);
      candidates.push({
        title,
        type: 'Book',
        status,
        creator: col(r, ['authors', 'author']),
        year: Number(col(r, ['year'])) || null,
        rating,
        progress: status === 'Completed' ? 100 : 0,
        progressCurrent: null,
        progressTotal: null,
        genre: col(r, ['moods', 'genres']),
        shelves: 'StoryGraph Import',
        note: col(r, ['review']),
        releaseDate: '',
        provider: 'storygraph-import',
        externalUrl: '',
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

    if (isSteamCsv) {
      const hours = Number(col(r, ['hours played', 'playtime', 'hours'])) || 0;
      const appId = col(r, ['appid']);
      candidates.push({
        title,
        type: 'Game',
        status: hours > 0 ? 'In progress' : 'Backlog',
        creator: 'Steam / PC',
        year: null,
        rating: null,
        progress: 0,
        progressCurrent: hours > 0 ? Math.round(hours) : 0,
        progressTotal: null,
        genre: 'PC Game',
        shelves: 'Steam CSV Import',
        note: hours > 0 ? `${hours}h played` : '',
        releaseDate: '',
        provider: 'steam',
        providerId: appId || undefined,
        externalIds: appId ? { steam: appId } : undefined,
        externalUrl: appId ? `https://store.steampowered.com/app/${appId}/` : '',
      });
      continue;
    }

    if (isComicCsv) {
      const issue = col(r, ['issue', 'issue number']);
      candidates.push({
        title: issue ? `${title} #${issue}` : title,
        type: 'Comic',
        status: normalizeStatus(col(r, ['status', 'read']) || 'Planning'),
        creator: col(r, ['publisher', 'writer', 'author']),
        year: Number(col(r, ['year'])) || null,
        rating: scaleRatingToTen(col(r, ['rating', 'score']), 10),
        progress: 0,
        progressCurrent: null,
        progressTotal: null,
        genre: 'Comic',
        shelves: 'Comic Import',
        note: col(r, ['notes', 'description']),
        releaseDate: '',
        provider: 'comic-csv',
        externalUrl: '',
      });
      continue;
    }

    if (isMusicCsv) {
      const album = col(r, ['album']);
      const artist = col(r, ['artist', 'artist name(s)', 'artist name']);
      candidates.push({
        title: album || title,
        type: 'Music',
        status: 'Completed',
        creator: artist,
        year: Number(col(r, ['year', 'release date']).slice(0, 4)) || null,
        rating: scaleRatingToTen(col(r, ['rating']), 5),
        progress: 100,
        progressCurrent: null,
        progressTotal: null,
        genre: col(r, ['genres', 'genre']),
        shelves: 'Music Import',
        note: '',
        releaseDate: '',
        provider: 'music-csv',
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
    const curRaw = col(r, ['progress current', 'progress_current']);
    const totRaw = col(r, ['progress total', 'progress_total']);
    const unitRaw = col(r, ['progress unit', 'progress_unit']);
    const unit = PROGRESS_UNITS.find((u) => u.toLowerCase() === unitRaw.toLowerCase()) as ProgressUnit | undefined;
    candidates.push({
      title,
      type,
      status,
      creator: col(r, ['creator', 'author', 'director', 'studio']),
      year: Number(col(r, ['year'])) || null,
      rating,
      progress: status === 'Completed' ? 100 : Number(col(r, ['progress', 'percent'])) || 0,
      progressCurrent: curRaw && !Number.isNaN(Number(curRaw)) ? Number(curRaw) : null,
      progressTotal: totRaw && Number(totRaw) > 0 ? Number(totRaw) : null,
      genre: col(r, ['genre', 'genres']),
      shelves: col(r, ['shelves', 'lists']) || 'CSV Import',
      note: col(r, ['notes', 'note', 'review']),
      releaseDate: col(r, ['release date', 'release_date']),
      provider: 'csv-import',
      poster: col(r, ['poster', 'cover', 'image']),
      banner: col(r, ['banner']),
      externalUrl: '',
      extra: {
        tags: col(r, ['tags']) || undefined,
        favorite: col(r, ['favorite', 'favourite']).toLowerCase() === 'true' ? true : undefined,
        progressUnit: unit,
      },
    });
  }

  return { sourceLabel, candidates };
}

function parsePlainTextList(text: string): { sourceLabel: string; candidates: ParsedImportCandidate[] } {
  const lines = text.split(/\r?\n/);
  const candidates: ParsedImportCandidate[] = [];
  for (const rawLine of lines) {
    const cleaned = rawLine
      .trim()
      .replace(/^[-*•]\s*(\[[ xX]\]\s*)?/, '')
      .replace(/^\d+[.)]\s*/, '')
      .trim();
    if (!cleaned || cleaned.startsWith('#') || cleaned.length > 140) continue;
    const isChecked = /^[-*•]\s*\[[xX]\]/.test(rawLine.trim());
    const yearMatch = cleaned.match(/\((\d{4})\)\s*$/);
    const title = yearMatch ? cleaned.replace(yearMatch[0], '').trim() : cleaned;
    if (!title) continue;
    candidates.push({
      title,
      type: 'Movie',
      status: isChecked ? 'Completed' : 'Planning',
      creator: '',
      year: yearMatch ? Number(yearMatch[1]) : null,
      rating: null,
      progress: isChecked ? 100 : 0,
      progressCurrent: null,
      progressTotal: null,
      genre: '',
      shelves: 'Text List Import',
      note: '',
      releaseDate: yearMatch ? `${yearMatch[1]}-01-01` : '',
      provider: 'text-list',
      externalUrl: '',
    });
  }
  return { sourceLabel: 'Plain Text / Markdown List', candidates };
}

export function previewSmartImport(state: VastboundState, fileName: string, rawText: string): ImportPreviewReport {
  try {
    const trimmed = rawText.replace(/^\uFEFF/, '').trim();
    if (!trimmed) {
      return { sourceLabel: fileName, candidates: [], newCount: 0, mergeCount: 0, error: 'File is empty.' };
    }

    const lowerName = fileName.toLowerCase();
    let parsed: { sourceLabel: string; candidates: ParsedImportCandidate[]; debugHint?: string };
    if (trimmed.startsWith('<')) {
      if (/<(?:rss|feed)\b/i.test(trimmed)) {
        parsed = parseRssXml(trimmed);
      } else {
        parsed = parseMalXml(trimmed);
      }
    } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      parsed = parseJsonExport(trimmed);
    } else if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || !trimmed.split(/\r?\n/)[0].includes(',')) {
      parsed = parsePlainTextList(trimmed);
    } else {
      parsed = parseSmartCsv(trimmed);
    }

    if (parsed.candidates.length === 0) {
      return {
        sourceLabel: parsed.sourceLabel,
        candidates: [],
        newCount: 0,
        mergeCount: 0,
        error: `Recognized ${parsed.sourceLabel}, but found 0 importable titles.${parsed.debugHint ? ` (${parsed.debugHint})` : ''}`,
      };
    }

    let newCount = 0;
    let mergeCount = 0;
    for (const c of parsed.candidates) {
      const existing = findMatchingWorldItem(state.items, {
        title: c.title,
        type: c.type,
        year: c.year,
        provider: c.provider,
        providerId: c.providerId,
        externalIds: c.externalIds,
      });
      if (existing) mergeCount++;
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

  for (const c of candidates) {
    const existing = findMatchingWorldItem(next.items, {
      title: c.title,
      type: c.type,
      year: c.year,
      provider: c.provider,
      providerId: c.providerId,
      externalIds: c.externalIds,
    });
    const mergedExternalIds =
      existing?.externalIds || c.externalIds
        ? { ...(existing?.externalIds || {}), ...(c.externalIds || {}) }
        : undefined;
    const res = upsertWorld(next, {
      ...(c.extra || {}),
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
        ? c.shelves && !existing.shelves.toLowerCase().includes(c.shelves.toLowerCase())
          ? `${existing.shelves}, ${c.shelves}`
          : existing.shelves
        : c.shelves,
      note: c.note || existing?.note,
      releaseDate: c.releaseDate || existing?.releaseDate,
      poster: existing?.poster || c.poster || '',
      banner: existing?.banner || c.banner || '',
      provider: existing?.provider && existing.provider !== 'manual' ? existing.provider : c.provider || 'manual',
      providerId: existing?.providerId || c.providerId || '',
      externalIds: mergedExternalIds,
      externalUrl: c.externalUrl || existing?.externalUrl,
      tags: c.extra?.tags || existing?.tags,
      favorite: c.extra?.favorite ?? existing?.favorite,
      progressUnit: c.extra?.progressUnit || existing?.progressUnit,
    });
    next = res.state;
    if (res.isNew) added++;
    else merged++;
  }

  return { state: next, added, merged };
}
