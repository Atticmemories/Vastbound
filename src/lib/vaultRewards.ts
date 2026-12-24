import type {
  AchievementResult,
  AppearanceSettings,
  LockScreenTheme,
  RarityTier,
  ThemeId,
} from '../types/vastbound';

export const TIER_XP: Record<RarityTier, number> = {
  Common: 15,
  Rare: 35,
  Epic: 80,
  Legendary: 180,
  Mythic: 400,
};

export const PHASE_DIFFICULTY: Record<number, { label: string; level: number; color: string }> = {
  1: { label: 'Effortless', level: 1, color: '#9aa8bd' },
  2: { label: 'Steady', level: 2, color: '#6cbcff' },
  3: { label: 'Challenging', level: 3, color: '#c496ff' },
  4: { label: 'Formidable', level: 4, color: '#f0c259' },
  5: { label: 'Mythic', level: 5, color: '#ff89b5' },
};

export interface CuratorRank {
  rank: number;
  roman: string;
  name: string;
  titleBadge: string;
  minXp: number;
  accent: string;
  perk: string;
}

export const CURATOR_RANKS: CuratorRank[] = [
  {
    rank: 1,
    roman: 'I',
    name: 'Initiate',
    titleBadge: 'Keeper of First Sparks',
    minXp: 0,
    accent: '#9aa8bd',
    perk: 'Vault access & custom seal forging',
  },
  {
    rank: 2,
    roman: 'II',
    name: 'Chronicler',
    titleBadge: 'Steady Chronicler',
    minXp: 60,
    accent: '#6cbcff',
    perk: 'Unlocks Pewter Slate & Vault Gold Gate',
  },
  {
    rank: 3,
    roman: 'III',
    name: 'Archivist',
    titleBadge: 'Deep Archivist',
    minXp: 180,
    accent: '#86c5ff',
    perk: 'Unlocks Glacial Sapphire foil accent',
  },
  {
    rank: 4,
    roman: 'IV',
    name: 'Cinephile',
    titleBadge: 'Curator of Worlds',
    minXp: 380,
    accent: '#c496ff',
    perk: 'Unlocks Amethyst Orrery foil accent',
  },
  {
    rank: 5,
    roman: 'V',
    name: 'Canon Keeper',
    titleBadge: 'Master of the Canon',
    minXp: 700,
    accent: '#f0c259',
    perk: 'Unlocks 24K Sovereign Brass & Sakura theme',
  },
  {
    rank: 6,
    roman: 'VI',
    name: 'Grand Curator',
    titleBadge: 'Grand Vault Sovereign',
    minXp: 1200,
    accent: '#ff9ec4',
    perk: 'Unlocks Prismatic Rose foil accent',
  },
  {
    rank: 7,
    roman: 'VII',
    name: 'Mythic Sovereign',
    titleBadge: 'Mythic Archivist',
    minXp: 2000,
    accent: '#ffd580',
    perk: 'Complete prestige mastery across all phases',
  },
];

export interface VaultReward {
  id: string;
  kind: 'accent' | 'lockscreen' | 'theme' | 'title';
  name: string;
  description: string;
  requiredXp: number;
  tier: RarityTier;
  swatch?: string;
  applyPatch: Partial<AppearanceSettings>;
  isEquipped: (settings: AppearanceSettings) => boolean;
}

export const VAULT_REWARDS: VaultReward[] = [
  {
    id: 'reward-pewter-foil',
    kind: 'accent',
    name: 'Pewter Slate Foil',
    description: 'Brushed architectural silver accent across buttons, highlights, and rings.',
    requiredXp: 20,
    tier: 'Common',
    swatch: '#9aa8bd',
    applyPatch: { accent: '#9aa8bd', customHighlightColor: '#9aa8bd' },
    isEquipped: (s) => (s.accent || '').toLowerCase() === '#9aa8bd',
  },
  {
    id: 'reward-sapphire-foil',
    kind: 'accent',
    name: 'Glacial Sapphire Foil',
    description: 'Luminous ice-blue collector accent inspired by the Rare astrolabe relic.',
    requiredXp: 100,
    tier: 'Rare',
    swatch: '#58b4ff',
    applyPatch: { accent: '#58b4ff', customHighlightColor: '#58b4ff' },
    isEquipped: (s) => (s.accent || '').toLowerCase() === '#58b4ff',
  },
  {
    id: 'reward-vault-gold-lock',
    kind: 'lockscreen',
    name: 'Vault Gold Lock Gate',
    description: 'Architectural warm brass double-border trim for your sign-in lock screen.',
    requiredXp: 150,
    tier: 'Rare',
    swatch: '#d9a441',
    applyPatch: { lockScreenTheme: 'vault-gold' as LockScreenTheme },
    isEquipped: (s) => s.lockScreenTheme === 'vault-gold',
  },
  {
    id: 'reward-amethyst-foil',
    kind: 'accent',
    name: 'Amethyst Orrery Foil',
    description: 'Deep royal violet shimmer across the entire interface and hover halos.',
    requiredXp: 280,
    tier: 'Epic',
    swatch: '#b685ff',
    applyPatch: { accent: '#b685ff', customHighlightColor: '#b685ff' },
    isEquipped: (s) => (s.accent || '').toLowerCase() === '#b685ff',
  },
  {
    id: 'reward-aurora-lock',
    kind: 'lockscreen',
    name: 'Midnight Aurora Gate',
    description: 'Ambient deep indigo and emerald northern-lights backdrop for your lock screen.',
    requiredXp: 460,
    tier: 'Epic',
    swatch: '#5eead4',
    applyPatch: { lockScreenTheme: 'midnight-aurora' as LockScreenTheme },
    isEquipped: (s) => s.lockScreenTheme === 'midnight-aurora',
  },
  {
    id: 'reward-brass-foil',
    kind: 'accent',
    name: '24K Sovereign Brass',
    description: 'Hammered antique museum gold accent matching the Legendary laurel crown.',
    requiredXp: 650,
    tier: 'Legendary',
    swatch: '#e6b850',
    applyPatch: { accent: '#e6b850', customHighlightColor: '#e6b850' },
    isEquipped: (s) => (s.accent || '').toLowerCase() === '#e6b850',
  },
  {
    id: 'reward-sakura-theme',
    kind: 'theme',
    name: 'Sakura Sanctuary Theme',
    description: 'Switches the full app palette into a soft evening plum-and-blossom sanctuary.',
    requiredXp: 850,
    tier: 'Legendary',
    swatch: '#df8aa5',
    applyPatch: { theme: 'sakura' as ThemeId },
    isEquipped: (s) => s.theme === 'sakura',
  },
  {
    id: 'reward-mythic-rose',
    kind: 'accent',
    name: 'Prismatic Rose Foil',
    description: 'Ultra-rare rose-gold highlight reserved for mythic collectors.',
    requiredXp: 1200,
    tier: 'Mythic',
    swatch: '#f27da7',
    applyPatch: { accent: '#f27da7', customHighlightColor: '#f27da7' },
    isEquipped: (s) => (s.accent || '').toLowerCase() === '#f27da7',
  },
  {
    id: 'reward-title-chronicler',
    kind: 'title',
    name: 'Title: Steady Chronicler',
    description: 'Display “Steady Chronicler” as your live curator signature across Overview.',
    requiredXp: 60,
    tier: 'Common',
    applyPatch: { curatorMotto: 'Steady Chronicler' },
    isEquipped: (s) => s.curatorMotto === 'Steady Chronicler',
  },
  {
    id: 'reward-title-archivist',
    kind: 'title',
    name: 'Title: Deep Archivist',
    description: 'Display “Deep Archivist” as your live curator signature across Overview.',
    requiredXp: 180,
    tier: 'Rare',
    applyPatch: { curatorMotto: 'Deep Archivist' },
    isEquipped: (s) => s.curatorMotto === 'Deep Archivist',
  },
  {
    id: 'reward-title-canon',
    kind: 'title',
    name: 'Title: Master of the Canon',
    description: 'Display “Master of the Canon” as your live curator signature across Overview.',
    requiredXp: 700,
    tier: 'Legendary',
    applyPatch: { curatorMotto: 'Master of the Canon' },
    isEquipped: (s) => s.curatorMotto === 'Master of the Canon',
  },
  {
    id: 'reward-title-mythic',
    kind: 'title',
    name: 'Title: Mythic Sovereign',
    description: 'Crown your library with “Mythic Sovereign” on Overview and in the Vault.',
    requiredXp: 2000,
    tier: 'Mythic',
    applyPatch: { curatorMotto: 'Mythic Sovereign' },
    isEquipped: (s) => s.curatorMotto === 'Mythic Sovereign',
  },
];

export interface VaultProgression {
  totalXp: number;
  maxXp: number;
  rank: CuratorRank;
  nextRank: CuratorRank | null;
  rankPct: number;
  xpToNextRank: number;
  nextReward: VaultReward | null;
  xpToNextReward: number;
  unlockedRewardsCount: number;
}

export function computeVaultProgression(achievements: AchievementResult[]): VaultProgression {
  const totalXp = achievements.reduce((sum, a) => (a.unlocked ? sum + TIER_XP[a.tier] : sum), 0);
  const maxXp = achievements.reduce((sum, a) => sum + TIER_XP[a.tier], 0);

  let currentRank = CURATOR_RANKS[0];
  for (const r of CURATOR_RANKS) {
    if (totalXp >= r.minXp) currentRank = r;
  }
  const currentIdx = CURATOR_RANKS.findIndex((r) => r.rank === currentRank.rank);
  const nextRank = currentIdx >= 0 && currentIdx < CURATOR_RANKS.length - 1 ? CURATOR_RANKS[currentIdx + 1] : null;

  const rankSpan = nextRank ? Math.max(1, nextRank.minXp - currentRank.minXp) : 1;
  const rankPct = nextRank
    ? Math.min(100, Math.round(((totalXp - currentRank.minXp) / rankSpan) * 100))
    : 100;
  const xpToNextRank = nextRank ? Math.max(0, nextRank.minXp - totalXp) : 0;

  const sortedRewards = [...VAULT_REWARDS].sort((a, b) => a.requiredXp - b.requiredXp);
  const unlockedRewardsCount = sortedRewards.filter((r) => totalXp >= r.requiredXp).length;
  const nextReward = sortedRewards.find((r) => totalXp < r.requiredXp) || null;
  const xpToNextReward = nextReward ? Math.max(0, nextReward.requiredXp - totalXp) : 0;

  return {
    totalXp,
    maxXp,
    rank: currentRank,
    nextRank,
    rankPct,
    xpToNextRank,
    nextReward,
    xpToNextReward,
    unlockedRewardsCount,
  };
}
