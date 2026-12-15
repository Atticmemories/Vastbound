import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Compass,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Table2,
} from 'lucide-react';
import {
  MEDIA_TYPES,
  type CatalogResult,
  type MediaType,
  type VastboundState,
} from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface ExploreCatalogPageProps {
  mode: 'explore' | 'catalog';
  state: VastboundState;
  onInspectResult: (result: CatalogResult) => void;
  onQuickSaveResult: (result: CatalogResult) => void;
  onOpenAddManual: (prefillType?: MediaType, prefillTitle?: string) => void;
}

type BrowseSortMode = 'popular' | 'trending' | 'new';
type ResultLayout = 'grid' | 'list' | 'table';

const PROVIDER_HINTS: Record<MediaType, string> = {
  Movie: 'IMDb Public Index (keyless)',
  TV: 'TVmaze Public API (keyless)',
  Anime: 'AniList GraphQL (keyless)',
  Manga: 'AniList GraphQL (keyless)',
  Game: 'Steam Public Store API (zero Twitch/IGDB keys)',
  Book: 'Open Library Public Catalog (keyless)',
  Comic: 'Open Library Public Catalog (keyless)',
  Music: 'Apple Search Public Catalog (keyless)',
  Podcast: 'Apple Search Public Catalog (keyless)',
  Audiobook: 'Apple Search Public Catalog (keyless)',
};

export const ExploreCatalogPage: React.FC<ExploreCatalogPageProps> = ({
  mode,
  state,
  onInspectResult,
  onQuickSaveResult,
  onOpenAddManual,
}) => {
  const [activeType, setActiveType] = useState<MediaType>(mode === 'explore' ? 'Anime' : 'Movie');
  const [browseMode, setBrowseMode] = useState<BrowseSortMode>('popular');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState<CatalogResult[]>([]);
  const [providerLabel, setProviderLabel] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [layout, setLayout] = useState<ResultLayout>('grid');

  const ownedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of state.items) {
      set.add(`${item.type}:${item.title.toLowerCase()}`);
      if (item.provider && item.providerId) set.add(`${item.provider}:${item.providerId}`);
    }
    return set;
  }, [state.items]);

  const isOwned = (r: CatalogResult) =>
    ownedKeys.has(`${r.provider}:${r.id}`) || ownedKeys.has(`${r.type}:${r.title.toLowerCase()}`);

  const fetchCatalog = useCallback(
    async (type: MediaType, q: string, bMode: BrowseSortMode, targetPage: number, append: boolean) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          type,
          q: q.trim(),
          mode: q.trim() ? 'search' : bMode,
          page: String(targetPage),
        });
        const res = await fetch(`/api/catalog/search?${params.toString()}`);
        const json = await res.json();
        if (json.error) {
          setError(json.error);
        }
        const rows: CatalogResult[] = Array.isArray(json.results) ? json.results : [];
        setResults((prev) => {
          if (!append) return rows;
          const seen = new Set(prev.map((x) => `${x.provider}:${x.id}`));
          return [...prev, ...rows.filter((x) => !seen.has(`${x.provider}:${x.id}`))];
        });
        setProviderLabel(json.provider || PROVIDER_HINTS[type]);
        setHasMore(Boolean(json.hasMore));
        setPage(targetPage);
      } catch {
        setError('Could not reach live catalog proxy. You can still add any title manually.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Auto-load live feed in Explore mode or when switching category
  useEffect(() => {
    if (mode === 'explore') {
      fetchCatalog(activeType, '', browseMode, 1, false);
    } else if (submittedQuery.trim()) {
      fetchCatalog(activeType, submittedQuery, 'popular', 1, false);
    } else {
      fetchCatalog(activeType, '', 'popular', 1, false);
    }
  }, [mode, activeType, browseMode, submittedQuery, fetchCatalog]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
    fetchCatalog(activeType, query.trim(), browseMode, 1, false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            {mode === 'explore' ? 'Explore Atlas' : 'Find Media'}
          </h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            {mode === 'explore'
              ? 'Browse live public catalogs across ten formats—no accounts, no developer keys, no paywalls.'
              : 'Live keyless search across films, TV, anime, manga, games, books, comics, music, podcasts, and audiobooks.'}
          </p>
        </div>
        <button
          onClick={() => onOpenAddManual(activeType, query)}
          className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-2 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] transition-colors whitespace-nowrap"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Plus className="h-3.5 w-3.5" /> Add manually
        </button>
      </div>

      {/* Category Strip + Search Controls */}
      <div
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-4"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {MEDIA_TYPES.map((type) => (
            <button
              key={type}
              onClick={() => {
                setActiveType(type);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeType === type
                  ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                  : 'bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              {type}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 min-w-[240px] gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search live ${activeType.toLowerCase()} catalog (e.g. ${
                  activeType === 'Movie'
                    ? 'Inception, Blade Runner'
                    : activeType === 'Game'
                      ? 'Hollow Knight, Elden Ring'
                      : activeType === 'Anime'
                        ? 'Frieren, Cowboy Bebop'
                        : activeType === 'Book'
                          ? 'Dune, Piranesi'
                          : 'title or creator'
                })…`}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] py-2 pl-9 pr-3 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '8px' }}
              />
            </div>
            <button
              type="submit"
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
              style={{ borderRadius: '8px' }}
            >
              Search
            </button>
          </form>

          {mode === 'explore' && !query.trim() && (
            <div className="flex items-center gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
              {(
                [
                  ['popular', 'Popular'],
                  ['trending', 'Trending'],
                  ['new', 'Recent'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setBrowseMode(m)}
                  className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    browseMode === m
                      ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                      : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Result View Mode */}
          <div className="flex items-center gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
            {(
              [
                ['grid', LayoutGrid, 'Poster grid'],
                ['list', List, 'Detailed list'],
                ['table', Table2, 'Table view'],
              ] as const
            ).map(([m, Icon, label]) => (
              <button
                key={m}
                onClick={() => setLayout(m)}
                aria-label={label}
                title={label}
                className={`p-1.5 transition-colors ${
                  layout === m
                    ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[var(--vb-muted)]">
          Source: <span className="text-[var(--vb-text)]">{providerLabel || PROVIDER_HINTS[activeType]}</span>
          {' · '}Private tracking data is never sent to public metadata providers.
        </p>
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
        <div className="flex items-center justify-center gap-3 py-20 text-sm text-[var(--vb-muted)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--vb-accent)]" />
          <span>Querying {PROVIDER_HINTS[activeType]}…</span>
        </div>
      ) : results.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 border border-dashed border-[var(--vb-border-strong)] py-16 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Compass className="h-7 w-7 text-[var(--vb-muted)]" />
          <p className="font-display text-xl text-[var(--vb-text)]">No matching entries found</p>
          <p className="max-w-md text-sm text-[var(--vb-muted)]">
            Try another search phrase or add “{query || activeType}” directly to your canonical archive manually.
          </p>
          <button
            onClick={() => onOpenAddManual(activeType, query)}
            className="mt-1 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
            style={{ borderRadius: '8px' }}
          >
            Add manually
          </button>
        </div>
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {results.map((item) => {
            const saved = isOwned(item);
            return (
              <article
                key={`${item.provider}-${item.id}`}
                className="group flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)] transition-colors hover:border-[var(--vb-border-strong)]"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <button onClick={() => onInspectResult(item)} className="block w-full text-left">
                  <PosterArt
                    src={item.poster}
                    title={item.title}
                    type={item.type}
                    year={item.year}
                    className="aspect-[2/3] w-full"
                  />
                </button>
                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <button
                    onClick={() => onInspectResult(item)}
                    className="truncate text-left text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                  >
                    {item.title}
                  </button>
                  <p className="truncate text-xs text-[var(--vb-muted)]">
                    {item.year ? `${item.year} · ` : ''}
                    {item.creator || item.genre || item.providerLabel}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                    <button
                      onClick={() => onInspectResult(item)}
                      className="text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                    >
                      Inspect
                    </button>
                    {saved ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)]">
                        <Check className="h-3.5 w-3.5" /> In library
                      </span>
                    ) : (
                      <button
                        onClick={() => onQuickSaveResult(item)}
                        className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] whitespace-nowrap"
                        style={{ borderRadius: '6px' }}
                      >
                        <Plus className="h-3 w-3" /> Collect
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : layout === 'list' ? (
        <div
          className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface)]"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {results.map((item) => {
            const saved = isOwned(item);
            return (
              <div key={`${item.provider}-${item.id}`} className="flex items-center gap-4 p-4">
                <button onClick={() => onInspectResult(item)} className="shrink-0">
                  <PosterArt
                    src={item.poster}
                    title={item.title}
                    type={item.type}
                    year={item.year}
                    className="h-20 w-14"
                    compact
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <button
                    onClick={() => onInspectResult(item)}
                    className="block truncate text-left text-base font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                  >
                    {item.title}
                  </button>
                  <p className="text-xs text-[var(--vb-muted)]">
                    {item.type}
                    {item.year ? ` · ${item.year}` : ''}
                    {item.creator ? ` · ${item.creator}` : ''}
                    {item.genre ? ` · ${item.genre}` : ''}
                  </p>
                  {item.description && (
                    <p className="text-xs text-[var(--vb-muted)] line-clamp-1">{item.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => onInspectResult(item)}
                    className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Dossier
                  </button>
                  {saved ? (
                    <span className="inline-flex items-center gap-1 px-2 text-xs font-medium text-[var(--vb-accent)]">
                      <Check className="h-3.5 w-3.5" /> Saved
                    </span>
                  ) : (
                    <button
                      onClick={() => onQuickSaveResult(item)}
                      className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                      style={{ borderRadius: '6px' }}
                    >
                      Collect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="overflow-x-auto border border-[var(--vb-border)] bg-[var(--vb-surface)]"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--vb-border)] text-xs text-[var(--vb-muted)]">
                <th className="py-3 pl-4 pr-3 font-medium">Title</th>
                <th className="py-3 px-3 font-medium">Creator / Studio</th>
                <th className="py-3 px-3 font-medium">Genre</th>
                <th className="py-3 px-3 font-medium text-right">Year</th>
                <th className="py-3 pl-3 pr-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vb-border)]">
              {results.map((item) => {
                const saved = isOwned(item);
                return (
                  <tr key={`${item.provider}-${item.id}`} className="hover:bg-[var(--vb-surface-2)]/60">
                    <td className="py-2.5 pl-4 pr-3">
                      <button
                        onClick={() => onInspectResult(item)}
                        className="font-medium text-[var(--vb-text)] hover:text-[var(--vb-accent)] text-left"
                      >
                        {item.title}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)]">{item.creator || '—'}</td>
                    <td className="py-2.5 px-3 text-xs text-[var(--vb-muted)]">{item.genre || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-[var(--vb-muted)]">
                      {item.year || '—'}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right">
                      {saved ? (
                        <span className="text-xs font-medium text-[var(--vb-accent)]">In library</span>
                      ) : (
                        <button
                          onClick={() => onQuickSaveResult(item)}
                          className="text-xs font-semibold text-[var(--vb-accent)] hover:underline"
                        >
                          + Collect
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hasMore && !loading && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => fetchCatalog(activeType, submittedQuery, browseMode, page + 1, true)}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-5 py-2 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
            style={{ borderRadius: '8px' }}
          >
            Load more results
          </button>
        </div>
      )}
    </div>
  );
};
