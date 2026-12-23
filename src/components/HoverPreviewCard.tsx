import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Star, X } from 'lucide-react';
import type { CardHoverStyle, MediaType } from '../types/vastbound';
import { CinemaTrailerPlayer, TRAILER_SUPPORTED_TYPES, useTrailerLookup } from './CinemaTrailerPlayer';
import { PosterArt } from './PosterArt';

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

// Lightweight global coordinator so only ONE preview pane is ever visible at a time
// and moving seamlessly between posters swaps instantaneously without sticking.
let activeCardKey: string | null = null;
let lastClosedAt = 0;
const previewListeners = new Set<(key: string | null) => void>();

function setGlobalActivePreview(key: string | null) {
  if (activeCardKey === key) return;
  if (key === null && activeCardKey !== null) {
    lastClosedAt = Date.now();
  }
  activeCardKey = key;
  previewListeners.forEach((fn) => fn(key));
}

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
  const cardKey = `${data.provider || 'local'}:${data.id}:${data.title}`;
  const anchorRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pointerInsideRef = useRef(false);
  const dismissedByUserRef = useRef(false);
  const scrollStartYRef = useRef(0);
  const [paneOpen, setPaneOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');

  const supportsTrailer = TRAILER_SUPPORTED_TYPES.has(data.type);
  const trailerModeActive = hoverStyle === 'trailer' && supportsTrailer;
  const floatingEnabled = !reducedMotion && (hoverStyle === 'spotlight' || hoverStyle === 'trailer');

  const { trailer, loading: trailerLoading } = useTrailerLookup(
    (paneOpen || hovered) && trailerModeActive,
    {
      provider: data.provider,
      id: data.id,
      title: data.title,
      type: data.type,
      year: data.year,
    },
    0
  );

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

  const dismissImmediately = (userExplicit = false) => {
    clearTimers();
    if (userExplicit) dismissedByUserRef.current = true;
    setPaneOpen(false);
    if (activeCardKey === cardKey) setGlobalActivePreview(null);
  };

  const chooseDockSide = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const inBottomRight = rect.right > vw - 420 && rect.bottom > vh - 390;
    setDockSide(inBottomRight ? 'left' : 'right');
  };

  const scheduleOpen = () => {
    if (!floatingEnabled || dismissedByUserRef.current) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (paneOpen && activeCardKey === cardKey) return;
    if (openTimerRef.current) return;

    // Instant snappy transition when gliding from one poster to another; gentle pause on first hover
    const recentlyOpen = activeCardKey !== null || Date.now() - lastClosedAt < 500;
    const delayMs = recentlyOpen ? 60 : 180;

    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (!pointerInsideRef.current || dismissedByUserRef.current) return;
      scrollStartYRef.current = window.scrollY;
      chooseDockSide();
      setGlobalActivePreview(cardKey);
      setPaneOpen(true);
    }, delayMs);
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

  // Dismiss only on real page scroll (>18px) or Escape/blur so micro-trackpad nudges never kill hover
  useEffect(() => {
    if (!paneOpen) return;
    const onScroll = (e: Event) => {
      const target = e.target;
      const isPageScroll =
        target === document ||
        target === window ||
        (target instanceof HTMLElement && anchorRef.current !== null && target.contains(anchorRef.current));
      if (!isPageScroll) return;
      if (Math.abs(window.scrollY - scrollStartYRef.current) > 18) {
        dismissImmediately(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissImmediately(true);
    };
    const onBlur = () => dismissImmediately(false);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneOpen, cardKey]);

  const handlePointerEnter = () => {
    pointerInsideRef.current = true;
    dismissedByUserRef.current = false;
    setHovered(true);
    // Warm up the wide banner immediately on hover so the preview pane opens crisp and instant
    if (data.banner && data.banner !== data.poster) {
      const preload = new Image();
      preload.referrerPolicy = 'no-referrer';
      preload.src = data.banner;
    }
    scheduleOpen();
  };

  // Recover seamlessly if the user stopped scrolling with their cursor already resting over a poster
  const handlePointerMove = () => {
    if (!pointerInsideRef.current) pointerInsideRef.current = true;
    if (!paneOpen && !openTimerRef.current && !dismissedByUserRef.current) {
      scheduleOpen();
    }
  };

  const handlePointerLeave = () => {
    pointerInsideRef.current = false;
    dismissedByUserRef.current = false;
    setHovered(false);
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!paneOpen) return;
    closeTimerRef.current = window.setTimeout(() => {
      setPaneOpen(false);
      if (activeCardKey === cardKey) setGlobalActivePreview(null);
    }, 120);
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
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {children}
      </article>

      {paneOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="vb-preview-pane fixed bottom-4 z-50 max-h-[calc(100vh-32px)] w-[min(372px,calc(100vw-32px))] overflow-y-auto overflow-x-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
            style={{
              [dockSide]: '16px',
              borderRadius: 'calc(var(--vb-radius) + 2px)',
            }}
            onPointerEnter={() => {
              if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onPointerLeave={handlePointerLeave}
          >
            {/* Non-blocking corner cinema header: brandless embedded trailer or crisp artwork */}
            <div className="relative">
              {trailerModeActive ? (
                <CinemaTrailerPlayer
                  trailer={trailer}
                  loading={trailerLoading}
                  title={data.title}
                  posterUrl={artUrl}
                  instantFallbackUrl={data.poster}
                  defaultMuted
                  variant="compact"
                />
              ) : (
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
                  <PosterArt
                    src={artUrl}
                    fallbackSrc={data.poster}
                    title={data.title}
                    type={data.type}
                    year={data.year}
                    className="h-full w-full"
                    priority
                  />
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, var(--vb-surface) 0%, color-mix(in srgb, var(--vb-surface) 14%, transparent) 42%, transparent 100%)',
                }}
              />

              <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5">
                <span className="rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.06em] text-white/90">
                  {data.type}
                </span>
                {data.badgeText && (
                  <span className="rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] font-medium text-white/80">
                    {data.badgeText}
                  </span>
                )}
              </div>

              <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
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
                    dismissImmediately(true);
                  }}
                  aria-label="Dismiss preview"
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-black/80 text-white/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Compact metadata & quick actions (zero third-party video branding/links) */}
            <div className="space-y-2.5 p-4 pt-2.5">
              <div className="min-w-0 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    dismissImmediately(true);
                    onInspect();
                  }}
                  className="line-clamp-1 w-full text-left font-display text-base font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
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
                <button
                  type="button"
                  onClick={() => {
                    dismissImmediately(true);
                    onInspect();
                  }}
                  className="bg-[var(--vb-accent)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--vb-accent-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vb-surface)]"
                  style={{ borderRadius: 'var(--vb-radius-sm, 6px)' }}
                >
                  Open details
                </button>
                {actionSlot}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
