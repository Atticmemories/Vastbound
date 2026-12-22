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
          externalUrl: '',
        });
      }
    }
    if (matchedSimkl && candidates.length > 0) return { sourceLabel: 'Simkl JSON Export', candidates };
  }

  // Playnite / Yamtrack / Generic array JSON export
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.media)
      ? parsed.media
      : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.games)
          ? parsed.games
          : Array.isArray(parsed?.library)
            ? parsed.library
            : [];
  const looksPlaynite = arr.some((r: any) => r?.CompletionStatus || r?.Playtime !== undefined || r?.PlatformIds);
  for (const row of arr) {
    const title = String(row?.title || row?.name || row?.Name || row?.Title || '').trim();
    if (!title) continue;
    const type = normalizeType(
      String(row?.media_type || row?.type || row?.category || (looksPlaynite ? 'Game' : '')),
      looksPlaynite ? 'Game' : 'Movie'
    );
    const status = normalizeStatus(String(row?.status || row?.CompletionStatus || row?.state || 'Planning'));
    const rawScore = Number(row?.score ?? row?.rating ?? row?.UserScore);
    const rating =
      !Number.isNaN(rawScore) && rawScore > 0
        ? rawScore > 10
          ? Number((rawScore / 10).toFixed(1))
          : Number(rawScore.toFixed(1))
        : null;
    candidates.push({
      title,
      type,
      status,
      creator: String(row?.creator || row?.author || row?.director || row?.Developers || ''),
      year: Number(row?.year || row?.ReleaseYear) || null,
      rating,
      progress: status === 'Completed' ? 100 : Number(row?.progress) || 0,
      progressCurrent: null,
      progressTotal: null,
      genre: Array.isArray(row?.genres || row?.Genres)
        ? (row.genres || row.Genres).slice(0, 3).join(', ')
        : String(row?.genre || ''),
      shelves: looksPlaynite ? 'Playnite Import' : 'JSON Import',
      note: String(row?.notes || row?.note || row?.Notes || ''),
      releaseDate: String(row?.release_date || row?.releaseDate || ''),
      provider: looksPlaynite ? 'playnite-import' : 'json-import',
      externalUrl: String(row?.url || row?.externalUrl || ''),
    });
  }
  return { sourceLabel: looksPlaynite ? 'Playnite Games JSON' : 'Yamtrack / JSON Library', candidates };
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

    if (isImdb) {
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
        provider: 'imdb-import',
        externalUrl: col(r, ['url']),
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
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { sourceLabel: fileName, candidates: [], newCount: 0, mergeCount: 0, error: 'File is empty.' };
    }

    const lowerName = fileName.toLowerCase();
    let parsed: { sourceLabel: string; candidates: ParsedImportCandidate[] };
    if (trimmed.startsWith('<')) {
      parsed = parseMalXml(trimmed);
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
