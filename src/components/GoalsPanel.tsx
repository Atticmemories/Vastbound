import React, { useMemo, useState } from 'react';
import { Plus, Target, Trash2 } from 'lucide-react';
import { estimateItemMinutes, uid } from '../lib/core';
import {
  MEDIA_TYPES,
  type AnnualGoal,
  type GoalMetric,
  type MediaType,
  type VastboundState,
} from '../types/vastbound';

interface GoalsPanelProps {
  state: VastboundState;
  onAddGoal: (goal: AnnualGoal) => void;
  onDeleteGoal: (id: string) => void;
}

export function evaluateGoalProgress(state: VastboundState, goal: AnnualGoal): { current: number; pct: number; unit: string } {
  const yearPrefix = String(goal.year);
  if (goal.metric === 'logged_hours') {
    const manualByItem = new Map<string, number>();
    for (const e of state.events) {
      if (e.action === 'session' && e.at.startsWith(yearPrefix) && e.minutes) {
        manualByItem.set(e.itemId, (manualByItem.get(e.itemId) || 0) + e.minutes);
      }
    }
    let mins = 0;
    for (const item of state.items) {
      const manual = manualByItem.get(item.id) || 0;
      const inYear =
        manual > 0 ||
        (item.completedAt || '').startsWith(yearPrefix) ||
        (item.updatedAt || '').startsWith(yearPrefix);
      if (inYear) {
        mins += estimateItemMinutes(item, manual).minutes;
      }
    }
    const hrs = Number((mins / 60).toFixed(1));
    return {
      current: hrs,
      pct: Math.min(100, Math.round((hrs / Math.max(1, goal.target)) * 100)),
      unit: 'hrs',
    };
  }

  if (goal.metric === 'collected_total') {
    const count = state.items.filter((i) => i.createdAt.startsWith(yearPrefix)).length;
    return {
      current: count,
      pct: Math.min(100, Math.round((count / Math.max(1, goal.target)) * 100)),
      unit: 'titles',
    };
  }

  if (goal.metric === 'completed_by_type') {
    const count = state.items.filter(
      (i) =>
        i.status === 'Completed' &&
        i.type === (goal.targetType || 'Book') &&
        (i.completedAt.startsWith(yearPrefix) || i.updatedAt.startsWith(yearPrefix))
    ).length;
    return {
      current: count,
      pct: Math.min(100, Math.round((count / Math.max(1, goal.target)) * 100)),
      unit: `${(goal.targetType || 'Book').toLowerCase()}s`,
    };
  }

  const completed = state.items.filter(
    (i) => i.status === 'Completed' && (i.completedAt.startsWith(yearPrefix) || i.updatedAt.startsWith(yearPrefix))
  ).length;
  return {
    current: completed,
    pct: Math.min(100, Math.round((completed / Math.max(1, goal.target)) * 100)),
    unit: 'completed',
  };
}

export const GoalsPanel: React.FC<GoalsPanelProps> = ({ state, onAddGoal, onDeleteGoal }) => {
  const currentYear = new Date().getFullYear();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState(String(currentYear));
  const [metric, setMetric] = useState<GoalMetric>('completed_by_type');
  const [targetType, setTargetType] = useState<MediaType>('Book');
  const [target, setTarget] = useState('12');

  const goals = state.goals || [];
  const evaluated = useMemo(
    () => goals.map((g) => ({ goal: g, progress: evaluateGoalProgress(state, g) })),
    [goals, state]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numTarget = Math.max(1, Math.min(5000, Math.round(Number(target) || 10)));
    const defaultTitle =
      metric === 'completed_by_type'
        ? `Finish ${numTarget} ${targetType}s`
        : metric === 'logged_hours'
          ? `Spend ${numTarget} hours in ${year}`
          : metric === 'collected_total'
            ? `Add ${numTarget} titles`
            : `Complete ${numTarget} stories`;
    onAddGoal({
      id: uid('goal'),
      title: title.trim() || defaultTitle,
      year: Number(year) || currentYear,
      metric,
      targetType: metric === 'completed_by_type' ? targetType : undefined,
      target: numTarget,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setCreating(false);
  };

  return (
    <section
      className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--vb-text)]">
            <Target className="h-4 w-4 text-[var(--vb-accent)]" /> Personal Annual Goals & Challenges
          </h3>
          <p className="text-xs text-[var(--vb-muted)]">
            Self-paced goals computed automatically from your library, runtimes, and optional manual overrides.
          </p>
        </div>
        <button
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
          style={{ borderRadius: '8px' }}
        >
          <Plus className="h-3.5 w-3.5" /> {creating ? 'Cancel' : 'New goal'}
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3 border border-[var(--vb-accent)] bg-[var(--vb-surface-2)] p-4 sm:grid-cols-2 lg:grid-cols-4"
          style={{ borderRadius: '8px' }}
        >
          <label className="space-y-1 text-xs text-[var(--vb-muted)] sm:col-span-2">
            <span>Goal label (optional)</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Read 12 Sci-Fi books, 60h Indie Games"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Metric</span>
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value as GoalMetric)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            >
              <option value="completed_by_type">Completed by format</option>
              <option value="completed_total">Total completed</option>
              <option value="logged_hours">Total hours</option>
              <option value="collected_total">Titles added</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Target</span>
              <input
                type="number"
                min={1}
                max={5000}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 font-mono-num text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Year</span>
              <input
                type="number"
                min={2000}
                max={2040}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 font-mono-num text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              />
            </label>
          </div>

          {metric === 'completed_by_type' && (
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Format</span>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as MediaType)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              >
                {MEDIA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="flex items-end justify-end sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              className="bg-[var(--vb-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '6px' }}
            >
              Add goal
            </button>
          </div>
        </form>
      )}

      {evaluated.length === 0 ? (
        <p className="text-xs text-[var(--vb-muted)]">
          No goals set yet. Create a gentle yearly reading, watching, or gaming intention above.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {evaluated.map(({ goal, progress }) => (
            <div
              key={goal.id}
              className="flex flex-col justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4"
              style={{ borderRadius: '8px' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono-num text-[10px] tracking-[0.14em] text-[var(--vb-accent)] uppercase">
                    {goal.year} · {progress.pct >= 100 ? 'Achieved' : `${progress.pct}%`}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--vb-text)]">{goal.title}</p>
                </div>
                <button
                  onClick={() => onDeleteGoal(goal.id)}
                  aria-label={`Delete goal ${goal.title}`}
                  className="text-[var(--vb-muted)] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between font-mono-num text-xs">
                  <span className="text-[var(--vb-text)] font-semibold">
                    {progress.current} / {goal.target}
                  </span>
                  <span className="text-[var(--vb-muted)]">{progress.unit}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--vb-surface)]">
                  <div
                    className="h-full rounded-full bg-[var(--vb-accent)] transition-all"
                    style={{ width: `${progress.pct}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
