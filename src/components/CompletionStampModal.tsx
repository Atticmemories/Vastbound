import React, { useMemo, useState } from 'react';
import { BookMarked, Check, Quote, Scale, Sparkles, X } from 'lucide-react';
import { computeWeightedRubricScore, formatRating } from '../lib/core';
import { playStampSound } from '../lib/sound';
import type { LifeEra, RatingScale, RubricCriterion, WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface CompletionStampModalProps {
  world: WorldItem;
  soundEnabled: boolean;
  customMoods?: string[];
  ratingScale?: RatingScale;
  rubricCriteria?: RubricCriterion[];
  lifeEras?: LifeEra[];
  onStamp: (patch: {
    rating: number | null;
    rubricScores?: Record<string, number>;
    moods: string[];
    memorableQuote: string;
    eraId?: string;
  }) => void;
  onClose: () => void;
}

const MOOD_OPTIONS = [
  'Atmospheric',
  'Cozy',
  'Mind-bending',
  'Heartbreaking',
  'Adrenaline',
  'Nostalgic',
  'Reflective',
  'Masterpiece',
  'Late-night',
  'Bittersweet',
  'Whimsical',
  'Unforgettable',
];

export const CompletionStampModal: React.FC<CompletionStampModalProps> = ({
  world,
  soundEnabled,
  customMoods = [],
  ratingScale = 'decimal10',
  rubricCriteria = [],
  lifeEras = [],
  onStamp,
  onClose,
}) => {
  const [rating, setRating] = useState<string>(world.rating !== null ? String(world.rating) : '8.5');
  const [useRubric, setUseRubric] = useState<boolean>(
    Boolean(world.rubricScores && Object.keys(world.rubricScores).length > 0)
  );
  const [rubricScores, setRubricScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = { ...(world.rubricScores || {}) };
    if (Object.keys(initial).length === 0) {
      const seed = world.rating ?? 8.5;
      for (const c of rubricCriteria) initial[c.id] = seed;
    }
    return initial;
  });
  const [selectedMoods, setSelectedMoods] = useState<string[]>(world.moods || []);
  const [quote, setQuote] = useState(world.memorableQuote || '');
  const [eraId, setEraId] = useState(world.eraId || '');

  const computedRubric = useMemo(
    () => computeWeightedRubricScore(rubricCriteria, rubricScores),
    [rubricCriteria, rubricScores]
  );

  const allMoods = useMemo(() => {
    const merged = [...customMoods, ...MOOD_OPTIONS];
    return Array.from(new Set(merged.map((m) => m.trim()).filter(Boolean)));
  }, [customMoods]);

  const toggleMood = (mood: string) => {
    setSelectedMoods((prev) =>
      prev.includes(mood) ? prev.filter((m) => m !== mood) : prev.length < 4 ? [...prev, mood] : prev
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    playStampSound(soundEnabled);
    const parsedRating =
      useRubric && computedRubric !== null
        ? computedRubric
        : rating.trim() !== '' && !Number.isNaN(Number(rating))
          ? Math.max(0, Math.min(10, Number(rating)))
          : null;
    onStamp({
      rating: parsedRating,
      rubricScores: useRubric ? rubricScores : world.rubricScores,
      moods: selectedMoods,
      memorableQuote: quote.trim(),
      eraId: eraId || undefined,
    });
  };

  const activeScorePreview = useRubric && computedRubric !== null ? computedRubric : rating ? Number(rating) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Completion stamp for ${world.title}`}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        style={{ borderRadius: 'calc(var(--vb-radius) + 4px)' }}
      >
        {/* Archival Stamp Header */}
        <div
          className="relative flex items-center gap-4 border-b border-[var(--vb-border)] p-5 shrink-0"
          style={{
            background: 'linear-gradient(125deg, var(--vb-hero-a), var(--vb-surface) 70%)',
          }}
        >
          <PosterArt
            src={world.poster}
            title={world.title}
            type={world.type}
            year={world.year}
            className="h-24 w-16 shrink-0 overflow-hidden shadow-lg"
            compact
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono-num text-[10px] font-semibold tracking-[0.2em] text-[var(--vb-accent)] uppercase">
              <Sparkles className="h-3 w-3" /> World Completed · Archival Stamp
            </p>
            <h2 className="truncate font-display text-2xl font-semibold text-[var(--vb-text)]">{world.title}</h2>
            <p className="text-xs text-[var(--vb-muted)]">
              {world.type}
              {world.creator ? ` · ${world.creator}` : ''}
              {world.year ? ` · ${world.year}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip completion stamp"
            className="self-start p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Quick Score or Weighted Rubric */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--vb-text)]">Final rating</span>
              <div className="flex items-center gap-3">
                {rubricCriteria.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseRubric((v) => !v)}
                    className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      useRubric
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                        : 'border-[var(--vb-border)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    <Scale className="h-3 w-3" /> {useRubric ? 'Weighted rubric' : `Use ${world.type} rubric`}
                  </button>
                )}
                <span className="font-mono-num text-base font-semibold text-[var(--vb-accent)]">
                  {activeScorePreview !== null ? formatRating(activeScorePreview, ratingScale) : 'Unrated'}
                </span>
              </div>
            </div>

            {!useRubric ? (
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={rating || '8.5'}
                onChange={(e) => setRating(e.target.value)}
                className="w-full accent-[var(--vb-accent)]"
              />
            ) : (
              <div
                className="space-y-2.5 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3.5"
                style={{ borderRadius: '8px' }}
              >
                {rubricCriteria.map((c) => {
                  const val = rubricScores[c.id] ?? 8;
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--vb-text)]">
                          {c.label} <span className="font-mono-num text-[var(--vb-muted)]">({c.weight}×)</span>
                        </span>
                        <span className="font-mono-num font-semibold text-[var(--vb-accent)]">{val.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={0.5}
                        value={val}
                        onChange={(e) =>
                          setRubricScores((prev) => ({
                            ...prev,
                            [c.id]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[var(--vb-accent)]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mood / Vibe Stamps */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-medium text-[var(--vb-text)]">How did it leave you feeling?</span>
              <span className="font-mono-num text-[11px] text-[var(--vb-muted)]">{selectedMoods.length}/4 moods</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allMoods.map((mood) => {
                const active = selectedMoods.includes(mood);
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => toggleMood(mood)}
                    className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Life Era Chapter Assignment */}
          {lifeEras.length > 0 && (
            <label className="block space-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
                <BookMarked className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Place in Life Era (optional)
              </span>
              <select
                value={eraId}
                onChange={(e) => setEraId(e.target.value)}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '8px' }}
              >
                <option value="">Auto-match by date</option>
                {lifeEras.map((era) => (
                  <option key={era.id} value={era.id}>
                    {era.title} ({era.startDate.slice(0, 4)}
                    {era.endDate ? `–${era.endDate.slice(0, 4)}` : '–Present'})
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Memorable Moment or Quote */}
          <label className="block space-y-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
              <Quote className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Favorite moment or quote (optional)
            </span>
            <textarea
              rows={2}
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="A line, scene, boss fight, or feeling you want remembered in your annual chronicle…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '8px' }}
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--vb-border)] bg-[var(--vb-surface-2)]/60 px-5 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            Skip for now
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90"
            style={{ borderRadius: '8px' }}
          >
            <Check className="h-3.5 w-3.5" /> Stamp into archive
          </button>
        </div>
      </form>
    </div>
  );
};
