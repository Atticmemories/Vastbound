import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, Timer, Trash2, X } from 'lucide-react';
import { playStampSound } from '../lib/sound';
import type { WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface SessionTimerDockProps {
  world: WorldItem;
  soundEnabled: boolean;
  onComplete: (worldId: string, minutes: number, note: string) => void;
  onDiscard: () => void;
}

function formatClock(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const SessionTimerDock: React.FC<SessionTimerDockProps> = ({
  world,
  soundEnabled,
  onComplete,
  onDiscard,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  const [note, setNote] = useState('');
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const handleFinish = () => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    playStampSound(soundEnabled);
    onComplete(world.id, minutes, note.trim() || 'Live timed session');
  };

  if (minimized) {
    return (
      <div
        className="fixed bottom-5 left-5 z-40 flex items-center gap-2.5 border border-[var(--vb-accent)] bg-[var(--vb-surface)]/95 px-3.5 py-2 shadow-2xl backdrop-blur-md"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <Timer className="h-4 w-4 text-[var(--vb-accent)] shrink-0" />
        <button onClick={() => setMinimized(false)} className="text-left">
          <p className="max-w-[140px] truncate text-xs font-semibold text-[var(--vb-text)]">{world.title}</p>
          <p className="font-mono-num text-xs text-[var(--vb-accent)]">{formatClock(elapsedSeconds)}</p>
        </button>
        <button
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pause timer' : 'Resume timer'}
          className="p-1 text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Live session timer"
      className="fixed bottom-5 left-5 z-40 w-[min(92vw,340px)] overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/95 shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-md"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--vb-accent)]">
          <Timer className="h-3.5 w-3.5" />
          <span>{running ? 'Live session running' : 'Session paused'}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMinimized(true)}
            className="px-1.5 py-0.5 text-[11px] text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            Minimize
          </button>
          <button
            onClick={onDiscard}
            aria-label="Discard session timer"
            className="p-1 text-[var(--vb-muted)] hover:text-red-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-3.5">
        <div className="flex items-center gap-3">
          <PosterArt
            src={world.poster}
            title={world.title}
            type={world.type}
            year={world.year}
            className="h-14 w-10 shrink-0 overflow-hidden"
            compact
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-[var(--vb-text)]">{world.title}</p>
            <p className="text-[11px] text-[var(--vb-muted)]">{world.type}</p>
            <p className="mt-0.5 font-mono-num text-2xl font-semibold tracking-tight text-[var(--vb-accent)]">
              {formatClock(elapsedSeconds)}
            </p>
          </div>
        </div>

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (e.g. Chapter 14, Act II)…"
          className="w-full border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
          style={{ borderRadius: '6px' }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '6px' }}
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Pause' : 'Resume'}
            </button>
            <button
              onClick={onDiscard}
              title="Discard without logging"
              className="p-1.5 text-[var(--vb-muted)] hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={handleFinish}
            className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90"
            style={{ borderRadius: '6px' }}
          >
            <Check className="h-3.5 w-3.5" /> Finish & log
          </button>
        </div>
      </div>
    </aside>
  );
};
