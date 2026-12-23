import React, { useMemo, useState } from 'react';
import { BookMarked, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { dateOnly, formatMinutes, formatRatingCompact, uid } from '../lib/core';
import type { LifeEra, VastboundState, WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface LifeErasPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onSaveEra: (era: LifeEra) => void;
  onDeleteEra: (eraId: string) => void;
  onQuickUpdateWorld: (world: WorldItem, patch: Partial<WorldItem>) => void;
}

const ERA_SWATCHES = [
  '#e2a355',
  '#56b881',
  '#639bff',
  '#e879a8',
  '#a78bfa',
  '#f97316',
  '#14b8a6',
  '#94a3b8',
];

export const LifeErasPage: React.FC<LifeErasPageProps> = ({
  state,
  onOpenWorld,
  onSaveEra,
  onDeleteEra,
  onQuickUpdateWorld,
}) => {
  const eras = useMemo(
    () => [...(state.lifeEras || [])].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [state.lifeEras]
  );

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [accentColor, setAccentColor] = useState(ERA_SWATCHES[0]);
  const [reflection, setReflection] = useState('');
  const [assigningEraId, setAssigningEraId] = useState<string | null>(null);
  const [assignQuery, setAssignQuery] = useState('');

  const ratingScale = state.settings.ratingScale || 'decimal10';

  const minutesByWorld = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of state.events) {
      if (ev.action === 'session' && ev.minutes) {
        map.set(ev.itemId, (map.get(ev.itemId) || 0) + ev.minutes);
      }
    }
    return map;
  }, [state.events]);

  const eraAssignments = useMemo(() => {
    const byEra = new Map<string, Array<{ world: WorldItem; explicit: boolean }>>();
    const unassigned: WorldItem[] = [];
    for (const era of eras) byEra.set(era.id, []);

    for (const world of state.items) {
      if (world.eraId && byEra.has(world.eraId)) {
        byEra.get(world.eraId)!.push({ world, explicit: true });
        continue;
      }
      const anchor = dateOnly(world.completedAt || world.updatedAt || world.createdAt);
      const matched = anchor
        ? eras.find((e) => {
            const s = dateOnly(e.startDate);
            const end = dateOnly(e.endDate || '');
            return Boolean(s && anchor >= s && (!end || anchor <= end));
          })
        : undefined;
      if (matched && byEra.has(matched.id)) {
        byEra.get(matched.id)!.push({ world, explicit: false });
      } else {
        unassigned.push(world);
      }
    }

    return { byEra, unassigned };
  }, [eras, state.items]);

  const openNewComposer = () => {
    setEditingId(null);
    setTitle('');
    setSubtitle('');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setAccentColor(ERA_SWATCHES[eras.length % ERA_SWATCHES.length]);
    setReflection('');
    setComposerOpen(true);
  };

  const openEditComposer = (era: LifeEra) => {
    setEditingId(era.id);
    setTitle(era.title);
    setSubtitle(era.subtitle || '');
    setStartDate(era.startDate);
    setEndDate(era.endDate || '');
    setAccentColor(era.accentColor || ERA_SWATCHES[0]);
    setReflection(era.reflection || '');
    setComposerOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;
    onSaveEra({
      id: editingId || uid('era'),
      title: title.trim(),
      subtitle: subtitle.trim(),
      startDate,
      endDate: endDate.trim(),
      accentColor,
      reflection: reflection.trim(),
    });
    setComposerOpen(false);
    setEditingId(null);
  };

  const formatRange = (era: LifeEra) => {
    const start = era.startDate ? era.startDate.slice(0, 7) : 'Unknown';
    const end = era.endDate ? era.endDate.slice(0, 7) : 'Present';
    return `${start} — ${end}`;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-5">
        <div className="max-w-2xl space-y-1">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            {state.settings.conceptLabels?.eras?.trim() || 'Life Eras & Chapters'}
          </h1>
          <p className="text-sm text-[var(--vb-muted)]">
            {state.settings.conceptTaglines?.eras?.trim() ||
              'Group your archive into the chapters of your real life—college nights, solo winters, new cities, or quiet seasons—so every world remembers who you were when you lived it.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openNewComposer}
          className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap shrink-0"
          style={{ borderRadius: '8px' }}
        >
          <Plus className="h-4 w-4" /> New Life Era
        </button>
      </div>

      {/* Create / Edit Era Form */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-6"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[var(--vb-text)]">
              {editingId ? 'Edit Life Era' : 'Begin a New Chapter'}
            </h2>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close chapter form"
              className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span className="font-medium text-[var(--vb-text)]">Chapter title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. College Nights, Winter in Kyoto, First Apartment…"
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span className="font-medium text-[var(--vb-text)]">Short subtitle (optional)</span>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Late-night sci-fi, vinyl records & cozy RPGs"
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span className="font-medium text-[var(--vb-text)]">Start date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span className="font-medium text-[var(--vb-text)]">End date (leave blank for ongoing)</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--vb-text)]">Chapter signature color</span>
            <div className="flex flex-wrap gap-2">
              {ERA_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-7 w-7 border transition-transform ${
                    accentColor === hex ? 'scale-110 border-white ring-2 ring-[var(--vb-accent)]' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: hex, borderRadius: '6px' }}
                />
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs text-[var(--vb-muted)]">
            <span className="font-medium text-[var(--vb-text)]">Chapter reflection (optional)</span>
            <textarea
              rows={2}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="What was happening in your life during this chapter? What kinds of stories pulled you in?"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              <Check className="h-3.5 w-3.5" /> {editingId ? 'Save chapter' : 'Create Life Era'}
            </button>
          </div>
        </form>
      )}

      {/* Timeline Chapters */}
      {eras.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface)] px-6 py-16 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <BookMarked className="h-7 w-7 text-[var(--vb-accent)]" />
          <div className="max-w-md space-y-1">
            <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">Write your first Life Era</h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Create chapters like “College Years”, “Winter 2026”, or “Solo Travel” to weave your movies, books, games, and albums into a living autobiography.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewComposer}
            className="mt-2 inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
            style={{ borderRadius: '8px' }}
          >
            <Plus className="h-4 w-4" /> Create first chapter
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {eras.map((era, index) => {
            const entries = eraAssignments.byEra.get(era.id) || [];
            const rated = entries.map((e) => e.world.rating).filter((r): r is number => r !== null);
            const avgRating = rated.length ? rated.reduce((s, r) => s + r, 0) / rated.length : null;
            const totalMinutes = entries.reduce((s, e) => s + (minutesByWorld.get(e.world.id) || 0), 0);
            const moodCounts = new Map<string, number>();
            for (const { world } of entries) {
              for (const m of world.moods || []) moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
            }
            const topMood = [...moodCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
            const isAssigning = assigningEraId === era.id;

            const pickerCandidates = isAssigning
              ? state.items.filter(
                  (w) =>
                    !assignQuery.trim() ||
                    w.title.toLowerCase().includes(assignQuery.trim().toLowerCase()) ||
                    w.type.toLowerCase().includes(assignQuery.trim().toLowerCase())
                )
              : [];

            return (
              <section
                key={era.id}
                className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vb-border)] pb-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--vb-muted)]">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0"
                        style={{ backgroundColor: era.accentColor, borderRadius: '2px' }}
                      />
                      <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                        {String(eras.length - index).padStart(2, '0')}.
                      </span>
                      <span className="font-mono-num">{formatRange(era)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{entries.length} worlds</span>
                      {totalMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{formatMinutes(totalMinutes)} logged</span>
                        </>
                      )}
                      {avgRating !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">Avg {formatRatingCompact(avgRating, ratingScale)}</span>
                        </>
                      )}
                      {topMood && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Mood: {topMood}</span>
                        </>
                      )}
                    </div>

                    <h2 className="font-display text-2xl font-semibold text-[var(--vb-text)]">{era.title}</h2>
                    {era.subtitle && <p className="text-sm text-[var(--vb-muted)]">{era.subtitle}</p>}
                    {era.reflection && (
                      <p className="max-w-3xl pt-1 font-display text-sm italic leading-relaxed text-[var(--vb-text)]/90">
                        “{era.reflection}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAssigningEraId(isAssigning ? null : era.id);
                        setAssignQuery('');
                      }}
                      className={`border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        isAssigning
                          ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                          : 'border-[var(--vb-border-strong)] text-[var(--vb-text)] hover:border-[var(--vb-accent)]'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      {isAssigning ? 'Done pinning' : 'Pin worlds'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditComposer(era)}
                      aria-label={`Edit ${era.title}`}
                      className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEra(era.id)}
                      aria-label={`Delete ${era.title}`}
                      className="p-2 text-[var(--vb-muted)] hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Inline World Pinning Drawer */}
                {isAssigning && (
                  <div
                    className="space-y-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] p-4"
                    style={{ borderRadius: '8px' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[var(--vb-text)]">
                        Click any world to explicitly pin or unpin it to “{era.title}”:
                      </p>
                      <input
                        type="search"
                        value={assignQuery}
                        onChange={(e) => setAssignQuery(e.target.value)}
                        placeholder="Filter library…"
                        className="w-56 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </div>
                    <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                      {pickerCandidates.map((w) => {
                        const pinnedHere = w.eraId === era.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => onQuickUpdateWorld(w, { eraId: pinnedHere ? '' : era.id })}
                            className={`border px-2.5 py-1 text-xs transition-colors ${
                              pinnedHere
                                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] font-semibold text-[var(--vb-accent)]'
                                : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                            }`}
                            style={{ borderRadius: '6px' }}
                          >
                            {pinnedHere ? '✓ ' : '+ '}
                            {w.title} ({w.type})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Chapter Worlds Grid */}
                {entries.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--vb-muted)]">
                    No worlds lived in this chapter yet. Click “Pin worlds” above or assign any title from its Living Dossier.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {entries.map(({ world, explicit }) => (
                      <button
                        key={world.id}
                        type="button"
                        onClick={() => onOpenWorld(world)}
                        className="group flex flex-col gap-2 text-left"
                      >
                        <div
                          className="relative aspect-[2/3] w-full overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface-2)] transition-transform duration-200 group-hover:-translate-y-0.5"
                          style={{ borderRadius: 'var(--vb-radius)' }}
                        >
                          <PosterArt
                            src={world.poster}
                            title={world.title}
                            type={world.type}
                            year={world.year}
                            className="h-full w-full"
                            compact
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--vb-text)] group-hover:text-[var(--vb-accent)]">
                            {world.title}
                          </p>
                          <p className="truncate font-mono-num text-[11px] text-[var(--vb-muted)]">
                            {world.type}
                            {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                            {!explicit ? ' · Auto' : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Unassigned Worlds Shelf */}
      {eras.length > 0 && eraAssignments.unassigned.length > 0 && (
        <section className="space-y-3 border-t border-[var(--vb-border)] pt-6">
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">
              Outside Current Chapters ({eraAssignments.unassigned.length})
            </h3>
            <p className="text-xs text-[var(--vb-muted)]">
              Assign any world to a chapter from its dossier or via “Pin worlds” above.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {eraAssignments.unassigned.slice(0, 24).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onOpenWorld(w)}
                className="border border-[var(--vb-border)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                {w.title} <span className="text-[var(--vb-muted)]">· {w.type}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
