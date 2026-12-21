import type { RarityTier } from '../types/vastbound';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

const TIER_CHORDS: Record<RarityTier, number[]> = {
  Common: [523.25, 659.25], // C5 -> E5
  Rare: [440, 554.37, 659.25], // A4 -> C#5 -> E5
  Epic: [392, 493.88, 587.33, 783.99], // G4 -> B4 -> D5 -> G5
  Legendary: [329.63, 440, 554.37, 659.25, 880], // warm radiant A-maj9 arpeggio
  Mythic: [293.66, 440, 554.37, 659.25, 880, 1108.73], // luminous celestial D-maj9/A cascade
};

/**
 * Restrained handcrafted Web Audio API chime for trophy ceremonies & milestones.
 * Zero external sound files, completely silent when disabled.
 */
export function playTrophyChime(tier: RarityTier, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = TIER_CHORDS[tier] || TIER_CHORDS.Common;
  const now = ctx.currentTime;

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.085;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tier === 'Legendary' || tier === 'Mythic' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.065, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.7);
  });
}

/**
 * Tactile archival wax-stamp / timer-complete soft chime.
 */
export function playStampSound(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);

  const bell = ctx.createOscillator();
  const bellGain = ctx.createGain();
  bell.type = 'triangle';
  bell.frequency.setValueAtTime(587.33, now + 0.06);
  bellGain.gain.setValueAtTime(0.0001, now + 0.06);
  bellGain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
  bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

  bell.connect(bellGain);
  bellGain.connect(ctx.destination);
  bell.start(now + 0.06);
  bell.stop(now + 0.52);
}
