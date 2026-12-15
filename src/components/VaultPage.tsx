import React, { useMemo, useState } from 'react';
import { Lock, Plus, Search, Trash2, Volume2, VolumeX } from 'lucide-react';
import { evaluateAchievements, uid } from '../lib/core';
import {
  MEDIA_TYPES,
  type AchievementResult,
  type CustomAchievementRule,
  type CustomRuleMetric,
  type MediaType,
  type RarityTier,
  type VastboundState,
} from '../types/vastbound';
import { TrophyCardArt } from './TrophyCardArt';

interface VaultPageProps {
  state: VastboundState;
  onAddCustomRule: (rule: CustomAchievementRule) => void;
  onDeleteCustomRule: (id: string) => void;
  onPreviewCeremony: (ach: AchievementResult) => void;
  onToggleSound: () => void;
}

const TIERS: Array<RarityTier | 'All'> = ['All', 'Common', 'Rare', 'Epic', 'Legendary'];

const TIER_TEXT: Record<RarityTier, string> = {
  Common: '#b8c4d6',
  Rare: '#7cc4ff',
  Epic: '#cca3ff',
  Legendary: '#f5cc6c',
};

export const VaultPage: React.FC<VaultPageProps> = ({
  state,
  onAddCustomRule,
  onDeleteCustomRule,
  onPreviewCeremony,
  onToggleSound,
}) => {
  const soundOn = state.settings.soundEffects !== false;
  const trophyMedia = state.settings.trophyMedia || {};
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<RarityTier | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [sortBy, setSortBy] = useState<'unlocked-first' | 'rarity' | 'progress'>('unlocked-first');
  const [showBuilder, setShowBuilder] = useState(false);

  // Custom rule builder form
  const [ruleName, setRuleName] = useState('');
  const [ruleDesc, setRuleDesc] = useState('');
  const [ruleTier, setRuleTier] = useState<RarityTier>('Rare');
  const [ruleMetric, setRuleMetric] = useState<CustomRuleMetric>('completed_by_type');
  const [ruleType, setRuleType] = useState<MediaType>('Anime');
  const [ruleGoal, setRuleGoal] = useState('5');

  const allAchievements = useMemo(() => evaluateAchievements(state), [state]);
  const unlockedCount = useMemo(() => allAchievements.filter((a) => a.unlocked).length, [allAchievements]);

  const rarityWeight: Record<RarityTier, number> = {
    Legendary: 4,
    Epic: 3,
    Rare: 2,
    Common: 1,
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAchievements
      .filter((a) => {
        if (tierFilter !== 'All' && a.tier !== tierFilter) return false;
        if (statusFilter === 'unlocked' && !a.unlocked) return false;
        if (statusFilter === 'locked' && a.unlocked) return false;
        if (q && !`${a.name} ${a.description} ${a.hint}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rarity') return rarityWeight[b.tier] - rarityWeight[a.tier];
        if (sortBy === 'progress') return b.progress / b.goal - a.progress / a.goal;
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        return rarityWeight[b.tier] - rarityWeight[a.tier];
      });
  }, [allAchievements, tierFilter, statusFilter, search, sortBy]);

  const featuredProgress = useMemo(
    () =>
      allAchievements
        .filter((a) => !a.unlocked)
        .sort((a, b) => b.progress / b.goal - a.progress / a.goal)
        .slice(0, 6),
    [allAchievements]
  );

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    const goalNum = Math.max(1, Math.min(10000, Math.round(Number(ruleGoal) || 1)));
    onAddCustomRule({
      id: uid('rule'),
      name: ruleName.trim(),
      description: ruleDesc.trim() || 'A personal milestone crafted for your archive.',
      tier: ruleTier,
      metric: ruleMetric,
      targetType: ruleMetric === 'completed_by_type' ? ruleType : undefined,
      goal: goalNum,
      createdAt: new Date().toISOString(),
    });
    setRuleName('');
    setRuleDesc('');
    setShowBuilder(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            Trophy Vault
          </h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            <span className="font-mono-num text-[var(--vb-text)]">{unlockedCount}</span> of{' '}
            <span className="font-mono-num text-[var(--vb-text)]">{allAchievements.length}</span> handcrafted living
            vector seals unlocked. Click any card to inspect it in 3D foil view.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleSound}
            title={soundOn ? 'Mute unlock chimes' : 'Enable unlock chimes'}
            className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> : <VolumeX className="h-3.5 w-3.5" />}
            {soundOn ? 'Chimes on' : 'Chimes off'}
          </button>
          <button
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <Plus className="h-4 w-4" />
            {showBuilder ? 'Close rule builder' : 'Author custom seal'}
          </button>
        </div>
      </div>

      {/* Custom Rule Builder */}
      {showBuilder && (
        <form
          onSubmit={handleCreateRule}
          className="grid grid-cols-1 gap-4 border border-[var(--vb-accent)] bg-[var(--vb-surface)] p-5 sm:grid-cols-2"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div className="sm:col-span-2">
            <h2 className="font-display text-lg font-semibold text-[var(--vb-text)]">
              Author a Personal Record Rule
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Create your own collectible seal evaluated deterministically against your canonical library.
            </p>
          </div>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Seal name</span>
            <input
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="e.g. Studio Ghibli Pilgrimage, Winter Reader"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Rarity tier</span>
            <select
              value={ruleTier}
              onChange={(e) => setRuleTier(e.target.value as RarityTier)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              <option value="Common">Common</option>
              <option value="Rare">Rare</option>
              <option value="Epic">Epic</option>
              <option value="Legendary">Legendary</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Evidence metric</span>
            <select
              value={ruleMetric}
              onChange={(e) => setRuleMetric(e.target.value as CustomRuleMetric)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              <option value="completed_by_type">Completed worlds of a specific format</option>
              <option value="total_collected">Total worlds collected</option>
              <option value="total_completed">Total worlds completed</option>
              <option value="logged_hours">Explicitly logged hours</option>
              <option value="favorites">Favorite worlds</option>
              <option value="media_types">Distinct media formats</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            {ruleMetric === 'completed_by_type' && (
              <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                <span>Media format</span>
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as MediaType)}
                  className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                  style={{ borderRadius: '8px' }}
                >
                  {MEDIA_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Target count</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={ruleGoal}
                onChange={(e) => setRuleGoal(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
          </div>

          <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Story / Flavor text</span>
            <input
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              placeholder="A short inscription for your collectible card…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              Forge seal
            </button>
          </div>
        </form>
      )}

      {/* Search & Sort Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search records…"
            className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] py-2 pl-9 pr-3 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
            style={{ borderRadius: '8px' }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[var(--vb-surface)] border border-[var(--vb-border)] p-1" style={{ borderRadius: '8px' }}>
            {TIERS.map((tier) => (
              <button
                key={tier}
                onClick={() => setTierFilter(tier)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  tierFilter === tier
                    ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[var(--vb-surface)] border border-[var(--vb-border)] p-1" style={{ borderRadius: '8px' }}>
            {(
              [
                ['all', 'All'],
                ['unlocked', 'Earned'],
                ['locked', 'Veiled'],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[var(--vb-surface-2)] text-[var(--vb-accent)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort records"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'unlocked-first' | 'rarity' | 'progress')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="unlocked-first">Earned first</option>
            <option value="rarity">Rarity</option>
            <option value="progress">Closest to unlock</option>
          </select>
        </div>
      </div>

      {/* Closest Milestones Strip (echoes Atrium's compact top row) */}
      {featuredProgress.length > 0 && statusFilter !== 'unlocked' && !search && (
        <section className="space-y-3">
          <p className="text-xs font-medium text-[var(--vb-muted)]">Next within reach</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {featuredProgress.map((ach) => (
              <button
                key={ach.id}
                onClick={() => onPreviewCeremony(ach)}
                className="flex flex-col gap-1 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-3 text-left transition-colors hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '8px' }}
              >
                <span
                  className="font-mono-num text-[10px] tracking-[0.14em] uppercase"
                  style={{ color: TIER_TEXT[ach.tier] }}
                >
                  {ach.tier}
                </span>
                <p className="truncate text-xs font-semibold text-[var(--vb-text)]">{ach.name}</p>
                <p className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                  {ach.progress} / {ach.goal}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Atrium-Style Tall Collectible Poster-Card Grid (Unlocked Luminous vs Locked Veiled) */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-[var(--vb-border)] pb-2">
          <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">
            Collectible Seals{' '}
            <span className="ml-1 font-mono-num text-xs font-normal text-[var(--vb-muted)]">
              {unlockedCount}/{allAchievements.length}
            </span>
          </h2>
          <span className="text-xs text-[var(--vb-muted)]">100% handcrafted vector art · zero paywalls</span>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {visible.map((ach) => {
            const pct = Math.min(100, Math.round((ach.progress / ach.goal) * 100));
            return (
              <article
                key={ach.id}
                className="group relative flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--vb-border-strong)]"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <button
                  onClick={() => onPreviewCeremony(ach)}
                  className="relative aspect-[3/4] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
                >
                  <TrophyCardArt
                    emblemKey={ach.emblemKey}
                    tier={ach.tier}
                    unlocked={ach.unlocked}
                    customMediaUrl={trophyMedia[ach.id]}
                  />

                  {!ach.unlocked && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 bg-black/35 backdrop-blur-[1.5px]">
                      <Lock className="h-4 w-4 text-white/60" />
                      <span className="font-mono-num text-[10px] text-white/70">
                        {ach.progress}/{ach.goal}
                      </span>
                    </div>
                  )}

                  {/* Centered Rarity Label on bottom edge of art */}
                  <div className="absolute inset-x-0 bottom-2 z-20 flex justify-center">
                    <span
                      className="font-mono-num text-[9px] font-semibold tracking-[0.2em] uppercase"
                      style={{ color: ach.unlocked ? TIER_TEXT[ach.tier] : 'rgba(255,255,255,0.45)' }}
                    >
                      {ach.tier}
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                  <button
                    onClick={() => onPreviewCeremony(ach)}
                    className="truncate text-left font-display text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                  >
                    {ach.name}
                  </button>
                  <p className="text-[11px] leading-snug text-[var(--vb-muted)] line-clamp-2">
                    {ach.unlocked ? ach.description : ach.hint}
                  </p>

                  <div className="mt-auto flex items-center justify-between pt-2">
                    {ach.unlocked ? (
                      <button
                        onClick={() => onPreviewCeremony(ach)}
                        className="font-mono-num text-[10px] font-medium text-[var(--vb-accent)] hover:underline uppercase tracking-wider"
                      >
                        Inspect 3D
                      </button>
                    ) : (
                      <div className="flex w-full items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                          <div
                            className="h-full rounded-full bg-[var(--vb-accent)]/70"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[10px] text-[var(--vb-muted)]">{pct}%</span>
                      </div>
                    )}

                    {ach.isCustom && (
                      <button
                        onClick={() => onDeleteCustomRule(ach.id)}
                        aria-label={`Delete custom seal ${ach.name}`}
                        className="ml-2 text-[var(--vb-muted)] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
