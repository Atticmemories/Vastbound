import React, { useState } from 'react';
import { ArrowLeft, Check, Loader2, Search, Sparkles, X } from 'lucide-react';
import {
  MEDIA_TYPES,
  type CatalogResult,
  type MediaType,
  type WorldItem,
} from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface IdentifyModalProps {
  world: WorldItem;
  onClose: () => void;
  onApplyMatch: (patch: Partial<WorldItem>) => void;
}

export const IdentifyModal: React.FC<IdentifyModalProps> = ({
  world,
  onClose,
  onApplyMatch,
}) => {
  const [step, setStep] = useState<'form' | 'results'>('form');
  const [mediaType, setMediaType] = useState<MediaType>(world.type);
  const [name, setName] = useState(world.title);
  const [year, setYear] = useState(world.year ? String(world.year) : '');
  const [imdbId, setImdbId] = useState(world.externalIds?.imdb || '');
  const [tmdbId, setTmdbId] = useState(world.externalIds?.tmdb || '');
  const [tvdbId, setTvdbId] = useState(world.externalIds?.tvdb || '');
  const [anilistId, setAnilistId] = useState(world.externalIds?.anilist || '');
  const [kitsuId, setKitsuId] = useState(world.externalIds?.kitsu || '');
  const [steamId, setSteamId] = useState(
    world.externalIds?.steam || (world.provider === 'steam' ? world.providerId : '')
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<CatalogResult[]>([]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() && !imdbId.trim() && !tmdbId.trim() && !tvdbId.trim() && !anilistId.trim() && !kitsuId.trim() && !steamId.trim()) {
      setError('Enter a name or at least one external ID to search.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/catalog/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: mediaType,
          name: name.trim(),
          year: year.trim(),
          imdbId: imdbId.trim(),
          tmdbId: tmdbId.trim(),
          tvdbId: tvdbId.trim(),
          anilistId: anilistId.trim(),
          kitsuId: kitsuId.trim(),
          steamId: steamId.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || 'Identify search failed.');
        return;
      }
      setResults(Array.isArray(json.results) ? json.results : []);
      setStep('results');
    } catch {
      setError('Could not reach metadata providers right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCandidate = (candidate: CatalogResult) => {
    onApplyMatch({
      poster: candidate.poster || world.poster,
      banner: candidate.banner || world.banner,
      year: candidate.year ?? world.year,
      genre: candidate.genre || world.genre,
      creator: candidate.creator || world.creator,
      studio: candidate.studio || world.studio,
      cast: candidate.cast || world.cast,
      language: candidate.language || world.language,
      description: candidate.description || world.description,
      imdbRating: candidate.imdbRating ?? world.imdbRating,
      rottenTomatoes: candidate.rottenTomatoes ?? world.rottenTomatoes,
      tmdbRating: candidate.tmdbRating ?? world.tmdbRating,
      releaseDate: candidate.releaseDate || world.releaseDate,
      externalUrl: candidate.externalUrl || world.externalUrl,
      provider: candidate.provider || world.provider,
      providerId: candidate.id || world.providerId,
      externalIds: {
        ...(world.externalIds || {}),
        ...(candidate.externalIds || {}),
        ...(imdbId.trim() ? { imdb: imdbId.trim() } : {}),
        ...(tmdbId.trim() ? { tmdb: tmdbId.trim() } : {}),
        ...(tvdbId.trim() ? { tvdb: tvdbId.trim() } : {}),
        ...(anilistId.trim() ? { anilist: anilistId.trim() } : {}),
        ...(kitsuId.trim() ? { kitsu: kitsuId.trim() } : {}),
        ...(steamId.trim() ? { steam: steamId.trim() } : {}),
      },
      ...(candidate.totalUnits && !world.progressTotal ? { progressTotal: candidate.totalUnits } : {}),
    });
    onClose();
  };

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="vb-modal-enter flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        style={{ borderRadius: 'calc(var(--vb-radius) + 4px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar — modeled cleanly after Jellyfin/Kodi Identify */}
        <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-5 py-3.5">
          <div className="flex items-center gap-3">
            {step === 'results' && (
              <button
                type="button"
                onClick={() => setStep('form')}
                aria-label="Back to search criteria"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--vb-text)]">
                <Sparkles className="h-4 w-4 text-[var(--vb-accent)]" />
                {step === 'form' ? 'Identify Media & Artwork' : 'Search Results'}
              </h2>
              <p className="text-[11px] text-[var(--vb-muted)]">
                {step === 'form'
                  ? 'Enter a title, year, or any external ID to match posters, backdrops, cast, and metadata.'
                  : `${results.length} matches across live metadata providers — click any poster to apply it.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close identify modal"
            className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 'form' ? (
            <form onSubmit={handleSearch} className="mx-auto max-w-xl space-y-4">
              {error && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Media Type</span>
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as MediaType)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                    style={{ borderRadius: '8px' }}
                  >
                    {MEDIA_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Year</span>
                  <input
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="e.g. 2008"
                    inputMode="numeric"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm font-mono-num text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                    style={{ borderRadius: '8px' }}
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs text-[var(--vb-muted)]">
                <span>Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Breaking Bad, Red Dead Redemption, Frieren…"
                  className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                  style={{ borderRadius: '8px' }}
                />
              </label>

              <div className="border-t border-[var(--vb-border)] pt-3">
                <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--vb-muted)]">
                  Optional External IDs (remove criteria to broaden matches)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>IMDb ID</span>
                    <input
                      value={imdbId}
                      onChange={(e) => setImdbId(e.target.value)}
                      placeholder="tt0903747"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>TMDB ID</span>
                    <input
                      value={tmdbId}
                      onChange={(e) => setTmdbId(e.target.value)}
                      placeholder="1396"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>TheTVDB Numerical ID</span>
                    <input
                      value={tvdbId}
                      onChange={(e) => setTvdbId(e.target.value)}
                      placeholder="81189"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Steam App ID</span>
                    <input
                      value={steamId}
                      onChange={(e) => setSteamId(e.target.value)}
                      placeholder="1174180"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>AniList ID</span>
                    <input
                      value={anilistId}
                      onChange={(e) => setAnilistId(e.target.value)}
                      placeholder="154587"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Kitsu ID</span>
                    <input
                      value={kitsuId}
                      onChange={(e) => setKitsuId(e.target.value)}
                      placeholder="46474"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-center pt-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-w-[160px] items-center justify-center gap-2 bg-[var(--vb-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--vb-accent-fg)] disabled:opacity-50"
                  style={{ borderRadius: '8px' }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  {loading ? 'Searching…' : 'Search'}
                </button>
              </div>
            </form>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <p className="font-display text-lg text-[var(--vb-text)]">No matching artwork found</p>
              <p className="max-w-md text-xs text-[var(--vb-muted)]">
                Try clearing the year or external IDs to widen the search across all live providers.
              </p>
              <button
                type="button"
                onClick={() => setStep('form')}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '8px' }}
              >
                Adjust search criteria
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {results.map((cand) => (
                <button
                  key={`${cand.provider}-${cand.id}-${cand.poster}`}
                  type="button"
                  onClick={() => handleSelectCandidate(cand)}
                  className="group flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 text-left transition-colors hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface-2)]">
                    <PosterArt
                      src={cand.poster}
                      fallbackSrc={cand.banner}
                      title={cand.title}
                      type={cand.type}
                      year={cand.year}
                      className="h-full w-full"
                    />
                    <span className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded bg-[var(--vb-accent)] py-1 text-[11px] font-semibold text-[var(--vb-accent-fg)] opacity-0 transition-opacity group-hover:opacity-100">
                      <Check className="h-3.5 w-3.5" /> Apply match
                    </span>
                  </div>
                  <div className="space-y-0.5 p-2.5 text-center">
                    <p className="truncate text-xs font-semibold text-[var(--vb-text)]">{cand.title}</p>
                    <p className="truncate text-[10px] text-[var(--vb-muted)]">{cand.providerLabel}</p>
                    {cand.year && (
                      <p className="font-mono-num text-[10px] text-[var(--vb-muted)]">{cand.year}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
