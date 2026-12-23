import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  MEDIA_TYPES,
  type CatalogResult,
  type MediaStatus,
  type MediaType,
  type PosterLayoutStyle,
  type VastboundState,
} from '../types/vastbound';
import { buildOwnedMatchIndex, isCatalogResultOwned } from '../lib/core';
import { PosterArt } from './PosterArt';
import { AddStatusMenu } from './AddStatusMenu';
import { HoverPreviewCard } from './HoverPreviewCard';
import { scoreSmartMatch } from '../lib/smartSearch';
import { getPreferredArtwork, resolveBentoSlot, SQUARE_MEDIA_TYPES } from '../lib/artwork';
import {
  computeExplorerSelection,
  isEditableTarget,
  isSelectionModifierEvent,
} from '../lib/multiSelect';
import { computePosterCardMinWidthPx } from '../lib/themes';

interface ExploreCatalogPageProps {
  mode: 'explore' | 'catalog';
  state: VastboundState;
  onInspectResult: (result: CatalogResult) => void;
  onQuickSaveResult: (result: CatalogResult, status?: MediaStatus) => void;
  onOpenAddManual: (prefillType?: MediaType, prefillTitle?: string) => void;
}

type BrowseSortMode = 'popular' | 'trending' | 'new';
type BatchRows = 2 | 3 | 4 | 6;
type TableSortKey = 'rank' | 'title' | 'year' | 'score' | 'source';

type GamePlatformFilter =
  | 'all'
  | 'pc'
  | 'playstation'
  | 'nintendo'
  | 'gameboy'
  | 'xbox'
  | 'android'
  | 'ios'
  | 'retro';

const GAME_PLATFORMS: Array<[GamePlatformFilter, string]> = [
  ['all', 'All Platforms'],
  ['pc', 'PC / Steam'],
  ['playstation', 'PlayStation'],
  ['nintendo', 'Nintendo'],
  ['gameboy', 'Game Boy'],
  ['xbox', 'Xbox'],
  ['android', 'Android'],
  ['ios', 'iOS'],
  ['retro', 'Retro'],
];

const GRID_COLUMNS_BASELINE = 5;
const SQUARE_TYPES = SQUARE_MEDIA_TYPES;

const PROVIDER_HINTS: Record<MediaType, string> = {
  Movie: 'TMDB (opt.) · Apple Top Movies · IMDb',
  TV: 'TMDB (opt.) · TVmaze · Apple TV',
  Anime: 'AniList · Kitsu',
  Manga: 'AniList · Kitsu · MangaDex',
  Game: 'Steam · CheapShark · FreeToGame · App Store · Wikidata · Archive · RAWG (opt.)',
  Book: 'Apple Books · Project Gutenberg · Open Library · Google Books (opt.)',
  Comic: 'Apple Books Comics · Graphic Novels',
  Music: 'Apple Most-Played · iTunes Top · Deezer',
  Podcast: 'Apple Top Podcasts · iTunes Charts',
  Audiobook: 'Apple Top Audiobooks · LibriVox',
};

const SEARCH_PLACEHOLDERS: Record<MediaType, string> = {
  Movie: 'Inception, Blade Runner, Dune',
  TV: 'Severance, Andor, Shogun',
  Anime: 'Frieren, Cowboy Bebop, Monster',
  Manga: 'Vagabond, Berserk, Pluto',
  Game: 'Hollow Knight, Elden Ring, Hades',
  Book: 'Piranesi, Dune, Project Hail Mary',
  Comic: 'Watchmen, Sandman, Saga',
  Music: 'Radiohead, Kendrick Lamar, Daft Punk',
  Podcast: 'Radiolab, Hardcore History, 99% Invisible',
  Audiobook: 'Atomic Habits, Dune, Sapiens',
};

function formatScore(score: number | null): string | null {
  if (score === null || !Number.isFinite(score) || score <= 0) return null;
  if (score > 10) return `${Math.round(score)}%`;
  return score.toFixed(1);
}

const GridSkeletonCard: React.FC<{ square: boolean; wide?: boolean; masonry?: boolean }> = ({
  square,
  wide = false,
  masonry = false,
}) => (
  <div
    className={`flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)] ${
      masonry ? 'mb-4 break-inside-avoid' : ''
    }`}
    style={{ borderRadius: 'var(--vb-radius)' }}
    aria-hidden="true"
  >
    <div
      className={`${
        square ? 'aspect-square' : wide ? 'aspect-[16/9]' : 'aspect-[2/3]'
      } w-full animate-pulse bg-[var(--vb-surface-2)]`}
    />
    <div className="flex flex-col gap-2.5 p-3.5">
      <div className="h-3.5 w-4/5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="h-3 w-3/5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="mt-2 flex items-center justify-between pt-1">
        <div className="h-3 w-12 animate-pulse rounded bg-[var(--vb-surface-2)]" />
        <div className="h-6 w-16 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      </div>
    </div>
  </div>
);

const ListSkeletonRow: React.FC<{ square: boolean }> = ({ square }) => (
  <div className="flex items-start gap-4 p-4 sm:p-5" aria-hidden="true">
    <div
      className={`${
        square ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-24 w-16 sm:h-28 sm:w-[76px]'
      } shrink-0 animate-pulse bg-[var(--vb-surface-2)]`}
      style={{ borderRadius: '8px' }}
    />
    <div className="flex-1 space-y-2.5 pt-0.5">
      <div className="h-4 w-2/5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="h-3 w-3/5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="h-3 w-full max-w-xl animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="h-3 w-2/3 max-w-md animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </div>
    <div className="hidden sm:flex items-center gap-2 shrink-0 pt-1">
      <div className="h-8 w-20 animate-pulse rounded bg-[var(--vb-surface-2)]" />
      <div className="h-8 w-20 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </div>
  </div>
);

const TableSkeletonRow: React.FC<{ square: boolean }> = ({ square }) => (
  <tr aria-hidden="true">
    <td className="py-3 pl-4 pr-2">
      <div className="h-3 w-5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 px-3">
      <div className="flex items-center gap-3">
        <div
          className={`${square ? 'h-10 w-10' : 'h-12 w-8'} shrink-0 animate-pulse bg-[var(--vb-surface-2)]`}
          style={{ borderRadius: '5px' }}
        />
        <div className="space-y-1.5 w-48">
          <div className="h-3.5 w-4/5 animate-pulse rounded bg-[var(--vb-surface-2)]" />
          <div className="h-2.5 w-1/2 animate-pulse rounded bg-[var(--vb-surface-2)]" />
        </div>
      </div>
    </td>
    <td className="py-3 px-3 hidden md:table-cell">
      <div className="h-3 w-28 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 px-3 hidden lg:table-cell">
      <div className="h-3 w-24 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 px-3">
      <div className="ml-auto h-3 w-10 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 px-3">
      <div className="ml-auto h-3 w-10 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 px-3 hidden sm:table-cell">
      <div className="h-3 w-20 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
    <td className="py-3 pl-3 pr-4">
      <div className="ml-auto h-6 w-16 animate-pulse rounded bg-[var(--vb-surface-2)]" />
    </td>
  </tr>
);

export const ExploreCatalogPage: React.FC<ExploreCatalogPageProps> = ({
  mode,
  state,
  onInspectResult,
  onQuickSaveResult,
  onOpenAddManual,
}) => {
  const [activeType, setActiveType] = useState<MediaType>(mode === 'explore' ? 'Movie' : 'Book');
  const [browseMode, setBrowseMode] = useState<BrowseSortMode>('popular');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState<CatalogResult[]>([]);
  const [providerLabel, setProviderLabel] = useState('');
  const [sources, setSources] = useState<string[]>([]);
  const [totalAvailable, setTotalAvailable] = useState<number | null>(null);
  const [loadedTotal, setLoadedTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [gamePlatform, setGamePlatform] = useState<GamePlatformFilter>('all');
  const [batchRows, setBatchRows] = useState<BatchRows>(3);
  const [hideOwned, setHideOwned] = useState(false);
  const [sortKey, setSortKey] = useState<TableSortKey>('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [genreFilter, setGenreFilter] = useState('');
  const [studioFilter, setStudioFilter] = useState('');
  const [castFilter, setCastFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [minScoreFilter, setMinScoreFilter] = useState('');
  const [serverFilters, setServerFilters] = useState({
    genre: '',
    studio: '',
    cast: '',
    language: '',
    minScore: '',
  });
  const [expandedFrom, setExpandedFrom] = useState('');
  // Detected intrinsic image aspect ratios keyed by provider:id so bento cards never crop posters
  const [detectedRatios, setDetectedRatios] = useState<Record<string, number>>({});
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const anchorKeyRef = useRef<string | null>(null);

  // Layout & hover style are controlled centrally from Settings -> Appearance
  const posterLayout: PosterLayoutStyle = state.settings.posterLayout ?? 'adaptive-bento';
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
  const layout =
    posterLayout === 'adaptive-bento'
      ? 'bento'
      : posterLayout === 'uniform-grid'
        ? 'grid'
        : posterLayout;

  // Always prefer cover art automatically (only relax automatically on console/retro/android archives that rarely carry covers)
  const autoCoversOnly =
    activeType !== 'Game' || gamePlatform === 'all' || gamePlatform === 'pc' || gamePlatform === 'ios';

  const recordAspect = useCallback((key: string, ratio: number) => {
    setDetectedRatios((prev) => {
      const existing = prev[key];
      if (existing && Math.abs(existing - ratio) < 0.05) return prev;
      return { ...prev, [key]: ratio };
    });
  }, []);

  const requestSeqRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const colsBaseline = activeType === 'Game' ? 3 : GRID_COLUMNS_BASELINE;
  const batchLimit = batchRows * colsBaseline;
  const isSquare = SQUARE_TYPES.has(activeType);

  const ownedIndex = useMemo(() => buildOwnedMatchIndex(state.items), [state.items]);

  const isOwned = useCallback(
    (r: CatalogResult) => isCatalogResultOwned(r, ownedIndex),
    [ownedIndex]
  );

  const fetchCatalog = useCallback(
    async (opts: {
      type: MediaType;
      q: string;
      bMode: BrowseSortMode;
      targetOffset: number;
      limit: number;
      onlyCovers: boolean;
      platform?: GamePlatformFilter;
      filters?: { genre: string; studio: string; cast: string; language: string; minScore: string };
      append: boolean;
    }) => {
      const seq = ++requestSeqRef.current;
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          type: opts.type,
          q: opts.q.trim(),
          mode: opts.q.trim() ? 'search' : opts.bMode,
          offset: String(opts.targetOffset),
          limit: String(opts.limit),
          coversOnly: opts.onlyCovers ? '1' : '0',
        });
        if (opts.type === 'Game' && opts.platform && opts.platform !== 'all') {
          params.set('platform', opts.platform);
        }
        if (opts.filters) {
          if (opts.filters.genre.trim()) params.set('genre', opts.filters.genre.trim());
          if (opts.filters.studio.trim()) params.set('studio', opts.filters.studio.trim());
          if (opts.filters.cast.trim()) params.set('cast', opts.filters.cast.trim());
          if (opts.filters.language.trim()) params.set('language', opts.filters.language.trim());
          if (opts.filters.minScore.trim()) params.set('minScore', opts.filters.minScore.trim());
        }
        const res = await fetch(`/api/catalog/search?${params.toString()}`);
        const json = await res.json();
        if (seq !== requestSeqRef.current) return;

        if (json.error) setError(json.error);

        const incoming: CatalogResult[] = Array.isArray(json.results) ? json.results : [];
        setResults((prev) => {
          if (!opts.append) return incoming;
          const seen = new Set(prev.map((x) => `${x.type}:${x.title.toLowerCase()}`));
          const uniqueIncoming = incoming.filter((x) => {
            const key = `${x.type}:${x.title.toLowerCase()}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          return [...prev, ...uniqueIncoming];
        });

        setProviderLabel(json.provider || PROVIDER_HINTS[opts.type]);
        setSources(Array.isArray(json.sources) ? json.sources : []);
        setTotalAvailable(typeof json.total === 'number' ? json.total : null);
        setLoadedTotal(typeof json.loadedTotal === 'number' ? json.loadedTotal : incoming.length);
        setOffset(typeof json.nextOffset === 'number' ? json.nextOffset : opts.targetOffset + incoming.length);
        setHasMore(Boolean(json.hasMore));
        setExpandedFrom(typeof json.expandedFrom === 'string' ? json.expandedFrom : '');
      } catch {
        if (seq !== requestSeqRef.current) return;
        setError('Could not reach live catalog sources. You can still add any title manually.');
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    []
  );

  // Debounce rich metadata filters so typing "Marvel" or "Japanese" queries live server APIs smoothly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setServerFilters((prev) => {
        const next = {
          genre: genreFilter.trim(),
          studio: studioFilter.trim(),
          cast: castFilter.trim(),
          language: languageFilter.trim(),
          minScore: minScoreFilter.trim(),
        };
        if (
          prev.genre === next.genre &&
          prev.studio === next.studio &&
          prev.cast === next.cast &&
          prev.language === next.language &&
          prev.minScore === next.minScore
        ) {
          return prev;
        }
        return next;
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [genreFilter, studioFilter, castFilter, languageFilter, minScoreFilter]);

  // Refetch whenever category, platform, feed mode, search, batch size, or active metadata filters change
  useEffect(() => {
    setResults([]);
    setOffset(0);
    setHasMore(false);
    setExpandedFrom('');
    fetchCatalog({
      type: activeType,
      q: submittedQuery,
      bMode: browseMode,
      targetOffset: 0,
      limit: batchLimit,
      onlyCovers: autoCoversOnly,
      platform: gamePlatform,
      filters: serverFilters,
      append: false,
    });
  }, [activeType, gamePlatform, browseMode, submittedQuery, autoCoversOnly, batchLimit, serverFilters, fetchCatalog]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed === submittedQuery) {
      fetchCatalog({
        type: activeType,
        q: trimmed,
        bMode: browseMode,
        targetOffset: 0,
        limit: batchLimit,
        onlyCovers: autoCoversOnly,
        platform: gamePlatform,
        filters: serverFilters,
        append: false,
      });
    } else {
      setSubmittedQuery(trimmed);
    }
  };

  const handleClearSearch = () => {
    setQuery('');
    setSubmittedQuery('');
    setExpandedFrom('');
  };

  const handleLoadMore = useCallback(() => {
    if (loadingMore || loading || !hasMore) return;
    fetchCatalog({
      type: activeType,
      q: submittedQuery,
      bMode: browseMode,
      targetOffset: offset,
      limit: batchLimit,
      onlyCovers: autoCoversOnly,
      platform: gamePlatform,
      filters: serverFilters,
      append: true,
    });
  }, [loadingMore, loading, hasMore, fetchCatalog, activeType, gamePlatform, submittedQuery, browseMode, offset, batchLimit, autoCoversOnly, serverFilters]);

  const lastAutoOffsetRef = useRef<number>(-1);
  const filtersArePending =
    genreFilter.trim() !== serverFilters.genre ||
    studioFilter.trim() !== serverFilters.studio ||
    castFilter.trim() !== serverFilters.cast ||
    languageFilter.trim() !== serverFilters.language ||
    minScoreFilter.trim() !== serverFilters.minScore;

  // Reset auto-scroll offset tracker whenever the underlying query/category/filters change
  useEffect(() => {
    lastAutoOffsetRef.current = -1;
  }, [activeType, gamePlatform, browseMode, submittedQuery, batchLimit, serverFilters]);

  // Smooth automatic infinite scroll as user approaches the bottom of the feed.
  // Pauses when "Hide saved" is active or when a filter edit is pending so empty screens never loop.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore || results.length === 0 || hideOwned || filtersArePending) return;
    if (offset <= lastAutoOffsetRef.current) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          lastAutoOffsetRef.current = offset;
          handleLoadMore();
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, results.length, hideOwned, filtersArePending, offset, handleLoadMore]);

  const handleToggleSort = (key: TableSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'year' || key === 'score' ? 'desc' : 'asc');
    }
  };

  const activeAdvancedFilterCount = [genreFilter, studioFilter, castFilter, languageFilter, minScoreFilter].filter(
    (v) => v.trim().length > 0
  ).length;

  const displayedResults = useMemo(() => {
    // Metadata filters (genre, studio, cast, language, minScore) are now executed server-side against live providers
    // so we trust the server's verified matches instead of dropping entries missing optional secondary fields.
    const filtered = hideOwned ? results.filter((item) => !isOwned(item)) : results;

    if (submittedQuery.trim() && (layout !== 'table' || sortKey === 'rank')) {
      return [...filtered].sort((a, b) => scoreSmartMatch(submittedQuery, b) - scoreSmartMatch(submittedQuery, a));
    }

    if (layout !== 'table' || sortKey === 'rank') return filtered;

    return [...filtered].sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'title':
          return a.title.localeCompare(b.title) * mult;
        case 'year':
          return ((a.year || 0) - (b.year || 0)) * mult;
        case 'score': {
          const sa = a.score !== null ? (a.score > 10 ? a.score / 10 : a.score) : -1;
          const sb = b.score !== null ? (b.score > 10 ? b.score / 10 : b.score) : -1;
          return (sa - sb) * mult;
        }
        case 'source':
          return a.providerLabel.localeCompare(b.providerLabel) * mult;
        default:
          return 0;
      }
    });
  }, [
    results,
    hideOwned,
    isOwned,
    layout,
    sortKey,
    sortDir,
    submittedQuery,
  ]);

  const orderedKeys = useMemo(
    () => displayedResults.map((item) => `${item.provider}-${item.id}`),
    [displayedResults]
  );

  const clearCatalogSelection = useCallback(() => {
    setSelectedKeys(new Set());
    anchorKeyRef.current = null;
  }, []);

  useEffect(() => {
    clearCatalogSelection();
  }, [activeType, submittedQuery, clearCatalogSelection]);

  const handleResultClick = useCallback(
    (itemKey: string, item: CatalogResult, e: React.MouseEvent) => {
      if (isSelectionModifierEvent(e)) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedKeys((prev) => {
          const result = computeExplorerSelection({
            orderedIds: orderedKeys,
            currentSelected: prev,
            anchorId: anchorKeyRef.current,
            clickedId: itemKey,
            modifiers: { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey },
            mode: 'modifier',
          });
          anchorKeyRef.current = result.anchorId;
          return result.selected;
        });
        return;
      }
      onInspectResult(item);
    },
    [orderedKeys, onInspectResult]
  );

  const handleBulkSaveSelected = useCallback(
    (status: MediaStatus) => {
      const toSave = displayedResults.filter((item) => {
        const key = `${item.provider}-${item.id}`;
        return selectedKeys.has(key) && !isOwned(item);
      });
      for (const item of toSave) {
        onQuickSaveResult(item, status);
      }
      clearCatalogSelection();
    },
    [displayedResults, selectedKeys, isOwned, onQuickSaveResult, clearCatalogSelection]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        if (orderedKeys.length === 0) return;
        e.preventDefault();
        setSelectedKeys(new Set(orderedKeys));
        anchorKeyRef.current = orderedKeys[0] || null;
      } else if (e.key === 'Escape' && selectedKeys.size > 0) {
        clearCatalogSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderedKeys, selectedKeys.size, clearCatalogSelection]);

  const skeletonCount = loadingMore ? Math.min(batchLimit, 15) : batchLimit;
  const listSkeletonCount = loadingMore ? Math.min(batchRows * 2, 8) : Math.min(batchRows * 2, 10);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            Discover
          </h1>
          <p className="mt-1.5 text-sm text-[var(--vb-muted)]">
            Multi-source keyless discovery across ten formats—deduplicated, chart-ranked, and filtered for artwork.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAddManual(activeType, query)}
          className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-2 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] transition-colors whitespace-nowrap"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Plus className="h-3.5 w-3.5" /> Add manually
        </button>
      </div>

      {/* Category Strip + Search + Controls */}
      <div
        className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5 sm:p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {MEDIA_TYPES.map((type) => {
            const isActive = activeType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setActiveType(type);
                  setSortKey('rank');
                  setSortDir('asc');
                }}
                className={`relative px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[var(--vb-accent-fg)]'
                    : 'bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="vb-discover-type-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  />
                )}
                <span className="relative z-10">{type}</span>
              </button>
            );
          })}
        </div>

        {/* Game Console & Mobile Platform Strip */}
        {activeType === 'Game' && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {GAME_PLATFORMS.map(([platKey, platLabel]) => {
              const active = gamePlatform === platKey;
              return (
                <button
                  key={platKey}
                  type="button"
                  onClick={() => setGamePlatform(platKey)}
                  className={`border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {platLabel}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 min-w-[240px] gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${activeType.toLowerCase()} (e.g. ${SEARCH_PLACEHOLDERS[activeType]})…`}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] py-2 pl-9 pr-9 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '8px' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
              style={{ borderRadius: '8px' }}
            >
              Search
            </button>
          </form>

          {/* Feed Ranking (always shown when not actively searching) */}
          {!submittedQuery.trim() && (
            <div className="flex items-center gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
              {(
                [
                  ['popular', 'Popular'],
                  ['trending', 'Trending'],
                  ['new', 'Recent'],
                ] as const
              ).map(([m, label]) => {
                const isActive = browseMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBrowseMode(m)}
                    className={`relative px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive ? 'text-[var(--vb-accent)]' : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="vb-discover-sort-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 bg-[var(--vb-surface)] shadow-sm"
                        style={{ borderRadius: '6px' }}
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Rich Filters Trigger */}
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              filtersOpen || activeAdvancedFilterCount > 0
                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
          </button>
        </div>

        {/* Collapsible Genre, Studio, Actor, Language & Rating Filters */}
        {filtersOpen && (
          <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--vb-border)] pt-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              placeholder="Genre (e.g. Sci-Fi, RPG)…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={studioFilter}
              onChange={(e) => setStudioFilter(e.target.value)}
              placeholder="Studio / Creator…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={castFilter}
              onChange={(e) => setCastFilter(e.target.value)}
              placeholder="Actor / Cast…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <input
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              placeholder="Language (e.g. Japanese)…"
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            />
            <select
              aria-label="Minimum IMDb/TMDB/RT rating"
              value={minScoreFilter}
              onChange={(e) => setMinScoreFilter(e.target.value)}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '6px' }}
            >
              <option value="">Any rating (IMDb/TMDB/RT)</option>
              <option value="9">9.0+ / 90%+</option>
              <option value="8">8.0+ / 80%+</option>
              <option value="7">7.0+ / 70%+</option>
              <option value="6">6.0+ / 60%+</option>
            </select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHideOwned((v) => !v)}
                aria-pressed={hideOwned}
                className={`flex-1 inline-flex items-center justify-center gap-1 border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  hideOwned
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                    : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                <Check className="h-3 w-3" /> Hide saved
              </button>
              {activeAdvancedFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGenreFilter('');
                    setStudioFilter('');
                    setCastFilter('');
                    setLanguageFilter('');
                    setMinScoreFilter('');
                  }}
                  className="px-2 py-1.5 text-xs text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quiet Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--vb-border)] pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[var(--vb-muted)]">
            {expandedFrom && (
              <span>
                Smart match for “{submittedQuery}” → <strong className="text-[var(--vb-text)]">{expandedFrom}</strong>
              </span>
            )}
            <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>Batch</span>
              <select
                value={batchRows}
                onChange={(e) => setBatchRows(Number(e.target.value) as BatchRows)}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-0.5 font-mono-num text-[11px] text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '6px' }}
              >
                <option value={2}>2 rows</option>
                <option value={3}>3 rows</option>
                <option value={4}>4 rows</option>
                <option value={6}>6 rows</option>
              </select>
            </label>
          </div>

          <p className="text-[var(--vb-muted)]">
            {sources.length > 0 ? (
              <>
                <span className="font-mono-num text-[var(--vb-text)]">{sources.length}</span>{' '}
                {sources.length === 1 ? 'source' : 'sources'}:{' '}
                <span className="text-[var(--vb-text)]">{sources.join(' · ')}</span>
                {displayedResults.length > 0 && (
                  <span className="font-mono-num">
                    {' '}·{' '}
                    {totalAvailable !== null
                      ? `${displayedResults.length}/${totalAvailable} shown`
                      : `${displayedResults.length} shown${hasMore ? '+' : ''} · ${loadedTotal} buffered`}
                  </span>
                )}
              </>
            ) : (
              <>
                Sources: <span className="text-[var(--vb-text)]">{providerLabel || PROVIDER_HINTS[activeType]}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {error && (
        <div
          className="border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {error}
        </div>
      )}

      {/* Results Area */}
      {loading && results.length === 0 ? (
        layout === 'bento' ? (
          <div
            className="grid grid-cols-2 grid-flow-dense items-start lg:grid-cols-4"
            style={{ gap: 'var(--vb-grid-gap, 26px)' }}
          >
            {Array.from({ length: Math.min(skeletonCount, 8) }).map((_, idx) => (
              <div key={`bs-${idx}`} className="col-span-1">
                <GridSkeletonCard square={isSquare} wide={false} />
              </div>
            ))}
          </div>
        ) : layout === 'grid' ? (
          <div
            className={
              activeType === 'Game'
                ? 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
            }
          >
            {Array.from({ length: skeletonCount }).map((_, idx) => (
              <GridSkeletonCard key={`gs-${idx}`} square={isSquare} wide={activeType === 'Game'} />
            ))}
          </div>
        ) : layout === 'list' ? (
          <div
            className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface)]"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            {Array.from({ length: listSkeletonCount }).map((_, idx) => (
              <ListSkeletonRow key={`ls-${idx}`} square={isSquare} />
            ))}
          </div>
        ) : (
          <div
            className="overflow-x-auto border border-[var(--vb-border)] bg-[var(--vb-surface)]"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--vb-border)] text-[11px] uppercase tracking-[0.08em] text-[var(--vb-muted)]">
                  <th className="py-3 pl-4 pr-2 font-medium w-10">#</th>
                  <th className="py-3 px-3 font-medium">Title</th>
                  <th className="py-3 px-3 font-medium hidden md:table-cell">Creator / Studio</th>
                  <th className="py-3 px-3 font-medium hidden lg:table-cell">Genre</th>
                  <th className="py-3 px-3 font-medium text-right">Year</th>
                  <th className="py-3 px-3 font-medium text-right">Score</th>
                  <th className="py-3 px-3 font-medium hidden sm:table-cell">Source</th>
                  <th className="py-3 pl-3 pr-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vb-border)]">
                {Array.from({ length: Math.min(batchLimit, 12) }).map((_, idx) => (
                  <TableSkeletonRow key={`ts-${idx}`} square={isSquare} />
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : displayedResults.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 border border-dashed border-[var(--vb-border-strong)] py-16 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Compass className="h-7 w-7 text-[var(--vb-muted)]" />
          <p className="font-display text-xl text-[var(--vb-text)]">No matching entries found</p>
          <p className="max-w-md text-sm text-[var(--vb-muted)]">
            {hideOwned && results.length > 0
              ? 'Everything on this page is already in your library. Turn off “Hide saved” or load more rows.'
              : activeAdvancedFilterCount > 0
                ? 'Try clearing one or more filters to broaden results.'
                : `Try another search phrase or add “${query || activeType}” directly to your archive manually.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {(studioFilter.trim() || castFilter.trim() || genreFilter.trim()) && (
              <button
                type="button"
                onClick={() => {
                  const term = (studioFilter.trim() || castFilter.trim() || genreFilter.trim());
                  setGenreFilter('');
                  setStudioFilter('');
                  setCastFilter('');
                  setLanguageFilter('');
                  setMinScoreFilter('');
                  setQuery(term);
                  setSubmittedQuery(term);
                }}
                className="border border-[var(--vb-accent)]/50 bg-[var(--vb-accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '8px' }}
              >
                Search catalog for “{studioFilter.trim() || castFilter.trim() || genreFilter.trim()}”
              </button>
            )}
            {activeAdvancedFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setGenreFilter('');
                  setStudioFilter('');
                  setCastFilter('');
                  setLanguageFilter('');
                  setMinScoreFilter('');
                }}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '8px' }}
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAddManual(activeType, query)}
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              Add manually
            </button>
          </div>
        </div>
      ) : layout === 'bento' ? (
        <div className={customPosterMinW && customPosterMinW > 1200 ? 'overflow-x-auto pb-4' : ''}>
        <div
          className={
            customPosterMinW
              ? 'grid grid-flow-dense items-start'
              : 'grid grid-cols-2 grid-flow-dense items-start lg:grid-cols-4'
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
          {displayedResults.map((item, idx) => {
            const saved = isOwned(item);
            const scoreText = formatScore(item.score);
            const staggerMs = Math.min(idx % 8, 7) * 24;
            const itemKey = `${item.provider}-${item.id}`;

            // Strict portrait-first selection: wide slots are ONLY used when no portrait poster exists
            // or the real loaded artwork is genuinely landscape (naturalWidth / naturalHeight > 1.2).
            const preferred = getPreferredArtwork({
              type: item.type,
              provider: item.provider,
              id: item.id,
              poster: item.poster,
              banner: item.banner,
            });
            const slot = resolveBentoSlot({
              detectedRatio: detectedRatios[itemKey],
              inferredLandscape: preferred.inferredLandscape,
              isSquareType: preferred.isSquareType,
            });

            const hoverCardData = {
              id: item.id,
              provider: item.provider,
              title: item.title,
              type: item.type,
              year: item.year,
              score: item.score,
              genre: item.genre,
              creator: item.creator,
              studio: item.studio,
              language: item.language,
              description: item.description,
              poster: preferred.primaryUrl || item.poster,
              banner: preferred.previewBannerUrl || item.banner,
              badgeText: item.providerLabel,
            };

            const hoverAction = saved ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)]">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            ) : (
              <AddStatusMenu
                compact
                mediaType={item.type}
                onSelect={(status) => onQuickSaveResult(item, status)}
              />
            );

            const selected = selectedKeys.has(itemKey);

            // Portrait card: full-bleed artwork with bottom scrim & hover/focus quick-add
            if (slot.orientation === 'portrait') {
              return (
                <HoverPreviewCard
                  key={itemKey}
                  hoverStyle={hoverStyle}
                  hoverConfig={hoverConfig}
                  reducedMotion={state.settings.reducedMotion}
                  data={hoverCardData}
                  onInspect={() => onInspectResult(item)}
                  actionSlot={hoverAction}
                  className={`vb-card-enter col-span-1 flex flex-col overflow-hidden border bg-[var(--vb-surface)] transition-shadow ${
                    selected
                      ? 'border-[var(--vb-highlight,var(--vb-accent))] ring-2 ring-[var(--vb-highlight,var(--vb-accent))] ring-offset-2 ring-offset-[var(--vb-bg)]'
                      : 'border-[var(--vb-border)]'
                  }`}
                  style={{
                    borderRadius: 'var(--vb-radius)',
                    ['--vb-delay' as string]: `${staggerMs}ms`,
                  }}
                >
                  <div
                    className="relative w-full overflow-hidden bg-[var(--vb-surface-2)]"
                    style={{ aspectRatio: slot.aspectRatio }}
                  >
                    <button
                      type="button"
                      onClick={(e) => handleResultClick(itemKey, item, e)}
                      className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vb-accent)]"
                    >
                      <PosterArt
                        src={preferred.primaryUrl}
                        fallbackSrc={preferred.fallbackUrl}
                        title={item.title}
                        type={item.type}
                        year={item.year}
                        priority={idx < 20}
                        onAspectDetected={(r) => recordAspect(itemKey, r)}
                        className="h-full w-full"
                      />
                    </button>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(7,10,16,0.92) 0%, rgba(7,10,16,0.42) 34%, transparent 62%)',
                      }}
                    />
                    {scoreText && (
                      <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
                        <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                        {scoreText}
                      </span>
                    )}
                    {saved && (
                      <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-[var(--vb-accent)] backdrop-blur-sm">
                        <Check className="h-3 w-3" /> Saved
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-display line-clamp-2 text-[15px] font-semibold leading-snug text-white">
                          {item.title}
                        </p>
                        <p className="mt-1 truncate text-xs text-white/75">
                          {[item.genre || item.studio || item.creator, item.year].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {!saved && (
                        <div className="pointer-events-auto shrink-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                          <AddStatusMenu
                            compact
                            mediaType={item.type}
                            onSelect={(status) => onQuickSaveResult(item, status)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </HoverPreviewCard>
              );
            }

            // Truly landscape card (col-span-2) or square audio card (col-span-1):
            // Structured footer below artwork so logos, edge titles, and album typography are never cropped or covered.
            const isLandscape = slot.orientation === 'landscape';
            return (
              <HoverPreviewCard
                key={itemKey}
                hoverStyle={hoverStyle}
                hoverConfig={hoverConfig}
                reducedMotion={state.settings.reducedMotion}
                data={hoverCardData}
                onInspect={() => onInspectResult(item)}
                actionSlot={hoverAction}
                className={`vb-card-enter ${slot.colSpanClass} flex flex-col overflow-hidden border bg-[var(--vb-surface)] transition-shadow ${
                  selected
                    ? 'border-[var(--vb-highlight,var(--vb-accent))] ring-2 ring-[var(--vb-highlight,var(--vb-accent))] ring-offset-2 ring-offset-[var(--vb-bg)]'
                    : 'border-[var(--vb-border)]'
                }`}
                style={{
                  borderRadius: 'var(--vb-radius)',
                  ['--vb-delay' as string]: `${staggerMs}ms`,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => handleResultClick(itemKey, item, e)}
                  className="relative block w-full overflow-hidden bg-[var(--vb-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vb-accent)]"
                  style={{ aspectRatio: slot.aspectRatio }}
                >
                  <PosterArt
                    src={preferred.primaryUrl}
                    fallbackSrc={preferred.fallbackUrl}
                    title={item.title}
                    type={item.type}
                    year={item.year}
                    priority={idx < 20}
                    onAspectDetected={(r) => recordAspect(itemKey, r)}
                    className="h-full w-full"
                  />
                  {scoreText && (
                    <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
                      <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                      {scoreText}
                    </span>
                  )}
                </button>
                <div className={`flex flex-1 flex-col justify-between gap-2 ${isLandscape ? 'p-4' : 'p-3.5'}`}>
                  <div className="min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={(e) => handleResultClick(itemKey, item, e)}
                      className={`line-clamp-1 w-full text-left font-semibold leading-snug text-[var(--vb-text)] hover:text-[var(--vb-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
                        isLandscape ? 'font-display text-lg' : 'text-sm'
                      }`}
                    >
                      {item.title}
                    </button>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 truncate text-xs text-[var(--vb-muted)]">
                      {isLandscape && scoreText && (
                        <>
                          <span className="inline-flex items-center gap-1 font-mono-num font-medium text-amber-400">
                            <Star className="h-3 w-3" fill="currentColor" />
                            {scoreText}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="truncate">
                        {isLandscape
                          ? [item.providerLabel, item.studio || item.creator].filter(Boolean).join(' · ')
                          : [item.studio || item.creator || item.genre || item.type, item.year]
                              .filter(Boolean)
                              .join(' · ')}
                      </span>
                    </p>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-3 border-t border-[var(--vb-border)]/70 pt-2.5">
                    <span className="min-w-0 truncate text-xs text-[var(--vb-muted)]">
                      {isLandscape
                        ? [item.genre || item.type, item.year].filter(Boolean).join(' · ')
                        : item.genre || item.providerLabel}
                    </span>
                    {saved ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--vb-accent)]">
                        <Check className="h-3.5 w-3.5" /> Saved
                      </span>
                    ) : (
                      <div className="shrink-0">
                        <AddStatusMenu
                          compact
                          mediaType={item.type}
                          onSelect={(status) => onQuickSaveResult(item, status)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </HoverPreviewCard>
            );
          })}
          {loadingMore &&
            Array.from({ length: Math.min(skeletonCount, 4) }).map((_, idx) => (
              <div key={`bm-${idx}`} className="col-span-1">
                <GridSkeletonCard square={isSquare} wide={false} />
              </div>
            ))}
        </div>
        </div>
      ) : layout === 'grid' ? (
        (() => {
          const isNatural = (state.settings.posterFit ?? 'natural') === 'natural';
          const gameWide = activeType === 'Game';
          // True horizontal row-by-row grid (never vertical CSS columns) so cards fill left-to-right and never reshuffle on load.
          // Wide landscape game banners get generous 1 / 2 / 3 columns instead of tiny 1/5th tiles.
          const containerCls = gameWide
            ? `grid gap-5 ${
                state.settings.posterSize === 'small'
                  ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                  : state.settings.posterSize === 'xlarge'
                    ? 'grid-cols-1 lg:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              } ${isNatural ? 'items-start' : ''}`
            : `grid gap-4 ${
                state.settings.posterSize === 'small'
                  ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
                  : state.settings.posterSize === 'xlarge'
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    : state.settings.posterSize === 'large'
                      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
              } ${isNatural ? 'items-start' : ''}`;
          const uniformAspect = isSquare
            ? 'aspect-square'
            : gameWide
              ? 'aspect-[460/215]'
              : 'aspect-[2/3]';
          return (
            <div className={customPosterMinW && customPosterMinW > 1200 ? 'overflow-x-auto pb-4' : ''}>
            <div
              className={customPosterMinW ? `grid ${isNatural ? 'items-start' : ''}` : containerCls}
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
              {displayedResults.map((item, idx) => {
                const itemKey = `${item.provider}-${item.id}`;
                const selected = selectedKeys.has(itemKey);
                const saved = isOwned(item);
                const scoreText = formatScore(item.score);
                const staggerMs = Math.min(idx % (gameWide ? 6 : 12), 10) * 30;
                return (
                  <article
                    key={itemKey}
                    className={`vb-card-enter group flex flex-col overflow-hidden border bg-[var(--vb-surface)] transition-[transform,border-color,box-shadow] duration-250 hover:-translate-y-1 hover:shadow-xl ${
                      selected
                        ? 'border-[var(--vb-accent)] ring-2 ring-[var(--vb-accent)] ring-offset-2 ring-offset-[var(--vb-bg)]'
                        : 'border-[var(--vb-border)] hover:border-[var(--vb-border-strong)]'
                    }`}
                    style={{
                      borderRadius: 'var(--vb-radius)',
                      ['--vb-delay' as string]: `${staggerMs}ms`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => handleResultClick(itemKey, item, e)}
                      className="relative block w-full text-left overflow-hidden"
                    >
                      <PosterArt
                        src={item.poster}
                        fallbackSrc={item.banner}
                        title={item.title}
                        type={item.type}
                        year={item.year}
                        naturalAspect={isNatural}
                        priority={idx < 10}
                        className={isNatural ? 'w-full' : `${uniformAspect} w-full`}
                      />
                      {scoreText && (
                        <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-white">
                          <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                          {scoreText}
                        </span>
                      )}
                      {item.year && (
                        <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-black/80 px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-white/90">
                          {item.year}
                        </span>
                      )}
                    </button>
                <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                  <button
                    type="button"
                    onClick={(e) => handleResultClick(itemKey, item, e)}
                    className="line-clamp-2 text-left text-sm font-semibold leading-snug text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                  >
                    {item.title}
                  </button>
                  <p className="truncate text-xs text-[var(--vb-muted)]">
                    {item.creator || item.genre || item.providerLabel}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--vb-border)]/70 pt-2.5">
                    <span className="truncate text-[11px] uppercase tracking-[0.06em] text-[var(--vb-muted)]">
                      {item.providerLabel}
                    </span>
                    {saved ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] shrink-0">
                        <Check className="h-3.5 w-3.5" /> Saved
                      </span>
                    ) : (
                      <AddStatusMenu
                        compact
                        mediaType={item.type}
                        onSelect={(status) => onQuickSaveResult(item, status)}
                      />
                    )}
                  </div>
                </div>
              </article>
            );
          })}
              {loadingMore &&
                Array.from({ length: skeletonCount }).map((_, idx) => (
                  <GridSkeletonCard
                    key={`gm-${idx}`}
                    square={isSquare}
                    wide={gameWide}
                  />
                ))}
            </div>
            </div>
          );
        })()
      ) : layout === 'list' ? (
        <div
          className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface)]"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {displayedResults.map((item, idx) => {
            const itemKey = `${item.provider}-${item.id}`;
            const selected = selectedKeys.has(itemKey);
            const saved = isOwned(item);
            const scoreText = formatScore(item.score);
            return (
              <article
                key={itemKey}
                onClick={(e) => {
                  if (isSelectionModifierEvent(e)) handleResultClick(itemKey, item, e);
                }}
                className={`vb-card-enter group flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5 transition-colors ${
                  selected ? 'bg-[var(--vb-accent-soft)] ring-1 ring-inset ring-[var(--vb-accent)]' : 'hover:bg-[var(--vb-surface-2)]/40'
                }`}
                style={{ ['--vb-delay' as string]: `${Math.min(idx % 12, 10) * 28}ms` }}
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <button type="button" onClick={(e) => handleResultClick(itemKey, item, e)} className="shrink-0">
                    <PosterArt
                      src={item.poster}
                      fallbackSrc={item.banner}
                      title={item.title}
                      type={item.type}
                      year={item.year}
                      priority={idx < 8}
                      className={`${
                        isSquare ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-24 w-16 sm:h-28 sm:w-[76px]'
                      } rounded-lg shadow-md`}
                      compact
                    />
                  </button>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleResultClick(itemKey, item, e)}
                        className="font-display text-left text-lg font-semibold leading-tight text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                      >
                        {item.title}
                      </button>
                      {scoreText && (
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--vb-accent-soft)] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--vb-accent)]">
                          <Star className="h-3 w-3" fill="currentColor" />
                          {scoreText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--vb-muted)]">
                      {item.year ? <span className="font-mono-num text-[var(--vb-text)]">{item.year}</span> : null}
                      {item.year && (item.creator || item.genre) ? ' · ' : ''}
                      {item.creator ? <span className="text-[var(--vb-text)]">{item.creator}</span> : null}
                      {item.creator && item.genre ? ' · ' : ''}
                      {item.genre || null}
                    </p>
                    {item.description ? (
                      <p className="max-w-3xl text-xs leading-relaxed text-[var(--vb-muted)] line-clamp-2">
                        {item.description}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[var(--vb-muted)]">
                      <span>Source: {item.providerLabel}</span>
                      {item.totalUnits ? (
                        <span className="font-mono-num">
                          {item.totalUnits} {item.progressUnit}
                        </span>
                      ) : null}
                      {item.externalUrl && (
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-[var(--vb-accent)]"
                        >
                          Details <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                  <button
                    type="button"
                    onClick={() => onInspectResult(item)}
                    className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                    style={{ borderRadius: '6px' }}
                  >
                    Dossier
                  </button>
                  {saved ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--vb-accent)] whitespace-nowrap">
                      <Check className="h-3.5 w-3.5" /> In library
                    </span>
                  ) : (
                    <AddStatusMenu
                      primary
                      mediaType={item.type}
                      onSelect={(status) => onQuickSaveResult(item, status)}
                    />
                  )}
                </div>
              </article>
            );
          })}
          {loadingMore &&
            Array.from({ length: listSkeletonCount }).map((_, idx) => (
              <ListSkeletonRow key={`lm-${idx}`} square={isSquare} />
            ))}
        </div>
      ) : (
        <div
          className="overflow-x-auto border border-[var(--vb-border)] bg-[var(--vb-surface)]"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-[var(--vb-surface)]">
              <tr className="border-b border-[var(--vb-border)] text-[11px] uppercase tracking-[0.08em] text-[var(--vb-muted)]">
                <th className="py-3 pl-4 pr-2 font-medium w-10">#</th>
                <th className="py-3 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('title')}
                    className={`inline-flex items-center gap-1 hover:text-[var(--vb-text)] ${
                      sortKey === 'title' ? 'text-[var(--vb-accent)]' : ''
                    }`}
                  >
                    Title <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium hidden md:table-cell">Creator / Studio</th>
                <th className="py-3 px-3 font-medium hidden lg:table-cell">Genre</th>
                <th className="py-3 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('year')}
                    className={`inline-flex items-center justify-end gap-1 hover:text-[var(--vb-text)] ${
                      sortKey === 'year' ? 'text-[var(--vb-accent)]' : ''
                    }`}
                  >
                    Year <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('score')}
                    className={`inline-flex items-center justify-end gap-1 hover:text-[var(--vb-text)] ${
                      sortKey === 'score' ? 'text-[var(--vb-accent)]' : ''
                    }`}
                  >
                    Score <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium hidden sm:table-cell">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('source')}
                    className={`inline-flex items-center gap-1 hover:text-[var(--vb-text)] ${
                      sortKey === 'source' ? 'text-[var(--vb-accent)]' : ''
                    }`}
                  >
                    Source <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 pl-3 pr-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vb-border)]">
              {displayedResults.map((item, idx) => {
                const itemKey = `${item.provider}-${item.id}`;
                const selected = selectedKeys.has(itemKey);
                const saved = isOwned(item);
                const scoreText = formatScore(item.score);
                return (
                  <tr
                    key={itemKey}
                    onClick={(e) => {
                      if (isSelectionModifierEvent(e)) handleResultClick(itemKey, item, e);
                    }}
                    className={`transition-colors ${
                      selected ? 'bg-[var(--vb-accent-soft)]' : 'hover:bg-[var(--vb-surface-2)]/60'
                    }`}
                  >
                    <td className="py-2.5 pl-4 pr-2 font-mono-num text-xs text-[var(--vb-muted)]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={(e) => handleResultClick(itemKey, item, e)}
                        className="flex items-center gap-3 text-left group min-w-[200px]"
                      >
                        <PosterArt
                          src={item.poster}
                          fallbackSrc={item.banner}
                          title={item.title}
                          type={item.type}
                          year={item.year}
                          className={`${isSquare ? 'h-10 w-10' : 'h-12 w-8'} shrink-0 rounded`}
                          compact
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold text-[var(--vb-text)] group-hover:text-[var(--vb-accent)] line-clamp-1">
                            {item.title}
                          </span>
                          <span className="block text-[11px] text-[var(--vb-muted)] md:hidden truncate">
                            {item.creator || item.genre || item.providerLabel}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)] hidden md:table-cell max-w-[200px] truncate">
                      {item.creator || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)] hidden lg:table-cell max-w-[180px] truncate">
                      {item.genre || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-[var(--vb-muted)]">
                      {item.year || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-[var(--vb-text)]">
                      {scoreText ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <Star className="h-3 w-3 text-amber-400" fill="currentColor" />
                          {scoreText}
                        </span>
                      ) : (
                        <span className="text-[var(--vb-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)] hidden sm:table-cell whitespace-nowrap">
                      {item.providerLabel}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                      {saved ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)]">
                          <Check className="h-3.5 w-3.5" /> Saved
                        </span>
                      ) : (
                        <AddStatusMenu
                          compact
                          mediaType={item.type}
                          onSelect={(status) => onQuickSaveResult(item, status)}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
              {loadingMore &&
                Array.from({ length: Math.min(batchLimit, 10) }).map((_, idx) => (
                  <TableSkeletonRow key={`tm-${idx}`} square={isSquare} />
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Infinite Scroll Sentinel + Manual Load More Fallback */}
      {results.length > 0 && (
        <div ref={sentinelRef} className="flex flex-col items-center justify-center gap-3 pt-4 pb-2">
          {hasMore || loadingMore ? (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-6 py-2.5 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] disabled:opacity-60 transition-colors"
              style={{ borderRadius: '8px' }}
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--vb-accent)]" />
                  Loading {batchRows} more rows…
                </>
              ) : (
                <>
                  Load {batchRows} more rows ({batchLimit} items)
                </>
              )}
            </button>
          ) : (
            <p className="text-xs text-[var(--vb-muted)]">
              {submittedQuery.trim()
                ? `Showing all ${displayedResults.length} matches for “${submittedQuery.trim()}”. Try a broader phrase to explore more.`
                : `Loaded ${displayedResults.length} entries across ${sources.length || 1} sources.`}
            </p>
          )}
        </div>
      )}
      {/* Floating Multi-Select Bulk Add Bar (Windows Explorer Ctrl/Shift selection) */}
      {selectedKeys.size > 0 && (
        <div
          className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-3 border border-[var(--vb-accent)] bg-[var(--vb-surface)]/95 px-5 py-3 text-xs shadow-2xl backdrop-blur-md"
          style={{ borderRadius: '14px' }}
          role="region"
          aria-label="Bulk selection actions"
        >
          <span className="font-mono-num font-semibold text-[var(--vb-text)] whitespace-nowrap">
            {selectedKeys.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(['Planning', 'Backlog', 'In progress', 'Completed'] as MediaStatus[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => handleBulkSaveSelected(status)}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] transition-colors whitespace-nowrap"
                style={{ borderRadius: '8px' }}
              >
                + {status}
              </button>
            ))}
            <button
              type="button"
              onClick={clearCatalogSelection}
              className="px-2.5 py-1.5 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)] whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
