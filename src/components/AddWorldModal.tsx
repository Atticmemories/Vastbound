import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  PROGRESS_UNITS,
  getStatusLabel,
  WATCH_FORMATS,
  type MediaStatus,
  type MediaType,
  type ProgressUnit,
  type WorldItem,
} from '../types/vastbound';
import { defaultUnitForType } from '../lib/core';

interface AddWorldModalProps {
  initialType?: MediaType;
  initialTitle?: string;
  onClose: () => void;
  onSave: (draft: Partial<WorldItem> & { title: string; type: MediaType }) => void;
}

export const AddWorldModal: React.FC<AddWorldModalProps> = ({
  initialType = 'Movie',
  initialTitle = '',
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [type, setType] = useState<MediaType>(initialType);
  const [status, setStatus] = useState<MediaStatus>('Planning');
  const [creator, setCreator] = useState('');
  const [year, setYear] = useState('');
  const [genre, setGenre] = useState('');
  const [rating, setRating] = useState('');
  const [progress, setProgress] = useState('0');
  const [progressCurrent, setProgressCurrent] = useState('');
  const [progressTotal, setProgressTotal] = useState('');
  const [progressUnit, setProgressUnit] = useState<ProgressUnit>(defaultUnitForType(initialType));
  const [shelves, setShelves] = useState('');
  const [tags, setTags] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [note, setNote] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [watchFormat, setWatchFormat] = useState('');
  const [platform, setPlatform] = useState('');
  const [runtimeMinutes, setRuntimeMinutes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      type,
      status,
      creator,
      year: year.trim() ? Number(year) : null,
      genre,
      rating: rating.trim() ? Number(rating) : null,
      progress: status === 'Completed' ? 100 : Number(progress) || 0,
      progressCurrent: progressCurrent.trim() ? Number(progressCurrent) : null,
      progressTotal: progressTotal.trim() ? Number(progressTotal) : null,
      progressUnit,
      watchFormat,
      platform,
      runtimeMinutes: runtimeMinutes.trim() ? Number(runtimeMinutes) : null,
      shelves,
      tags,
      releaseDate,
      note,
      favorite,
    });
    onClose();
  };

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add world manually"
      onClick={onClose}
    >
      <div
        className="vb-modal-enter flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]"
        style={{ borderRadius: 'var(--vb-radius)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-6 py-4">
          <div>
            <p className="text-xs text-[var(--vb-muted)]">Your library</p>
            <h2 className="font-display text-2xl font-semibold text-[var(--vb-text)]">Add a title</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal" className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2">
          <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Title</span>
            <input
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What world did you discover?"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Media format</span>
            <select
              value={type}
              onChange={(e) => {
                const nextType = e.target.value as MediaType;
                setType(nextType);
                setProgressUnit(defaultUnitForType(nextType));
              }}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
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
            <span>Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MediaStatus)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              {MEDIA_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {getStatusLabel(s, type)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Creator / Studio / Author</span>
            <input
              value={creator}
              onChange={(e) => setCreator(e.target.value)}
              placeholder="Optional"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Release year</span>
            <input
              type="number"
              min={1850}
              max={2100}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="e.g. 2024"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Genres (comma-separated)</span>
            <input
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Sci-Fi, Mystery, Atmospheric"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Rating (0–10, optional)</span>
            <input
              type="number"
              step="0.1"
              min={0}
              max={10}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              placeholder="—"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Progress % (0–100)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <div className="sm:col-span-2 grid grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Current unit</span>
              <input
                type="number"
                min={0}
                value={progressCurrent}
                onChange={(e) => setProgressCurrent(e.target.value)}
                placeholder="0"
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Total units</span>
              <input
                type="number"
                min={1}
                value={progressTotal}
                onChange={(e) => setProgressTotal(e.target.value)}
                placeholder="24"
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Unit</span>
              <select
                value={progressUnit}
                onChange={(e) => setProgressUnit(e.target.value as ProgressUnit)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              >
                {PROGRESS_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Shelves (comma-separated)</span>
            <input
              value={shelves}
              onChange={(e) => setShelves(e.target.value)}
              placeholder="Comfort Worlds, Weekend Queue"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Format / ownership (optional)</span>
            <select
              value={watchFormat}
              onChange={(e) => setWatchFormat(e.target.value)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              <option value="">Unspecified</option>
              {WATCH_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Platform / provider (optional)</span>
            <input
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              placeholder="Netflix, JioHotstar, Prime, Steam…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Runtime in minutes (optional)</span>
            <input
              type="number"
              min={1}
              value={runtimeMinutes}
              onChange={(e) => setRuntimeMinutes(e.target.value)}
              placeholder="e.g. 42, 118"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Release date (optional)</span>
            <input
              type="date"
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Personal tags</span>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Cozy, Rewatch, Soundtrack"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Personal reflection</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A memory, a thought, or why this world matters…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[var(--vb-text)]">
            <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
            <span>Keep close to heart (favorite)</span>
          </label>

          <div className="sm:col-span-2 flex justify-end gap-2 border-t border-[var(--vb-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-[var(--vb-accent)] px-5 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              Save to library
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
