import React, { useMemo, useState } from 'react';
import { Dices, Play, Sparkles, X } from 'lucide-react';
import { MEDIA_TYPES, type MediaType, type WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface TonightPickPanelProps {
  items: WorldItem[];
  onOpenWorld: (world: WorldItem) => void;
  onStartTimer: (world: WorldItem) => void;
  onClose: () => void;
}

type TimeBudget = 'any' | 'quick' | 'evening' | 'weekend';

function matchesBudget(item: WorldItem, budget: TimeBudget): boolean {
  if (budget === 'any') return true;
  if (budget === 'quick') {
    return item.type === 'Anime' || item.type === 'Manga' || item.type === 'Comic' || item.type === 'Music' || item.type === 'Podcast';
  }
  if (budget === 'evening') {
    return item.type === 'Movie' || item.type === 'TV' || item.type === 'Anime' || item.type === 'Book';
  }
  return item.type === 'Game' || item.type === 'Book' || item.type === 'TV' || item.type === 'Audiobook';
}

export const TonightPickPanel: React.FC<TonightPickPanelProps> = ({
  items,
  onOpenWorld,
  onStartTimer,
  onClose,
}) => {
  const [budget, setBudget] = useState<TimeBudget>('any');
  const [format, setFormat] = useState<MediaType | 'All'>('All');
  const [seed, setSeed] = useState(() => Date.now());

  const eligible = useMemo(() => {
    return items.filter((w) => {
      if (w.status !== 'Planning' && w.status !== 'In progress' && w.status !== 'Paused') return false;
      if (format !== 'All' && w.type !== format) return false;
      return matchesBudget(w, budget);
    });
  }, [items, budget, format]);

  const dealt = useMemo(() => {
    const arr = [...eligible];
    // Deterministic Fisher-Yates shuffle driven by `seed`
    let s = seed % 2147483647;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, 3);
  }, [eligible, seed]);

  return (
    <section
      className="space-y-4 border border-[var(--vb-accent)] bg-[var(--vb-surface)] p-5"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono-num text-[10px] font-semibold tracking-[0.18em] text-[var(--vb-accent)] uppercase">
            <Sparkles className="h-3 w-3" /> Tonight’s Pick · Backlog Dealer
          </p>
          <h2 className="mt-0.5 font-display text-xl font-semibold text-[var(--vb-text)]">
            Deal three worlds from your own shelf
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Pulls strictly from your Planning, In progress, and Paused library so you actually play, watch, or read what you collected.
          </p>
        </div>

        <button
          onClick={onClose}
          aria-label="Close Tonight's Pick"
          className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Energy / Format Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
            {(
              [
                ['any', 'Any energy'],
                ['quick', 'Quick (<45m)'],
                ['evening', 'Evening (1–2h)'],
                ['weekend', 'Deep dive'],
              ] as Array<[TimeBudget, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setBudget(id)}
                className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  budget === id
                    ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter dealer by media format"
            value={format}
            onChange={(e) => setFormat(e.target.value as MediaType | 'All')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="All">All formats</option>
            {MEDIA_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setSeed(Date.now() + Math.floor(Math.random() * 9999))}
          className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
          style={{ borderRadius: '8px' }}
        >
          <Dices className="h-3.5 w-3.5" /> Deal again ({eligible.length} eligible)
        </button>
      </div>

      {/* 3 Dealt Cards */}
      {dealt.length === 0 ? (
        <p className="border border-dashed border-[var(--vb-border-strong)] p-5 text-center text-xs text-[var(--vb-muted)]" style={{ borderRadius: '8px' }}>
          No Planning or In progress titles match that time budget yet—try “Any energy” or add more worlds from Explore Atlas.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {dealt.map((w) => (
            <div
              key={w.id}
              className="flex gap-3.5 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3.5"
              style={{ borderRadius: 'var(--vb-radius)' }}
            >
              <button onClick={() => onOpenWorld(w)} className="shrink-0">
                <PosterArt
                  src={w.poster}
                  title={w.title}
                  type={w.type}
                  year={w.year}
                  className="h-28 w-20 overflow-hidden shadow-md"
                  compact
                />
              </button>
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <p className="font-mono-num text-[10px] tracking-[0.14em] text-[var(--vb-accent)] uppercase">
                    {w.type} · {w.status}
                  </p>
                  <button
                    onClick={() => onOpenWorld(w)}
                    className="mt-0.5 block w-full truncate text-left font-display text-base font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                  >
                    {w.title}
                  </button>
                  <p className="mt-1 text-[11px] text-[var(--vb-muted)] line-clamp-2">
                    {w.genre || w.note || 'Waiting on your shelf.'}
                  </p>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    onClick={() => onStartTimer(w)}
                    className="inline-flex items-center gap-1 bg-[var(--vb-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '6px' }}
                  >
                    <Play className="h-3 w-3" /> Start timer
                  </button>
                  <button
                    onClick={() => onOpenWorld(w)}
                    className="text-[11px] font-medium text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                  >
                    Open
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
