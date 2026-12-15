import React from 'react';
import type { MediaStatus, MediaType } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface PhysicalMediaObjectProps {
  title: string;
  type: MediaType;
  poster?: string;
  year?: number | null;
  status?: MediaStatus;
  progress?: number;
  indexLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

type PhysicalArchetype = 'vinyl' | 'book' | 'steelbook' | 'criterion';

export function getPhysicalArchetype(type: MediaType): PhysicalArchetype {
  if (type === 'Music' || type === 'Podcast' || type === 'Audiobook') return 'vinyl';
  if (type === 'Book' || type === 'Manga' || type === 'Comic') return 'book';
  if (type === 'Game') return 'steelbook';
  return 'criterion';
}

export function getPhysicalEditionLabel(type: MediaType): string {
  switch (type) {
    case 'Music':
      return '12" Vinyl Pressing';
    case 'Podcast':
      return 'Audio Archive Sleeve';
    case 'Audiobook':
      return 'Unabridged Audio Edition';
    case 'Book':
      return 'Clothbound Hardcover';
    case 'Manga':
      return 'Tankōbon Volume';
    case 'Comic':
      return 'Collected Edition';
    case 'Game':
      return 'Collector Steelbook';
    case 'Anime':
      return 'Archival Box Edition';
    case 'TV':
      return 'Complete Series Slipcase';
    default:
      return 'Criterion Slipcase';
  }
}

export const PhysicalMediaObject: React.FC<PhysicalMediaObjectProps> = ({
  title,
  type,
  poster,
  year,
  status,
  progress = 0,
  indexLabel,
  size = 'md',
  className = '',
}) => {
  const archetype = getPhysicalArchetype(type);
  const showProgressHairline = progress > 0 && status !== 'Completed';

  if (archetype === 'vinyl') {
    const discPeek = size === 'sm' ? 'pr-4' : size === 'lg' ? 'pr-7' : 'pr-5';
    return (
      <div className={`group/phys relative flex items-end justify-center ${discPeek} ${className}`}>
        {/* Matte-black grooved vinyl disc peeking from right side of sleeve */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-[4%] bottom-[4%] aspect-square rounded-full transition-transform duration-300 ease-out group-hover/phys:translate-x-2.5 group-hover/phys:rotate-12"
          style={{
            background:
              'repeating-radial-gradient(circle at 50% 50%, #151619 0px, #151619 2px, #212328 2.5px, #111216 4px)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.48), inset 0 0 0 1px rgba(255,255,255,0.08)',
          }}
        >
          {/* Specular light sweep across vinyl grooves */}
          <div
            className="absolute inset-0 rounded-full opacity-35"
            style={{
              background:
                'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.22) 28deg, transparent 64deg, transparent 190deg, rgba(255,255,255,0.18) 220deg, transparent 260deg)',
            }}
          />
          {/* Center paper label */}
          <div
            className="absolute left-1/2 top-1/2 flex h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
            style={{
              backgroundColor: 'var(--vb-accent)',
              boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.32)',
            }}
          >
            <span className="h-[22%] w-[22%] rounded-full bg-[#0e1014]" />
          </div>
        </div>

        {/* 1:1 Cardboard Gatefold Sleeve */}
        <div
          className="relative z-10 aspect-square w-full overflow-hidden border border-white/12 bg-[var(--vb-surface)] transition-transform duration-300 ease-out group-hover/phys:-translate-y-1"
          style={{
            borderRadius: '3px',
            boxShadow:
              '0 14px 28px rgba(0,0,0,0.4), inset 1px 0 0 rgba(255,255,255,0.22), inset -1px 0 0 rgba(0,0,0,0.35)',
          }}
        >
          <PosterArt src={poster} title={title} type={type} year={year} className="h-full w-full" />
          {/* Left cardboard spine fold shadow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.28) 38%, transparent 100%)',
            }}
          />
          {indexLabel && (
            <span
              className="pointer-events-none absolute left-2 top-2 bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-accent)] backdrop-blur-sm"
              style={{ borderRadius: '3px' }}
            >
              {indexLabel}
            </span>
          )}
          {showProgressHairline && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/55">
              <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (archetype === 'book') {
    const pageThickness = size === 'sm' ? 'w-[5px]' : 'w-[7px]';
    return (
      <div className={`group/phys relative flex items-stretch ${className}`}>
        {/* Clothbound / Hardcover Front Board */}
        <div
          className="relative z-10 aspect-[2/3] w-full overflow-hidden border border-white/10 bg-[var(--vb-surface)] transition-transform duration-300 ease-out group-hover/phys:-translate-y-1"
          style={{
            borderRadius: '2px 5px 5px 2px',
            boxShadow:
              '0 16px 30px rgba(0,0,0,0.38), inset 1px 1px 0 rgba(255,255,255,0.18)',
          }}
        >
          <PosterArt src={poster} title={title} type={type} year={year} className="h-full w-full" />

          {/* Tactile Spine Hinge Groove */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[11%]"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,0.36) 0%, rgba(255,255,255,0.16) 35%, rgba(0,0,0,0.32) 62%, rgba(255,255,255,0.14) 76%, transparent 100%)',
            }}
          />

          {/* Archival Silk Bookmark Ribbon when currently reading */}
          {status === 'In progress' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-0 h-7 w-2.5 shadow-md"
              style={{
                backgroundColor: 'var(--vb-accent)',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
              }}
            />
          )}

          {indexLabel && (
            <span
              className="pointer-events-none absolute left-3 top-2 bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-accent)] backdrop-blur-sm"
              style={{ borderRadius: '3px' }}
            >
              {indexLabel}
            </span>
          )}

          {showProgressHairline && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/55">
              <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>

        {/* Right-Side Paper Page Block */}
        <div
          aria-hidden="true"
          className={`my-[3px] -ml-[1px] shrink-0 ${pageThickness} transition-transform duration-300 ease-out group-hover/phys:-translate-y-1`}
          style={{
            borderRadius: '0 3px 3px 0',
            background:
              'repeating-linear-gradient(90deg, #e7e1d5 0px, #e7e1d5 1px, #cfc7b7 1px, #cfc7b7 2px)',
            boxShadow: 'inset 2px 0 3px rgba(0,0,0,0.28), 2px 6px 12px rgba(0,0,0,0.28)',
          }}
        />
      </div>
    );
  }

  if (archetype === 'steelbook') {
    return (
      <div className={`group/phys relative ${className}`}>
        <div
          className="relative aspect-[2/3] w-full overflow-hidden border border-white/20 bg-[var(--vb-surface)] transition-transform duration-300 ease-out group-hover/phys:-translate-y-1"
          style={{
            borderRadius: '6px',
            boxShadow:
              '0 16px 32px rgba(0,0,0,0.44), inset 0 1px 0 rgba(255,255,255,0.34), inset 1px 0 0 rgba(255,255,255,0.18), inset -1px -1px 0 rgba(0,0,0,0.45)',
          }}
        >
          <PosterArt src={poster} title={title} type={type} year={year} className="h-full w-full" />

          {/* Brushed Metallic Spine Seam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-2.5"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.28) 0%, rgba(16,18,22,0.38) 55%, transparent 100%)',
            }}
          />

          {/* Subtle Diagonal Brushed-Steel Sheen on Hover */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/phys:opacity-100"
            style={{
              background:
                'linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.16) 46%, rgba(255,255,255,0.03) 56%, transparent 72%)',
            }}
          />

          {indexLabel && (
            <span
              className="pointer-events-none absolute left-2.5 top-2.5 bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-accent)] backdrop-blur-sm"
              style={{ borderRadius: '3px' }}
            >
              {indexLabel}
            </span>
          )}

          {showProgressHairline && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/55">
              <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default: Criterion-style Archival Cinema Slipcase (Movie / TV / Anime)
  return (
    <div className={`group/phys relative flex flex-col ${className}`}>
      {/* Inner Disc Keep-Case Edge peeking 2px above the slipcase */}
      <div
        aria-hidden="true"
        className="mx-[6px] h-[3px] bg-white/25 transition-transform duration-300 ease-out group-hover/phys:-translate-y-1.5"
        style={{ borderRadius: '2px 2px 0 0' }}
      />
      <div
        className="relative aspect-[2/3] w-full overflow-hidden border border-white/14 bg-[var(--vb-surface)] transition-transform duration-300 ease-out group-hover/phys:-translate-y-1"
        style={{
          borderRadius: '4px',
          boxShadow:
            '0 16px 32px rgba(0,0,0,0.42), inset 1px 1px 0 rgba(255,255,255,0.2), inset -1px 0 0 rgba(0,0,0,0.35)',
        }}
      >
        <PosterArt src={poster} title={title} type={type} year={year} className="h-full w-full" />

        {/* Subtle Archival Slipcase Spine Shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-2"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.18) 0%, rgba(0,0,0,0.3) 50%, transparent 100%)',
          }}
        />

        {/* Delicate Criterion-inspired corner index hairline */}
        {indexLabel && (
          <span
            className="pointer-events-none absolute left-2.5 top-2.5 bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-accent)] backdrop-blur-sm"
            style={{ borderRadius: '3px' }}
          >
            {indexLabel}
          </span>
        )}

        {showProgressHairline && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/55">
            <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </div>
  );
};
