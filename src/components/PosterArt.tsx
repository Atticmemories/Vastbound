import React, { useState } from 'react';
import type { MediaType } from '../types/vastbound';

interface PosterArtProps {
  src?: string;
  title: string;
  type: MediaType;
  year?: number | null;
  className?: string;
  compact?: boolean;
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

export const PosterArt: React.FC<PosterArtProps> = ({
  src,
  title,
  type,
  year,
  className = '',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);
  const [g1, g2] = TYPE_GRADIENTS[type] || ['#1c212c', '#11141c'];

  const showImg = Boolean(src && src.startsWith('https://') && !failed);

  if (showImg) {
    return (
      <div
        className={`relative overflow-hidden bg-[var(--vb-surface-2)] ${className}`}
        style={{ background: `linear-gradient(155deg, ${g1}, ${g2})` }}
      >
        <img
          src={src}
          alt={`${title} cover art`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(8,10,14,0.62) 0%, rgba(8,10,14,0.08) 42%, transparent 100%)',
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
        compact ? 'p-3' : 'p-4'
      } ${className}`}
      style={{
        background: `radial-gradient(circle at 82% 18%, rgba(255,255,255,0.08), transparent 55%), linear-gradient(155deg, ${g1}, ${g2})`,
      }}
    >
      {/* Subtle geometric engraving lines */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        viewBox="0 0 200 280"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle cx="170" cy="40" r="85" fill="none" stroke="white" strokeWidth="0.6" />
        <line x1="0" y1="220" x2="200" y2="165" stroke="white" strokeWidth="0.5" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[10px] tracking-[0.14em] text-white/60 font-mono-num">
        <span>{TYPE_MONOS[type]}</span>
        {year ? <span>{year}</span> : null}
      </div>

      <div className="relative z-10 my-auto py-2">
        <span
          className="font-display block leading-none text-white/20"
          style={{ fontSize: compact ? '2.25rem' : '3.25rem' }}
        >
          {initials || 'V'}
        </span>
      </div>

      <div className="relative z-10">
        <p
          className={`font-display leading-snug text-white/90 line-clamp-2 ${
            compact ? 'text-xs' : 'text-sm'
          }`}
        >
          {title}
        </p>
      </div>
    </div>
  );
};
