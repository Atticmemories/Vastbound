import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { MediaType } from '../types/vastbound';

export const TRAILER_SUPPORTED_TYPES = new Set<MediaType>(['Movie', 'TV', 'Anime', 'Game']);

export interface TrailerPayload {
  videoUrl?: string;
  streamType?: 'hls' | 'mp4';
  posterUrl?: string;
  youtubeId?: string;
  searchUrl?: string;
}

const trailerCache = new Map<string, TrailerPayload>();

export function useTrailerLookup(
  active: boolean,
  params: { provider?: string; id?: string; title: string; type: MediaType; year?: number | null },
  delayMs = 0
): { trailer: TrailerPayload | null; loading: boolean } {
  const [trailer, setTrailer] = useState<TrailerPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const supported = TRAILER_SUPPORTED_TYPES.has(params.type);

  useEffect(() => {
    if (!active || !supported || !params.title.trim()) {
      setLoading(false);
      return;
    }
    const key = `${params.provider || ''}|${params.id || ''}|${params.type}|${params.title.toLowerCase()}`;
    const hit = trailerCache.get(key);
    if (hit) {
      setTrailer(hit);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);

    const run = () => {
      const qs = new URLSearchParams({
        provider: params.provider || '',
        id: params.id || '',
        title: params.title,
        type: params.type,
        year: params.year ? String(params.year) : '',
      });
      fetch(`/api/catalog/trailer?${qs.toString()}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (cancelled) return;
          const payload: TrailerPayload = json || {};
          trailerCache.set(key, payload);
          setTrailer(payload);
        })
        .catch(() => {
          if (!cancelled && !controller.signal.aborted) setTrailer({});
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };

    const timer = delayMs > 0 ? window.setTimeout(run, delayMs) : null;
    if (delayMs <= 0) run();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      controller.abort();
    };
  }, [active, supported, params.provider, params.id, params.title, params.type, params.year, delayMs]);

  return { trailer, loading };
}

interface CinemaTrailerPlayerProps {
  trailer: TrailerPayload | null;
  loading?: boolean;
  title: string;
  posterUrl?: string;
  instantFallbackUrl?: string;
  defaultMuted?: boolean;
  showClose?: boolean;
  onClose?: () => void;
  className?: string;
}

/**
 * Brandless, cinema-clean embedded trailer player inspired by Jellyfin / Kodi / Netflix / Prime.
 * - Plays direct HLS (.m3u8) / MP4 streams natively via lazy-loaded hls.js.
 * - For embedded video streams, strips visible platform branding/toolbars and overlays our own minimal Mute/Close controls.
 */
export const CinemaTrailerPlayer: React.FC<CinemaTrailerPlayerProps> = ({
  trailer,
  loading = false,
  title,
  posterUrl,
  instantFallbackUrl,
  defaultMuted = true,
  showClose = false,
  onClose,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [muted, setMuted] = useState(defaultMuted);
  const [hlsFailed, setHlsFailed] = useState(false);

  const directUrl = trailer?.videoUrl || '';
  const validEmbedId =
    trailer?.youtubeId && /^[A-Za-z0-9_-]{6,16}$/.test(trailer.youtubeId) ? trailer.youtubeId : '';

  useEffect(() => {
    setHlsFailed(false);
    setMuted(defaultMuted);
  }, [directUrl, validEmbedId, defaultMuted]);

  // Direct HLS / MP4 video setup with clean teardown
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !directUrl || hlsFailed) return;

    const isHls = trailer?.streamType === 'hls' || directUrl.includes('.m3u8');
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
            hls.loadSource(directUrl);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              video.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_evt, errData) => {
              if (errData?.fatal && !cancelled) {
                hls.destroy();
                hlsInstance = null;
                setHlsFailed(true);
              }
            });
          } else {
            video.src = directUrl;
            video.play().catch(() => setHlsFailed(true));
          }
        })
        .catch(() => {
          if (!cancelled) setHlsFailed(true);
        });
    } else {
      video.src = directUrl;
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
  }, [directUrl, trailer?.streamType, hlsFailed]);

  // Sync mute state cleanly for both native <video> and embedded player via postMessage
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: '' }),
        '*'
      );
    }
  }, [muted]);

  const art = posterUrl || trailer?.posterUrl || '';
  const showDirectVideo = Boolean(directUrl) && !hlsFailed;
  const showEmbed = !showDirectVideo && Boolean(validEmbedId);

  return (
    <div className={`relative aspect-[16/9] w-full overflow-hidden bg-black ${className}`}>
      {showDirectVideo ? (
        <video
          ref={videoRef}
          poster={art || undefined}
          autoPlay
          loop
          muted={muted}
          playsInline
          onError={() => setHlsFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : showEmbed ? (
        <iframe
          ref={iframeRef}
          title={`${title} preview`}
          src={`https://www.youtube-nocookie.com/embed/${validEmbedId}?autoplay=1&mute=${defaultMuted ? 1 : 0}&controls=0&modestbranding=1&iv_load_policy=3&rel=0&showinfo=0&disablekb=1&fs=0&loop=1&playlist=${validEmbedId}&playsinline=1&enablejsapi=1`}
          allow="autoplay; encrypted-media; picture-in-picture"
          tabIndex={-1}
          className="pointer-events-none h-full w-full scale-[1.22] border-0 object-cover"
        />
      ) : art ? (
        <div className="relative h-full w-full bg-[var(--vb-surface-2)]">
          {instantFallbackUrl && instantFallbackUrl !== art && (
            <img
              src={instantFallbackUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <img
            src={art}
            alt={`${title} preview`}
            referrerPolicy="no-referrer"
            decoding="async"
            fetchPriority="high"
            className="relative h-full w-full object-cover"
          />
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[var(--vb-surface-2)] font-display text-lg text-[var(--vb-muted)]">
          {title}
        </div>
      )}

      {/* Subtle loading chip when locating stream */}
      {loading && !showDirectVideo && !showEmbed && (
        <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-black/80 px-2 py-0.5 font-mono-num text-[10px] text-white/90">
          Preparing preview…
        </span>
      )}

      {/* Native minimal cinema controls (zero external platform logos or text) */}
      {(showDirectVideo || showEmbed) && (
        <div className="absolute right-2.5 bottom-2.5 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMuted((m) => !m);
            }}
            aria-label={muted ? 'Unmute trailer' : 'Mute trailer'}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          {showClose && onClose && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Close trailer"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
