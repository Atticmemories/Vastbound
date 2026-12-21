import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Lock, Plus, Search, Trash2, Volume2, VolumeX } from 'lucide-react';
import { TROPHY_PHASES, evaluateAchievements, uid } from '../lib/core';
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

const TIERS: Array<RarityTier | 'All'> = ['All', 'Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const TIER_ORDER: RarityTier[] = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];

const TIER_TEXT: Record<RarityTier, string> = {
  Common: '#b8c4d6',
  Rare: '#7cc4ff',
  Epic: '#cca3ff',
  Legendary: '#f5cc6c',
  Mythic: '#ff96bc',
};

const TIER_BORDER: Record<RarityTier, string> = {
  Common: 'rgba(184, 196, 214, 0.25)',
  Rare: 'rgba(92, 169, 230, 0.38)',
  Epic: 'rgba(176, 124, 232, 0.42)',
  Legendary: 'rgba(224, 169, 59, 0.5)',
  Mythic: 'rgba(240, 108, 155, 0.58)',
};

const RARITY_WEIGHT: Record<RarityTier, number> = {
  Mythic: 5,
  Legendary: 4,
  Epic: 3,
  Rare: 2,
  Common: 1,
};

type SortMode = 'phase' | 'unlocked-first' | 'rarity' | 'progress';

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
  const [phaseFilter, setPhaseFilter] = useState<number | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [sortBy, setSortBy] = useState<SortMode>('phase');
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

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of allAchievements) {
      if (a.category) set.add(a.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [allAchievements]);

  const tierStats = useMemo(() => {
    return TIER_ORDER.map((tier) => {
      const subset = allAchievements.filter((a) => a.tier === tier);
      return {
        tier,
        total: subset.length,
        earned: subset.filter((a) => a.unlocked).length,
      };
    });
  }, [allAchievements]);

  const phaseStats = useMemo(() => {
    return TROPHY_PHASES.map((meta) => {
      const subset = allAchievements.filter((a) => a.phase === meta.phase);
      return {
        ...meta,
        total: subset.length,
        earned: subset.filter((a) => a.unlocked).length,
      };
    });
  }, [allAchievements]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAchievements
      .filter((a) => {
        if (tierFilter !== 'All' && a.tier !== tierFilter) return false;
        if (phaseFilter !== 'All' && (a.phase ?? 0) !== phaseFilter) return false;
        if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
        if (statusFilter === 'unlocked' && !a.unlocked) return false;
        if (statusFilter === 'locked' && a.unlocked) return false;
        if (
          q &&
          !`${a.name} ${a.description} ${a.hint} ${a.requirement || ''} ${a.category || ''} ${a.phaseLabel || ''}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rarity') return RARITY_WEIGHT[b.tier] - RARITY_WEIGHT[a.tier];
        if (sortBy === 'progress') return b.progress / b.goal - a.progress / a.goal;
        if (sortBy === 'unlocked-first') {
          if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
          return RARITY_WEIGHT[b.tier] - RARITY_WEIGHT[a.tier];
        }
        // 'phase'
        const pa = a.phase && a.phase > 0 ? a.phase : 99;
        const pb = b.phase && b.phase > 0 ? b.phase : 99;
        if (pa !== pb) return pa - pb;
        return RARITY_WEIGHT[a.tier] - RARITY_WEIGHT[b.tier];
      });
  }, [allAchievements, tierFilter, phaseFilter, categoryFilter, statusFilter, search, sortBy]);

  const featuredProgress = useMemo(
    () =>
      allAchievements
        .filter((a) => !a.unlocked && a.progress > 0)
        .sort((a, b) => b.progress / b.goal - a.progress / a.goal)
        .slice(0, 5),
    [allAchievements]
  );

  const groupedByPhase = useMemo(() => {
    const groups: Array<{
      key: string;
      phase: number;
      roman: string;
      label: string;
      subtitle: string;
      items: AchievementResult[];
      earned: number;
    }> = [];

    for (const meta of TROPHY_PHASES) {
      const items = visible.filter((a) => a.phase === meta.phase);
      if (items.length > 0) {
        groups.push({
          key: `phase-${meta.phase}`,
          phase: meta.phase,
          roman: meta.roman,
          label: meta.label,
          subtitle: meta.subtitle,
          items,
          earned: items.filter((a) => a.unlocked).length,
        });
      }
    }

    const customItems = visible.filter((a) => a.isCustom || !a.phase);
    if (customItems.length > 0) {
      groups.push({
        key: 'phase-custom',
        phase: 0,
        roman: '✦',
        label: 'Custom Seals',
        subtitle: 'Personal milestones forged directly by you.',
        items: customItems,
        earned: customItems.filter((a) => a.unlocked).length,
      });
    }

    return groups;
  }, [visible]);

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

  const renderCard = (ach: AchievementResult) => {
    const pct = Math.min(100, Math.round((ach.progress / ach.goal) * 100));
    const reqText = ach.requirement || ach.hint;
    return (
      <article
        key={ach.id}
        className="group relative flex flex-col overflow-hidden border bg-[var(--vb-surface)] transition-all duration-200 hover:-translate-y-0.5"
        style={{
          borderRadius: 'var(--vb-radius)',
          borderColor: ach.unlocked ? TIER_BORDER[ach.tier] : 'var(--vb-border)',
        }}
      >
        <button
          onClick={() => onPreviewCeremony(ach)}
          className="relative aspect-[4/5] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
        >
          <TrophyCardArt
            emblemKey={ach.emblemKey}
            tier={ach.tier}
            unlocked={ach.unlocked}
            phase={ach.phase}
            customMediaUrl={trophyMedia[ach.id]}
          />

          {/* Crisp top-right status glyph (no muddy full-card blur!) */}
          <div className="pointer-events-none absolute right-3 top-2.5 z-20 flex items-center gap-1.5">
            {!ach.unlocked ? (
              <span className="inline-flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 font-mono-num text-[10px] text-white/80 backdrop-blur-sm">
                <Lock className="h-2.5 w-2.5" />
                {ach.progress}/{ach.goal}
              </span>
            ) : (
              <span
                className="rounded px-1.5 py-0.5 font-mono-num text-[9px] font-semibold uppercase tracking-[0.14em]"
                style={{
                  backgroundColor: 'rgba(10,12,16,0.72)',
                  color: TIER_TEXT[ach.tier],
                  border: `1px solid ${TIER_BORDER[ach.tier]}`,
                }}
              >
                Earned
              </span>
            )}
          </div>

          {/* Bottom rarity & category plinth inside art */}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex items-center justify-between px-3">
            <span
              className="font-mono-num text-[9px] font-semibold tracking-[0.18em] uppercase"
              style={{ color: TIER_TEXT[ach.tier] }}
            >
              {ach.tier}
            </span>
            {ach.category && (
              <span className="font-mono-num text-[9px] tracking-[0.12em] text-white/60 uppercase">
                {ach.category}
              </span>
            )}
          </div>
        </button>

        <div className="flex flex-1 flex-col gap-2 p-3.5">
          <button
            onClick={() => onPreviewCeremony(ach)}
            className="text-left font-display text-sm font-semibold leading-snug text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
          >
            {ach.name}
          </button>

          {/* Explicit Unlock Requirement — Always Visible */}
          <div
            className="border-l-2 pl-2.5 text-[11px] leading-snug"
            style={{ borderColor: ach.unlocked ? TIER_TEXT[ach.tier] : 'var(--vb-border-strong)' }}
          >
            <span className="block font-mono-num text-[9px] uppercase tracking-[0.14em] text-[var(--vb-muted)]">
              {ach.unlocked ? 'Unlocked by' : 'To unlock'}
            </span>
            <span className="text-[var(--vb-text)]/90">{reqText}</span>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--vb-muted)] line-clamp-2">
            {ach.description}
          </p>

          <div className="mt-auto flex items-center justify-between pt-2">
            {ach.unlocked ? (
              <button
                onClick={() => onPreviewCeremony(ach)}
                className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] hover:underline"
                style={{ color: TIER_TEXT[ach.tier] }}
              >
                Inspect 3D foil
              </button>
            ) : (
              <div className="flex w-full items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: TIER_TEXT[ach.tier] }}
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
  };

  const overallPct = allAchievements.length > 0 ? Math.round((unlockedCount / allAchievements.length) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Header + Tier Breakdown */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
              Trophy Vault
            </h1>
            <p className="mt-1 text-sm text-[var(--vb-muted)]">
              <span className="font-mono-num text-[var(--vb-text)]">{unlockedCount}</span> of{' '}
              <span className="font-mono-num text-[var(--vb-text)]">{allAchievements.length}</span> seals unlocked (
              <span className="font-mono-num text-[var(--vb-text)]">{overallPct}%</span>) across five progression
              phases. Every trophy clearly lists what unlocks it.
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

        {/* Rarity Breakdown Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tierStats.map(({ tier, earned, total }) => {
            const active = tierFilter === tier;
            const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
            return (
              <button
                key={tier}
                onClick={() => setTierFilter((prev) => (prev === tier ? 'All' : tier))}
                className="flex flex-col gap-2 border bg-[var(--vb-surface)] p-3.5 text-left transition-colors hover:bg-[var(--vb-surface-2)]/60"
                style={{
                  borderRadius: '10px',
                  borderColor: active ? TIER_TEXT[tier] : 'var(--vb-border)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em]"
                    style={{ color: TIER_TEXT[tier] }}
                  >
                    {tier}
                  </span>
                  <span className="font-mono-num text-xs text-[var(--vb-text)]">
                    {earned}/{total}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: TIER_TEXT[tier] }}
                  />
                </div>
              </button>
            );
          })}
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
              {TIER_ORDER.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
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
              <option value="completed_by_type">Completed titles of a specific format</option>
              <option value="total_collected">Total titles in library</option>
              <option value="total_completed">Total titles completed</option>
              <option value="logged_hours">Optional logged hours (sessions/timer)</option>
              <option value="favorites">Favorite titles</option>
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
              placeholder="A short inscription for your card…"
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

      {/* Phase Progression Strip */}
      <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setPhaseFilter('All')}
          className={`relative flex shrink-0 flex-col justify-center overflow-hidden border px-4 py-2.5 text-left transition-colors ${
            phaseFilter === 'All'
              ? 'border-[var(--vb-accent)] text-[var(--vb-accent)]'
              : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
          }`}
          style={{ borderRadius: '8px' }}
        >
          {phaseFilter === 'All' && (
            <motion.span
              layoutId="vb-vault-phase-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 bg-[var(--vb-accent-soft)]"
              style={{ borderRadius: '7px' }}
            />
          )}
          <span className="relative z-10 font-mono-num text-[10px] uppercase tracking-[0.14em]">All Phases</span>
          <span className="relative z-10 mt-0.5 text-xs font-semibold text-[var(--vb-text)]">
            {unlockedCount}/{allAchievements.length} earned
          </span>
        </button>

        {phaseStats.map((ps) => {
          const active = phaseFilter === ps.phase;
          const pct = ps.total > 0 ? Math.round((ps.earned / ps.total) * 100) : 0;
          return (
            <button
              key={ps.phase}
              onClick={() => setPhaseFilter(active ? 'All' : ps.phase)}
              className={`relative flex min-w-[160px] shrink-0 flex-col gap-1.5 overflow-hidden border px-3.5 py-2.5 text-left transition-colors ${
                active
                  ? 'border-[var(--vb-accent)]'
                  : 'border-[var(--vb-border)] bg-[var(--vb-surface)] hover:border-[var(--vb-border-strong)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              {active && (
                <motion.span
                  layoutId="vb-vault-phase-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 bg-[var(--vb-accent-soft)]"
                  style={{ borderRadius: '7px' }}
                />
              )}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="font-display text-xs font-semibold text-[var(--vb-text)]">
                  Phase {ps.roman}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                  {ps.earned}/{ps.total}
                </span>
              </div>
              <span className="relative z-10 truncate text-[11px] text-[var(--vb-muted)]">{ps.shortLabel}</span>
              <div className="relative z-10 h-1 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                <div
                  className="vb-bar-fill h-full rounded-full bg-[var(--vb-accent)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Search, Rarity, Category, Status & Sort Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, requirement, category, phase…"
            className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] py-2 pl-9 pr-3 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
            style={{ borderRadius: '8px' }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All categories' : cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by rarity"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as RarityTier | 'All')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            {TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier === 'All' ? 'All rarities' : tier}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-1" style={{ borderRadius: '8px' }}>
            {(
              [
                ['all', 'All'],
                ['unlocked', 'Earned'],
                ['locked', 'Locked'],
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
            aria-label="Sort trophies"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="phase">By phase</option>
            <option value="unlocked-first">Earned first</option>
            <option value="rarity">Rarity</option>
            <option value="progress">Closest to unlock</option>
          </select>
        </div>
      </div>

      {/* Next Within Reach Strip */}
      {featuredProgress.length > 0 && statusFilter !== 'unlocked' && !search && phaseFilter === 'All' && (
        <section className="space-y-3">
          <p className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[var(--vb-muted)]">
            Closest to unlocking
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {featuredProgress.map((ach) => {
              const pct = Math.min(100, Math.round((ach.progress / ach.goal) * 100));
              return (
                <button
                  key={ach.id}
                  onClick={() => onPreviewCeremony(ach)}
                  className="flex flex-col gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-3 text-left transition-colors hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono-num text-[10px] uppercase tracking-[0.14em]"
                      style={{ color: TIER_TEXT[ach.tier] }}
                    >
                      {ach.tier}
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                      {ach.progress}/{ach.goal}
                    </span>
                  </div>
                  <p className="truncate text-xs font-semibold text-[var(--vb-text)]">{ach.name}</p>
                  <p className="truncate text-[11px] text-[var(--vb-muted)]">{ach.requirement || ach.hint}</p>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: TIER_TEXT[ach.tier] }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Trophy Grid: Grouped by Phase Chapters OR flat sorted view */}
      {visible.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-2 border border-dashed border-[var(--vb-border-strong)] py-16 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <p className="font-display text-lg text-[var(--vb-text)]">No trophies match these filters</p>
          <button
            onClick={() => {
              setSearch('');
              setTierFilter('All');
              setPhaseFilter('All');
              setCategoryFilter('All');
              setStatusFilter('all');
            }}
            className="text-xs font-medium text-[var(--vb-accent)] hover:underline"
          >
            Reset vault filters
          </button>
        </div>
      ) : sortBy === 'phase' ? (
        <div className="space-y-10">
          {groupedByPhase.map((group) => {
            const pct = group.items.length > 0 ? Math.round((group.earned / group.items.length) * 100) : 0;
            return (
              <section key={group.key} className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--vb-border)] pb-3">
                  <div className="space-y-0.5">
                    <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">
                      {group.label}
                    </h2>
                    <p className="text-xs text-[var(--vb-muted)]">{group.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-3 min-w-[160px]">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                      <div
                        className="h-full rounded-full bg-[var(--vb-accent)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-[var(--vb-text)] whitespace-nowrap">
                      {group.earned}/{group.items.length}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {group.items.map(renderCard)}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {visible.map(renderCard)}
        </div>
      )}
    </div>
  );
};
