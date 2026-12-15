import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Sparkles } from 'lucide-react';
import type { AnnualGoal, VastboundState, WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';
import { GoalsPanel } from './GoalsPanel';

interface ReleaseRadarPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onQuickUpdateWorld: (world: WorldItem, patch: Partial<WorldItem>) => void;
  onAddGoal: (goal: AnnualGoal) => void;
  onDeleteGoal: (id: string) => void;
}

function relativeReleaseLabel(dateStr: string): { label: string; isUpcoming: boolean } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return { label: 'Releases today', isUpcoming: true };
  if (diffDays > 0 && diffDays <= 365) return { label: `In ${diffDays}d`, isUpcoming: true };
  if (diffDays > 365) return { label: `${target.getFullYear()}`, isUpcoming: true };
  if (diffDays >= -30) return { label: `${Math.abs(diffDays)}d ago`, isUpcoming: false };
  return { label: `${target.getFullYear()}`, isUpcoming: false };
}

export const ReleaseRadarPage: React.FC<ReleaseRadarPageProps> = ({
  state,
  onOpenWorld,
  onQuickUpdateWorld,
  onAddGoal,
  onDeleteGoal,
}) => {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-11

  const datedItems = useMemo(
    () =>
      state.items
        .filter((i) => Boolean(i.releaseDate))
        .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)),
    [state.items]
  );

  const planningWithoutDate = useMemo(
    () => state.items.filter((i) => !i.releaseDate && (i.status === 'Planning' || i.status === 'In progress')),
    [state.items]
  );

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthItems = useMemo(
    () => datedItems.filter((i) => i.releaseDate.startsWith(monthPrefix)),
    [datedItems, monthPrefix]
  );

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const byDay = new Map<number, WorldItem[]>();
    for (const item of monthItems) {
      const d = Number(item.releaseDate.slice(8, 10));
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d)!.push(item);
    }
    const cells: Array<{ day: number | null; items: WorldItem[] }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, items: [] });
    for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, items: byDay.get(d) || [] });
    return cells;
  }, [viewYear, viewMonth, monthItems]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
          Release Radar & Goals
        </h1>
        <p className="mt-1 text-sm text-[var(--vb-muted)]">
          Track release dates for worlds on your shelf alongside your annual watching, reading, and gaming goals.
        </p>
      </div>

      {/* Annual Goals Section */}
      <GoalsPanel state={state} onAddGoal={onAddGoal} onDeleteGoal={onDeleteGoal} />

      {/* Monthly Release Calendar + Agenda */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section
          className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--vb-text)]">
              <Calendar className="h-4 w-4 text-[var(--vb-accent)]" /> {monthLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                }}
                className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-2.5 py-1 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              >
                Today
              </button>
              <button
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center font-mono-num text-[10px] text-[var(--vb-muted)] uppercase">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              const isToday =
                cell.day === now.getDate() && viewMonth === now.getMonth() && viewYear === now.getFullYear();
              return (
                <div
                  key={idx}
                  className={`min-h-[68px] border p-1.5 ${
                    cell.day === null
                      ? 'border-transparent bg-transparent'
                      : isToday
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/65'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {cell.day !== null && (
                    <>
                      <p className="font-mono-num text-[10px] text-[var(--vb-muted)]">{cell.day}</p>
                      <div className="mt-1 space-y-1">
                        {cell.items.slice(0, 2).map((w) => (
                          <button
                            key={w.id}
                            onClick={() => onOpenWorld(w)}
                            className="block w-full truncate bg-[var(--vb-accent)] px-1.5 py-0.5 text-left text-[10px] font-semibold text-[var(--vb-accent-fg)]"
                            style={{ borderRadius: '4px' }}
                            title={`${w.title} (${w.type})`}
                          >
                            {w.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Chronological Release Feed */}
        <section
          className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div>
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--vb-text)]">
              <Clock className="h-4 w-4 text-[var(--vb-accent)]" /> Archive Release Timeline
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              All dated worlds in your library, newest and upcoming first.
            </p>
          </div>

          {datedItems.length === 0 ? (
            <p className="text-xs text-[var(--vb-muted)]">
              Add release dates to titles in your Planning list to build your personal release calendar.
            </p>
          ) : (
            <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
              {datedItems.map((w) => {
                const rel = relativeReleaseLabel(w.releaseDate);
                return (
                  <button
                    key={w.id}
                    onClick={() => onOpenWorld(w)}
                    className="flex w-full items-center gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-2.5 text-left hover:border-[var(--vb-accent)] transition-colors"
                    style={{ borderRadius: '8px' }}
                  >
                    <PosterArt
                      src={w.poster}
                      title={w.title}
                      type={w.type}
                      year={w.year}
                      className="h-14 w-10 shrink-0 overflow-hidden"
                      compact
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--vb-text)]">{w.title}</p>
                      <p className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                        {w.type} · {w.releaseDate}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num shrink-0 text-[10px] font-semibold uppercase ${
                        rel.isUpcoming ? 'text-[var(--vb-accent)]' : 'text-[var(--vb-muted)]'
                      }`}
                    >
                      {rel.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {planningWithoutDate.length > 0 && (
            <div className="space-y-2 border-t border-[var(--vb-border)] pt-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vb-muted)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Assign a release date to your backlog
              </p>
              <div className="space-y-2">
                {planningWithoutDate.slice(0, 3).map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[var(--vb-text)]">{w.title}</span>
                    <input
                      type="date"
                      aria-label={`Set release date for ${w.title}`}
                      onChange={(e) => {
                        if (e.target.value) onQuickUpdateWorld(w, { releaseDate: e.target.value });
                      }}
                      className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-1 font-mono-num text-[11px] text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
