import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaType } from '../types/vastbound';
import {
  getCachedPosterCandidates,
  resolvePosterCandidatesUniversal,
  subscribePosterCandidates,
} from '../lib/posterResolver';

interface PosterArtProps {
  src?: string;
  fallbackSrc?: string;
  title: string;
  type: MediaType;
  year?: number | null;
  className?: string;
  compact?: boolean;
  fit?: 'cover' | 'contain';
  /** Render the artwork in its true intrinsic shape (landscape, portrait, square) instead of cropping to a fixed box. */
  naturalAspect?: boolean;
  /** Load visible above-the-fold artwork eagerly with high fetch priority. */
  priority?: boolean;
  /** Always invoked once intrinsic image dimensions load so parent Adaptive Bento grids can match the true orientation without cropping. */
  onAspectDetected?: (ratio: number, width: number, height: number) => void;
}

const TYPE_GRADIENTS: Record<MediaType, [string, string]> = {
  Movie: ['#241e2e', '#141722'],
  TV: ['#192533', '#10151f'],
  Anime: ['#2b1e2c', '#151524'],
  Manga: ['#2a231c', '#161414'],
  Game: ['#172926', '#101619'],
  Book: ['#2a241b', '#171512'],
  Comic: ['#2c1c20', '#16131a'],
  Music: ['#1d2434', '#13141f'],
  Podcast: ['#1f2924', '#121617'],
  Audiobook: ['#29231d', '#151412'],
};

const TYPE_MONOS: Record<MediaType, string> = {
  Movie: 'FILM',
  TV: 'SERIES',
  Anime: 'ANIME',
  Manga: 'MANGA',
  Game: 'GAME',
  Book: 'BOOK',
  Comic: 'COMIC',
  Music: 'ALBUM',
  Podcast: 'AUDIO',
  Audiobook: 'SPOKEN',
};

function defaultPlaceholderAspect(type: MediaType): string {
  if (type === 'Game') return 'aspect-[16/9]';
  if (type === 'Music' || type === 'Podcast' || type === 'Audiobook') return 'aspect-square';
  return 'aspect-[2/3]';
}

const PROXYABLE_HOST_SUFFIXES = [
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

function toProxyUrlIfEligible(url: string): string | null {
  if (!url.startsWith('https://')) return null;
  try {
    const host = new URL(url).hostname.toLowerCase();
    const ok = PROXYABLE_HOST_SUFFIXES.some((s) => (s.startsWith('.') ? host.endsWith(s) : host === s));
    return ok ? `/api/image-proxy?url=${encodeURIComponent(url)}` : null;
  } catch {
    return null;
  }
}

function isUsableImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/api/image-proxy?')
  );
}

export const PosterArt: React.FC<PosterArtProps> = ({
  src,
  fallbackSrc,
  title,
  type,
  year,
  className = '',
  compact = false,
  fit = 'cover',
  naturalAspect = false,
  priority = false,
  onAspectDetected,
}) => {
  const [autoList, setAutoList] = useState<string[]>(() => {
    if (isUsableImageUrl(src) || isUsableImageUrl(fallbackSrc)) return [];
    return getCachedPosterCandidates(type, title, year);
  });

  const candidates = useMemo(() => {
    const out: string[] = [];
    const pushUnique = (url?: string) => {
      if (!isUsableImageUrl(url)) return;
      const clean = url!.trim();
      if (!out.includes(clean)) out.push(clean);
    };
    pushUnique(src);
    pushUnique(fallbackSrc);
    for (const u of autoList) pushUnique(u);
    // Append allowlisted server-proxy fallbacks for direct HTTPS URLs that might fail browser CORS/403/hotlink checks
    const directSnapshot = [...out];
    for (const u of directSnapshot) {
      const proxied = toProxyUrlIfEligible(u);
      if (proxied && !out.includes(proxied)) out.push(proxied);
    }
    return out;
  }, [src, fallbackSrc, autoList]);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [attemptIdx, setAttemptIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null);
  const [g1, g2] = TYPE_GRADIENTS[type] || ['#1c212c', '#11141c'];

  useEffect(() => {
    setAttemptIdx(0);
    setLoaded(false);
    setRatio(null);
    if (!isUsableImageUrl(src) && !isUsableImageUrl(fallbackSrc)) {
      setAutoList(getCachedPosterCandidates(type, title, year));
    } else {
      setAutoList([]);
    }
  }, [src, fallbackSrc, title, type, year]);

  // Persistent exact-poster resolver: whenever no image exists OR all current candidates failed to load,
  // subscribe and keep retrying with progressive backoff until the exact media poster arrives.
  useEffect(() => {
    if (attemptIdx < candidates.length || !title.trim()) return;
    let cancelled = false;
    const mergeResolved = (resolved: string[]) => {
      if (cancelled || resolved.length === 0) return;
      setAutoList((prev) => {
        const merged = [...prev];
        let added = false;
        for (const u of resolved) {
          if (!merged.includes(u)) {
            merged.push(u);
            added = true;
          }
        }
        return added ? merged : prev;
      });
    };
    const unsubscribe = subscribePosterCandidates(type, title, year, mergeResolved);
    resolvePosterCandidatesUniversal(type, title, year).then(mergeResolved);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [attemptIdx, candidates.length, title, type, year]);

  const activeUrl = attemptIdx < candidates.length ? candidates[attemptIdx] : null;

  const advanceFallback = () => {
    setLoaded(false);
    setRatio(null);
    setAttemptIdx((prev) => prev + 1);
  };

  // Bail out if an external host stalls (>9s) and move straight to the next candidate / proxy URL
  useEffect(() => {
    if (!activeUrl || loaded) return;
    // Immediately promote already-cached browser images if onLoad fired before React attached handler
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth >= 20 && el.naturalHeight >= 20) {
        const detected = el.naturalWidth / el.naturalHeight;
        if (naturalAspect) setRatio(detected);
        onAspectDetected?.(detected, el.naturalWidth, el.naturalHeight);
        setLoaded(true);
        return;
      }
      if (el.naturalWidth > 0 && el.naturalWidth < 20) {
        advanceFallback();
        return;
      }
    }
    const timer = window.setTimeout(() => {
      advanceFallback();
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [activeUrl, loaded, attemptIdx, naturalAspect, onAspectDetected]);

  const placeholderAspect = naturalAspect ? defaultPlaceholderAspect(type) : '';
  const instantUnderlay =
    !loaded && isUsableImageUrl(fallbackSrc) && fallbackSrc!.trim() !== activeUrl ? fallbackSrc!.trim() : '';

  if (activeUrl) {
    // Clamp extreme outlier aspect ratios so no single strip/banner breaks column flow
    const clampedRatio =
      naturalAspect && ratio ? Math.max(0.58, Math.min(2.3, ratio)) : null;

    return (
      <div
        className={`relative overflow-hidden ${
          naturalAspect && !clampedRatio ? placeholderAspect : ''
        } ${className}`}
        style={{
          background: `linear-gradient(155deg, ${g1}, ${g2})`,
          ...(clampedRatio ? { aspectRatio: `${clampedRatio}` } : {}),
        }}
      >
        {instantUnderlay ? (
          <img
            src={instantUnderlay}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            decoding="async"
            className="absolute inset-0 h-full w-full scale-105 object-cover opacity-75 blur-[3px]"
          />
        ) : !loaded ? (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: `linear-gradient(135deg, ${g1}, ${g2})` }}
          />
        ) : null}
        <img
          ref={imgRef}
          src={activeUrl}
          alt={`${title} cover art`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={(e) => {
            const img = e.currentTarget;
            // Reject 1x1 blank tracking/placeholder pixels (e.g., Open Library missing covers)
            if (img.naturalWidth < 20 || img.naturalHeight < 20) {
              advanceFallback();
              return;
            }
            const w = img.naturalWidth;
            const h = img.naturalHeight;
            if (w > 0 && h > 0) {
              const detected = w / h;
              if (naturalAspect) {
                setRatio(detected);
              }
              onAspectDetected?.(detected, w, h);
            }
            setLoaded(true);
          }}
          onError={advanceFallback}
          className={`${
            naturalAspect && !clampedRatio ? 'w-full h-auto block' : 'h-full w-full'
          } ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-opacity duration-200 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(8,10,14,0.58) 0%, rgba(8,10,14,0.06) 42%, transparent 100%)',
          }}
        />
      </div>
    );
  }

  // Intentional typographic architectural cover fallback (Zero-Broken-Image policy)
  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden select-none ${
        naturalAspect ? placeholderAspect : ''
      } ${compact ? 'p-2.5' : 'p-4'} ${className}`}
      style={{
        background: `radial-gradient(circle at 82% 18%, rgba(255,255,255,0.08), transparent 55%), linear-gradient(155deg, ${g1}, ${g2})`,
      }}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        viewBox="0 0 200 280"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle cx="170" cy="40" r="85" fill="none" stroke="white" strokeWidth="0.6" />
        <line x1="0" y1="220" x2="200" y2="165" stroke="white" strokeWidth="0.5" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] tracking-[0.12em] text-white/75 font-mono-num">
        <span>{TYPE_MONOS[type]}</span>
        {year ? <span>{year}</span> : null}
      </div>

      <div className="relative z-10 my-auto py-1">
        <span
          className="font-display block leading-none text-white/20"
          style={{ fontSize: compact ? '1.85rem' : '3.25rem' }}
        >
          {initials || 'V'}
        </span>
      </div>

      {!compact && (
        <div className="relative z-10">
          <p className="font-display leading-snug text-white/90 line-clamp-2 text-sm">{title}</p>
        </div>
      )}
    </div>
  );
};
