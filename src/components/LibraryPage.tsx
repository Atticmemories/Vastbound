import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  Clock,
  Columns3,
  Disc3,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
  Square,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  type AppearanceSettings,
  type LibraryViewMode,
  type MediaStatus,
  type MediaType,
  type SmartFilterPreset,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';
import { formatRatingCompact, splitList, uid } from '../lib/core';
import { PosterArt } from './PosterArt';
import { PhysicalMediaObject, getPhysicalEditionLabel } from './PhysicalMediaObject';

interface LibraryPageProps {
  state: VastboundState;
  globalSearch: string;
  onOpenWorld: (world: WorldItem) => void;
  onLogSession: (world: WorldItem) => void;
  onOpenAddManual: () => void;
  onQuickUpdateWorld: (world: WorldItem, patch: Partial<WorldItem>) => void;
  onBulkUpdate: (ids: string[], patch: Partial<WorldItem>) => void;
  onBulkDelete: (ids: string[]) => void;
  onViewModeChange: (view: LibraryViewMode) => void;
  onUpdateSettings?: (patch: Partial<AppearanceSettings>) => void;
}

type SortKey = 'updated' | 'title' | 'rating' | 'progress' | 'added';

export const LibraryPage: React.FC<LibraryPageProps> = ({
  state,
  globalSearch,
  onOpenWorld,
  onLogSession,
  onOpenAddManual,
  onQuickUpdateWorld,
  onBulkUpdate,
  onBulkDelete,
  onViewModeChange,
  onUpdateSettings,
}) => {
  const [localQuery, setLocalQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<MediaType | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<MediaStatus | 'All'>('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetLabel, setPresetLabel] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const viewMode = state.settings.libraryView;
  const ratingScale = state.settings.ratingScale || 'decimal10';
  const hiddenTypes = useMemo(() => new Set(state.settings.hiddenMediaTypes || []), [state.settings.hiddenMediaTypes]);
  const visibleMediaTypes = useMemo(
    () => MEDIA_TYPES.filter((t) => !hiddenTypes.has(t) || state.items.some((i) => i.type === t)),
    [hiddenTypes, state.items]
  );
  const smartPresets = state.settings.smartPresets || [];
  const effectiveQuery = (localQuery || globalSearch).trim().toLowerCase();

  const applyPreset = (preset: SmartFilterPreset) => {
    if (activePresetId === preset.id) {
      setActivePresetId(null);
      setTypeFilter('All');
      setStatusFilter('All');
      setFavoritesOnly(false);
      setMinRating(null);
      setLocalQuery('');
      return;
    }
    setActivePresetId(preset.id);
    setTypeFilter(preset.type || 'All');
    setStatusFilter(preset.status || 'All');
    setFavoritesOnly(Boolean(preset.favoritesOnly));
    setMinRating(preset.minRating ?? null);
    setLocalQuery(preset.query || '');
  };

  const handleSaveCurrentPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const label = presetLabel.trim();
    if (!label || !onUpdateSettings) return;
    const nextPreset: SmartFilterPreset = {
      id: uid('view'),
      label,
      type: typeFilter,
      status: statusFilter,
      favoritesOnly,
      minRating: minRating ?? undefined,
      query: localQuery.trim() || undefined,
    };
    onUpdateSettings({ smartPresets: [...smartPresets, nextPreset] });
    setActivePresetId(nextPreset.id);
    setPresetLabel('');
    setSavingPreset(false);
  };

  const handleRemovePreset = (id: string) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ smartPresets: smartPresets.filter((p) => p.id !== id) });
    if (activePresetId === id) setActivePresetId(null);
  };

  const filtered = useMemo(() => {
    return state.items
      .filter((item) => {
        if (typeFilter !== 'All' && item.type !== typeFilter) return false;
        if (statusFilter !== 'All' && item.status !== statusFilter) return false;
        if (favoritesOnly && !item.favorite) return false;
        if (minRating !== null && (item.rating === null || item.rating < minRating)) return false;
        if (effectiveQuery) {
          const hay = `${item.title} ${item.creator} ${item.genre} ${item.tags} ${item.shelves} ${item.note} ${item.withWho || ''}`.toLowerCase();
          if (!hay.includes(effectiveQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'title':
            return a.title.localeCompare(b.title);
          case 'rating':
            return (b.rating ?? -1) - (a.rating ?? -1);
          case 'progress':
            return b.progress - a.progress;
          case 'added':
            return b.createdAt.localeCompare(a.createdAt);
          default:
            return b.updatedAt.localeCompare(a.updatedAt);
        }
      });
  }, [state.items, typeFilter, statusFilter, favoritesOnly, minRating, effectiveQuery, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleStepProgress = (world: WorldItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (world.progressTotal && world.progressTotal > 0) {
      const nextCur = Math.min(world.progressTotal, (world.progressCurrent || 0) + 1);
      const nextPct = Math.round((nextCur / world.progressTotal) * 100);
      onQuickUpdateWorld(world, {
        progressCurrent: nextCur,
        progress: nextPct,
        status: nextPct >= 100 ? 'Completed' : 'In progress',
      });
    } else {
      const nextPct = Math.min(100, world.progress + 10);
      onQuickUpdateWorld(world, {
        progress: nextPct,
        status: nextPct >= 100 ? 'Completed' : 'In progress',
      });
    }
  };

  const gridColsClass =
    state.settings.posterSize === 'small'
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-6'
      : state.settings.posterSize === 'large'
        ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">My Library</h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            Showing <span className="font-mono-num text-[var(--vb-text)]">{filtered.length}</span> of{' '}
            <span className="font-mono-num text-[var(--vb-text)]">{state.items.length}</span> canonical worlds—every
            edit stays synced across Library, Overview, Insights, and Vault.
          </p>
        </div>
        <button
          onClick={onOpenAddManual}
          className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap shrink-0"
          style={{ borderRadius: '8px' }}
        >
          <Plus className="h-4 w-4" /> Add world
        </button>
      </div>

      {/* Streamlined Filter & View Bar */}
      <div className="space-y-3 border-b border-[var(--vb-border)] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
            <input
              type="search"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Filter by title, creator, genre, tag, or shelf…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] py-2 pl-9 pr-3 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '8px' }}
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MediaStatus | 'All')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="All">All statuses</option>
            {MEDIA_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort library"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="updated">Recently updated</option>
            <option value="added">Recently added</option>
            <option value="rating">Highest rated</option>
            <option value="progress">Progress</option>
            <option value="title">Title A–Z</option>
          </select>

          <button
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              favoritesOnly
                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <Heart className="h-3.5 w-3.5" fill={favoritesOnly ? 'currentColor' : 'none'} /> Favorites
          </button>

          <div className="flex items-center gap-1 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-1" style={{ borderRadius: '8px' }}>
            {(
              [
                ['grid', LayoutGrid, 'Theatrical posters'],
                ['physical', Disc3, 'Physical collector shelf'],
                ['list', List, 'Editorial list'],
                ['table', Table2, 'Data table'],
                ['shelf', Columns3, 'Status board'],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                onClick={() => onViewModeChange(mode)}
                title={label}
                aria-label={label}
                className={`p-1.5 transition-colors ${
                  viewMode === mode
                    ? 'bg-[var(--vb-surface-2)] text-[var(--vb-accent)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        {/* Media Format Strip */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            onClick={() => {
              setTypeFilter('All');
              setActivePresetId(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              typeFilter === 'All'
                ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                : 'bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '6px' }}
          >
            All ({state.items.length})
          </button>
          {visibleMediaTypes.map((type) => {
            const count = state.items.filter((i) => i.type === type).length;
            return (
              <button
                key={type}
                onClick={() => {
                  setTypeFilter(type);
                  setActivePresetId(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === type
                    ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                    : 'bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {type}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Personal Smart Views Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--vb-muted)]">
            <Bookmark className="h-3 w-3 text-[var(--vb-accent)]" /> Smart views:
          </span>
          {smartPresets.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <div key={preset.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: onUpdateSettings ? '6px 0 0 6px' : '6px' }}
                >
                  {preset.label}
                </button>
                {onUpdateSettings && (
                  <button
                    type="button"
                    onClick={() => handleRemovePreset(preset.id)}
                    aria-label={`Remove ${preset.label}`}
                    className="border border-l-0 border-[var(--vb-border)] bg-[var(--vb-surface)] px-1.5 py-1 text-[var(--vb-muted)] hover:text-red-400"
                    style={{ borderRadius: '0 6px 6px 0' }}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
          {onUpdateSettings &&
            (!savingPreset ? (
              <button
                type="button"
                onClick={() => setSavingPreset(true)}
                className="text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                + Save current view
              </button>
            ) : (
              <form onSubmit={handleSaveCurrentPreset} className="inline-flex items-center gap-1.5">
                <input
                  autoFocus
                  value={presetLabel}
                  onChange={(e) => setPresetLabel(e.target.value)}
                  placeholder="Name this view…"
                  className="w-36 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-1 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                />
                <button
                  type="submit"
                  className="bg-[var(--vb-accent)] px-2.5 py-1 text-xs font-semibold text-[var(--vb-accent-fg)]"
                  style={{ borderRadius: '6px' }}
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingPreset(false);
                    setPresetLabel('');
                  }}
                  className="text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  Cancel
                </button>
              </form>
            ))}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] px-4 py-3 text-xs"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <span className="font-semibold text-[var(--vb-text)] font-mono-num">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            {(['In progress', 'Completed', 'Paused', 'Planning'] as MediaStatus[]).map((st) => (
              <button
                key={st}
                onClick={() => {
                  onBulkUpdate(Array.from(selectedIds), { status: st });
                  clearSelection();
                }}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                Mark {st}
              </button>
            ))}
            <button
              onClick={() => {
                onBulkDelete(Array.from(selectedIds));
                clearSelection();
              }}
              className="inline-flex items-center gap-1 border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-red-300 hover:bg-red-500/25"
              style={{ borderRadius: '6px' }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
            <button onClick={clearSelection} className="px-2 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 border border-dashed border-[var(--vb-border-strong)] py-16 px-6 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <p className="font-display text-xl text-[var(--vb-text)]">No worlds match these filters</p>
          <p className="max-w-md text-sm text-[var(--vb-muted)]">
            Clear your search or add a new world directly to your canonical library.
          </p>
          <div className="mt-2 flex gap-3">
            {(typeFilter !== 'All' || statusFilter !== 'All' || localQuery || favoritesOnly) && (
              <button
                onClick={() => {
                  setTypeFilter('All');
                  setStatusFilter('All');
                  setLocalQuery('');
                  setFavoritesOnly(false);
                }}
                className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              >
                Reset filters
              </button>
            )}
            <button
              onClick={onOpenAddManual}
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              Add world
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* FRAMELESS THEATRICAL POSTER GRID */
        <div className={`grid gap-x-5 gap-y-7 ${gridColsClass}`}>
          {filtered.map((world) => {
            const checked = selectedIds.has(world.id);
            return (
              <article key={world.id} className="group flex flex-col min-w-0">
                <div
                  className={`relative aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface)] transition-all duration-200 group-hover:-translate-y-1 ${
                    checked ? 'ring-2 ring-[var(--vb-accent)]' : ''
                  }`}
                  style={{
                    borderRadius: 'var(--vb-radius)',
                    boxShadow: '0 10px 26px rgba(0,0,0,0.28)',
                  }}
                >
                  <button onClick={() => onOpenWorld(world)} className="block h-full w-full text-left">
                    <PosterArt
                      src={world.poster}
                      title={world.title}
                      type={world.type}
                      year={world.year}
                      className="h-full w-full"
                    />
                  </button>

                  <button
                    onClick={() => toggleSelect(world.id)}
                    aria-label={`Select ${world.title}`}
                    className={`absolute left-2.5 top-2.5 p-1 text-white/90 bg-black/55 backdrop-blur-sm transition-opacity ${
                      checked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-[var(--vb-accent)]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>

                  {world.favorite && (
                    <span
                      className="pointer-events-none absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-[var(--vb-accent)] backdrop-blur-sm"
                      aria-hidden="true"
                    >
                      <Heart className="h-3 w-3" fill="currentColor" />
                    </span>
                  )}

                  {world.progress > 0 && world.status !== 'Completed' && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/50">
                      <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${world.progress}%` }} />
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1.5 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-3 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <button
                      onClick={() => onLogSession(world)}
                      className="inline-flex items-center gap-1 bg-white/15 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] transition-colors"
                      style={{ borderRadius: '6px' }}
                    >
                      <Clock className="h-3 w-3" /> Log
                    </button>
                    {world.status !== 'Completed' ? (
                      <button
                        onClick={(e) => handleStepProgress(world, e)}
                        className="bg-white/15 px-2 py-1 font-mono-num text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] transition-colors"
                        style={{ borderRadius: '6px' }}
                      >
                        {world.progressTotal ? '+1' : '+10%'}
                      </button>
                    ) : (
                      <span className="font-mono-num text-[10px] text-white/80">100%</span>
                    )}
                  </div>
                </div>

                {/* Unboxed typographic metadata beneath poster */}
                <div className="mt-2.5 space-y-0.5 px-0.5">
                  <button
                    onClick={() => onOpenWorld(world)}
                    className="block w-full truncate text-left text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] transition-colors"
                  >
                    {world.title}
                  </button>
                  <p className="truncate text-xs text-[var(--vb-muted)] font-mono-num">
                    {world.type} · {world.status}
                    {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      ) : viewMode === 'physical' ? (
        /* PHYSICAL COLLECTOR SHELF — Criterion slipcases, Vinyl sleeves, Clothbound books & Steelbooks */
        <div className="space-y-2">
          <div className={`grid items-end gap-x-7 gap-y-10 pt-2 ${gridColsClass}`}>
            {filtered.map((world) => {
              const checked = selectedIds.has(world.id);
              return (
                <article key={world.id} className="group flex flex-col min-w-0">
                  <div className="relative flex flex-col justify-end pb-4">
                    {/* Architectural Gallery Shelf Plinth */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-[-8px] bottom-0 h-[10px] border-t border-[var(--vb-border-strong)] bg-gradient-to-b from-[var(--vb-surface-2)] to-transparent opacity-85"
                    />

                    <div className="relative z-10">
                      <button
                        onClick={() => onOpenWorld(world)}
                        className={`block w-full text-left focus-visible:outline-none ${
                          checked ? 'ring-2 ring-[var(--vb-accent)] ring-offset-2 ring-offset-[var(--vb-bg)]' : ''
                        }`}
                      >
                        <PhysicalMediaObject
                          title={world.title}
                          type={world.type}
                          poster={world.poster}
                          year={world.year}
                          status={world.status}
                          progress={world.progress}
                        />
                      </button>

                      {/* Selection & Quick Actions */}
                      <button
                        onClick={() => toggleSelect(world.id)}
                        aria-label={`Select ${world.title}`}
                        className={`absolute left-2 top-2 z-20 p-1 text-white/90 bg-black/55 backdrop-blur-sm transition-opacity ${
                          checked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                        }`}
                        style={{ borderRadius: '5px' }}
                      >
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {world.favorite && (
                        <span
                          className="pointer-events-none absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-[var(--vb-accent)] backdrop-blur-sm"
                          aria-hidden="true"
                        >
                          <Heart className="h-2.5 w-2.5" fill="currentColor" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Unboxed archival plate beneath physical object */}
                  <div className="mt-2.5 space-y-0.5 px-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => onOpenWorld(world)}
                        className="min-w-0 truncate text-left text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] transition-colors"
                      >
                        {world.title}
                      </button>
                      <button
                        onClick={() => onLogSession(world)}
                        title="Log session"
                        aria-label={`Log session for ${world.title}`}
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                      >
                        <Clock className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="truncate text-[11px] text-[var(--vb-muted)] font-mono-num">
                      {getPhysicalEditionLabel(world.type)}
                      {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : viewMode === 'list' ? (
        <div className="divide-y divide-[var(--vb-border)]">
          {filtered.map((world) => {
            const shelves = splitList(world.shelves);
            return (
              <div
                key={world.id}
                className="flex flex-col gap-4 py-4 transition-colors hover:bg-[var(--vb-surface)]/40 sm:flex-row sm:items-center sm:px-3"
              >
                <button onClick={() => onOpenWorld(world)} className="shrink-0">
                  <PosterArt
                    src={world.poster}
                    title={world.title}
                    type={world.type}
                    year={world.year}
                    className="h-24 w-16 overflow-hidden"
                    compact
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <button
                      onClick={() => onOpenWorld(world)}
                      className="font-display text-lg font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                    >
                      {world.title}
                    </button>
                    <span className="text-xs text-[var(--vb-muted)]">
                      {world.type}
                      {world.year ? ` · ${world.year}` : ''}
                      {world.creator ? ` · ${world.creator}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--vb-muted)]">
                    {world.status} · <span className="font-mono-num">{world.progress}%</span>
                    {world.genre ? ` · ${world.genre}` : ''}
                    {shelves.length > 0 ? ` · ${shelves.join(', ')}` : ''}
                  </p>
                  {world.note && <p className="text-xs text-[var(--vb-text)]/80 line-clamp-1">“{world.note}”</p>}
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono-num text-sm font-semibold text-[var(--vb-text)]">
                    {world.rating !== null ? formatRatingCompact(world.rating, ratingScale) : '—'}
                  </span>
                  <button
                    onClick={() => onLogSession(world)}
                    className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Log session
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div
          className="overflow-x-auto border border-[var(--vb-border)] bg-[var(--vb-surface)]"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--vb-border)] text-xs text-[var(--vb-muted)]">
                <th className="py-3 pl-4 pr-2 font-medium w-8"></th>
                <th className="py-3 px-3 font-medium">Title</th>
                <th className="py-3 px-3 font-medium">Format</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium text-right">Progress</th>
                <th className="py-3 px-3 font-medium text-right">Rating</th>
                <th className="py-3 pl-3 pr-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vb-border)]">
              {filtered.map((world) => {
                const checked = selectedIds.has(world.id);
                return (
                  <tr key={world.id} className="hover:bg-[var(--vb-surface-2)]/60 transition-colors">
                    <td className="py-2.5 pl-4 pr-2">
                      <button onClick={() => toggleSelect(world.id)} aria-label={`Select ${world.title}`}>
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[var(--vb-accent)]" />
                        ) : (
                          <Square className="h-4 w-4 text-[var(--vb-muted)]" />
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        onClick={() => onOpenWorld(world)}
                        className="font-medium text-[var(--vb-text)] hover:text-[var(--vb-accent)] text-left"
                      >
                        {world.title}
                      </button>
                      {world.creator && <span className="ml-2 text-xs text-[var(--vb-muted)]">{world.creator}</span>}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)]">{world.type}</td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-text)]">{world.status}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-[var(--vb-muted)]">
                      {world.progressCurrent !== null && world.progressTotal
                        ? `${world.progressCurrent}/${world.progressTotal}`
                        : `${world.progress}%`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs font-semibold text-[var(--vb-text)]">
                      {world.rating !== null ? formatRatingCompact(world.rating, ratingScale) : '—'}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right">
                      <button
                        onClick={() => onLogSession(world)}
                        className="text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                      >
                        Log session
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {MEDIA_STATUSES.map((status) => {
            const colItems = filtered.filter((i) => i.status === status);
            return (
              <div
                key={status}
                className="flex flex-col gap-2.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-3.5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="flex items-center justify-between border-b border-[var(--vb-border)] pb-2">
                  <span className="text-xs font-semibold text-[var(--vb-text)]">{status}</span>
                  <span className="font-mono-num text-xs text-[var(--vb-muted)]">{colItems.length}</span>
                </div>
                {colItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--vb-muted)]">Empty</p>
                ) : (
                  colItems.map((world) => (
                    <button
                      key={world.id}
                      onClick={() => onOpenWorld(world)}
                      className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3 text-left hover:border-[var(--vb-accent)] transition-colors"
                      style={{ borderRadius: '8px' }}
                    >
                      <p className="truncate text-xs font-semibold text-[var(--vb-text)]">{world.title}</p>
                      <p className="text-[11px] text-[var(--vb-muted)] font-mono-num">
                        {world.type} · {world.progress}%
                        {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                      </p>
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
