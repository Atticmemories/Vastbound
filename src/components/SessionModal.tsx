import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { WorldItem } from '../types/vastbound';

interface SessionModalProps {
  world: WorldItem;
  onClose: () => void;
  onSubmit: (itemId: string, minutes: number, dateStr: string, note: string) => void;
}

export const SessionModal: React.FC<SessionModalProps> = ({ world, onClose, onSubmit }) => {
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [minutes, setMinutes] = useState('45');
  const [note, setNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const m = Number(minutes);
    if (!m || m < 1) return;
    onSubmit(world.id, m, dateStr, note);
    onClose();
  };

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Log session for ${world.title}`}
      onClick={onClose}
    >
      <div
        className="vb-modal-enter w-full max-w-md overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]"
        style={{ borderRadius: 'var(--vb-radius)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-6 py-4">
          <div>
            <p className="text-xs text-[var(--vb-muted)]">Optional manual override</p>
            <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">Record time</h2>
          </div>
          <button onClick={onClose} aria-label="Close session modal" className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-sm text-[var(--vb-text)]">
            Recording time for <strong className="text-[var(--vb-accent)]">{world.title}</strong> ({world.type})
          </p>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Session date</span>
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--vb-muted)]">
              <span>Minutes spent</span>
              <input
                type="number"
                required
                min={1}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[25, 45, 60, 90, 120].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMinutes(String(preset))}
                className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-2.5 py-1 font-mono-num text-xs text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              >
                {preset}m
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Note (optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Episode, chapter, or milestone reached…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>

          <p className="text-[11px] leading-relaxed text-[var(--vb-muted)]">
            Optional: Vastbound already calculates watch, read, play, and listen hours from runtimes and realistic averages. Add a session only if you want to override that estimate.
          </p>

          <div className="flex justify-end gap-2 pt-2">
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
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              Save session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
