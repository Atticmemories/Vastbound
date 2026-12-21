import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AnnualChronicleModal } from './AnnualChronicleModal';
import { GoalsPanel } from './GoalsPanel';
import {
  INSIGHT_WINDOWS,
  atlasHeadline,
  computePersonalAtlas,
  exportAtlasCsv,
} from '../lib/insights';
import { INSIGHT_PANEL_META, dateOnly, formatMinutes } from '../lib/core';
import {
  MEDIA_TYPES,
  type AnnualGoal,
  type AppearanceSettings,
  type InsightPanelId,
  type MediaStatus,
  type MediaType,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';

interface InsightsPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onDeleteSession: (eventId: string) => void;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onAddGoal: (goal: AnnualGoal) => void;
  onDeleteGoal: (id: string) => void;
}

const HEATMAP_OPACITY: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0.08,
  1: 0.3,
  2: 0.55,
  3: 0.8,
  4: 1,
};

const STATUS_BAR_OPACITY: Record<MediaStatus, number> = {
  Completed: 1,
  'In progress': 0.72,
  Backlog: 0.56,
  Planning: 0.42,
  Paused: 0.28,
  Dropped: 0.16,
};

export const InsightsPage: React.FC<InsightsPageProps> = ({
  state,
  onOpenWorld,
  onDeleteSession,
  onUpdateSettings,
  onAddGoal,
  onDeleteGoal,
}) => {
  const [windowDays, setWindowDays] = useState<number>(90);
  const [category, setCategory] = useState<MediaType | 'All'>('All');
  const [editingPanels, setEditingPanels] = useState(false);
  const [chronicleYear, setChronicleYear] = useState<number | 'all' | null>(null);

  const report = useMemo(
    () => computePersonalAtlas(state, { category, days: windowDays }),
    [state, category, windowDays]
  );

  const leadStory = useMemo(
    () => atlasHeadline(report, state.settings.tone),
    [report, state.settings.tone]
  );

  const handleExportCsv = () => {
    const csv = exportAtlasCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastbound-insights-${category.toLowerCase()}-${windowDays || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const movePanel = (id: InsightPanelId, dir: -1 | 1) => {
    const order = [...state.settings.insightOrder];
    const idx = order.indexOf(id);
    const nextIdx = idx + dir;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
    onUpdateSettings({ insightOrder: order });
  };

  const togglePanel = (id: InsightPanelId) => {
    const set = new Set(state.settings.insightHidden);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onUpdateSettings({ insightHidden: Array.from(set) });
  };

  const maxWeekday = Math.max(1, ...report.weekdayMinutes.map((w) => w.minutes));
  const maxRatingCount = Math.max(1, ...report.ratingHistogram.map((r) => r.count));
  const maxDecadeCount = Math.max(1, ...report.decadeBreakdown.map((d) => d.count));

  const renderPanel = (panelId: InsightPanelId) => {
    if (state.settings.insightHidden.includes(panelId)) return null;

    switch (panelId) {
      case 'atlas':
        return (
          <section
            key={panelId}
            className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div className="space-y-2">
              <p className="font-mono-num text-[11px] tracking-[0.16em] text-[var(--vb-accent)] uppercase">
                Personal Atlas
              </p>
              <h2 className="font-display text-2xl font-semibold text-[var(--vb-text)] text-balance md:text-3xl">
                {leadStory}
              </h2>
              <p className="text-xs text-[var(--vb-muted)]">
                Calculated from each title’s runtime (or average watch, read, play, and listen time). Optional manual logs override estimates for that title.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="text-xs text-[var(--vb-muted)]">Total time</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                  {formatMinutes(report.totalMinutes)}
                </p>
                {report.deltaPercent !== null ? (
                  <p className="mt-0.5 font-mono-num text-xs text-[var(--vb-accent)]">
                    {report.deltaPercent >= 0 ? `+${report.deltaPercent}%` : `${report.deltaPercent}%`} vs prior {windowDays}d
                  </p>
                ) : (
                  <p className="mt-0.5 font-mono-num text-[11px] text-[var(--vb-muted)]">
                    {report.loggedMinutes > 0
                      ? `${formatMinutes(report.loggedMinutes)} manual · ${formatMinutes(report.estimatedMinutes)} est.`
                      : 'Runtimes & avg durations'}
                  </p>
                )}
              </div>

              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="text-xs text-[var(--vb-muted)]">Active days</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                  {report.activeDays}
                </p>
                <p className="mt-0.5 font-mono-num text-xs text-[var(--vb-muted)]">
                  Avg {report.avgSessionMinutes}m{report.sessionCount > 0 ? ` · ${report.sessionCount} logs` : ''}
                </p>
              </div>

              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="text-xs text-[var(--vb-muted)]">Titles active</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                  {report.worldsTouched}
                </p>
                <p className="mt-0.5 text-xs text-[var(--vb-muted)]">
                  {category === 'All' ? 'All formats' : category}
                </p>
              </div>

              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="text-xs text-[var(--vb-muted)]">Completion rate</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                  {report.completionRate}%
                </p>
                <p className="mt-0.5 text-xs text-[var(--vb-muted)]">Completed vs tracked</p>
              </div>

              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="text-xs text-[var(--vb-muted)]">Active streak</p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                  {report.currentStreakDays}d
                </p>
                <p className="mt-0.5 font-mono-num text-xs text-[var(--vb-muted)]">
                  Longest: {report.longestStreakDays}d
                </p>
              </div>
            </div>

            {/* Completion Funnel Stacked Bar */}
            <div className="space-y-2 border-t border-[var(--vb-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--vb-text)]">Archive status distribution</span>
                <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px] text-[var(--vb-muted)]">
                  {report.statusBreakdown
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <span key={s.status}>
                        {s.status}: <strong className="text-[var(--vb-text)]">{s.count}</strong> ({s.percent}%)
                      </span>
                    ))}
                </div>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                {report.statusBreakdown
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.status}
                      title={`${s.status}: ${s.count} (${s.percent}%)`}
                      style={{
                        width: `${Math.max(3, s.percent)}%`,
                        backgroundColor: 'var(--vb-accent)',
                        opacity: STATUS_BAR_OPACITY[s.status],
                      }}
                    />
                  ))}
              </div>
            </div>
          </section>
        );

      case 'heatmap':
        return (
          <section key={panelId} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.45fr_1fr]">
              <div
                className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                      24-Week Activity Heatmap
                    </h3>
                    <p className="text-xs text-[var(--vb-muted)]">
                      Daily watch, read, play, and listen activity across the last 168 days.
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">UTC dates</span>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div className="grid grid-flow-col grid-rows-7 gap-1 min-w-[460px]">
                    {report.heatmapCells.map((cell) => (
                      <div
                        key={cell.date}
                        title={`${cell.date}: ${formatMinutes(cell.minutes)}`}
                        className="h-3.5 w-3.5 rounded-[3px]"
                        style={{
                          backgroundColor: 'var(--vb-accent)',
                          opacity: HEATMAP_OPACITY[cell.level],
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div
                className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div>
                  <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Weekday Cadence</h3>
                  <p className="text-xs text-[var(--vb-muted)]">When your sessions cluster across the week.</p>
                </div>
                <div className="flex h-36 items-end justify-between gap-2 pt-2">
                  {report.weekdayMinutes.map((w) => {
                    const pct = Math.max(6, Math.round((w.minutes / maxWeekday) * 100));
                    return (
                      <div key={w.day} className="flex flex-1 flex-col items-center gap-1.5">
                        <span className="font-mono-num text-[10px] text-[var(--vb-muted)]">
                          {w.minutes > 0 ? `${(w.minutes / 60).toFixed(1)}h` : ''}
                        </span>
                        <div className="flex h-24 w-full items-end">
                          <div
                            className="w-full rounded-t-[4px] bg-[var(--vb-accent)] transition-all"
                            style={{ height: `${w.minutes > 0 ? pct : 4}%`, opacity: w.minutes > 0 ? 0.9 : 0.16 }}
                          />
                        </div>
                        <span className="text-[11px] text-[var(--vb-muted)]">{w.day}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Time-of-Day Habits + Release Decade Breakdown */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div
                className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div>
                  <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Time-of-Day Habits</h3>
                  <p className="text-xs text-[var(--vb-muted)]">
                    Hours recorded across morning, afternoon, evening, and late-night sessions.
                  </p>
                </div>
                <div className="space-y-3">
                  {report.timeOfDay.map((slot) => (
                    <div key={slot.slot} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--vb-text)]">
                          {slot.slot}{' '}
                          <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">· {slot.range}</span>
                        </span>
                        <span className="font-mono-num text-[var(--vb-text)]">
                          {formatMinutes(slot.minutes)} ({slot.percent}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                        <div
                          className="h-full rounded-full bg-[var(--vb-accent)]"
                          style={{ width: `${slot.minutes > 0 ? Math.max(4, slot.percent) : 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div>
                  <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Release Decades</h3>
                  <p className="text-xs text-[var(--vb-muted)]">
                    Eras represented in your collection with mean ratings.
                  </p>
                </div>
                {report.decadeBreakdown.length === 0 ? (
                  <p className="text-xs text-[var(--vb-muted)]">Add release years to titles to see era breakdowns.</p>
                ) : (
                  <div className="flex h-36 items-end justify-between gap-2 pt-2">
                    {report.decadeBreakdown.map((dec) => {
                      const pct = Math.max(12, Math.round((dec.count / maxDecadeCount) * 100));
                      return (
                        <div
                          key={dec.decade}
                          title={`${dec.decade}: ${dec.count} titles${dec.avgRating ? ` · ${dec.avgRating} avg` : ''}`}
                          className="flex flex-1 flex-col items-center gap-1.5"
                        >
                          <span className="font-mono-num text-[10px] text-[var(--vb-muted)]">{dec.count}</span>
                          <div className="flex h-24 w-full items-end">
                            <div
                              className="w-full rounded-t-[4px] bg-[var(--vb-accent)]"
                              style={{ height: `${pct}%`, opacity: 0.85 }}
                            />
                          </div>
                          <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">{dec.decade}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case 'media-time':
        return (
          <section
            key={panelId}
            className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                Format Breakdown — Library vs. Time Spent
              </h3>
              <p className="text-xs text-[var(--vb-muted)]">
                Compare how many titles you track in each format against total runtime and average duration hours.
              </p>
            </div>
            {report.mediaCollectionMix.length === 0 ? (
              <p className="text-xs text-[var(--vb-muted)]">Add titles to your library to populate this breakdown.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--vb-border)] text-[var(--vb-muted)]">
                      <th className="py-2 pr-3 font-medium">Format</th>
                      <th className="py-2 px-3 font-medium text-right">Titles</th>
                      <th className="py-2 px-3 font-medium text-right">Completed</th>
                      <th className="py-2 px-3 font-medium text-right">Time spent</th>
                      <th className="py-2 pl-3 font-medium w-44">Time share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vb-border)]">
                    {report.mediaCollectionMix.map((row) => {
                      const share =
                        report.totalMinutes > 0 ? Math.round((row.minutes / report.totalMinutes) * 100) : 0;
                      return (
                        <tr key={row.type}>
                          <td className="py-2.5 pr-3 font-semibold text-[var(--vb-text)]">{row.type}</td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-[var(--vb-text)]">{row.count}</td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-[var(--vb-muted)]">
                            {row.completed}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-[var(--vb-accent)]">
                            {formatMinutes(row.minutes)}
                          </td>
                          <td className="py-2.5 pl-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                                <div
                                  className="h-full rounded-full bg-[var(--vb-accent)]"
                                  style={{ width: `${row.minutes > 0 ? Math.max(4, share) : 0}%` }}
                                />
                              </div>
                              <span className="font-mono-num w-8 text-right text-[var(--vb-muted)]">{share}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );

      case 'top-worlds':
        return (
          <section
            key={panelId}
            className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Time-Ranked Worlds</h3>
              <p className="text-xs text-[var(--vb-muted)]">Click any title to open its Living Dossier.</p>
            </div>
            {report.topWorlds.length === 0 ? (
              <p className="text-xs text-[var(--vb-muted)]">Mark titles as In progress or Completed to rank them by time spent.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {report.topWorlds.map((row, idx) => (
                  <button
                    key={row.item.id}
                    onClick={() => onOpenWorld(row.item)}
                    className="flex items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-4 py-3 text-left hover:border-[var(--vb-accent)] transition-colors"
                    style={{ borderRadius: '8px' }}
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="font-mono-num text-sm font-semibold text-[var(--vb-accent)]">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--vb-text)]">{row.item.title}</p>
                        <p className="text-xs text-[var(--vb-muted)]">
                          {row.item.type} · {row.basis}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-semibold text-[var(--vb-text)] shrink-0">
                      {row.source === 'logged' ? '' : '~'}
                      {formatMinutes(row.minutes)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );

      case 'taste':
        return (
          <section key={panelId} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div
              className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
              style={{ borderRadius: 'var(--vb-radius)' }}
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Rating Distribution</h3>
                <p className="text-xs text-[var(--vb-muted)]">Private 1–10 score spread.</p>
              </div>
              <div className="flex h-36 items-end justify-between gap-1.5 pt-2">
                {report.ratingHistogram.map((b) => {
                  const pct = b.count > 0 ? Math.max(12, Math.round((b.count / maxRatingCount) * 100)) : 4;
                  return (
                    <div key={b.bucket} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="font-mono-num text-[10px] text-[var(--vb-muted)]">
                        {b.count > 0 ? b.count : ''}
                      </span>
                      <div className="flex h-24 w-full items-end">
                        <div
                          className="w-full rounded-t-[3px] bg-[var(--vb-accent)]"
                          style={{ height: `${pct}%`, opacity: b.count > 0 ? 0.85 : 0.14 }}
                        />
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">{b.bucket}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
              style={{ borderRadius: 'var(--vb-radius)' }}
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Genre Taste Observatory</h3>
                <p className="text-xs text-[var(--vb-muted)]">Mean scores shown when sample size ≥ 2.</p>
              </div>
              {report.genreTaste.length === 0 ? (
                <p className="text-xs text-[var(--vb-muted)]">Add genres to titles to reveal taste patterns.</p>
              ) : (
                <div className="divide-y divide-[var(--vb-border)] text-xs">
                  {report.genreTaste.slice(0, 7).map((g) => (
                    <div key={g.genre} className="flex items-center justify-between py-2">
                      <span className="font-medium text-[var(--vb-text)]">{g.genre}</span>
                      <span className="font-mono-num text-[var(--vb-muted)]">
                        {g.count} ·{' '}
                        {g.avgRating !== null ? (
                          <strong className="text-[var(--vb-accent)]">{g.avgRating.toFixed(1)}</strong>
                        ) : (
                          <span>n&lt;2</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
              style={{ borderRadius: 'var(--vb-radius)' }}
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                  Top Creators & Studios
                </h3>
                <p className="text-xs text-[var(--vb-muted)]">Directors, authors, and teams in your archive.</p>
              </div>
              {report.topCreators.length === 0 ? (
                <p className="text-xs text-[var(--vb-muted)]">Creator metadata appears as you add worlds.</p>
              ) : (
                <div className="divide-y divide-[var(--vb-border)] text-xs">
                  {report.topCreators.slice(0, 7).map((c) => (
                    <div key={c.creator} className="flex items-center justify-between gap-2 py-2">
                      <span className="truncate font-medium text-[var(--vb-text)]">{c.creator}</span>
                      <span className="font-mono-num shrink-0 text-[var(--vb-muted)]">
                        {c.count} {c.count === 1 ? 'work' : 'works'}
                        {c.avgRating !== null ? ` · ${c.avgRating.toFixed(1)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );

      case 'recap':
        return (
          <section
            key={panelId}
            className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Annual Recap Archive</h3>
              <p className="text-xs text-[var(--vb-muted)]">Year-by-year summary of titles added and total hours.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {report.annualRecaps.map((y) => (
                <button
                  key={y.year}
                  onClick={() => setChronicleYear(y.year)}
                  className="group space-y-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4 text-left transition-colors hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-mono-num text-xl font-semibold text-[var(--vb-accent)]">{y.year}</p>
                    <span className="font-mono-num text-[10px] tracking-[0.14em] text-[var(--vb-muted)] uppercase group-hover:text-[var(--vb-accent)]">
                      Open deck →
                    </span>
                  </div>
                  <p className="text-xs text-[var(--vb-text)] font-mono-num">
                    {y.collected} added · {y.completed} completed
                  </p>
                  <p className="text-xs text-[var(--vb-muted)] font-mono-num">
                    {formatMinutes(y.minutes)} · Top medium: {y.topType}
                  </p>
                </button>
              ))}
            </div>
          </section>
        );

      case 'chronicle':
        return (
          <section
            key={panelId}
            className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">Manual Time Overrides (Optional)</h3>
              <p className="text-xs text-[var(--vb-muted)]">Optional session logs you recorded. If none exist for a title, Vastbound uses its runtime or average duration automatically.</p>
            </div>
            {report.recentSessions.length === 0 ? (
              <p className="text-xs text-[var(--vb-muted)]">No manual overrides recorded — all stats are calculated automatically from your library.</p>
            ) : (
              <div className="divide-y divide-[var(--vb-border)] text-xs">
                {report.recentSessions.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <button
                        onClick={() => onOpenWorld(ev.item)}
                        className="font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                      >
                        {ev.item.title}
                      </button>
                      <span className="mx-2 text-[var(--vb-muted)]">·</span>
                      <span className="font-mono-num text-[var(--vb-accent)]">
                        {formatMinutes(ev.minutes || 0)}
                      </span>
                      <span className="mx-2 text-[var(--vb-muted)]">·</span>
                      <span className="font-mono-num text-[var(--vb-muted)]">{dateOnly(ev.at)}</span>
                      {ev.note && <span className="ml-2 text-[var(--vb-muted)]">— {ev.note}</span>}
                    </div>
                    <button
                      onClick={() => onDeleteSession(ev.id)}
                      aria-label="Delete session entry"
                      className="text-[var(--vb-muted)] hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">Insights</h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            Deep Personal Atlas & Statistics Observatory—heatmaps, decades, time-of-day habits, and taste telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setChronicleYear(new Date().getFullYear())}
            className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <Sparkles className="h-3.5 w-3.5" /> Annual Chronicle Deck
          </button>
          <button
            onClick={() => setEditingPanels((v) => !v)}
            className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {editingPanels ? 'Done' : 'Order panels'}
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV report
          </button>
        </div>
      </div>

      {/* Window & Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-1"
          style={{ borderRadius: '8px' }}
        >
          {INSIGHT_WINDOWS.map((w) => {
            const isActive = windowDays === w.days;
            return (
              <button
                key={w.days}
                onClick={() => setWindowDays(w.days)}
                className={`relative px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[var(--vb-accent-fg)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="vb-insights-window-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  />
                )}
                <span className="relative z-10">{w.label}</span>
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter insights by media type"
          value={category}
          onChange={(e) => setCategory(e.target.value as MediaType | 'All')}
          className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)]"
          style={{ borderRadius: '8px' }}
        >
          <option value="All">All media formats</option>
          {MEDIA_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {editingPanels && (
        <section
          className="grid grid-cols-1 gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-4 sm:grid-cols-2"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {state.settings.insightOrder.map((panelId, idx) => {
            const meta = INSIGHT_PANEL_META[panelId];
            const isHidden = state.settings.insightHidden.includes(panelId);
            return (
              <div
                key={panelId}
                className={`flex items-center justify-between gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 ${
                  isHidden ? 'opacity-50' : ''
                }`}
                style={{ borderRadius: '6px' }}
              >
                <span className="text-xs font-medium text-[var(--vb-text)]">{meta.label}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => movePanel(panelId, -1)}
                    disabled={idx === 0}
                    className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => movePanel(panelId, 1)}
                    disabled={idx === state.settings.insightOrder.length - 1}
                    className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => togglePanel(panelId)}
                    className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                  >
                    {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <GoalsPanel state={state} onAddGoal={onAddGoal} onDeleteGoal={onDeleteGoal} />

      <div className="space-y-6">{state.settings.insightOrder.map((id) => renderPanel(id))}</div>

      {chronicleYear !== null && (
        <AnnualChronicleModal
          state={state}
          year={chronicleYear}
          onClose={() => setChronicleYear(null)}
        />
      )}
    </div>
  );
};
