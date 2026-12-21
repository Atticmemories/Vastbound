import React from 'react';
import type { RarityTier } from '../types/vastbound';

interface TrophyEmblemProps {
  emblemKey: string;
  tier: RarityTier;
  unlocked: boolean;
  size?: number;
}

const TIER_COLORS: Record<RarityTier, { ring: string; stroke: string; fill: string }> = {
  Common: { ring: '#7d8a9c', stroke: '#c5d0e0', fill: 'rgba(184, 196, 214, 0.14)' },
  Rare: { ring: '#5ca9e6', stroke: '#a0d6ff', fill: 'rgba(92, 169, 230, 0.16)' },
  Epic: { ring: '#b07ce8', stroke: '#dcbfff', fill: 'rgba(176, 124, 232, 0.18)' },
  Legendary: { ring: '#e0a93b', stroke: '#f9db92', fill: 'rgba(224, 169, 59, 0.20)' },
  Mythic: { ring: '#f06c9b', stroke: '#ffc2d6', fill: 'rgba(240, 108, 155, 0.22)' },
};

function renderGlyph(emblemKey: string, stroke: string) {
  switch (emblemKey) {
    case 'star':
      return (
        <path
          d="M32 14 L36 27 L49 32 L36 37 L32 50 L28 37 L15 32 L28 27 Z"
          stroke={stroke}
          strokeWidth="1.8"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'crown':
      return (
        <>
          <path
            d="M17 41 L20 23 L28 31 L32 19 L36 31 L44 23 L47 41 Z"
            stroke={stroke}
            strokeWidth="1.8"
            fill="none"
            strokeLinejoin="round"
          />
          <line x1="18" y1="45" x2="46" y2="45" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'heart':
      return (
        <path
          d="M32 46 C22 39 16 33 16 26 C16 21 20 18 24.5 18 C27.8 18 30.4 19.8 32 22.4 C33.6 19.8 36.2 18 39.5 18 C44 18 48 21 48 26 C48 33 42 39 32 46 Z"
          stroke={stroke}
          strokeWidth="1.8"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'compass':
      return (
        <>
          <circle cx="32" cy="32" r="15" stroke={stroke} strokeWidth="1.6" fill="none" />
          <polygon points="32,19 36,32 32,45 28,32" stroke={stroke} strokeWidth="1.6" fill="none" />
          <circle cx="32" cy="32" r="2.2" fill={stroke} />
        </>
      );
    case 'hourglass':
      return (
        <>
          <line x1="21" y1="17" x2="43" y2="17" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="21" y1="47" x2="43" y2="47" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M23 17 C23 26 32 28 32 32 C32 36 23 38 23 47 M41 17 C41 26 32 28 32 32 C32 36 41 38 41 47"
            stroke={stroke}
            strokeWidth="1.7"
            fill="none"
          />
        </>
      );
    case 'shelf':
      return (
        <>
          <rect x="18" y="18" width="7" height="24" rx="1" stroke={stroke} strokeWidth="1.7" fill="none" />
          <rect x="27" y="21" width="7" height="21" rx="1" stroke={stroke} strokeWidth="1.7" fill="none" />
          <path d="M37 19 L43 20 L46 41 L40 42 Z" stroke={stroke} strokeWidth="1.7" fill="none" />
          <line x1="15" y1="45" x2="49" y2="45" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'scale':
      return (
        <>
          <line x1="32" y1="17" x2="32" y2="46" stroke={stroke} strokeWidth="1.7" />
          <line x1="20" y1="23" x2="44" y2="23" stroke={stroke} strokeWidth="1.7" />
          <path d="M16 33 L20 23 L24 33 Z M40 33 L44 23 L48 33 Z" stroke={stroke} strokeWidth="1.5" fill="none" />
          <line x1="25" y1="46" x2="39" y2="46" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'book':
      return (
        <>
          <path d="M16 20 C22 18 28 19 32 23 C36 19 42 18 48 20 L48 44 C42 42 36 43 32 46 C28 43 22 42 16 44 Z" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinejoin="round" />
          <line x1="32" y1="23" x2="32" y2="46" stroke={stroke} strokeWidth="1.6" />
        </>
      );
    case 'horizon':
      return (
        <>
          <path d="M15 39 H49" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M21 39 A11 11 0 0 1 43 39" stroke={stroke} strokeWidth="1.7" fill="none" />
          <line x1="32" y1="17" x2="32" y2="23" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="20" y1="24" x2="23" y2="27" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="44" y1="24" x2="41" y2="27" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case 'wave':
      return (
        <>
          <circle cx="32" cy="32" r="14" stroke={stroke} strokeWidth="1.6" fill="none" />
          <circle cx="32" cy="32" r="7" stroke={stroke} strokeWidth="1.4" fill="none" strokeDasharray="3 3" />
          <circle cx="32" cy="32" r="2.2" fill={stroke} />
        </>
      );
    case 'reel':
      return (
        <>
          <circle cx="32" cy="32" r="15" stroke={stroke} strokeWidth="1.7" fill="none" />
          <circle cx="32" cy="23" r="3" stroke={stroke} strokeWidth="1.4" fill="none" />
          <circle cx="32" cy="41" r="3" stroke={stroke} strokeWidth="1.4" fill="none" />
          <circle cx="23" cy="32" r="3" stroke={stroke} strokeWidth="1.4" fill="none" />
          <circle cx="41" cy="32" r="3" stroke={stroke} strokeWidth="1.4" fill="none" />
        </>
      );
    case 'quill':
      return (
        <path
          d="M46 16 C35 17 26 24 21 36 L18 46 L28 43 C39 38 45 28 46 16 Z M21 36 L34 26"
          stroke={stroke}
          strokeWidth="1.7"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'portal':
      return (
        <>
          <ellipse cx="32" cy="32" rx="16" ry="10" transform="rotate(-28 32 32)" stroke={stroke} strokeWidth="1.6" fill="none" />
          <ellipse cx="32" cy="32" rx="16" ry="10" transform="rotate(28 32 32)" stroke={stroke} strokeWidth="1.6" fill="none" />
          <circle cx="32" cy="32" r="3" fill={stroke} />
        </>
      );
    case 'prism':
      return (
        <>
          <polygon points="32,16 48,44 16,44" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinejoin="round" />
          <line x1="32" y1="16" x2="32" y2="44" stroke={stroke} strokeWidth="1.3" strokeDasharray="2 3" />
        </>
      );
    case 'calendar':
      return (
        <>
          <rect x="18" y="20" width="28" height="24" rx="2" stroke={stroke} strokeWidth="1.7" fill="none" />
          <line x1="18" y1="27" x2="46" y2="27" stroke={stroke} strokeWidth="1.5" />
          <line x1="25" y1="16" x2="25" y2="22" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="39" y1="16" x2="39" y2="22" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="26" cy="35" r="1.8" fill={stroke} />
          <circle cx="32" cy="35" r="1.8" fill={stroke} />
          <circle cx="38" cy="35" r="1.8" fill={stroke} />
        </>
      );
    case 'orbit':
      return (
        <>
          <circle cx="32" cy="32" r="5" stroke={stroke} strokeWidth="1.7" fill="none" />
          <circle cx="32" cy="32" r="14" stroke={stroke} strokeWidth="1.4" strokeDasharray="4 3" fill="none" />
          <circle cx="46" cy="32" r="2.6" fill={stroke} />
          <circle cx="22" cy="22" r="2.2" fill={stroke} />
        </>
      );
    case 'chain':
      return (
        <>
          <circle cx="24" cy="32" r="8" stroke={stroke} strokeWidth="1.7" fill="none" />
          <circle cx="40" cy="32" r="8" stroke={stroke} strokeWidth="1.7" fill="none" />
          <circle cx="32" cy="32" r="2" fill={stroke} />
        </>
      );
    case 'constellation':
      return (
        <>
          <path d="M18 39 L26 24 L36 31 L46 20 M26 24 L34 44 L46 37" stroke={stroke} strokeWidth="1.4" fill="none" />
          <circle cx="18" cy="39" r="2.4" fill={stroke} />
          <circle cx="26" cy="24" r="2.6" fill={stroke} />
          <circle cx="36" cy="31" r="2.2" fill={stroke} />
          <circle cx="46" cy="20" r="2.6" fill={stroke} />
          <circle cx="34" cy="44" r="2.2" fill={stroke} />
          <circle cx="46" cy="37" r="2" fill={stroke} />
        </>
      );
    case 'abyss':
      return (
        <>
          <polygon points="32,14 48,32 32,50 16,32" stroke={stroke} strokeWidth="1.7" fill="none" />
          <polygon points="32,21 41,32 32,43 23,32" stroke={stroke} strokeWidth="1.4" fill="none" />
          <circle cx="32" cy="32" r="2.5" fill={stroke} />
        </>
      );
    case 'flame':
      return (
        <path
          d="M32 14 C38 22 44 27 44 35 C44 42 38.6 48 32 48 C25.4 48 20 42 20 35 C20 29 24 24 27 21 C27 25 29 27 31 27 C29 23 30 18 32 14 Z"
          stroke={stroke}
          strokeWidth="1.7"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'astrolabe':
      return (
        <>
          <circle cx="32" cy="32" r="16" stroke={stroke} strokeWidth="1.7" fill="none" />
          <ellipse cx="32" cy="32" rx="16" ry="7" stroke={stroke} strokeWidth="1.3" fill="none" />
          <ellipse cx="32" cy="32" rx="7" ry="16" stroke={stroke} strokeWidth="1.3" fill="none" />
          <circle cx="32" cy="32" r="2.5" fill={stroke} />
        </>
      );
    default:
      return (
        <>
          <polygon points="32,16 45,24 45,40 32,48 19,40 19,24" stroke={stroke} strokeWidth="1.7" fill="none" />
          <circle cx="32" cy="32" r="4" stroke={stroke} strokeWidth="1.6" fill="none" />
        </>
      );
  }
}

export const TrophyEmblem: React.FC<TrophyEmblemProps> = ({ emblemKey, tier, unlocked, size = 56 }) => {
  const tierPal = TIER_COLORS[tier];
  const palette = unlocked
    ? tierPal
    : {
        ring: `${tierPal.ring}88`,
        stroke: `${tierPal.stroke}aa`,
        fill: 'rgba(255,255,255,0.03)',
      };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
      style={{ opacity: unlocked ? 1 : 0.88 }}
    >
      {/* Outer architectural seal per rarity tier */}
      {tier === 'Mythic' ? (
        <>
          <polygon
            points="32,2 41,11 54,10 53,23 62,32 53,41 54,54 41,53 32,62 23,53 10,54 11,41 2,32 11,23 10,10 23,11"
            fill={palette.fill}
            stroke={palette.ring}
            strokeWidth="1.5"
          />
        </>
      ) : tier === 'Legendary' ? (
        <polygon
          points="32,3 52,11 61,32 52,53 32,61 12,53 3,32 12,11"
          fill={palette.fill}
          stroke={palette.ring}
          strokeWidth="1.6"
        />
      ) : tier === 'Epic' ? (
        <polygon
          points="32,4 56,18 56,46 32,60 8,46 8,18"
          fill={palette.fill}
          stroke={palette.ring}
          strokeWidth="1.6"
        />
      ) : (
        <circle cx="32" cy="32" r="28" fill={palette.fill} stroke={palette.ring} strokeWidth="1.6" />
      )}
      <circle
        cx="32"
        cy="32"
        r="23"
        fill="none"
        stroke={palette.ring}
        strokeWidth="0.9"
        strokeDasharray={unlocked ? 'none' : '3 3'}
        opacity="0.65"
      />
      {renderGlyph(emblemKey, palette.stroke)}
    </svg>
  );
};
