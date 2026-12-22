import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Play, Star, Volume2, VolumeX, X } from 'lucide-react';
import type { CardHoverStyle, MediaType } from '../types/vastbound';

export interface HoverPreviewData {
  id: string;
  provider?: string;
  title: string;
  type: MediaType;
  year?: number | null;
  score?: number | null;
  genre?: string;
  creator?: string;
  studio?: string;
  language?: string;
  description?: string;
  poster?: string;
  banner?: string;
  badgeText?: string;
}

interface HoverPreviewCardProps {
  data: HoverPreviewData;
  hoverStyle: CardHoverStyle;
  reducedMotion?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onInspect: () => void;
  actionSlot?: React.ReactNode;
  children: React.ReactNode;
}

interface TrailerPayload {
  videoUrl?: string;
  streamType?: 'hls' | 'mp4';
  posterUrl?: string;
  youtubeId?: string;
  searchUrl?: string;
}

// Only screen/video media have real launch/official trailers.
// Books, Manga, Comics, Music, Podcasts, and Audiobooks show a clean artwork spotlight instead.
const TRAILER_MEDIA_TYPES = new Set<MediaType>(['Movie', 'TV', 'Anime', 'Game']);

const trailerClientCache = new Map<string, TrailerPayload>();

// Lightweight global coordinator so only ONE preview pane is ever visible at a time
// and moving from one poster to the next cleanly swaps instead of overlapping or sticking.
let activeCardKey: string | null = null;
const previewListeners = new Set<(key: string | null) => void>();

function setGlobalActivePreview(key: string | null) {
  if (activeCardKey === key) return;
  activeCardKey = key;
  previewListeners.forEach((fn) => fn(key));
}

function formatScoreText(score?: number | null): string | null {
  if (score === null || score === undefined || !Number.isFinite(score) || score <= 0) return null;
  if (score > 10) return `${Math.round(score)}%`;
  return score.toFixed(1);
}

const HlsTrailerPlayer: React.FC<{
  url: string;
  streamType?: 'hls' | 'mp4';
  poster?: string;
  muted: boolean;
  onError?: () => void;
}> = ({ url, streamType, poster, muted, onError }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;

    const isHls = streamType === 'hls' || url.includes('.m3u8');
    let cancelled = false;
    let hlsInstance: { destroy: () => void } | null = null;

    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js')
        .then(({ default: Hls }) => {
          if (cancelled || !videoRef.current) return;
          if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: false,
              maxBufferLength: 10,
              startLevel: 0,
            });
            hlsInstance = hls;
            hls.loadSource(url);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              video.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_evt, data) => {
              if (data?.fatal && !cancelled) {
                hls.destroy();
                hlsInstance = null;
                onErrorRef.current?.();
              }
            });
          } else {
            video.src = url;
            video.play().catch(() => onErrorRef.current?.());
          }
        })
        .catch(() => {
          if (!cancelled) onErrorRef.current?.();
        });
    } else {
      video.src = url;
      video.play().catch(() => {});
    }

    return () => {
      cancelled = true;
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, streamType]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  return (
    <video
      ref={videoRef}
      poster={poster || undefined}
      autoPlay
      loop
      muted={muted}
      playsInline
      onError={() => onError?.()}
      className="h-full w-full object-cover"
    />
  );
};

export const HoverPreviewCard: React.FC<HoverPreviewCardProps> = ({
  data,
  hoverStyle,
  reducedMotion = false,
  className = '',
  style,
  onInspect,
  actionSlot,
  children,
}) => {
  const cardKey = `${data.provider || 'local'}:${data.id}:${data.title}`;
  const anchorRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');
  const [trailer, setTrailer] = useState<TrailerPayload | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [hlsFailed, setHlsFailed] = useState(false);
  const [muted, setMuted] = useState(true);

  const supportsTrailer = TRAILER_MEDIA_TYPES.has(data.type);
  const trailerModeActive = hoverStyle === 'trailer' && supportsTrailer;
  const floatingEnabled = !reducedMotion && (hoverStyle === 'spotlight' || hoverStyle === 'trailer');

  const clearTimers = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const dismissImmediately = () => {
    clearTimers();
    setPaneOpen(false);
    if (activeCardKey === cardKey) setGlobalActivePreview(null);
  };

  useEffect(() => {
    const onGlobalChange = (nextKey: string | null) => {
      if (nextKey !== cardKey) {
        if (openTimerRef.current) {
          window.clearTimeout(openTimerRef.current);
          openTimerRef.current = null;
        }
        setPaneOpen(false);
      }
    };
    previewListeners.add(onGlobalChange);
    return () => {
      previewListeners.delete(onGlobalChange);
      clearTimers();
      if (activeCardKey === cardKey) setGlobalActivePreview(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardKey]);

  // Dismiss cleanly when user scrolls, presses Escape, or blurs window so pane never stays stuck
  useEffect(() => {
    if (!paneOpen) return;
    const onDismiss = () => dismissImmediately();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissImmediately();
    };
    window.addEventListener('scroll', onDismiss, { capture: true, passive: true });
    window.addEventListener('wheel', onDismiss, { passive: true });
    window.addEventListener('blur', onDismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onDismiss, { capture: true });
      window.removeEventListener('wheel', onDismiss);
      window.removeEventListener('blur', onDismiss);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneOpen, cardKey]);

  // Load trailer metadata lazily only for video media types when trailer preview dock actually opens
  useEffect(() => {
    if (!paneOpen || !trailerModeActive) return;
    setHlsFailed(false);
    const key = `${data.provider || ''}|${data.id}|${data.type}|${data.title.toLowerCase()}`;
    const hit = trailerClientCache.get(key);
    if (hit) {
      setTrailer(hit);
      return;
    }
    let cancelled = false;
    setTrailerLoading(true);
    const params = new URLSearchParams({
      provider: data.provider || '',
      id: data.id || '',
      title: data.title,
      type: data.type,
      year: data.year ? String(data.year) : '',
    });
    fetch(`/api/catalog/trailer?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        const payload: TrailerPayload = json || {
          searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${data.title} trailer`)}`,
        };
        trailerClientCache.set(key, payload);
        setTrailer(payload);
      })
      .catch(() => {
        if (cancelled) return;
        setTrailer({
          searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${data.title} trailer`)}`,
        });
      })
      .finally(() => {
        if (!cancelled) setTrailerLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [paneOpen, trailerModeActive, data.provider, data.id, data.title, data.type, data.year]);

  const chooseDockSide = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Flip preview dock to bottom-left ONLY when the hovered card sits in the bottom-right corner
    // so the dock never covers either the hovered poster or the posters directly next to/below it.
    const inBottomRight = rect.right > vw - 420 && rect.bottom > vh - 390;
    setDockSide(inBottomRight ? 'left' : 'right');
  };

  const handleEnter = () => {
    if (!floatingEnabled) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (paneOpen && activeCardKey === cardKey) return;
    openTimerRef.current = window.setTimeout(() => {
      chooseDockSide();
      setGlobalActivePreview(cardKey);
      setPaneOpen(true);
    }, trailerModeActive ? 280 : 220);
  };

  const handleLeave = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!paneOpen) return;
    closeTimerRef.current = window.setTimeout(() => {
      setPaneOpen(false);
      if (activeCardKey === cardKey) setGlobalActivePreview(null);
    }, 90);
  };

  const hoverCls =
    reducedMotion || hoverStyle === 'quiet'
      ? 'vb-hover-quiet'
      : hoverStyle === 'sheen'
        ? 'vb-hover-sheen'
        : 'vb-card-hover';

  const artUrl = data.banner || data.poster || trailer?.posterUrl || '';
  const scoreText = formatScoreText(data.score);
  const validYoutubeId = trailer?.youtubeId && /^[A-Za-z0-9_-]{6,16}$/.test(trailer.youtubeId) ? trailer.youtubeId : '';

  return (
    <>
      <article
        ref={anchorRef}
        className={`${hoverCls} group ${className}`}
        style={style}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
      >
        {children}
      </article>

      {paneOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="vb-preview-pane fixed bottom-4 z-50 w-[min(368px,calc(100vw-32px))] overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]"
            style={{
              [dockSide]: '16px',
              borderRadius: 'calc(var(--vb-radius) + 2px)',
              boxShadow: '0 22px 48px -12px rgba(0, 0, 0, 0.78)',
            }}
            onMouseEnter={() => {
              if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onMouseLeave={handleLeave}
          >
            {/* Non-blocking corner cinema header: real Steam HLS/MP4 video, YouTube embed, or crisp artwork */}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
              {trailerModeActive && trailer?.videoUrl && !hlsFailed ? (
                <>
                  <HlsTrailerPlayer
                    url={trailer.videoUrl}
                    streamType={trailer.streamType}
                    poster={artUrl || undefined}
                    muted={muted}
                    onError={() => setHlsFailed(true)}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMuted((m) => !m);
                    }}
                    aria-label={muted ? 'Unmute trailer preview' : 'Mute trailer preview'}
                    className="absolute right-2.5 bottom-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </>
              ) : trailerModeActive && validYoutubeId ? (
                <iframe
                  title={`${data.title} trailer`}
                  src={`https://www.youtube-nocookie.com/embed/${validYoutubeId}?autoplay=1&mute=1&controls=1&loop=1&playlist=${validYoutubeId}&rel=0&playsinline=1`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  className="h-full w-full border-0"
                />
              ) : artUrl ? (
                <>
                  <img
                    src={artUrl}
                    alt={`${data.title} preview`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {trailerModeActive && trailerLoading && (
                    <span className="absolute right-2.5 bottom-2.5 rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] text-white/90">
                      Loading trailer…
                    </span>
                  )}
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[var(--vb-surface-2)] font-display text-lg text-[var(--vb-muted)]">
                  {data.title}
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, var(--vb-surface) 0%, rgba(12,15,21,0.12) 40%, transparent 100%)',
                }}
              />

              <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                <span className="rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.06em] text-white/90">
                  {data.type}
                </span>
                {data.badgeText && (
                  <span className="rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] font-medium text-white/80">
                    {data.badgeText}
                  </span>
                )}
              </div>

              <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                {scoreText && (
                  <span className="inline-flex items-center gap-1 rounded bg-black/80 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-white">
                    <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                    {scoreText}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissImmediately();
                  }}
                  aria-label="Dismiss preview"
                  className="flex h-6 w-6 items-center justify-center rounded bg-black/80 text-white/80 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Compact metadata & quick actions */}
            <div className="space-y-2 p-3.5 pt-1.5">
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    dismissImmediately();
                    onInspect();
                  }}
                  className="line-clamp-1 text-left font-display text-base font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                >
                  {data.title}
                </button>
                <p className="truncate text-[11px] text-[var(--vb-muted)]">
                  {[data.year, data.studio || data.creator, data.language].filter(Boolean).join(' · ') ||
                    data.genre ||
                    data.type}
                </p>
              </div>

              {data.description ? (
                <p className="line-clamp-2 text-[11.5px] leading-relaxed text-[var(--vb-text)]/80">
                  {data.description}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-2 border-t border-[var(--vb-border)] pt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      dismissImmediately();
                      onInspect();
                    }}
                    className="bg-[var(--vb-accent)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Open details
                  </button>
                  {trailerModeActive && !trailer?.videoUrl && !validYoutubeId && trailer?.searchUrl && (
                    <a
                      href={trailer.searchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                      style={{ borderRadius: '6px' }}
                    >
                      <Play className="h-3 w-3" />
                      {trailerLoading ? 'Finding…' : 'Trailer'}
                      <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                    </a>
                  )}
                </div>
                {actionSlot}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
