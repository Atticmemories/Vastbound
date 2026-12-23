import React, { useEffect, useState } from 'react';
import { ExternalLink, Heart, Loader2, Play, Plus, X } from 'lucide-react';
import {
  MEDIA_STATUSES,
  getStatusLabel,
  type CatalogResult,
  type MediaStatus,
  type WorldItem,
} from '../types/vastbound';
import { isSafeExternalUrl } from '../lib/core';
import { PosterArt } from './PosterArt';
import { CinemaTrailerPlayer, TRAILER_SUPPORTED_TYPES, useTrailerLookup } from './CinemaTrailerPlayer';

interface DiscoveryDossierModalProps {
  result: CatalogResult;
  alreadySaved: boolean;
  onClose: () => void;
  onSaveToLibrary: (draft: Partial<WorldItem> & { title: string; type: CatalogResult['type'] }) => void;
}

export const DiscoveryDossierModal: React.FC<DiscoveryDossierModalProps> = ({
  result,
  alreadySaved,
  onClose,
  onSaveToLibrary,
}) => {
  const [status, setStatus] = useState<MediaStatus>('Planning');
  const [rating, setRating] = useState('');
  const [shelves, setShelves] = useState('');
  const [tags, setTags] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [note, setNote] = useState('');

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [extendedDesc, setExtendedDesc] = useState(result.description);
  const [extendedGenres, setExtendedGenres] = useState(result.genre);
  const [extendedCreator, setExtendedCreator] = useState(result.creator);
  const [extendedUnits, setExtendedUnits] = useState<number | null>(result.totalUnits);
  const [extendedRuntimeMinutes, setExtendedRuntimeMinutes] = useState<number | null>(null);
  const [extendedRuntimeLabel, setExtendedRuntimeLabel] = useState('');
  const [showTrailer, setShowTrailer] = useState(false);

  const canWatchTrailer = TRAILER_SUPPORTED_TYPES.has(result.type);
  const { trailer, loading: trailerLoading } = useTrailerLookup(showTrailer, {
    provider: result.provider,
    id: result.id,
    title: result.title,
    type: result.type,
    year: result.year,
  });

  // Opt-in extended detail fetch when supported by provider
  useEffect(() => {
    let active = true;
    const supported = [
      'tvmaze',
      'steam',
      'cheapshark',
      'openlibrary',
      'apple-books',
      'apple-movies',
      'apple-music',
      'apple-podcasts',
      'apple-audiobooks',
      'itunes',
    ];
    if (!supported.includes(result.provider)) return;
    setDetailsLoading(true);
    fetch(
      `/api/catalog/details?provider=${encodeURIComponent(result.provider)}&id=${encodeURIComponent(
        result.id
      )}&type=${encodeURIComponent(result.type)}&title=${encodeURIComponent(result.title)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        if (d.description) setExtendedDesc(d.description);
        if (d.genres) setExtendedGenres(d.genres);
        if (d.creator || d.network) setExtendedCreator(d.creator || d.network);
        if (d.totalUnits) setExtendedUnits(d.totalUnits);
        if (typeof d.runtimeMinutes === 'number' && d.runtimeMinutes > 0) {
          setExtendedRuntimeMinutes(d.runtimeMinutes);
        }
        if (typeof d.runtime === 'string' && d.runtime) {
          setExtendedRuntimeLabel(d.runtime);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDetailsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [result]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveToLibrary({
      title: result.title,
      type: result.type,
      status,
      genre: extendedGenres,
      creator: extendedCreator,
      year: result.year,
      rating: rating.trim() === '' ? null : Number(rating),
      progress: status === 'Completed' ? 100 : 0,
      progressCurrent: status === 'Completed' && extendedUnits ? extendedUnits : 0,
      progressTotal: extendedUnits,
      progressUnit: result.progressUnit,
      runtimeMinutes: extendedRuntimeMinutes,
      shelves,
      tags,
      favorite,
      releaseDate: result.releaseDate,
      note,
      description: extendedDesc,
      poster: result.poster,
      banner: result.banner,
      provider: result.provider,
      providerId: result.id,
      externalUrl: result.externalUrl,
    });
    onClose();
  };

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Discovery dossier for ${result.title}`}
      onClick={onClose}
    >
      <div
        className="vb-modal-enter flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]"
        style={{ borderRadius: 'var(--vb-radius)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[var(--vb-border)] px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--vb-muted)]">
              Discovery Dossier · {result.type} · Source: {result.providerLabel}
            </p>
            <h2 className="font-display truncate text-2xl font-semibold text-[var(--vb-text)]">{result.title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close discovery dossier"
            className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[190px_1fr]">
            <div className="space-y-3">
              <PosterArt
                src={result.poster}
                fallbackSrc={result.banner}
                title={result.title}
                type={result.type}
                year={result.year}
                naturalAspect
                priority
                className="w-full overflow-hidden border border-[var(--vb-border)]"
              />
              {canWatchTrailer && (
                <button
                  type="button"
                  onClick={() => setShowTrailer((v) => !v)}
                  className={`inline-flex w-full items-center justify-center gap-1.5 border py-2 text-xs font-semibold transition-colors ${
                    showTrailer
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-text)] hover:border-[var(--vb-accent)]'
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <Play className="h-3.5 w-3.5" fill={showTrailer ? 'currentColor' : 'none'} />
                  {showTrailer ? 'Hide Trailer' : 'Watch Trailer'}
                </button>
              )}
              {result.externalUrl && isSafeExternalUrl(result.externalUrl) && (
                <a
                  href={result.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 border border-[var(--vb-border-strong)] py-2 text-xs text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  Open source page <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="space-y-5">
              {showTrailer && canWatchTrailer && (
                <div
                  className="overflow-hidden border border-[var(--vb-border-strong)] bg-black"
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <CinemaTrailerPlayer
                    trailer={trailer}
                    loading={trailerLoading}
                    title={result.title}
                    posterUrl={result.banner || result.poster}
                    instantFallbackUrl={result.poster}
                    defaultMuted={false}
                    variant="full"
                    showClose
                    onClose={() => setShowTrailer(false)}
                  />
                </div>
              )}
              <div className="space-y-2">
                <p className="text-xs text-[var(--vb-muted)]">
                  {result.year ? `${result.year}` : 'Release year unknown'}
                  {extendedCreator ? ` · ${extendedCreator}` : ''}
                  {extendedUnits ? ` · ${extendedUnits} ${result.progressUnit}` : ''}
                  {result.score ? ` · Public score ${result.score}/10` : ''}
                  {extendedRuntimeLabel ? ` · ${extendedRuntimeLabel}` : ''}
                </p>
                {extendedGenres && <p className="text-xs text-[var(--vb-accent)]">{extendedGenres}</p>}
                {detailsLoading ? (
                  <p className="inline-flex items-center gap-2 text-xs text-[var(--vb-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Fetching full public details…
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-[var(--vb-text)]/90">
                    {extendedDesc || 'No public synopsis supplied by this catalog provider.'}
                  </p>
                )}
              </div>

              {alreadySaved ? (
                <div
                  className="border border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] p-4 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '8px' }}
                >
                  This world is already in your canonical library. Open it from My Library to log sessions or connect
                  related titles.
                </div>
              ) : (
                <form
                  onSubmit={handleSave}
                  className="space-y-4 border-t border-[var(--vb-border)] pt-4"
                >
                  <p className="text-xs font-semibold text-[var(--vb-text)]">
                    Private tracking choices (stored locally, never sent to providers)
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Initial status</span>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as MediaStatus)}
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      >
                        {MEDIA_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {getStatusLabel(s, result.type)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Personal rating (0–10, optional)</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={10}
                        value={rating}
                        onChange={(e) => setRating(e.target.value)}
                        placeholder="—"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Shelves (comma-separated)</span>
                      <input
                        value={shelves}
                        onChange={(e) => setShelves(e.target.value)}
                        placeholder="Weekend Queue, Sci-Fi Canon"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Personal tags</span>
                      <input
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                        placeholder="Atmospheric, Wishlist"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Initial note</span>
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Why you want to explore this world…"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-[var(--vb-text)]">
                      <input
                        type="checkbox"
                        checked={favorite}
                        onChange={(e) => setFavorite(e.target.checked)}
                      />
                      <Heart className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Mark as favorite
                    </label>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90"
                      style={{ borderRadius: '8px' }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add to {getStatusLabel(status, result.type)}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
