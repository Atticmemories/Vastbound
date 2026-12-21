import React from 'react';
import type { RarityTier } from '../types/vastbound';
import { TrophyEmblem } from './TrophyEmblem';

interface TrophyCardArtProps {
  emblemKey: string;
  tier: RarityTier;
  unlocked: boolean;
  large?: boolean;
  phase?: number;
  customMediaUrl?: string;
}

const PHASE_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

type SceneArchetype = 'cinema' | 'vinyl' | 'ink' | 'arcade' | 'horizon' | 'celestial';

function getArchetype(emblemKey: string): SceneArchetype {
  switch (emblemKey) {
    case 'reel':
    case 'crown':
    case 'star':
      return 'cinema';
    case 'wave':
    case 'orbit':
      return 'vinyl';
    case 'book':
    case 'quill':
    case 'shelf':
    case 'scale':
      return 'ink';
    case 'portal':
    case 'flame':
    case 'chain':
    case 'abyss':
      return 'arcade';
    case 'compass':
    case 'horizon':
    case 'hourglass':
    case 'calendar':
      return 'horizon';
    default:
      return 'celestial';
  }
}

function isVideoMedia(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.startsWith('data:video/') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.includes('.mp4?') ||
    lower.includes('.webm?')
  );
}

const TIER_ATMOSPHERE: Record<
  RarityTier,
  {
    skyTop: string;
    skyMid: string;
    horizon: string;
    glow: string;
    line: string;
    peakFar: string;
    peakNear: string;
  }
> = {
  Common: {
    skyTop: '#141923',
    skyMid: '#1f2837',
    horizon: '#344156',
    glow: 'rgba(184, 198, 220, 0.28)',
    line: '#b8c4d6',
    peakFar: '#171d28',
    peakNear: '#0e121a',
  },
  Rare: {
    skyTop: '#0d1a2d',
    skyMid: '#173459',
    horizon: '#2d5c8f',
    glow: 'rgba(116, 190, 255, 0.36)',
    line: '#9cd2ff',
    peakFar: '#102238',
    peakNear: '#091321',
  },
  Epic: {
    skyTop: '#18102b',
    skyMid: '#2e1d52',
    horizon: '#5c388f',
    glow: 'rgba(198, 152, 255, 0.38)',
    line: '#dbb8ff',
    peakFar: '#1d1333',
    peakNear: '#100a1d',
  },
  Legendary: {
    skyTop: '#1c1509',
    skyMid: '#3a290f',
    horizon: '#7a541a',
    glow: 'rgba(246, 200, 94, 0.46)',
    line: '#f7d584',
    peakFar: '#23190b',
    peakNear: '#120d06',
  },
  Mythic: {
    skyTop: '#1f0d1b',
    skyMid: '#451835',
    horizon: '#8a2d5a',
    glow: 'rgba(255, 130, 180, 0.48)',
    line: '#ffbfd6',
    peakFar: '#261021',
    peakNear: '#120812',
  },
};

export const TrophyCardArt: React.FC<TrophyCardArtProps> = ({
  emblemKey,
  tier,
  unlocked,
  large = false,
  phase,
  customMediaUrl,
}) => {
  const pal = TIER_ATMOSPHERE[tier];
  const archetype = getArchetype(emblemKey);
  const gradId = `glow-${emblemKey}-${tier}-${large ? 'lg' : 'sm'}`;

  // Deterministic starfield / sparks per emblemKey
  const seed = emblemKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
  const stars = Array.from({ length: 16 }, (_, i) => {
    const x = ((seed * (i + 3) * 37) % 276) + 12;
    const y = ((seed * (i + 5) * 23) % 180) + 14;
    const r = (i % 3) * 0.6 + 0.75;
    const o = 0.24 + ((i * 19) % 58) / 100;
    return { x, y, r, o };
  });

  // If user attached their own custom looping clip, GIF, or cover to this trophy
  if (customMediaUrl) {
    const video = isVideoMedia(customMediaUrl);
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0a0c11] select-none">
        {video ? (
          <video
            src={customMediaUrl}
            autoPlay
            loop
            muted
            playsInline
            className={`h-full w-full object-cover ${unlocked ? '' : 'blur-[6px] saturate-[0.3] opacity-55'}`}
          />
        ) : (
          <img
            src={customMediaUrl}
            alt=""
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${unlocked ? '' : 'blur-[6px] saturate-[0.3] opacity-55'}`}
          />
        )}

        {unlocked && (
          <div
            className="vb-foil-sweep pointer-events-none absolute inset-y-0 w-1/3"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.16) 50%, transparent 100%)',
            }}
          />
        )}

        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24"
          style={{
            background:
              'linear-gradient(to top, rgba(10,12,16,0.98) 0%, rgba(10,12,16,0.52) 55%, transparent 100%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{
        background: `linear-gradient(180deg, ${pal.skyTop} 0%, ${pal.skyMid} 56%, ${pal.horizon} 100%)`,
      }}
    >
      {/* Bespoke Handcrafted Animated SVG Scene per Archetype (Zero AI Art) */}
      <svg
        viewBox="0 0 300 340"
        preserveAspectRatio="xMidYMid slice"
        className={`absolute inset-0 h-full w-full ${unlocked ? '' : 'saturate-[0.65] brightness-[0.82]'}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradId} cx="50%" cy="42%" r="54%">
            <stop offset="0%" stopColor={pal.glow} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        <rect width="300" height="340" fill={`url(#${gradId})`} />

        {/* Scene 1: CINEMA — 35mm Reel Aperture & Sweeping Projector Beam */}
        {archetype === 'cinema' && (
          <>
            <polygon points="150,145 18,340 282,340" fill={pal.glow} opacity="0.22" />
            <g className={unlocked ? 'vb-animate-orbit' : ''} style={{ transformOrigin: '150px 146px' }}>
              <circle cx="150" cy="146" r="102" fill="none" stroke={pal.line} strokeWidth="0.9" opacity="0.3" />
              <circle cx="150" cy="146" r="88" fill="none" stroke={pal.line} strokeWidth="1.2" strokeDasharray="12 10" opacity="0.36" />
              {[0, 60, 120, 180, 240, 300].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <circle
                    key={deg}
                    cx={150 + Math.cos(rad) * 56}
                    cy={146 + Math.sin(rad) * 56}
                    r="16"
                    fill="none"
                    stroke={pal.line}
                    strokeWidth="0.8"
                    opacity="0.26"
                  />
                );
              })}
            </g>
            {/* 35mm film sprocket borders */}
            <g opacity="0.22" fill={pal.line}>
              {[24, 58, 92, 126, 160, 194, 228].map((y) => (
                <React.Fragment key={y}>
                  <rect x="10" y={y} width="7" height="11" rx="1.5" />
                  <rect x="283" y={y} width="7" height="11" rx="1.5" />
                </React.Fragment>
              ))}
            </g>
            <path d="M0 282 L300 282 L300 340 L0 340 Z" fill={pal.peakNear} />
          </>
        )}

        {/* Scene 2: VINYL — Spinning Grooved Record & Acoustic Wave Arcs */}
        {archetype === 'vinyl' && (
          <>
            <g className={unlocked ? 'vb-animate-orbit' : ''} style={{ transformOrigin: '150px 148px' }}>
              {[104, 92, 80, 68, 56].map((r, i) => (
                <circle
                  key={r}
                  cx="150"
                  cy="148"
                  r={r}
                  fill="none"
                  stroke={pal.line}
                  strokeWidth={i === 0 ? '1.1' : '0.65'}
                  strokeDasharray={i % 2 === 0 ? '42 18' : '26 24'}
                  opacity={0.18 + i * 0.04}
                />
              ))}
            </g>
            {/* Harmonic acoustic horizon wave */}
            <path
              d="M0 278 Q38 250 75 278 T150 278 T225 278 T300 278 L300 340 L0 340 Z"
              fill={pal.peakFar}
              opacity="0.85"
            />
            <path
              d="M0 294 Q50 274 100 294 T200 294 T300 294 L300 340 L0 340 Z"
              fill={pal.peakNear}
            />
          </>
        )}

        {/* Scene 3: INK — Illuminated Archival Folio, Mist Ridges & Lantern Sparks */}
        {archetype === 'ink' && (
          <>
            {stars.slice(0, 10).map((s, idx) => (
              <circle key={idx} cx={s.x} cy={s.y} r={s.r + 0.4} fill={pal.line} opacity={s.o} />
            ))}
            {/* Archival frame border + sacred folio arch */}
            <path
              d="M42 270 L42 110 A108 108 0 0 1 258 110 L258 270"
              fill="none"
              stroke={pal.line}
              strokeWidth="0.9"
              opacity="0.32"
            />
            <path
              d="M58 270 L58 118 A92 92 0 0 1 242 118 L242 270"
              fill="none"
              stroke={pal.line}
              strokeWidth="0.6"
              strokeDasharray="4 6"
              opacity="0.25"
            />
            {/* Open book horizon silhouette */}
            <path
              d="M0 272 Q75 246 150 278 Q225 246 300 272 L300 340 L0 340 Z"
              fill={pal.peakFar}
              opacity="0.9"
            />
            <path
              d="M0 292 Q75 268 150 298 Q225 268 300 292 L300 340 L0 340 Z"
              fill={pal.peakNear}
            />
          </>
        )}

        {/* Scene 4: ARCADE — Perspective Retro Horizon Grid & Isometric Shards */}
        {archetype === 'arcade' && (
          <>
            {/* Horizon glow line */}
            <line x1="0" y1="236" x2="300" y2="236" stroke={pal.line} strokeWidth="1" opacity="0.45" />
            {/* Perspective synth grid floor */}
            <g stroke={pal.line} strokeWidth="0.65" opacity="0.25">
              {[252, 268, 288, 312].map((y) => (
                <line key={y} x1="0" y1={y} x2="300" y2={y} />
              ))}
              {[-120, -60, 0, 60, 120, 180, 240, 300, 360, 420].map((x) => (
                <line key={x} x1="150" y1="236" x2={x} y2="340" />
              ))}
            </g>
            {/* Floating geometric diamond reticle */}
            <g className={unlocked ? 'vb-animate-orbit-rev' : ''} style={{ transformOrigin: '150px 142px' }}>
              <rect
                x="88"
                y="80"
                width="124"
                height="124"
                fill="none"
                stroke={pal.line}
                strokeWidth="0.8"
                opacity="0.32"
                transform="rotate(45 150 142)"
              />
              <rect
                x="102"
                y="94"
                width="96"
                height="96"
                fill="none"
                stroke={pal.line}
                strokeWidth="0.7"
                strokeDasharray="6 6"
                opacity="0.28"
              />
            </g>
          </>
        )}

        {/* Scene 5: HORIZON — Monolith Peaks, Eclipse Sun & Meridian Arcs */}
        {archetype === 'horizon' && (
          <>
            {stars.map((s, idx) => (
              <circle key={idx} cx={s.x} cy={s.y} r={s.r} fill={pal.line} opacity={s.o} />
            ))}
            <g className={unlocked ? 'vb-animate-orbit' : ''} style={{ transformOrigin: '150px 148px' }}>
              <circle cx="150" cy="148" r="94" fill="none" stroke={pal.line} strokeWidth="0.7" strokeDasharray="3 7" opacity="0.34" />
              <circle cx="244" cy="148" r="2.2" fill={pal.line} opacity="0.72" />
            </g>
            <path
              d="M0 262 L46 232 L98 250 L150 218 L206 248 L258 226 L300 256 L300 340 L0 340 Z"
              fill={pal.peakFar}
              opacity="0.88"
            />
            <path
              d="M0 290 L68 268 L112 282 L150 258 L194 282 L242 266 L300 294 L300 340 L0 340 Z"
              fill={pal.peakNear}
            />
            <path
              d="M108 340 L118 264 L182 264 L192 340 Z"
              fill="#0a0c11"
              stroke={pal.line}
              strokeOpacity="0.2"
              strokeWidth="0.9"
            />
          </>
        )}

        {/* Scene 6: CELESTIAL — Connected Star Constellation & Dual Astrolabe Rings */}
        {archetype === 'celestial' && (
          <>
            {/* Connected constellation lines */}
            <polyline
              points={stars
                .slice(0, 7)
                .map((s) => `${s.x},${s.y}`)
                .join(' ')}
              fill="none"
              stroke={pal.line}
              strokeWidth="0.6"
              opacity="0.24"
            />
            {stars.map((s, idx) => (
              <circle key={idx} cx={s.x} cy={s.y} r={s.r} fill={pal.line} opacity={s.o} />
            ))}
            <g className={unlocked ? 'vb-animate-orbit' : ''} style={{ transformOrigin: '150px 148px' }}>
              <circle cx="150" cy="148" r="98" fill="none" stroke={pal.line} strokeWidth="0.65" strokeDasharray="4 8" opacity="0.34" />
              <circle cx="248" cy="148" r="2.4" fill={pal.line} opacity="0.78" />
            </g>
            <g className={unlocked ? 'vb-animate-orbit-rev' : ''} style={{ transformOrigin: '150px 148px' }}>
              <circle cx="150" cy="148" r="72" fill="none" stroke={pal.line} strokeWidth="0.8" strokeDasharray="18 9" opacity="0.3" />
              <circle cx="78" cy="148" r="1.9" fill={pal.line} opacity="0.7" />
            </g>
            <path
              d="M0 282 L90 256 L150 272 L212 252 L300 284 L300 340 L0 340 Z"
              fill={pal.peakNear}
            />
          </>
        )}
      </svg>

      {/* Subtle Architectural Engraved Frame + Phase Crest */}
      <div
        className="pointer-events-none absolute inset-2 z-10 border"
        style={{
          borderColor: unlocked ? `${pal.line}33` : `${pal.line}22`,
          borderStyle: unlocked ? 'solid' : 'dashed',
          borderRadius: '6px',
        }}
      />
      {phase && phase >= 1 && phase <= 5 ? (
        <div
          className="pointer-events-none absolute left-3.5 top-3 z-20 font-display text-[11px] font-semibold tracking-[0.18em]"
          style={{ color: unlocked ? pal.line : `${pal.line}b8` }}
        >
          {PHASE_ROMAN[phase]}
        </div>
      ) : null}

      {/* Floating Emblem Centerpiece */}
      <div
        className={`relative z-10 flex h-full w-full items-center justify-center pb-8 ${
          unlocked ? 'vb-animate-drift' : 'opacity-90'
        }`}
      >
        <TrophyEmblem
          emblemKey={emblemKey}
          tier={tier}
          unlocked={unlocked}
          size={large ? 112 : 76}
        />
      </div>

      {/* Animated Foil Sweep on Unlocked Cards */}
      {unlocked && (
        <div
          className="vb-foil-sweep pointer-events-none absolute inset-y-0 w-1/3"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 50%, transparent 100%)',
          }}
        />
      )}

      {/* Bottom Vignette */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
        style={{
          background:
            'linear-gradient(to top, rgba(10,12,16,0.98) 0%, rgba(10,12,16,0.5) 55%, transparent 100%)',
        }}
      />
    </div>
  );
};
