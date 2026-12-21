import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Quote, Sparkles, X } from 'lucide-react';
import { estimateItemMinutes, formatMinutes } from '../lib/core';
import { computePersonalAtlas } from '../lib/insights';
import type { VastboundState } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface AnnualChronicleModalProps {
  state: VastboundState;
  year: number | 'all';
  onClose: () => void;
}

export const AnnualChronicleModal: React.FC<AnnualChronicleModalProps> = ({ state, year, onClose }) => {
  const [slide, setSlide] = useState(0);

  const summary = useMemo(() => {
    const filteredItems =
      year === 'all'
        ? state.items
        : state.items.filter(
            (i) =>
              i.createdAt.startsWith(String(year)) ||
              i.completedAt.startsWith(String(year)) ||
              i.updatedAt.startsWith(String(year))
          );

    const filteredEvents =
      year === 'all'
        ? state.events.filter((e) => e.action === 'session')
        : state.events.filter((e) => e.action === 'session' && e.at.startsWith(String(year)));

    const sessionsByItem = new Map<string, number>();
    for (const ev of filteredEvents) {
      sessionsByItem.set(ev.itemId, (sessionsByItem.get(ev.itemId) || 0) + (ev.minutes || 0));
    }

    const minutesByItem = new Map<string, number>();
    const minutesByType = new Map<string, number>();
    const itemById = new Map(state.items.map((i) => [i.id, i]));
    let totalMinutes = 0;

    for (const item of filteredItems) {
      const manual = sessionsByItem.get(item.id) || 0;
      const est = estimateItemMinutes(item, manual);
      if (est.minutes > 0) {
        minutesByItem.set(item.id, est.minutes);
        minutesByType.set(item.type, (minutesByType.get(item.type) || 0) + est.minutes);
        totalMinutes += est.minutes;
      }
    }

    const completedItems = filteredItems.filter((i) => i.status === 'Completed');

    const topWorldEntry = [...minutesByItem.entries()].sort((a, b) => b[1] - a[1])[0];
    const topWorld = topWorldEntry ? itemById.get(topWorldEntry[0]) || null : filteredItems[0] || null;
    const topWorldMinutes = topWorldEntry ? topWorldEntry[1] : 0;

    const topTypeEntry = [...minutesByType.entries()].sort((a, b) => b[1] - a[1])[0];
    const topType = topTypeEntry ? topTypeEntry[0] : filteredItems[0]?.type || 'Archive';

    const ratedTop = [...filteredItems]
      .filter((i) => i.rating !== null)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 4);

    const quotes = filteredItems.filter((i) => i.memorableQuote && i.memorableQuote.trim().length > 0).slice(0, 2);

    const moodCounts = new Map<string, number>();
    for (const item of filteredItems) {
      for (const m of item.moods || []) {
        moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
      }
    }
    const topMoods = [...moodCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([m]) => m);

    const atlas = computePersonalAtlas(state, { category: 'All', days: 0 });
    const peakDay = [...atlas.weekdayMinutes].sort((a, b) => b.minutes - a.minutes)[0];
    const peakSlot = [...atlas.timeOfDay].sort((a, b) => b.minutes - a.minutes)[0];

    return {
      label: year === 'all' ? 'All-Time Universe' : `${year} Chronicle`,
      collectedCount: filteredItems.length,
      completedCount: completedItems.length,
      totalMinutes,
      sessionCount: filteredEvents.length,
      topWorld,
      topWorldMinutes,
      topType,
      ratedTop,
      quotes,
      topMoods,
      peakDay: peakDay?.minutes ? peakDay.day : 'Weekend',
      peakSlot: peakSlot?.minutes ? peakSlot.slot : 'Evening',
      longestStreak: atlas.longestStreakDays,
    };
  }, [state, year]);

  const totalSlides = 5;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(totalSlides - 1, s + 1));
      else if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleExportPngCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue('--vb-bg').trim() || '#0c0f15';
    const surface = styles.getPropertyValue('--vb-surface').trim() || '#131822';
    const accent = styles.getPropertyValue('--vb-accent').trim() || '#d9a441';
    const text = styles.getPropertyValue('--vb-text').trim() || '#f3f1eb';
    const muted = styles.getPropertyValue('--vb-muted').trim() || '#98a0b3';

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, surface);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Subtle archival border frame
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 984, 1254);

    // Kicker
    ctx.fillStyle = accent;
    ctx.font = '600 22px monospace';
    ctx.fillText(`VASTBOUND · ${summary.label.toUpperCase()}`, 96, 130);

    // Big headline
    ctx.fillStyle = text;
    ctx.font = '600 68px Georgia, serif';
    const hoursStr = summary.totalMinutes > 0 ? `${(summary.totalMinutes / 60).toFixed(1)} hours` : `${summary.collectedCount} worlds`;
    ctx.fillText(hoursStr, 96, 235);
    ctx.font = '400 34px Georgia, serif';
    ctx.fillStyle = muted;
    ctx.fillText(`across ${summary.collectedCount} titles · ${summary.completedCount} completed`, 96, 292);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(96, 355);
    ctx.lineTo(984, 355);
    ctx.stroke();

    // 4 Stat Blocks
    const stats = [
      ['COMPLETED', String(summary.completedCount)],
      ['TOP MEDIUM', summary.topType],
      ['PEAK RHYTHM', `${summary.peakDay} · ${summary.peakSlot}`],
      ['LONGEST STREAK', `${summary.longestStreak} days`],
    ];
    stats.forEach(([label, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 96 + col * 460;
      const y = 435 + row * 155;
      ctx.fillStyle = muted;
      ctx.font = '600 18px monospace';
      ctx.fillText(label, x, y);
      ctx.fillStyle = text;
      ctx.font = '600 42px system-ui, sans-serif';
      ctx.fillText(val, x, y + 54);
    });

    // Top Rated Canon list
    ctx.fillStyle = accent;
    ctx.font = '600 20px monospace';
    ctx.fillText('HIGHEST-RATED WORLDS', 96, 790);

    summary.ratedTop.forEach((w, idx) => {
      const y = 855 + idx * 82;
      ctx.fillStyle = text;
      ctx.font = '600 32px Georgia, serif';
      ctx.fillText(`${idx + 1}. ${w.title.slice(0, 32)}`, 96, y);
      ctx.fillStyle = accent;
      ctx.font = '600 28px monospace';
      ctx.fillText(`${w.rating?.toFixed(1)}/10`, 845, y);
      ctx.fillStyle = muted;
      ctx.font = '400 20px system-ui, sans-serif';
      ctx.fillText(`${w.type}${w.creator ? ` · ${w.creator}` : ''}`, 132, y + 30);
    });

    // Footer signature
    ctx.fillStyle = muted;
    ctx.font = '500 20px monospace';
    ctx.fillText('ONE LIBRARY · EVERY OBSESSION · SELF-HOSTED ARCHIVE', 96, 1245);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastbound-chronicle-${year}.png`;
    a.click();
  };

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Annual Chronicle ${summary.label}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="vb-modal-enter relative flex w-full max-w-2xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-[0_36px_110px_rgba(0,0,0,0.85)]"
        style={{ borderRadius: 'calc(var(--vb-radius) + 6px)' }}
      >
        {/* Top Story Progress Bars */}
        <div className="flex items-center gap-1.5 px-6 pt-5">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              onClick={() => setSlide(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className="h-1 flex-1 rounded-full transition-colors"
              style={{
                backgroundColor: idx <= slide ? 'var(--vb-accent)' : 'var(--vb-border-strong)',
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-between px-6 pt-4">
          <p className="inline-flex items-center gap-1.5 font-mono-num text-[11px] font-semibold tracking-[0.18em] text-[var(--vb-accent)] uppercase">
            <Sparkles className="h-3.5 w-3.5" /> {summary.label}
          </p>
          <button
            onClick={onClose}
            aria-label="Close chronicle deck"
            className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Slide Stage */}
        <div className="flex min-h-[400px] flex-col justify-center px-7 py-8 md:px-10">
          {slide === 0 && (
            <div className="space-y-5">
              <p className="font-mono-num text-xs text-[var(--vb-muted)] uppercase tracking-[0.16em]">
                Chapter I · Time & Worlds
              </p>
              <h2 className="font-display text-4xl font-semibold leading-[1.1] text-[var(--vb-text)] text-balance md:text-5xl">
                {summary.totalMinutes > 0 ? (
                  <>
                    You spent <span className="text-[var(--vb-accent)]">{formatMinutes(summary.totalMinutes)}</span>{' '}
                    inside <span className="text-[var(--vb-accent)]">{summary.collectedCount}</span> worlds.
                  </>
                ) : (
                  <>
                    You gathered <span className="text-[var(--vb-accent)]">{summary.collectedCount}</span> worlds into
                    your personal universe.
                  </>
                )}
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-[var(--vb-muted)]">
                {summary.completedCount} completed · based on each title’s runtime, average watch/read/play duration, and any optional manual logs.
              </p>
            </div>
          )}

          {slide === 1 && (
            <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-[170px_1fr]">
              {summary.topWorld ? (
                <>
                  <PosterArt
                    src={summary.topWorld.poster}
                    title={summary.topWorld.title}
                    type={summary.topWorld.type}
                    year={summary.topWorld.year}
                    className="mx-auto aspect-[2/3] w-40 overflow-hidden shadow-2xl"
                  />
                  <div className="space-y-3">
                    <p className="font-mono-num text-xs text-[var(--vb-accent)] uppercase tracking-[0.16em]">
                      Chapter II · Defining Obsession
                    </p>
                    <h2 className="font-display text-3xl font-semibold text-[var(--vb-text)]">
                      {summary.topWorld.title}
                    </h2>
                    <p className="text-sm text-[var(--vb-muted)]">
                      {summary.topWorldMinutes > 0
                        ? `Your most-lived-in title with ~${formatMinutes(summary.topWorldMinutes)} spent.`
                        : `Standing at the heart of your ${summary.topType} library.`}
                    </p>
                    <p className="font-mono-num text-xs text-[var(--vb-text)]">
                      Dominant medium: <strong className="text-[var(--vb-accent)]">{summary.topType}</strong>
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[var(--vb-muted)]">Add titles to your library to crown your top obsession.</p>
              )}
            </div>
          )}

          {slide === 2 && (
            <div className="space-y-6">
              <p className="font-mono-num text-xs text-[var(--vb-accent)] uppercase tracking-[0.16em]">
                Chapter III · Rhythm & Atmosphere
              </p>
              <h2 className="font-display text-3xl font-semibold text-[var(--vb-text)] text-balance md:text-4xl">
                Most alive on <span className="text-[var(--vb-accent)]">{summary.peakDay}</span> {summary.peakSlot.toLowerCase()}s.
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4" style={{ borderRadius: 'var(--vb-radius)' }}>
                  <p className="text-xs text-[var(--vb-muted)]">Longest active streak</p>
                  <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--vb-text)]">
                    {summary.longestStreak} days
                  </p>
                </div>
                <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4" style={{ borderRadius: 'var(--vb-radius)' }}>
                  <p className="text-xs text-[var(--vb-muted)]">Signature moods</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--vb-text)]">
                    {summary.topMoods.length > 0 ? summary.topMoods.join(' · ') : 'Stamp completed worlds to track moods'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {slide === 3 && (
            <div className="space-y-5">
              <p className="font-mono-num text-xs text-[var(--vb-accent)] uppercase tracking-[0.16em]">
                Chapter IV · Personal Canon
              </p>
              <h2 className="font-display text-3xl font-semibold text-[var(--vb-text)]">Highest-rated stories</h2>
              {summary.ratedTop.length === 0 ? (
                <p className="text-sm text-[var(--vb-muted)]">Rate titles in your archive to build your canon.</p>
              ) : (
                <div className="divide-y divide-[var(--vb-border)]">
                  {summary.ratedTop.map((w, idx) => (
                    <div key={w.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-display text-lg font-semibold text-[var(--vb-text)]">
                          <span className="mr-2 font-mono-num text-xs text-[var(--vb-accent)]">0{idx + 1}</span>
                          {w.title}
                        </p>
                        <p className="text-xs text-[var(--vb-muted)]">
                          {w.type}
                          {w.creator ? ` · ${w.creator}` : ''}
                        </p>
                      </div>
                      <span className="font-mono-num text-base font-semibold text-[var(--vb-accent)]">
                        {w.rating?.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {summary.quotes.length > 0 && (
                <div className="border-t border-[var(--vb-border)] pt-3">
                  <p className="inline-flex items-center gap-1.5 text-xs italic text-[var(--vb-muted)]">
                    <Quote className="h-3.5 w-3.5 text-[var(--vb-accent)] shrink-0" /> “{summary.quotes[0].memorableQuote}” — {summary.quotes[0].title}
                  </p>
                </div>
              )}
            </div>
          )}

          {slide === 4 && (
            <div className="space-y-6 text-center">
              <p className="font-mono-num text-xs text-[var(--vb-accent)] uppercase tracking-[0.18em]">
                Collector’s Edition Keepsake
              </p>
              <h2 className="font-display text-3xl font-semibold text-[var(--vb-text)] md:text-4xl">
                Save your {summary.label}
              </h2>
              <p className="mx-auto max-w-md text-sm text-[var(--vb-muted)]">
                Export a crisp 1080×1350 archival poster card rendered locally in your browser—zero watermarks, zero
                uploads.
              </p>
              <div className="flex justify-center pt-2">
                <button
                  onClick={handleExportPngCard}
                  className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-6 py-3 text-sm font-semibold text-[var(--vb-accent-fg)] hover:opacity-90"
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <Download className="h-4 w-4" /> Download PNG collector card
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Slide Controls */}
        <div className="flex items-center justify-between border-t border-[var(--vb-border)] px-6 py-4">
          <button
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            disabled={slide === 0}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-text)] disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>

          <span className="font-mono-num text-xs text-[var(--vb-muted)]">
            {slide + 1} / {totalSlides}
          </span>

          {slide < totalSlides - 1 ? (
            <button
              onClick={() => setSlide((s) => Math.min(totalSlides - 1, s + 1))}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--vb-accent)]"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={handleExportPngCard}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--vb-accent)]"
            >
              <Download className="h-3.5 w-3.5" /> Export PNG
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
