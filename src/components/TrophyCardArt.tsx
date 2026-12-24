import React from 'react';
import commonRelicImg from '../assets/images/trophy_common_relic_1798120391116.jpg';
import rareRelicImg from '../assets/images/trophy_rare_relic_1798120393097.jpg';
import epicRelicImg from '../assets/images/trophy_epic_relic_1798120393618.jpg';
import legendaryRelicImg from '../assets/images/trophy_legendary_relic_1798120394974.jpg';
import mythicRelicImg from '../assets/images/trophy_mythic_relic_1798120395866.jpg';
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

const TIER_RELIC_ART: Record<RarityTier, string> = {
  Common: commonRelicImg,
  Rare: rareRelicImg,
  Epic: epicRelicImg,
  Legendary: legendaryRelicImg,
  Mythic: mythicRelicImg,
};

const TIER_STYLES: Record<RarityTier, { rim: string; glow: string; line: string }> = {
  Common: {
    rim: 'rgba(184, 196, 214, 0.34)',
    glow: 'radial-gradient(circle at 50% 44%, rgba(184, 198, 220, 0.24) 0%, transparent 62%)',
    line: '#c3cede',
  },
  Rare: {
    rim: 'rgba(104, 190, 255, 0.48)',
    glow: 'radial-gradient(circle at 50% 44%, rgba(88, 180, 255, 0.32) 0%, transparent 64%)',
    line: '#8fd0ff',
  },
  Epic: {
    rim: 'rgba(190, 140, 255, 0.52)',
    glow: 'radial-gradient(circle at 50% 44%, rgba(182, 133, 255, 0.34) 0%, transparent 64%)',
    line: '#d6b4ff',
  },
  Legendary: {
    rim: 'rgba(244, 196, 86, 0.62)',
    glow: 'radial-gradient(circle at 50% 42%, rgba(242, 190, 72, 0.38) 0%, transparent 66%)',
    line: '#f8d882',
  },
  Mythic: {
    rim: 'rgba(246, 128, 174, 0.68)',
    glow: 'radial-gradient(circle at 50% 42%, rgba(246, 128, 174, 0.42) 0%, transparent 68%)',
    line: '#ffbed7',
  },
};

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

export const TrophyCardArt: React.FC<TrophyCardArtProps> = ({
  emblemKey,
  tier,
  unlocked,
  large = false,
  phase,
  customMediaUrl,
}) => {
  const style = TIER_STYLES[tier];
  const relicUrl = TIER_RELIC_ART[tier];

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
            className={`h-full w-full object-cover ${unlocked ? '' : 'grayscale brightness-[0.5] opacity-75'}`}
          />
        ) : (
          <img
            src={customMediaUrl}
            alt=""
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${unlocked ? '' : 'grayscale brightness-[0.5] opacity-75'}`}
          />
        )}

        {unlocked && (
          <div
            className="vb-foil-sweep pointer-events-none absolute inset-y-0 w-1/3"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.18) 50%, transparent 100%)',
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
    <div className="relative h-full w-full overflow-hidden bg-[#07090d] select-none">
      {/* Generated sculptural museum relic photograph matched to tier */}
      <img
        src={relicUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={`h-full w-full object-cover transition-transform duration-700 ease-out ${
          unlocked
            ? 'brightness-[1.02] contrast-[1.05] group-hover:scale-105'
            : 'grayscale contrast-[1.15] brightness-[0.42] opacity-85 group-hover:brightness-[0.54] group-hover:scale-[1.03]'
        }`}
      />

      {/* Ambient radial spotlight / museum vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: unlocked
            ? style.glow
            : 'radial-gradient(circle at 50% 44%, rgba(255,255,255,0.06) 0%, rgba(5,7,11,0.58) 76%)',
        }}
      />

      {/* Engraved metallic architectural frame */}
      <div
        className="pointer-events-none absolute inset-2 z-10 border transition-colors"
        style={{
          borderColor: unlocked ? style.rim : 'rgba(255,255,255,0.12)',
          borderStyle: unlocked ? 'solid' : 'dashed',
          borderRadius: '6px',
        }}
      />

      {/* Phase numeral crest */}
      {phase && phase >= 1 && phase <= 5 ? (
        <div
          className="pointer-events-none absolute left-3.5 top-3 z-20 rounded bg-black/50 px-1.5 py-0.5 font-display text-[11px] font-semibold tracking-[0.18em] backdrop-blur-sm"
          style={{ color: unlocked ? style.line : 'rgba(220,226,238,0.62)' }}
        >
          {PHASE_ROMAN[phase]}
        </div>
      ) : null}

      {/* Unique tiny seal crest badge in corner so every trophy keeps its distinct identity */}
      <div
        className={`pointer-events-none absolute bottom-9 right-3 z-20 flex items-center justify-center rounded-full border bg-black/55 backdrop-blur-sm ${
          large ? 'h-12 w-12' : 'h-9 w-9'
        }`}
        style={{ borderColor: unlocked ? style.rim : 'rgba(255,255,255,0.16)' }}
      >
        <TrophyEmblem
          emblemKey={emblemKey}
          tier={tier}
          unlocked={unlocked}
          size={large ? 30 : 22}
        />
      </div>

      {/* Animated metallic foil sweep on unlocked trophies */}
      {unlocked && (
        <div
          className="vb-foil-sweep pointer-events-none absolute inset-y-0 z-10 w-1/3"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.18) 50%, transparent 100%)',
          }}
        />
      )}

      {/* Rich dark bottom vignette for razor-sharp rarity & category text */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24"
        style={{
          background:
            'linear-gradient(to top, rgba(8,10,14,0.96) 0%, rgba(8,10,14,0.68) 46%, transparent 100%)',
        }}
      />
    </div>
  );
};
