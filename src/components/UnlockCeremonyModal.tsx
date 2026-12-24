import React, { useEffect, useRef, useState } from 'react';
import { Film, Lock, RotateCcw, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { playTrophyChime } from '../lib/sound';
import { TIER_XP } from '../lib/vaultRewards';
import type { AchievementResult } from '../types/vastbound';
import { TrophyCardArt } from './TrophyCardArt';

interface UnlockCeremonyModalProps {
  achievement: AchievementResult;
  customMediaUrl?: string;
  soundEnabled?: boolean;
  onAttachMedia?: (achievementId: string, mediaUrl: string) => void;
  onToggleSound?: () => void;
  onClose: () => void;
}

const TIER_ACCENT: Record<AchievementResult['tier'], string> = {
  Common: '#b8c4d6',
  Rare: '#7cc4ff',
  Epic: '#cca3ff',
  Legendary: '#f5cc6c',
  Mythic: '#ff96bc',
};

export const UnlockCeremonyModal: React.FC<UnlockCeremonyModalProps> = ({
  achievement,
  customMediaUrl,
  soundEnabled = true,
  onAttachMedia,
  onToggleSound,
  onClose,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35, active: false });
  const [attachError, setAttachError] = useState('');

  useEffect(() => {
    if (achievement.unlocked) {
      playTrophyChime(achievement.tier, soundEnabled);
    }
  }, [achievement.id, achievement.unlocked, achievement.tier, soundEnabled]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 20;
    const rx = (0.5 - py) * 18;
    setTilt({ rx, ry, gx: Math.round(px * 100), gy: Math.round(py * 100), active: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35, active: false });
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onAttachMedia) return;
    setAttachError('');
    if (file.size > 4.5 * 1024 * 1024) {
      setAttachError('Keep local clips/GIFs under 4.5 MB so your local vault stays snappy.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAttachMedia(achievement.id, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const tierColor = TIER_ACCENT[achievement.tier];
  const monthYear = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  const pct = Math.min(100, Math.round((achievement.progress / achievement.goal) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Record card: ${achievement.name}`}
      onClick={onClose}
    >
      <div className="fixed right-6 top-6 flex items-center gap-2">
        {onToggleSound && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute trophy chimes' : 'Enable trophy chimes'}
            title={soundEnabled ? 'Chimes on' : 'Chimes muted'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75 hover:bg-white/15 hover:text-white transition-colors"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Close card viewer"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75 hover:bg-white/15 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 3D Perspective Stage */}
      <div
        className="flex flex-col items-center gap-4"
        style={{ perspective: '1100px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={cardRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="relative flex w-[min(88vw,360px)] flex-col overflow-hidden rounded-[22px] border border-white/20 bg-[#0b0d12] shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.active ? 1.015 : 1})`,
            transition: tilt.active
              ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
              : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
            transformStyle: 'preserve-3d',
            boxShadow: achievement.unlocked
              ? `0 28px 80px rgba(0,0,0,0.8), 0 0 0 1px ${tierColor}44`
              : '0 28px 80px rgba(0,0,0,0.8)',
          }}
        >
          {/* Specular metallic foil highlight tracking pointer */}
          <div
            className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-200"
            style={{
              opacity: tilt.active ? 0.42 : 0.14,
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 32%, transparent 65%)`,
              mixBlendMode: 'overlay',
            }}
          />

          {/* Metallic inner bezel frame */}
          <div className="pointer-events-none absolute inset-[6px] z-20 rounded-[16px] border border-white/10" />

          {/* Upper Living Artwork / Attached Clip Stage */}
          <div className="relative h-[290px] w-full overflow-hidden">
            <TrophyCardArt
              emblemKey={achievement.emblemKey}
              tier={achievement.tier}
              unlocked={achievement.unlocked}
              phase={achievement.phase}
              customMediaUrl={customMediaUrl}
              large
            />
            {!achievement.unlocked && (
              <div className="pointer-events-none absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded bg-black/60 px-2 py-1 font-mono-num text-[10px] tracking-[0.14em] text-white/85 uppercase backdrop-blur-sm">
                <Lock className="h-3 w-3" />
                {pct}%
              </div>
            )}
          </div>

          {/* Centered Rarity & XP Plinth Divider */}
          <div className="relative z-20 -mt-3.5 flex items-center justify-center gap-2">
            <span
              className="border bg-[#0e1118] px-3.5 py-0.5 font-mono-num text-[10px] font-semibold tracking-[0.22em] uppercase"
              style={{
                borderColor: achievement.unlocked ? `${tierColor}77` : `${tierColor}44`,
                color: tierColor,
                borderRadius: '4px',
              }}
            >
              {achievement.tier}
            </span>
            <span
              className="border border-white/15 bg-[#0e1118] px-2.5 py-0.5 font-mono-num text-[10px] font-semibold tracking-[0.12em] text-amber-200 uppercase"
              style={{ borderRadius: '4px' }}
            >
              +{TIER_XP[achievement.tier]} XP
            </span>
          </div>

          {/* Lower Editorial Card Metadata */}
          <div className="relative z-20 flex flex-1 flex-col gap-3.5 px-6 pb-6 pt-5 text-left">
            <div className="space-y-1">
              <p className="font-mono-num text-[10px] tracking-[0.16em] text-[#8d96aa] uppercase">
                {achievement.phaseLabel || 'Archive Seal'}
                {achievement.category ? ` · ${achievement.category}` : ''}
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#f5f3ee]">
                {achievement.name}
              </h2>
              <p className="text-sm leading-relaxed text-[#a6aebf]">{achievement.description}</p>
            </div>

            <div className="border-l-2 pl-3 space-y-0.5" style={{ borderColor: tierColor }}>
              <p className="font-mono-num text-[10px] tracking-[0.16em] text-[#6d768a] uppercase">
                {achievement.unlocked ? 'Unlocked by' : 'To unlock'}
              </p>
              <p className="text-xs font-medium leading-relaxed text-[#e8ecf4]">
                {achievement.requirement || achievement.hint}
              </p>
            </div>

            {!achievement.unlocked && (
              <div className="space-y-1.5">
                <div className="flex justify-between font-mono-num text-[11px] text-[#949db0]">
                  <span>Current evidence</span>
                  <span>
                    {achievement.progress} / {achievement.goal}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: tierColor }}
                  />
                </div>
              </div>
            )}

            <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-3.5 font-mono-num text-[10px] tracking-[0.14em] text-[#7e879b] uppercase">
              <span>{customMediaUrl ? 'Custom Media Loop' : achievement.isCustom ? 'Custom Seal' : 'Archive Record'}</span>
              <span>{achievement.unlocked ? `Unlocked ${monthYear}` : `${pct}% Complete`}</span>
            </div>
          </div>
        </div>

        {/* Custom Local Clip / GIF / Poster Attachment Bar (User's own media — zero paywall) */}
        {onAttachMedia && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-white/85 hover:bg-white/15 transition-colors"
            >
              {customMediaUrl ? <Film className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
              {customMediaUrl ? 'Swap attached clip / GIF' : 'Attach your own clip, GIF, or cover'}
            </button>
            {customMediaUrl && (
              <button
                onClick={() => onAttachMedia(achievement.id, '')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-white/65 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" /> Vector art
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,image/gif,image/png,image/jpeg,image/webp"
              hidden
              onChange={handleLocalFile}
            />
          </div>
        )}

        {attachError && <p className="text-xs text-red-300">{attachError}</p>}
        <p className="text-xs text-white/50">Move your cursor across the card to tilt the metallic foil seal</p>
      </div>
    </div>
  );
};
