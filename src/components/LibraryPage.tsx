import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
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
  SlidersHorizontal,
  Square,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  getStatusLabel,
  WATCH_CONTEXTS,
  type AppearanceSettings,
  type LibraryViewMode,
  type MediaStatus,
  type MediaType,
  type SmartFilterPreset,
  type VastboundState,
  type WatchContext,
  type WorldItem,
} from '../types/vastbound';
import { formatRatingCompact, splitList, uid } from '../lib/core';
import { getEnabledModules } from '../lib/modules';
import { getPreferredArtwork, resolveBentoSlot } from '../lib/artwork';
import { scoreSmartMatch } from '../lib/smartSearch';
import {
  computeExplorerSelection,
  isEditableTarget,
  isSelectionModifierEvent,
} from '../lib/multiSelect';
import { computePosterCardMinWidthPx } from '../lib/themes';
import { PosterArt } from './PosterArt';
import { HoverPreviewCard } from './HoverPreviewCard';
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
  onStartCleanLibrary?: () => void;
  onOpenImport?: () => void;
  onDiscover?: () => void;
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
  onStartCleanLibrary,
  onOpenImport,
  onDiscover,
}) => {
  const [localQuery, setLocalQuery] = useState('');
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [typeFilter, setTypeFilter] = useState<MediaType | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<MediaStatus | 'All'>('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [onMyServicesOnly, setOnMyServicesOnly] = useState(false);
  const [timeBudget, setTimeBudget] = useState<'all' | 'under45' | '45to90' | '90to120' | 'over120'>('all');
  const [contextFilter, setContextFilter] = useState<WatchContext | 'All'>('All');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetLabel, setPresetLabel] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const anchorIdRef = useRef<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [genreFilter, setGenreFilter] = useState('');
  const [studioFilter, setStudioFilter] = useState('');
  const [castFilter, setCastFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [externalMinRating, setExternalMinRating] = useState('');
  const [detectedRatios, setDetectedRatios] = useState<Record<string, number>>({});

  // Layout & hover style are driven centrally from Settings -> Appearance
  const gridStyle: 'mixed' | 'uniform' =
    (state.settings.posterLayout ?? 'adaptive-bento') === 'uniform-grid' ? 'uniform' : 'mixed';
  const hoverStyle = state.settings.hoverStyle ?? 'spotlight';
  const hoverConfig = useMemo(
    () => ({
      hoverMotion: state.settings.hoverMotion,
      hoverPaneAnim: state.settings.hoverPaneAnim,
      hoverFadeOut: state.settings.hoverFadeOut,
      hoverDelayMs: state.settings.hoverDelayMs,
      hoverPaneOpacity: state.settings.hoverPaneOpacity,
      trailerSizePx: state.settings.trailerSizePx,
    }),
    [
      state.settings.hoverMotion,
      state.settings.hoverPaneAnim,
      state.settings.hoverFadeOut,
      state.settings.hoverDelayMs,
      state.settings.hoverPaneOpacity,
      state.settings.trailerSizePx,
    ]
  );
  const customPosterMinW = computePosterCardMinWidthPx(state.settings);

  const recordAspect = (id: string, ratio: number) => {
    setDetectedRatios((prev) => {
      const existing = prev[id];
      if (existing && Math.abs(existing - ratio) < 0.05) return prev;
      return { ...prev, [id]: ratio };
    });
  };

  const activeSubs = useMemo(
    () => new Set((state.settings.activeSubscriptions || []).map((s) => s.toLowerCase())),
    [state.settings.activeSubscriptions]
  );

  const modules = useMemo(() => getEnabledModules(state.settings), [state.settings]);
  const viewMode: LibraryViewMode =
    state.settings.libraryView === 'physical' && !modules.physicalShelf ? 'grid' : state.settings.libraryView;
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

  const activeExtraFilterCount = [
    genreFilter,
    studioFilter,
    castFilter,
    languageFilter,
    platformFilter,
    externalMinRating,
  ].filter((v) => v.trim().length > 0).length;

  const filtered = useMemo(() => {
    const gNeedle = genreFilter.trim().toLowerCase();
    const sNeedle = studioFilter.trim().toLowerCase();
    const cNeedle = castFilter.trim().toLowerCase();
    const lNeedle = languageFilter.trim().toLowerCase();
    const pNeedle = platformFilter.trim().toLowerCase();
    const extMin = externalMinRating.trim() ? Number(externalMinRating) : null;

    const scored = state.items
      .filter((item) => {
        if (typeFilter !== 'All' && item.type !== typeFilter) return false;
        if (statusFilter !== 'All' && item.status !== statusFilter) return false;
        if (favoritesOnly && !item.favorite) return false;
        if (onMyServicesOnly && activeSubs.size > 0) {
          const p = (item.trackingSource || item.platform || '').toLowerCase();
          if (!p || !Array.from(activeSubs).some((sub) => p.includes(sub))) return false;
        }
        if (contextFilter !== 'All' && item.watchContext !== contextFilter) return false;
        if (timeBudget !== 'all') {
          const rt = item.runtimeMinutes;
          if (!rt) return false;
          if (timeBudget === 'under45' && rt >= 45) return false;
          if (timeBudget === '45to90' && (rt < 45 || rt > 90)) return false;
          if (timeBudget === '90to120' && (rt < 90 || rt > 120)) return false;
          if (timeBudget === 'over120' && rt <= 120) return false;
        }
        if (minRating !== null && (item.rating === null || item.rating < minRating)) return false;
        if (gNeedle && !(item.genre || '').toLowerCase().includes(gNeedle)) return false;
        if (sNeedle && !`${item.studio || ''} ${item.creator || ''}`.toLowerCase().includes(sNeedle)) return false;
        if (cNeedle && !`${item.cast || ''} ${item.creator || ''}`.toLowerCase().includes(cNeedle)) return false;
        if (lNeedle && !(item.language || '').toLowerCase().includes(lNeedle)) return false;
        if (pNeedle && !`${item.trackingSource || ''} ${item.platform || ''}`.toLowerCase().includes(pNeedle)) return false;
        if (extMin !== null && Number.isFinite(extMin)) {
          const best = Math.max(
            item.rating ?? 0,
            item.imdbRating ?? 0,
            item.tmdbRating ?? 0,
            item.rottenTomatoes ? item.rottenTomatoes / 10 : 0
          );
          if (best < extMin) return false;
        }
        return true;
      })
      .map((item) => ({
        item,
        score: effectiveQuery ? scoreSmartMatch(effectiveQuery, item) : 1,
      }))
      .filter((entry) => entry.score > 0);

    scored.sort((a, b) => {
      if (effectiveQuery && b.score !== a.score) return b.score - a.score;
      switch (sortBy) {
        case 'title':
          return a.item.title.localeCompare(b.item.title);
        case 'rating':
          return (b.item.rating ?? -1) - (a.item.rating ?? -1);
        case 'progress':
          return b.item.progress - a.item.progress;
        case 'added':
          return b.item.createdAt.localeCompare(a.item.createdAt);
        default:
          return b.item.updatedAt.localeCompare(a.item.updatedAt);
      }
    });

    return scored.map((e) => e.item);
  }, [
    state.items,
    typeFilter,
    statusFilter,
    favoritesOnly,
    onMyServicesOnly,
    activeSubs,
    contextFilter,
    timeBudget,
    minRating,
    genreFilter,
    studioFilter,
    castFilter,
    languageFilter,
    platformFilter,
    externalMinRating,
    effectiveQuery,
    sortBy,
  ]);

  const orderedIds = useMemo(() => filtered.map((w) => w.id), [filtered]);

  const toggleSelect = useCallback(
    (id: string, e?: React.MouseEvent) => {
      const modifiers = e
        ? { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }
        : { ctrlKey: false, metaKey: false, shiftKey: false };
      setSelectedIds((prev) => {
        const result = computeExplorerSelection({
          orderedIds,
          currentSelected: prev,
          anchorId: anchorIdRef.current,
          clickedId: id,
          modifiers,
          mode: 'toggle',
        });
        anchorIdRef.current = result.anchorId;
        return result.selected;
      });
    },
    [orderedIds]
  );

  const handleItemClick = useCallback(
    (world: WorldItem, e: React.MouseEvent) => {
      if (isSelectionModifierEvent(e)) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIds((prev) => {
          const result = computeExplorerSelection({
            orderedIds,
            currentSelected: prev,
            anchorId: anchorIdRef.current,
            clickedId: world.id,
            modifiers: { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey },
            mode: 'modifier',
          });
          anchorIdRef.current = result.anchorId;
          return result.selected;
        });
        return;
      }
      onOpenWorld(world);
    },
    [orderedIds, onOpenWorld]
  );

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    anchorIdRef.current = null;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        if (orderedIds.length === 0) return;
        e.preventDefault();
        setSelectedIds(new Set(orderedIds));
        anchorIdRef.current = orderedIds[0] || null;
      } else if (e.key === 'Escape' && selectedIds.size > 0) {
        clearSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderedIds, selectedIds.size, clearSelection]);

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

  const isNaturalFit = (state.settings.posterFit ?? 'natural') === 'natural';
  const gridColsClass =
    state.settings.posterSize === 'small'
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-6'
      : state.settings.posterSize === 'xlarge'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : state.settings.posterSize === 'large'
          ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <div className="space-y-8">
      {state.settings.demo && state.items.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] px-4 py-2.5 text-xs"
          style={{ borderRadius: '10px' }}
        >
          <span className="text-[var(--vb-text)]">
            Showing the <strong>{state.items.length}-item sample library</strong> saved in your local vault.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onStartCleanLibrary && !confirmClearDemo && (
              <button
                type="button"
                onClick={() => setConfirmClearDemo(true)}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                Clear & start empty
              </button>
            )}
            {onStartCleanLibrary && confirmClearDemo && (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onStartCleanLibrary();
                    setConfirmClearDemo(false);
                  }}
                  className="bg-red-600 px-2.5 py-1 font-semibold text-white whitespace-nowrap"
                  style={{ borderRadius: '6px' }}
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDemo(false)}
                  className="px-1.5 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  Cancel
                </button>
              </span>
            )}
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="px-2 py-1 font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                Import library
              </button>
            )}
            {onDiscover && (
              <button
                type="button"
                onClick={onDiscover}
                className="px-2 py-1 font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                Add from Discover
              </button>
            )}
            {onUpdateSettings && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ demo: false })}
                className="px-2 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)] whitespace-nowrap"
              >
                Keep as mine
              </button>
            )}
          </div>
        </div>
      )}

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
                {getStatusLabel(s, typeFilter)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by runtime"
            value={timeBudget}
            onChange={(e) => setTimeBudget(e.target.value as typeof timeBudget)}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="all">Any runtime</option>
            <option value="under45">Under 45m</option>
            <option value="45to90">45–90m</option>
            <option value="90to120">90–120m</option>
            <option value="over120">2h+</option>
          </select>

          <select
            aria-label="Filter by context"
            value={contextFilter}
            onChange={(e) => setContextFilter(e.target.value as WatchContext | 'All')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="All">Any mood/context</option>
            {WATCH_CONTEXTS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          {activeSubs.size > 0 && (
            <button
              type="button"
              onClick={() => setOnMyServicesOnly((v) => !v)}
              className={`border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                onMyServicesOnly
                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              On my services
            </button>
          )}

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
                ...(modules.physicalShelf ? ([['physical', Disc3, 'Physical collector shelf']] as const) : []),
                ['list', List, 'Editorial list'],
                ['table', Table2, 'Data table'],
                ['shelf', Columns3, 'Status board'],
              ] as const
            ).map(([mode, Icon, label]) => {
              const isActive = viewMode === mode;
              return (
                <button
                  key={mode}
                  onClick={() => onViewModeChange(mode)}
                  title={label}
                  aria-label={label}
                  className={`relative p-1.5 transition-colors ${
                    isActive
                      ? 'text-[var(--vb-accent)]'
                      : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {isActive && (
                    <motion.span
                      layoutId="vb-library-view-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute inset-0 bg-[var(--vb-surface-2)] shadow-sm"
                      style={{ borderRadius: '6px' }}
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              filtersOpen || activeExtraFilterCount > 0
                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters{activeExtraFilterCount > 0 ? ` (${activeExtraFilterCount})` : ''}
          </button>
        </div>

        {filtersOpen && (
          <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2 lg:grid-cols-6">
            <input
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              placeholder="Genre…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={studioFilter}
              onChange={(e) => setStudioFilter(e.target.value)}
              placeholder="Studio / Creator…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={castFilter}
              onChange={(e) => setCastFilter(e.target.value)}
              placeholder="Actor / Cast…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              placeholder="Language…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              placeholder="Platform (Netflix, Steam)…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <div className="flex items-center gap-2">
              <select
                aria-label="Minimum rating"
                value={externalMinRating}
                onChange={(e) => setExternalMinRating(e.target.value)}
                className="flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-1.5 text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '6px' }}
              >
                <option value="">Any rating</option>
                <option value="9">9.0+ / 90%+</option>
                <option value="8">8.0+ / 80%+</option>
                <option value="7">7.0+ / 70%+</option>
                <option value="6">6.0+ / 60%+</option>
              </select>
              {activeExtraFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGenreFilter('');
                    setStudioFilter('');
                    setCastFilter('');
                    setLanguageFilter('');
                    setPlatformFilter('');
                    setExternalMinRating('');
                  }}
                  className="text-xs text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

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
          <span className="font-semibold text-[var(--vb-text)] font-mono-num">
            {selectedIds.size} selected
            <span className="ml-2 hidden font-sans text-[11px] font-normal text-[var(--vb-muted)] sm:inline">
              Ctrl+Click toggle · Shift+Click range · Ctrl+A all
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(['Backlog', 'In progress', 'Completed', 'Paused', 'Planning', 'Dropped'] as MediaStatus[]).map((st) => (
              <button
                key={st}
                onClick={() => {
                  onBulkUpdate(Array.from(selectedIds), { status: st });
                  clearSelection();
                }}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                Mark {getStatusLabel(st, typeFilter)}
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
        /* MIXED LANDSCAPE & PORTRAIT BENTO (default) OR UNIFORM ROW-BY-ROW GRID */
        <div className={customPosterMinW && customPosterMinW > 1200 ? 'overflow-x-auto pb-4' : ''}>
        <div
          className={
            customPosterMinW
              ? 'grid grid-flow-dense items-start'
              : gridStyle === 'mixed'
                ? 'grid grid-cols-2 grid-flow-dense items-start lg:grid-cols-4'
                : `grid ${isNaturalFit ? 'items-start' : ''} ${gridColsClass}`
          }
          style={{
            gap: 'var(--vb-grid-gap, 26px)',
            ...(customPosterMinW
              ? {
                  gridTemplateColumns:
                    customPosterMinW > 1200
                      ? `${customPosterMinW}px`
                      : `repeat(auto-fill, minmax(min(100%, ${customPosterMinW}px), 1fr))`,
                }
              : {}),
          }}
        >
          {filtered.map((world, idx) => {
            const checked = selectedIds.has(world.id);
            const staggerMs = Math.min(idx, 12) * 24;
            const preferred = getPreferredArtwork({
              type: world.type,
              provider: world.provider,
              id: world.providerId,
              poster: world.poster,
              banner: world.banner,
            });
            const slot = resolveBentoSlot({
              detectedRatio: detectedRatios[world.id],
              inferredLandscape: preferred.inferredLandscape,
              isSquareType: preferred.isSquareType,
            });
            const isMixedLandscape = gridStyle === 'mixed' && slot.orientation === 'landscape';
            const clampedAspect = gridStyle === 'mixed' ? slot.aspectRatio : undefined;
            const useNatural = gridStyle === 'uniform' && isNaturalFit;
            const liveEpLabel =
              world.currentSeason && world.currentEpisode
                ? `S${world.currentSeason}E${world.currentEpisode}${world.episodeProgressPct ? ` · ${world.episodeProgressPct}%` : ''}`
                : world.hoursPlayed
                  ? `${world.hoursPlayed}h`
                  : '';

            return (
              <HoverPreviewCard
                key={world.id}
                hoverStyle={hoverStyle}
                hoverConfig={hoverConfig}
                reducedMotion={state.settings.reducedMotion}
                data={{
                  id: world.providerId || world.id,
                  provider: world.provider,
                  title: world.title,
                  type: world.type,
                  year: world.year,
                  score: world.rating ?? world.imdbRating ?? world.tmdbRating,
                  genre: world.genre,
                  creator: world.creator,
                  studio: world.studio,
                  language: world.language,
                  description: world.description,
                  poster: preferred.primaryUrl || world.poster,
                  banner: preferred.previewBannerUrl || world.banner,
                  badgeText: liveEpLabel || world.trackingSource || world.platform || world.status,
                }}
                onInspect={() => onOpenWorld(world)}
                className={`vb-card-enter flex flex-col min-w-0 ${
                  isMixedLandscape ? 'col-span-2' : 'col-span-1'
                }`}
                style={{ ['--vb-delay' as string]: `${staggerMs}ms` }}
              >
                <div
                  className={`relative w-full overflow-hidden border bg-[var(--vb-surface)] shadow-sm transition-shadow ${
                    gridStyle === 'uniform' && !isNaturalFit ? 'aspect-[2/3]' : ''
                  } ${
                    checked
                      ? 'border-[var(--vb-highlight,var(--vb-accent))] ring-2 ring-[var(--vb-highlight,var(--vb-accent))] ring-offset-2 ring-offset-[var(--vb-bg)]'
                      : 'border-[var(--vb-border)]'
                  }`}
                  style={{
                    borderRadius: 'var(--vb-radius)',
                    ...(clampedAspect ? { aspectRatio: clampedAspect } : {}),
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => handleItemClick(world, e)}
                    className={`block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vb-accent)] ${useNatural ? '' : 'h-full'}`}
                  >
                    <PosterArt
                      src={preferred.primaryUrl}
                      fallbackSrc={preferred.fallbackUrl}
                      title={world.title}
                      type={world.type}
                      year={world.year}
                      naturalAspect={useNatural}
                      priority={idx < 20}
                      onAspectDetected={(r) => recordAspect(world.id, r)}
                      className={useNatural ? 'w-full' : 'h-full w-full'}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => toggleSelect(world.id, e)}
                    aria-label={`Select ${world.title}`}
                    className={`absolute left-2.5 top-2.5 p-1 text-white/90 bg-black/75 transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
                      checked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                    }`}
                    style={{ borderRadius: 'var(--vb-radius-sm, 6px)' }}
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

                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1.5 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-3 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => onLogSession(world)}
                      className="inline-flex items-center gap-1 bg-white/15 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] transition-colors"
                      style={{ borderRadius: 'var(--vb-radius-sm, 6px)' }}
                    >
                      <Clock className="h-3 w-3" /> Log
                    </button>
                    {world.status !== 'Completed' ? (
                      <button
                        type="button"
                        onClick={(e) => handleStepProgress(world, e)}
                        className="bg-white/15 px-2 py-1 font-mono-num text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] transition-colors"
                        style={{ borderRadius: 'var(--vb-radius-sm, 6px)' }}
                      >
                        {world.progressTotal ? '+1' : '+10%'}
                      </button>
                    ) : (
                      <span className="font-mono-num text-[10px] text-white/80">100%</span>
                    )}
                  </div>
                </div>

                {/* Unboxed typographic metadata beneath poster */}
                <div className="mt-2.5 min-w-0 space-y-0.5 px-0.5">
                  <button
                    type="button"
                    onClick={(e) => handleItemClick(world, e)}
                    className="block w-full truncate text-left text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] transition-colors"
                  >
                    {world.title}
                  </button>
                  <p className="truncate text-xs text-[var(--vb-muted)] font-mono-num">
                    {world.type} · {liveEpLabel || world.status}
                    {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                  </p>
                </div>
              </HoverPreviewCard>
            );
          })}
        </div>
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
                        onClick={(e) => handleItemClick(world, e)}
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
                        onClick={(e) => toggleSelect(world.id, e)}
                        aria-label={`Select ${world.title}`}
                        className={`absolute left-2 top-2 z-20 p-1 text-white/90 bg-black/75 transition-opacity ${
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
                        type="button"
                        onClick={() => onLogSession(world)}
                        title="Log session"
                        aria-label={`Log session for ${world.title}`}
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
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
            const checked = selectedIds.has(world.id);
            return (
              <div
                key={world.id}
                onClick={(e) => {
                  if (isSelectionModifierEvent(e)) handleItemClick(world, e);
                }}
                className={`flex flex-col gap-4 py-4 transition-colors sm:flex-row sm:items-center sm:px-3 ${
                  checked ? 'bg-[var(--vb-accent-soft)] ring-1 ring-inset ring-[var(--vb-accent)]' : 'hover:bg-[var(--vb-surface)]/40'
                }`}
              >
                <button onClick={(e) => handleItemClick(world, e)} className="shrink-0">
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
                      onClick={(e) => handleItemClick(world, e)}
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
                    title="Optional: manually override time spent"
                    className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Time (opt.)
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
                  <tr
                    key={world.id}
                    className={`transition-colors ${
                      checked ? 'bg-[var(--vb-accent-soft)]' : 'hover:bg-[var(--vb-surface-2)]/60'
                    }`}
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <button onClick={(e) => toggleSelect(world.id, e)} aria-label={`Select ${world.title}`}>
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[var(--vb-accent)]" />
                        ) : (
                          <Square className="h-4 w-4 text-[var(--vb-muted)]" />
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        onClick={(e) => handleItemClick(world, e)}
                        className="font-medium text-[var(--vb-text)] hover:text-[var(--vb-accent)] text-left"
                      >
                        {world.title}
                      </button>
                      {world.creator && <span className="ml-2 text-xs text-[var(--vb-muted)]">{world.creator}</span>}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)]">{world.type}</td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-text)]">{getStatusLabel(world.status, world.type)}</td>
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
                        Log time
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {MEDIA_STATUSES.map((status) => {
            const colItems = filtered.filter((i) => i.status === status);
            return (
              <div
                key={status}
                className="flex flex-col gap-2.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-3.5"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="flex items-center justify-between border-b border-[var(--vb-border)] pb-2">
                  <span className="text-xs font-semibold text-[var(--vb-text)]">{getStatusLabel(status, typeFilter)}</span>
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
