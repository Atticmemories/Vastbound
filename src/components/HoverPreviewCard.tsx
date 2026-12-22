import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Play, Star, Volume2, VolumeX } from 'lucide-react';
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
  posterUrl?: string;
  youtubeId?: string;
  searchUrl?: string;
}

const trailerClientCache = new Map<string, TrailerPayload>();

function formatScoreText(score?: number | null): string | null {
  if (score === null || score === undefined || !Number.isFinite(score) || score <= 0) return null;
  if (score > 10) return `${Math.round(score)}%`;
  return score.toFixed(1);
}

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
  const anchorRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  const [panePos, setPanePos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 390,
  });
  const [trailer, setTrailer] = useState<TrailerPayload | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [muted, setMuted] = useState(true);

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

  useEffect(() => () => clearTimers(), []);

  // Load trailer metadata lazily only when floating trailer pane actually opens
  useEffect(() => {
    if (!paneOpen || hoverStyle !== 'trailer') return;
    const key = `${data.provider || ''}|${data.id}|${data.title.toLowerCase()}`;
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
  }, [paneOpen, hoverStyle, data.provider, data.id, data.title, data.type, data.year]);

  const computePosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const paneWidth = Math.min(410, Math.max(300, vw - 32));
    const estHeight = hoverStyle === 'trailer' ? 395 : 335;

    // Prefer centering over card, clamped cleanly inside viewport edges
    let left = rect.left + rect.width / 2 - paneWidth / 2;
    if (left + paneWidth > vw - 16) left = vw - paneWidth - 16;
    if (left < 16) left = 16;

    let top = rect.top + rect.height / 2 - estHeight / 2;
    if (top + estHeight > vh - 16) top = vh - estHeight - 16;
    if (top < 16) top = 16;

    setPanePos({ top, left, width: paneWidth });
  };

  const handleEnter = () => {
    if (!floatingEnabled) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (paneOpen) return;
    openTimerRef.current = window.setTimeout(() => {
      computePosition();
      setPaneOpen(true);
    }, hoverStyle === 'trailer' ? 380 : 320);
  };

  const handleLeave = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!paneOpen) return;
    closeTimerRef.current = window.setTimeout(() => {
      setPaneOpen(false);
    }, 140);
  };

  const hoverCls =
    reducedMotion || hoverStyle === 'quiet'
      ? 'vb-hover-quiet'
      : hoverStyle === 'sheen'
        ? 'vb-hover-sheen'
        : 'vb-card-hover';

  const artUrl = data.banner || data.poster || trailer?.posterUrl || '';
  const scoreText = formatScoreText(data.score);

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
            className="vb-preview-pane fixed z-50 overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
            style={{
              top: panePos.top,
              left: panePos.left,
              width: panePos.width,
              borderRadius: 'calc(var(--vb-radius) + 2px)',
              boxShadow: '0 26px 60px -12px rgba(0, 0, 0, 0.78)',
            }}
            onMouseEnter={() => {
              if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onMouseLeave={handleLeave}
          >
            {/* Wide cinematic header image or real muted looping trailer */}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
              {hoverStyle === 'trailer' && trailer?.videoUrl ? (
                <>
                  <video
                    src={trailer.videoUrl}
                    poster={artUrl || undefined}
                    autoPlay
                    loop
                    muted={muted}
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMuted((m) => !m);
                    }}
                    aria-label={muted ? 'Unmute trailer preview' : 'Mute trailer preview'}
                    className="absolute right-2.5 bottom-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </>
              ) : artUrl ? (
                <img
                  src={artUrl}
                  alt={`${data.title} preview`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[var(--vb-surface-2)] font-display text-xl text-[var(--vb-muted)]">
                  {data.title}
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, var(--vb-surface) 0%, rgba(12,15,21,0.18) 45%, transparent 100%)',
                }}
              />

              <div className="absolute left-3 top-2.5 flex items-center gap-1.5">
                <span className="rounded bg-black/70 px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.06em] text-white/90">
                  {data.type}
                </span>
                {data.badgeText && (
                  <span className="rounded bg-black/70 px-2 py-0.5 font-mono-num text-[10px] font-medium text-white/80">
                    {data.badgeText}
                  </span>
                )}
              </div>

              {scoreText && (
                <span className="absolute right-3 top-2.5 inline-flex items-center gap-1 rounded bg-black/75 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-white">
                  <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                  {scoreText}
                </span>
              )}
            </div>

            {/* Crisp metadata & synopsis */}
            <div className="space-y-2.5 p-4 pt-2">
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPaneOpen(false);
                    onInspect();
                  }}
                  className="line-clamp-1 text-left font-display text-lg font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                >
                  {data.title}
                </button>
                <p className="truncate text-xs text-[var(--vb-muted)]">
                  {[data.year, data.studio || data.creator, data.language].filter(Boolean).join(' · ') ||
                    data.genre ||
                    data.type}
                </p>
              </div>

              {data.genre && (
                <p className="truncate text-[11px] font-medium text-[var(--vb-accent)]">{data.genre}</p>
              )}

              {data.description ? (
                <p className="line-clamp-3 text-xs leading-relaxed text-[var(--vb-text)]/80">
                  {data.description}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-2 border-t border-[var(--vb-border)] pt-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaneOpen(false);
                      onInspect();
                    }}
                    className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Open details
                  </button>
                  {hoverStyle === 'trailer' && !trailer?.videoUrl && trailer?.searchUrl && (
                    <a
                      href={trailer.searchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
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
