import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MediaType } from '../types/vastbound';
import { loadYouTubeIframeAPI, type YTPlayerInstance } from '../lib/youtubeApi';

export const TRAILER_SUPPORTED_TYPES = new Set<MediaType>(['Movie', 'TV', 'Anime', 'Game']);

export interface TrailerPayload {
  videoUrl?: string;
  streamType?: 'hls' | 'mp4';
  posterUrl?: string;
  youtubeId?: string;
  searchUrl?: string;
}

const trailerCache = new Map<string, TrailerPayload>();
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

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

interface FeedbackFlash {
  id: number;
  kind: 'play' | 'pause' | 'back' | 'forward' | 'mute' | 'unmute';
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
  /** 'compact' for corner hover previews; 'full' for modal/dossier cinema player. */
  variant?: 'compact' | 'full';
  className?: string;
}

/**
 * Custom brandless cinema trailer player UI powered by a unified controller over:
 * 1) Direct HLS (.m3u8) / MP4 native streams (Steam, etc.)
 * 2) YouTube IFrame Player API (controls: 0, zero native branding/UI chrome)
 *
 * Includes interactive scrubbing seekbar with buffered progress & hover timestamp,
 * play/pause, -10/+10 skip, expandable volume slider, playback speed menu, loop toggle,
 * Picture-in-Picture (native streams), fullscreen API, auto-hiding controls, and keyboard shortcuts.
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
  variant = 'full',
  className = '',
}) => {
  const isCompact = variant === 'compact';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const seekTrackRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastClickRef = useRef<number>(0);

  const [hlsFailed, setHlsFailed] = useState(false);
  const [ytApiFailed, setYtApiFailed] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [hasStartedFrame, setHasStartedFrame] = useState(false);
  const [muted, setMuted] = useState(defaultMuted);
  const [volume, setVolume] = useState(defaultMuted ? 0 : 0.85);
  const [lastNonZeroVolume, setLastNonZeroVolume] = useState(0.85);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedRatio, setBufferedRatio] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(isCompact);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const [ambientGlow, setAmbientGlow] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [scrubPct, setScrubPct] = useState(0);
  const [hoverSeek, setHoverSeek] = useState<{ pct: number; time: number } | null>(null);
  const [feedback, setFeedback] = useState<FeedbackFlash | null>(null);

  const directUrl = trailer?.videoUrl || '';
  const validEmbedId =
    trailer?.youtubeId && /^[A-Za-z0-9_-]{6,16}$/.test(trailer.youtubeId) ? trailer.youtubeId : '';

  const showDirectVideo = Boolean(directUrl) && !hlsFailed;
  const showYtApi = !showDirectVideo && Boolean(validEmbedId) && !ytApiFailed;
  const showRawEmbedFallback = !showDirectVideo && Boolean(validEmbedId) && ytApiFailed;
  const hasPlayableSource = showDirectVideo || showYtApi || showRawEmbedFallback;

  const loopRef = useRef(loop);
  loopRef.current = loop;
  const scrubbingRef = useRef(scrubbing);
  scrubbingRef.current = scrubbing;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const triggerFlash = useCallback((kind: FeedbackFlash['kind']) => {
    setFeedback({ id: Date.now(), kind });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFeedback(null), 580);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!scrubbingRef.current && !speedMenuOpen) {
        setControlsVisible(false);
      }
    }, isCompact ? 1800 : 2600);
  }, [isCompact, speedMenuOpen]);

  // Reset transient playback state whenever the active trailer changes
  useEffect(() => {
    setHlsFailed(false);
    setYtApiFailed(false);
    setIsPlaying(false);
    setIsBuffering(Boolean(directUrl || validEmbedId));
    setHasStartedFrame(false);
    setMuted(defaultMuted);
    setVolume(defaultMuted ? 0 : 0.85);
    setCurrentTime(0);
    setDuration(0);
    setBufferedRatio(0);
    setPlaybackRate(1);
    setSpeedMenuOpen(false);
    setControlsVisible(true);
  }, [directUrl, validEmbedId, defaultMuted]);

  // Keep controls visible while paused, scrubbing, or adjusting speed
  useEffect(() => {
    if (!isPlaying || scrubbing || speedMenuOpen) {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    } else {
      revealControls();
    }
  }, [isPlaying, scrubbing, speedMenuOpen, revealControls]);

  // Check native PiP availability for direct streams
  useEffect(() => {
    if (typeof document === 'undefined') return;
    setPipSupported(showDirectVideo && 'pictureInPictureEnabled' in document && Boolean(document.pictureInPictureEnabled));
  }, [showDirectVideo]);

  // Sync fullscreen state changes (e.g. user presses Escape)
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // ---------- ENGINE 1: Direct HLS / MP4 <video> ----------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !showDirectVideo) return;

    const isHls = trailer?.streamType === 'hls' || directUrl.includes('.m3u8');
    let cancelled = false;
    let hlsInstance: { destroy: () => void } | null = null;

    const onPlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setHasStartedFrame(true);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => {
      setIsBuffering(false);
      setHasStartedFrame(true);
    };
    const onLoadedMeta = () => {
      if (Number.isFinite(video.duration)) setDuration(video.duration);
      video.volume = volumeRef.current;
      video.muted = mutedRef.current;
    };
    const onTimeUpdate = () => {
      if (!scrubbingRef.current) setCurrentTime(video.currentTime);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(video.duration);
        if (video.buffered.length > 0) {
          const end = video.buffered.end(video.buffered.length - 1);
          setBufferedRatio(Math.min(1, end / video.duration));
        }
      }
    };
    const onEnded = () => {
      if (loopRef.current) {
        video.currentTime = 0;
        video.play().catch(() => {});
      } else {
        setIsPlaying(false);
        setControlsVisible(true);
      }
    };
    const onError = () => {
      if (!cancelled) setHlsFailed(true);
    };

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('playing', onCanPlay);
    video.addEventListener('loadedmetadata', onLoadedMeta);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);

    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js')
        .then(({ default: Hls }) => {
          if (cancelled || !videoRef.current) return;
          if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: false,
              maxBufferLength: 12,
              startLevel: 0,
            });
            hlsInstance = hls;
            hls.loadSource(directUrl);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              video.play().catch(() => setIsBuffering(false));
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
      video.play().catch(() => setIsBuffering(false));
    }

    return () => {
      cancelled = true;
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('playing', onCanPlay);
      video.removeEventListener('loadedmetadata', onLoadedMeta);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onError);
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [directUrl, trailer?.streamType, showDirectVideo]);

  // ---------- ENGINE 2: YouTube IFrame Player API (zero native chrome) ----------
  useEffect(() => {
    if (!showYtApi || !validEmbedId) return;
    const hostEl = ytHostRef.current;
    if (!hostEl) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    hostEl.innerHTML = '';
    const mountNode = document.createElement('div');
    mountNode.style.width = '100%';
    mountNode.style.height = '100%';
    hostEl.appendChild(mountNode);

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !hostEl.contains(mountNode)) return;
        const player = new YT.Player(mountNode, {
          videoId: validEmbedId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: 1,
            mute: mutedRef.current ? 1 : 0,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            iv_load_policy: 3,
            rel: 0,
            fs: 0,
            cc_load_policy: 0,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              ytPlayerRef.current = target;
              if (mutedRef.current) {
                target.mute();
              } else {
                target.unMute();
                target.setVolume(Math.round(volumeRef.current * 100));
              }
              const dur = target.getDuration();
              if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              target.playVideo();

              pollTimer = window.setInterval(() => {
                if (cancelled || !ytPlayerRef.current) return;
                try {
                  const durNow = ytPlayerRef.current.getDuration();
                  const curNow = ytPlayerRef.current.getCurrentTime();
                  const bufFrac = ytPlayerRef.current.getVideoLoadedFraction();
                  if (Number.isFinite(durNow) && durNow > 0) setDuration(durNow);
                  if (!scrubbingRef.current && Number.isFinite(curNow)) setCurrentTime(curNow);
                  if (Number.isFinite(bufFrac)) setBufferedRatio(Math.max(0, Math.min(1, bufFrac)));
                } catch {
                  // Ignore transient getter errors during teardown
                }
              }, 220);
            },
            onStateChange: ({ data, target }) => {
              if (cancelled) return;
              if (data === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                setIsBuffering(false);
                setHasStartedFrame(true);
                const dur = target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              } else if (data === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (data === YT.PlayerState.BUFFERING) {
                setIsBuffering(true);
              } else if (data === YT.PlayerState.ENDED) {
                if (loopRef.current) {
                  target.seekTo(0, true);
                  target.playVideo();
                } else {
                  setIsPlaying(false);
                  setControlsVisible(true);
                }
              }
            },
            onError: () => {
              if (!cancelled) setYtApiFailed(true);
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) setYtApiFailed(true);
      });

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      ytPlayerRef.current = null;
      hostEl.innerHTML = '';
    };
  }, [showYtApi, validEmbedId]);

  // ---------- Unified Controller Actions ----------
  const applyVolumeToEngine = useCallback((nextVol: number, nextMuted: boolean) => {
    if (videoRef.current) {
      videoRef.current.volume = nextVol;
      videoRef.current.muted = nextMuted;
    }
    if (ytPlayerRef.current) {
      try {
        if (nextMuted || nextVol <= 0.001) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(nextVol * 100));
        }
      } catch {
        // Player may still be initializing
      }
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (showDirectVideo && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        triggerFlash('play');
      } else {
        videoRef.current.pause();
        triggerFlash('pause');
      }
      return;
    }
    if (showYtApi && ytPlayerRef.current) {
      try {
        const state = ytPlayerRef.current.getPlayerState();
        if (state === 1) {
          ytPlayerRef.current.pauseVideo();
          triggerFlash('pause');
        } else {
          ytPlayerRef.current.playVideo();
          triggerFlash('play');
        }
      } catch {
        // ignore
      }
    }
  }, [showDirectVideo, showYtApi, triggerFlash]);

  const seekToTime = useCallback(
    (seconds: number) => {
      const clamped = duration > 0 ? Math.max(0, Math.min(duration, seconds)) : Math.max(0, seconds);
      setCurrentTime(clamped);
      if (showDirectVideo && videoRef.current) {
        videoRef.current.currentTime = clamped;
      } else if (showYtApi && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.seekTo(clamped, true);
        } catch {
          // ignore
        }
      }
    },
    [duration, showDirectVideo, showYtApi]
  );

  const skipBy = useCallback(
    (delta: number) => {
      seekToTime(currentTime + delta);
      triggerFlash(delta < 0 ? 'back' : 'forward');
      revealControls();
    },
    [currentTime, seekToTime, triggerFlash, revealControls]
  );

  const toggleMute = useCallback(() => {
    if (muted || volume <= 0.001) {
      const restored = lastNonZeroVolume > 0.05 ? lastNonZeroVolume : 0.85;
      setMuted(false);
      setVolume(restored);
      applyVolumeToEngine(restored, false);
      triggerFlash('unmute');
    } else {
      setLastNonZeroVolume(volume);
      setMuted(true);
      setVolume(0);
      applyVolumeToEngine(0, true);
      triggerFlash('mute');
    }
  }, [muted, volume, lastNonZeroVolume, applyVolumeToEngine, triggerFlash]);

  const handleVolumeChange = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(1, next));
      setVolume(clamped);
      if (clamped <= 0.001) {
        setMuted(true);
        applyVolumeToEngine(0, true);
      } else {
        setLastNonZeroVolume(clamped);
        setMuted(false);
        applyVolumeToEngine(clamped, false);
      }
    },
    [applyVolumeToEngine]
  );

  const handleRateChange = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      setSpeedMenuOpen(false);
      if (videoRef.current) videoRef.current.playbackRate = rate;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.setPlaybackRate(rate);
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !('pictureInPictureEnabled' in document)) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore PiP denial
    }
  }, []);

  // Seekbar pointer scrubbing (supports click + smooth drag)
  const getSeekPctFromClientX = (clientX: number): number => {
    const track = seekTrackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleSeekPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pct = getSeekPctFromClientX(e.clientX);
    setScrubbing(true);
    setScrubPct(pct);
    setCurrentTime(pct * duration);
  };

  const handleSeekPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const pct = getSeekPctFromClientX(e.clientX);
    setHoverSeek({ pct, time: pct * duration });
    if (scrubbing) {
      setScrubPct(pct);
      setCurrentTime(pct * duration);
    }
  };

  const handleSeekPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    e.stopPropagation();
    const pct = getSeekPctFromClientX(e.clientX);
    setScrubbing(false);
    seekToTime(pct * duration);
  };

  // Single-click play/pause, double-click fullscreen (or left/right skip on desktop full player)
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (showRawEmbedFallback || !hasPlayableSource) return;
    e.stopPropagation();
    if (speedMenuOpen) {
      setSpeedMenuOpen(false);
      return;
    }
    const now = Date.now();
    const isDouble = now - lastClickRef.current < 260;
    lastClickRef.current = now;
    if (isDouble && !isCompact) {
      toggleFullscreen();
      return;
    }
    togglePlay();
    revealControls();
  };

  // Keyboard shortcuts when the player wrapper is focused
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasPlayableSource || showRawEmbedFallback) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text') return;

    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (k === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (k === 'arrowleft' || k === 'j') {
      e.preventDefault();
      skipBy(-10);
    } else if (k === 'arrowright' || k === 'l') {
      e.preventDefault();
      skipBy(10);
    } else if (k === 'arrowup') {
      e.preventDefault();
      handleVolumeChange(volume + 0.1);
    } else if (k === 'arrowdown') {
      e.preventDefault();
      handleVolumeChange(volume - 0.1);
    } else if (k === 'f' && !isCompact) {
      e.preventDefault();
      toggleFullscreen();
    } else if (k >= '0' && k <= '9' && duration > 0) {
      e.preventDefault();
      seekToTime((Number(k) / 10) * duration);
    }
  };

  const progressPct = scrubbing
    ? scrubPct * 100
    : duration > 0
      ? Math.max(0, Math.min(100, (currentTime / duration) * 100))
      : 0;

  const art = posterUrl || trailer?.posterUrl || '';
  const showAmbientGlow = ambientGlow && !isCompact && !isFullscreen && art;
  const VolumeIcon = muted || volume <= 0.001 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="relative">
      {showAmbientGlow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 -z-10 scale-105 opacity-40 blur-3xl transition-opacity duration-500"
          style={{
            backgroundImage: `url("${art}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}

      <div
        ref={containerRef}
        tabIndex={0}
        role="region"
        aria-label={`${title} trailer player`}
        onKeyDown={handleKeyDown}
        onPointerMove={revealControls}
        onPointerLeave={() => {
          setHoverSeek(null);
          if (isPlaying && !scrubbing && !speedMenuOpen) setControlsVisible(false);
        }}
        className={`group/player relative aspect-[16/9] w-full overflow-hidden bg-black select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
          !controlsVisible && isPlaying ? 'cursor-none' : ''
        } ${className}`}
      >
        {/* Instant blurred poster underlay + high-res artwork shown until first frame plays */}
        {art && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-300 ${
              hasStartedFrame && hasPlayableSource ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {instantFallbackUrl && instantFallbackUrl !== art && (
              <img
                src={instantFallbackUrl}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                className="absolute inset-0 h-full w-full scale-105 object-cover opacity-70 blur-[4px]"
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
        )}

        {/* Engine 1: Direct HLS / MP4 Video */}
        {showDirectVideo && (
          <video
            ref={videoRef}
            poster={art || undefined}
            autoPlay
            muted={muted}
            playsInline
            preload="auto"
            className={`h-full w-full object-cover transition-opacity duration-300 ${
              hasStartedFrame ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Engine 2: YouTube IFrame API (controls: 0, zero native branding/UI chrome) */}
        {showYtApi && (
          <div
            ref={ytHostRef}
            className="pointer-events-none h-full w-full scale-[1.12] origin-center"
          />
        )}

        {/* Fallback embed if IFrame API script is blocked */}
        {showRawEmbedFallback && (
          <iframe
            title={`${title} preview`}
            src={`https://www.youtube-nocookie.com/embed/${validEmbedId}?autoplay=1&mute=${defaultMuted ? 1 : 0}&controls=0&modestbranding=1&iv_load_policy=3&rel=0&disablekb=1&fs=0&loop=1&playlist=${validEmbedId}&playsinline=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            tabIndex={-1}
            className="pointer-events-none h-full w-full scale-[1.14] border-0"
          />
        )}

        {/* Empty / unavailable state */}
        {!loading && !hasPlayableSource && !art && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--vb-surface-2)] px-4 text-center">
            <span className="font-display text-base text-[var(--vb-text)]">{title}</span>
            <span className="text-xs text-[var(--vb-muted)]">No trailer available from current sources</span>
          </div>
        )}

        {/* Interactive invisible shield: single-click play/pause, double-click fullscreen, blocks YouTube clicks */}
        {hasPlayableSource && !showRawEmbedFallback && (
          <div
            onClick={handleStageClick}
            className="absolute inset-0 z-10"
            aria-hidden="true"
          />
        )}

        {/* Subtle Top Header Scrim (full variant only: title label + optional close button) */}
        {!isCompact && (controlsVisible || !isPlaying) && (
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-4 py-3 transition-opacity duration-200 ${
              controlsVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-white/95 drop-shadow">
                {title}
              </p>
              <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-white/65">
                {showDirectVideo ? 'Direct Trailer' : showYtApi || showRawEmbedFallback ? 'Cinema Preview' : loading ? 'Finding trailer' : 'Unavailable'}
                {playbackRate !== 1 ? ` · ${playbackRate}×` : ''}
              </p>
            </div>
            {showClose && onClose && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                aria-label="Close trailer"
                className="pointer-events-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/90 backdrop-blur-sm transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Top-right close for compact mode when explicitly requested */}
        {isCompact && showClose && onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Close trailer"
            className="absolute right-2.5 top-2.5 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Center Buffering Spinner or Big Play Prompt */}
        {(loading || (isBuffering && hasPlayableSource && !showRawEmbedFallback)) && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-[var(--vb-accent)] backdrop-blur-sm">
              <Loader2 className="h-5 w-5 animate-spin" />
            </span>
          </div>
        )}

        {/* Tactile Center Feedback Pulse (Play / Pause / -10 / +10 / Mute) */}
        {feedback && (
          <div
            key={feedback.id}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <span className="vb-player-pulse flex h-14 w-14 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm">
              {feedback.kind === 'play' && <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />}
              {feedback.kind === 'pause' && <Pause className="h-6 w-6" fill="currentColor" />}
              {feedback.kind === 'back' && <RotateCcw className="h-5 w-5" />}
              {feedback.kind === 'forward' && <RotateCw className="h-5 w-5" />}
              {feedback.kind === 'mute' && <VolumeX className="h-5 w-5" />}
              {feedback.kind === 'unmute' && <Volume2 className="h-5 w-5" />}
            </span>
          </div>
        )}

        {/* Paused Big Play CTA (full variant, once ready) */}
        {!isCompact && hasPlayableSource && !showRawEmbedFallback && !isPlaying && !isBuffering && !feedback && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label="Play trailer"
            className="absolute left-1/2 top-1/2 z-20 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--vb-accent)] text-[var(--vb-accent-fg)] shadow-xl transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />
          </button>
        )}

        {/* No-trailer subtle chip */}
        {!loading && !hasPlayableSource && art && (
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-20 rounded bg-black/75 px-2 py-0.5 font-mono-num text-[10px] text-white/80 backdrop-blur-sm">
            No trailer found
          </span>
        )}

        {/* ---------- COMPACT CONTROL BAR (HoverPreviewCard) ---------- */}
        {isCompact && hasPlayableSource && !showRawEmbedFallback && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2.5 pb-2 pt-6 transition-opacity duration-200 ${
              controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {duration > 0 && (
              <div
                ref={seekTrackRef}
                role="slider"
                tabIndex={0}
                aria-label="Seek preview"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                onPointerDown={handleSeekPointerDown}
                onPointerMove={handleSeekPointerMove}
                onPointerUp={handleSeekPointerUp}
                onPointerLeave={() => setHoverSeek(null)}
                className="group/seek relative mb-2 flex h-3 cursor-pointer items-center"
              >
                <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/seek:h-1.5">
                  <div
                    className="absolute inset-y-0 left-0 bg-white/35"
                    style={{ width: `${bufferedRatio * 100}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-[var(--vb-accent)]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5" fill="currentColor" />
                  ) : (
                    <Play className="h-3.5 w-3.5 translate-x-[1px]" fill="currentColor" />
                  )}
                </button>
                {duration > 0 && (
                  <span className="font-mono-num text-[10px] tabular-nums text-white/85">
                    {formatClock(currentTime)} / {formatClock(duration)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute trailer' : 'Mute trailer'}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
              >
                <VolumeIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ---------- FULL CUSTOM CINEMA CONTROL DECK (Dossier Modals) ---------- */}
        {!isCompact && hasPlayableSource && !showRawEmbedFallback && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/92 via-black/65 to-transparent px-3 pb-2.5 pt-10 transition-all duration-200 sm:px-4 ${
              controlsVisible || !isPlaying
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-2 opacity-0'
            }`}
          >
            {/* Interactive Timeline / Seekbar with Buffered Fill + Hover Timestamp Pill */}
            <div
              ref={seekTrackRef}
              role="slider"
              tabIndex={0}
              aria-label="Seek trailer"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 100)}
              aria-valuenow={Math.round(currentTime)}
              onPointerDown={handleSeekPointerDown}
              onPointerMove={handleSeekPointerMove}
              onPointerUp={handleSeekPointerUp}
              onPointerLeave={() => setHoverSeek(null)}
              className="group/seek relative mb-2 flex h-4 cursor-pointer items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
            >
              {hoverSeek && duration > 0 && (
                <span
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 font-mono-num text-[10px] font-medium tabular-nums text-white shadow"
                  style={{ left: `${Math.max(4, Math.min(96, hoverSeek.pct * 100))}%` }}
                >
                  {formatClock(hoverSeek.time)}
                </span>
              )}

              <div className="relative h-1 w-full rounded-full bg-white/25 transition-[height] duration-150 group-hover/seek:h-1.5">
                {/* Buffered portion */}
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white/35"
                  style={{ width: `${bufferedRatio * 100}%` }}
                />
                {/* Hover preview guide */}
                {hoverSeek && (
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-white/30"
                    style={{ width: `${hoverSeek.pct * 100}%` }}
                  />
                )}
                {/* Active played fill */}
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[var(--vb-accent)]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Scrubber thumb */}
              <span
                className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 scale-0 rounded-full border-2 border-white bg-[var(--vb-accent)] shadow transition-transform duration-150 group-hover/seek:scale-100"
                style={{ left: `${progressPct}%`, ...(scrubbing ? { transform: 'translateX(-50%) scale(1.15)' } : {}) }}
              />
            </div>

            {/* Primary Controls Row */}
            <div className="flex items-center justify-between gap-2">
              {/* Left Cluster: Play/Pause, Skip ±10, Volume Cluster, Clock */}
              <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause trailer (Space)' : 'Play trailer (Space)'}
                  title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" fill="currentColor" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(-10)}
                  aria-label="Back 10 seconds"
                  title="Back 10s (J / ←)"
                  className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] sm:flex"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(10)}
                  aria-label="Forward 10 seconds"
                  title="Forward 10s (L / →)"
                  className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] sm:flex"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>

                {/* Hover/Focus-Expandable Volume Slider */}
                <div className="group/vol flex items-center gap-1 rounded-md pr-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute (M)' : 'Mute (M)'}
                    title={muted ? 'Unmute (M)' : 'Mute (M)'}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                  >
                    <VolumeIcon className="h-4 w-4" />
                  </button>
                  <div className="hidden w-0 items-center overflow-hidden opacity-0 transition-all duration-200 group-hover/vol:w-16 group-hover/vol:opacity-100 group-focus-within/vol:w-16 group-focus-within/vol:opacity-100 sm:flex">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={muted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="Volume"
                      className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/30 accent-[var(--vb-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                    />
                  </div>
                </div>

                {/* Formatted Time Display */}
                <span className="ml-1 truncate font-mono-num text-[11px] tabular-nums text-white/85">
                  {formatClock(currentTime)}
                  <span className="mx-1 text-white/40">/</span>
                  <span className="text-white/65">{formatClock(duration)}</span>
                </span>
              </div>

              {/* Right Cluster: Loop, Speed, Ambient Glow, PiP, Fullscreen */}
              <div className="relative flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setLoop((v) => !v)}
                  aria-label="Toggle loop"
                  aria-pressed={loop}
                  title={loop ? 'Loop on' : 'Loop off'}
                  className={`hidden h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] sm:flex ${
                    loop ? 'text-[var(--vb-accent)]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                </button>

                {/* Playback Speed Selector */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSpeedMenuOpen((v) => !v)}
                    aria-label="Playback speed"
                    aria-expanded={speedMenuOpen}
                    title="Playback speed"
                    className={`flex h-8 items-center gap-1 rounded-md px-2 font-mono-num text-[11px] font-medium transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
                      playbackRate !== 1 ? 'text-[var(--vb-accent)]' : 'text-white/85 hover:text-white'
                    }`}
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{playbackRate}×</span>
                  </button>

                  {speedMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Select playback speed"
                      className="absolute bottom-10 right-0 z-30 min-w-[96px] overflow-hidden border border-white/15 bg-black/92 p-1 shadow-xl backdrop-blur-md"
                      style={{ borderRadius: '8px' }}
                    >
                      {PLAYBACK_RATES.map((rate) => {
                        const active = rate === playbackRate;
                        return (
                          <button
                            key={rate}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => handleRateChange(rate)}
                            className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 font-mono-num text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
                              active
                                ? 'bg-[var(--vb-accent)]/20 font-semibold text-[var(--vb-accent)]'
                                : 'text-white/85 hover:bg-white/10'
                            }`}
                          >
                            <span>{rate === 1 ? 'Normal' : `${rate}×`}</span>
                            {active && <span aria-hidden="true">•</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Ambient Theater Glow Toggle */}
                {art && !isFullscreen && (
                  <button
                    type="button"
                    onClick={() => setAmbientGlow((v) => !v)}
                    aria-label="Toggle ambient glow"
                    aria-pressed={ambientGlow}
                    title={ambientGlow ? 'Ambient glow on' : 'Ambient glow off'}
                    className={`hidden h-8 items-center justify-center rounded-md px-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-wider transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] md:flex ${
                      ambientGlow ? 'text-[var(--vb-accent)]' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    Amb
                  </button>
                )}

                {/* Picture-in-Picture (direct streams) */}
                {pipSupported && (
                  <button
                    type="button"
                    onClick={togglePiP}
                    aria-label="Picture in Picture"
                    title="Picture in Picture"
                    className="hidden h-8 w-8 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] sm:flex"
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
                  title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                >
                  {isFullscreen ? (
                    <Minimize className="h-4 w-4" />
                  ) : (
                    <Maximize className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
