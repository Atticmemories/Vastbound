import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Heart,
  Plus,
  Quote,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import {
  HOME_WIDGET_META,
  computeHeadlineMetrics,
  computeLibraryTimeMap,
  evaluateAchievements,
  formatMinutes,
  formatRatingCompact,
  getBecauseYouLoved,
  getOverviewNarrative,
  getPickedForUniverse,
  normalizeMatchTitle,
  type IdeaSuggestion,
} from '../lib/core';
import {
  MEDIA_TYPES,
  type AchievementResult,
  type AppearanceSettings,
  type HomeWidgetId,
  type MediaStatus,
  type MediaType,
  type PageId,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';
import { PosterArt } from './PosterArt';
import { AddStatusMenu } from './AddStatusMenu';
import { PhysicalMediaObject, getPhysicalEditionLabel } from './PhysicalMediaObject';
import { TrophyCardArt } from './TrophyCardArt';
import { TonightPickPanel } from './TonightPickPanel';
import { useChameleonPalette } from '../lib/colorAtmosphere';
import { getEnabledModules, PRESET_META, PRESET_MODULES } from '../lib/modules';

interface OverviewPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onLogSession: (world: WorldItem) => void;
  onStartTimer: (world: WorldItem) => void;
  onQuickStepProgress: (world: WorldItem) => void;
  onQuickUpdateWorld?: (world: WorldItem, patch: Partial<WorldItem>) => void;
  onAddIdea: (idea: IdeaSuggestion, status?: MediaStatus, poster?: string) => void;
  onNavigate: (page: PageId) => void;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onOpenAddManual: () => void;
  onInspectAchievement: (ach: AchievementResult) => void;
  onStartCleanLibrary?: () => void;
  onOpenImport?: () => void;
}

const CarouselShelf: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const scrollBy = (dx: number) => {
    scrollerRef.current?.scrollBy({ left: dx, behavior: 'smooth' });
  };
  return (
    <div className="group/shelf relative">
      <button
        onClick={() => scrollBy(-420)}
        aria-label="Scroll shelf left"
        className="hidden md:flex absolute -left-3 top-1/3 z-20 h-9 w-9 items-center justify-center rounded-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/95 text-[var(--vb-text)] opacity-0 shadow-lg backdrop-blur-sm transition-opacity group-hover/shelf:opacity-100 hover:border-[var(--vb-accent)]"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <div
        ref={scrollerRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
      >
        {children}
      </div>
      <button
        onClick={() => scrollBy(420)}
        aria-label="Scroll shelf right"
        className="hidden md:flex absolute -right-3 top-1/3 z-20 h-9 w-9 items-center justify-center rounded-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/95 text-[var(--vb-text)] opacity-0 shadow-lg backdrop-blur-sm transition-opacity group-hover/shelf:opacity-100 hover:border-[var(--vb-accent)]"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  state,
  onOpenWorld,
  onLogSession,
  onStartTimer,
  onQuickStepProgress,
  onQuickUpdateWorld,
  onAddIdea,
  onNavigate,
  onUpdateSettings,
  onOpenAddManual,
  onInspectAchievement,
  onStartCleanLibrary,
  onOpenImport,
}) => {
  const [editingLayout, setEditingLayout] = useState(false);
  const [dealerOpen, setDealerOpen] = useState(false);
  const [editingHall, setEditingHall] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [memoryIndex, setMemoryIndex] = useState(0);
  const { settings } = state;
  const modules = useMemo(() => getEnabledModules(settings), [settings]);
  const layoutMode = settings.layoutMode || 'cinematic';
  const ratingScale = settings.ratingScale || 'decimal10';

  const metrics = useMemo(() => computeHeadlineMetrics(state), [state]);
  const narrative = useMemo(() => getOverviewNarrative(state, settings.tone), [state, settings.tone]);
  const achievements = useMemo(() => evaluateAchievements(state), [state]);

  // Hall of Fame: up to 4 explicitly pinned worlds (falls back to top favorites if user hasn't curated yet)
  const hallOfFameWorlds = useMemo(() => {
    const pinned = state.items.filter((i) => i.hallOfFame);
    if (pinned.length > 0) return pinned.slice(0, 4);
    return state.items
      .filter((i) => i.favorite)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, 4);
  }, [state.items]);

  // Archive Memory Echo: surfaces real quotes, reflections, or revisit notes from the user's own archive
  const archiveMemories = useMemo(() => {
    const out: Array<{ world: WorldItem; text: string; context: string }> = [];
    for (const item of state.items) {
      if (item.memorableQuote?.trim()) {
        out.push({
          world: item,
          text: item.memorableQuote.trim(),
          context: item.completedAt ? `Stamped ${item.completedAt.slice(0, 10)}` : 'Stamped memory',
        });
      }
      if (item.note?.trim()) {
        out.push({
          world: item,
          text: item.note.trim(),
          context: item.withWho ? `With ${item.withWho}` : 'Personal reflection',
        });
      }
      for (const rev of item.revisits || []) {
        if (rev.note?.trim()) {
          out.push({
            world: item,
            text: rev.note.trim(),
            context: `Revisited ${rev.date}`,
          });
        }
      }
      for (const mem of item.scrapbook || []) {
        if (mem.kind === 'quote' && mem.content?.trim()) {
          out.push({
            world: item,
            text: mem.content.trim(),
            context: mem.timestampLabel ? `Scrapbook · ${mem.timestampLabel}` : 'Scrapbook quote',
          });
        }
      }
    }
    return out;
  }, [state.items]);

  const activeMemory =
    archiveMemories.length > 0 ? archiveMemories[memoryIndex % archiveMemories.length] : null;

  const focusedItems = useMemo(() => {
    if (settings.homeFocus === 'All') return state.items;
    return state.items.filter((i) => i.type === settings.homeFocus);
  }, [state.items, settings.homeFocus]);

  // Spotlight world for Cinematic Stage hero
  const spotlightWorld = useMemo(() => {
    return (
      focusedItems.find((i) => i.status === 'In progress' && i.poster) ||
      focusedItems.find((i) => i.status === 'In progress') ||
      focusedItems.find((i) => i.favorite) ||
      focusedItems[0] ||
      null
    );
  }, [focusedItems]);

  const chameleonEnabled = settings.chameleonAtmosphere !== false;
  const heroChameleon = useChameleonPalette(
    settings.customHeroImage || spotlightWorld?.banner || spotlightWorld?.poster,
    spotlightWorld ? `${spotlightWorld.title}-${spotlightWorld.type}` : 'vastbound-hero',
    chameleonEnabled,
    settings.theme
  );

  const continueItems = useMemo(
    () =>
      focusedItems
        .filter((i) => i.status === 'In progress')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, layoutMode === 'hub' ? 10 : settings.homeCards),
    [focusedItems, settings.homeCards, layoutMode]
  );

  const pickedIdeas = useMemo(
    () => getPickedForUniverse(state, layoutMode === 'hub' ? 8 : settings.homeCards),
    [state, settings.homeCards, layoutMode]
  );
  const becauseMatch = useMemo(() => getBecauseYouLoved(state), [state]);

  const [recPosters, setRecPosters] = useState<Record<string, string>>({});

  useEffect(() => {
    const targets: IdeaSuggestion[] = [...pickedIdeas];
    if (becauseMatch?.match && !targets.some((t) => t.id === becauseMatch.match.id)) {
      targets.push(becauseMatch.match);
    }
    if (targets.length === 0) return;

    let cancelled = false;
    const seeded: Record<string, string> = {};
    const toFetch: IdeaSuggestion[] = [];

    for (const idea of targets) {
      if (recPosters[idea.id]) continue;
      const cacheKey = `vb-rec-poster-v3:${idea.type}:${normalizeMatchTitle(idea.title)}:${idea.year || ''}`;
      try {
        const hit = sessionStorage.getItem(cacheKey);
        if (hit) {
          seeded[idea.id] = hit;
          continue;
        }
      } catch {}
      toFetch.push(idea);
    }

    if (Object.keys(seeded).length > 0) {
      setRecPosters((prev) => ({ ...prev, ...seeded }));
    }

    if (toFetch.length === 0) return;

    Promise.allSettled(
      toFetch.map(async (idea) => {
        const params = new URLSearchParams({
          type: idea.type,
          title: idea.title,
          year: idea.year ? String(idea.year) : '',
        });
        const res = await fetch(`/api/catalog/poster?${params.toString()}`);
        if (!res.ok) return null;
        const json = await res.json();
        const url = typeof json?.poster === 'string' ? json.poster : '';
        if (!url) return null;
        try {
          sessionStorage.setItem(
            `vb-rec-poster-v3:${idea.type}:${normalizeMatchTitle(idea.title)}:${idea.year || ''}`,
            url
          );
        } catch {}
        return [idea.id, url] as const;
      })
    ).then((settled) => {
      if (cancelled) return;
      const found: Record<string, string> = {};
      for (const s of settled) {
        if (s.status === 'fulfilled' && s.value) {
          found[s.value[0]] = s.value[1];
        }
      }
      if (Object.keys(found).length > 0) {
        setRecPosters((prev) => ({ ...prev, ...found }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pickedIdeas, becauseMatch]);

  const mostTimeWorlds = useMemo(() => {
    const timeMap = computeLibraryTimeMap(state);
    return focusedItems
      .map((item) => {
        const est = timeMap.byItem.get(item.id);
        return {
          item,
          minutes: est?.minutes || 0,
          source: est?.source || 'none',
          basis: est?.basis || '',
        };
      })
      .filter((x) => x.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 4);
  }, [focusedItems, state]);

  const releaseItems = useMemo(
    () =>
      focusedItems
        .filter((i) => Boolean(i.releaseDate))
        .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
        .slice(0, layoutMode === 'hub' ? 8 : settings.homeCards),
    [focusedItems, settings.homeCards, layoutMode]
  );

  const recentItems = useMemo(
    () =>
      [...focusedItems]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, layoutMode === 'hub' ? 10 : settings.homeCards),
    [focusedItems, settings.homeCards, layoutMode]
  );

  const closestMilestones = useMemo(() => {
    const inProgress = achievements
      .filter((a) => !a.unlocked)
      .sort((a, b) => b.progress / b.goal - a.progress / a.goal);
    const unlocked = achievements.filter((a) => a.unlocked);
    return [...unlocked.slice(0, 2), ...inProgress.slice(0, 2)].slice(0, 4);
  }, [achievements]);

  const moveWidget = (id: HomeWidgetId, dir: -1 | 1) => {
    const order = [...settings.homeOrder];
    const idx = order.indexOf(id);
    const nextIdx = idx + dir;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
    onUpdateSettings({ homeOrder: order });
  };

  const toggleWidgetVisibility = (id: HomeWidgetId) => {
    const hidden = new Set(settings.homeHidden);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    onUpdateSettings({ homeHidden: Array.from(hidden) });
  };

  // Frameless theatrical poster slab used across Cinematic & Hub modes
  const renderTheatricalWorldCard = (world: WorldItem, inCarousel = false) => (
    <article
      key={world.id}
      className={`group flex flex-col ${inCarousel ? 'w-[185px] sm:w-[205px] shrink-0 snap-start' : 'min-w-0'}`}
    >
      <div
        className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface)] transition-transform duration-200 group-hover:-translate-y-1"
        style={{
          borderRadius: 'var(--vb-radius)',
          boxShadow: '0 10px 26px rgba(0,0,0,0.28)',
        }}
      >
        <button
          onClick={() => onOpenWorld(world)}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
        >
          <PosterArt
            src={world.poster}
            title={world.title}
            type={world.type}
            year={world.year}
            className="h-full w-full"
          />
        </button>

        {/* Bottom progress hairline embedded cleanly into poster edge */}
        {world.progress > 0 && world.status !== 'Completed' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/50">
            <div className="h-full bg-[var(--vb-accent)]" style={{ width: `${world.progress}%` }} />
          </div>
        )}

        {/* Quick-action hover scrim (manual agency made effortless) */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-2.5 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex items-center gap-1">
            <button
              onClick={() => onLogSession(world)}
              className="inline-flex items-center gap-1 bg-white/15 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] transition-colors"
              style={{ borderRadius: '6px' }}
            >
              <Clock className="h-3 w-3" /> Log
            </button>
            {modules.timer && (
              <button
                onClick={() => onStartTimer(world)}
                title="Start live session timer"
                aria-label={`Start live timer for ${world.title}`}
                className="inline-flex items-center justify-center bg-white/15 p-1 text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] transition-colors"
                style={{ borderRadius: '6px' }}
              >
                <Timer className="h-3 w-3" />
              </button>
            )}
          </div>
          {world.status !== 'Completed' && (
            <button
              onClick={() => onQuickStepProgress(world)}
              className="bg-white/15 px-2 py-1 font-mono-num text-[11px] font-medium text-white backdrop-blur-sm hover:bg-[var(--vb-accent)] hover:text-[var(--vb-accent-fg)] transition-colors"
              style={{ borderRadius: '6px' }}
            >
              {world.progressTotal ? '+1' : '+10%'}
            </button>
          )}
        </div>

        {world.favorite && (
          <span
            className="pointer-events-none absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-[var(--vb-accent)] backdrop-blur-sm"
            aria-hidden="true"
          >
            <Heart className="h-3 w-3" fill="currentColor" />
          </span>
        )}
      </div>

      {/* Unboxed clean typography below poster */}
      <div className="mt-2.5 space-y-0.5 px-0.5">
        <button
          onClick={() => onOpenWorld(world)}
          className="block w-full truncate text-left text-sm font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] transition-colors"
        >
          {world.title}
        </button>
        <p className="truncate text-xs text-[var(--vb-muted)] font-mono-num">
          {world.type}
          {world.progressCurrent !== null && world.progressTotal
            ? ` · ${world.progressCurrent}/${world.progressTotal}`
            : world.rating !== null
              ? ` · ${formatRatingCompact(world.rating, ratingScale)}`
              : ` · ${world.status}`}
        </p>
      </div>
    </article>
  );

  const renderWidget = (id: HomeWidgetId) => {
    if (settings.homeHidden.includes(id)) return null;

    switch (id) {
      case 'continue':
        return (
          <section key={id} className="space-y-4">
            <div className="flex items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-2.5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                  Continue exploring
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">
                  Active worlds in motion—hover any poster to log a session or advance progress.
                </p>
              </div>
              <button
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap shrink-0"
              >
                Full library <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {continueItems.length === 0 ? (
              <div
                className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-[var(--vb-border-strong)] p-6"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div>
                  <p className="font-medium text-[var(--vb-text)]">Nothing in progress right now</p>
                  <p className="text-xs text-[var(--vb-muted)]">
                    Mark any world as “In progress” or discover something new to start tracking sessions.
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('explore')}
                  className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                  style={{ borderRadius: '8px' }}
                >
                  Explore atlas
                </button>
              </div>
            ) : layoutMode === 'hub' ? (
              <CarouselShelf>{continueItems.map((w) => renderTheatricalWorldCard(w, true))}</CarouselShelf>
            ) : layoutMode === 'gallery' ? (
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {continueItems.map((world) => (
                  <button
                    key={world.id}
                    type="button"
                    onClick={() => onOpenWorld(world)}
                    className="group flex flex-col items-center border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5 text-center transition-colors hover:border-[var(--vb-border-strong)]"
                    style={{ borderRadius: '4px' }}
                  >
                    <div className="aspect-[2/3] w-full max-w-[240px] overflow-hidden shadow-md">
                      <PosterArt src={world.poster} title={world.title} type={world.type} year={world.year} className="h-full w-full" />
                    </div>
                    <p className="mt-4 font-display text-lg font-medium text-[var(--vb-text)] group-hover:text-[var(--vb-accent)] transition-colors">
                      {world.title}
                    </p>
                    <p className="mt-1 font-mono-num text-[11px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                      {world.type}
                      {world.year ? ` · ${world.year}` : ''}
                      {world.progress > 0 ? ` · ${world.progress}%` : ''}
                    </p>
                  </button>
                ))}
              </div>
            ) : layoutMode === 'editorial' || layoutMode === 'command' ? (
              <div className="divide-y divide-[var(--vb-border)]">
                {continueItems.map((world) => (
                  <div key={world.id} className={`flex flex-wrap items-center justify-between gap-4 ${layoutMode === 'command' ? 'py-2.5' : 'py-4'}`}>
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <button onClick={() => onOpenWorld(world)} className="shrink-0">
                        <PosterArt
                          src={world.poster}
                          title={world.title}
                          type={world.type}
                          year={world.year}
                          className={layoutMode === 'command' ? 'h-12 w-9 overflow-hidden rounded' : 'h-20 w-14 overflow-hidden'}
                          compact
                        />
                      </button>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs text-[var(--vb-muted)]">
                          {world.type}
                          {world.creator ? ` · ${world.creator}` : ''}
                          {world.year ? ` · ${world.year}` : ''}
                        </p>
                        <button
                          onClick={() => onOpenWorld(world)}
                          className={`block truncate text-left font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] ${
                            layoutMode === 'command' ? 'text-sm' : 'font-display text-xl'
                          }`}
                        >
                          {world.title}
                        </button>
                        <p className="font-mono-num text-xs text-[var(--vb-muted)]">
                          {world.type !== 'Movie' && world.progressCurrent !== null && world.progressTotal && world.progressTotal > 1
                            ? `${world.progressCurrent} of ${world.progressTotal} ${world.progressUnit} (${world.progress}%)`
                            : `${world.progress}% complete`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => onQuickStepProgress(world)}
                        className="border border-[var(--vb-border-strong)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                        style={{ borderRadius: '6px' }}
                      >
                        {world.progressTotal ? '+1' : '+10%'}
                      </button>
                      <button
                        onClick={() => onLogSession(world)}
                        className="bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Log
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {continueItems.map((w) => renderTheatricalWorldCard(w))}
              </div>
            )}
          </section>
        );

      case 'for-you':
        return (
          <section key={id} className="space-y-4">
            <div className="flex items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-2.5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                  Picked for your universe
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">
                  Transparent local suggestions derived from genres you rated highly.
                </p>
              </div>
              <button
                onClick={() => onNavigate('catalog')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap shrink-0"
              >
                Live catalog search <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {layoutMode === 'hub' ? (
              <CarouselShelf>
                {pickedIdeas.map((idea) => {
                  const posterUrl = recPosters[idea.id] || '';
                  return (
                    <article
                      key={idea.id}
                      className="vb-card-hover flex w-[235px] shrink-0 snap-start flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)]"
                      style={{ borderRadius: 'var(--vb-radius)' }}
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface-2)]">
                        <PosterArt src={posterUrl} title={idea.title} type={idea.type} year={idea.year} className="h-full w-full" />
                        <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-white/90">
                          {idea.year}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-3.5">
                        <p className="text-[11px] text-[var(--vb-muted)]">
                          {idea.type} · {idea.creator}
                        </p>
                        <h3 className="truncate font-display text-base font-semibold text-[var(--vb-text)]">{idea.title}</h3>
                        <p className="text-[11px] text-[var(--vb-accent)] line-clamp-1">{idea.reason}</p>
                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--vb-border)]/70 pt-2.5">
                          <span className="truncate text-[10px] uppercase tracking-[0.06em] text-[var(--vb-muted)]">
                            {idea.genre}
                          </span>
                          <AddStatusMenu
                            compact
                            mediaType={idea.type}
                            onSelect={(status) => onAddIdea(idea, status, posterUrl)}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </CarouselShelf>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {pickedIdeas.map((idea) => {
                  const posterUrl = recPosters[idea.id] || '';
                  return (
                    <article
                      key={idea.id}
                      className="vb-card-hover flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)]"
                      style={{ borderRadius: 'var(--vb-radius)' }}
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface-2)]">
                        <PosterArt src={posterUrl} title={idea.title} type={idea.type} year={idea.year} className="h-full w-full" />
                        <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-black/70 px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-white/90">
                          {idea.year}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <p className="text-xs text-[var(--vb-muted)]">
                          {idea.type} · {idea.creator}
                        </p>
                        <h3 className="truncate font-display text-base font-semibold text-[var(--vb-text)]">
                          {idea.title}
                        </h3>
                        <p className="text-xs text-[var(--vb-accent)]">{idea.reason}</p>
                        <p className="text-xs leading-relaxed text-[var(--vb-muted)] line-clamp-2">{idea.description}</p>
                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--vb-border)]/70 pt-3">
                          <span className="truncate text-[10px] uppercase tracking-[0.06em] text-[var(--vb-muted)]">
                            {idea.genre}
                          </span>
                          <AddStatusMenu
                            compact
                            mediaType={idea.type}
                            onSelect={(status) => onAddIdea(idea, status, posterUrl)}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'because':
        if (!becauseMatch) return null;
        const matchPoster = recPosters[becauseMatch.match.id] || '';
        return (
          <section key={id} className="space-y-4">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
              Because you loved…
            </h2>
            <div
              className="vb-card-hover grid grid-cols-1 items-center gap-6 border border-[var(--vb-border)] p-6 md:grid-cols-[1fr_auto_1.2fr]"
              style={{
                borderRadius: 'var(--vb-radius)',
                background: 'linear-gradient(125deg, var(--vb-hero-a), var(--vb-surface) 55%, var(--vb-hero-b))',
              }}
            >
              <div className="flex items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenWorld(becauseMatch.anchor)}
                  className="h-24 w-16 shrink-0 overflow-hidden bg-[var(--vb-surface-2)] shadow-md"
                  style={{ borderRadius: '8px' }}
                >
                  <PosterArt
                    src={becauseMatch.anchor.poster}
                    title={becauseMatch.anchor.title}
                    type={becauseMatch.anchor.type}
                    year={becauseMatch.anchor.year}
                    className="h-full w-full"
                    compact
                  />
                </button>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-medium text-[var(--vb-accent)]">
                    From your favorites · {becauseMatch.anchor.type}
                  </p>
                  <button
                    onClick={() => onOpenWorld(becauseMatch.anchor)}
                    className="block truncate font-display text-2xl font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)] text-left"
                  >
                    {becauseMatch.anchor.title}
                  </button>
                  <p className="truncate text-sm text-[var(--vb-muted)]">
                    {becauseMatch.anchor.genre || becauseMatch.anchor.creator}
                    {becauseMatch.anchor.rating !== null ? ` · Rated ${becauseMatch.anchor.rating.toFixed(1)}/10` : ''}
                  </p>
                </div>
              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--vb-border-strong)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]">
                <ArrowRight className="h-4 w-4" />
              </div>

              <div className="flex items-center gap-4 min-w-0">
                <div
                  className="h-28 w-20 shrink-0 overflow-hidden bg-[var(--vb-surface-2)] shadow-lg"
                  style={{ borderRadius: '8px' }}
                >
                  <PosterArt
                    src={matchPoster}
                    title={becauseMatch.match.title}
                    type={becauseMatch.match.type}
                    year={becauseMatch.match.year}
                    className="h-full w-full"
                    compact
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="text-xs font-medium text-[var(--vb-muted)]">
                    Companion pick · {becauseMatch.match.type} · {becauseMatch.match.year}
                  </p>
                  <h3 className="truncate font-display text-2xl font-semibold text-[var(--vb-text)]">
                    {becauseMatch.match.title}
                  </h3>
                  <p className="text-sm text-[var(--vb-muted)] line-clamp-2">{becauseMatch.reason}</p>
                  <div className="pt-0.5">
                    <AddStatusMenu
                      primary
                      mediaType={becauseMatch.match.type}
                      onSelect={(status) => onAddIdea(becauseMatch.match, status, matchPoster)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'most-time':
        return (
          <section key={id} className="space-y-4">
            <div className="flex items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-2.5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                  Most time spent with
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">
                  Estimated from runtimes and average watch, read, and play times (manual logs override).
                </p>
              </div>
              <button
                onClick={() => onNavigate('insights')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap shrink-0"
              >
                Deep insights <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {mostTimeWorlds.length === 0 ? (
              <p className="text-xs text-[var(--vb-muted)]">
                Mark any title as In progress or Completed to see time estimates automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {mostTimeWorlds.map(({ item, minutes, source, basis }, idx) => {
                  const maxMins = mostTimeWorlds[0].minutes || 1;
                  const widthPct = Math.max(8, Math.round((minutes / maxMins) * 100));
                  return (
                    <button
                      key={item.id}
                      onClick={() => onOpenWorld(item)}
                      className="flex flex-col gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-4 text-left hover:border-[var(--vb-border-strong)] transition-colors"
                      style={{ borderRadius: 'var(--vb-radius)' }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-baseline gap-3 min-w-0">
                          <span className="font-mono-num text-lg font-semibold text-[var(--vb-accent)]">
                            0{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--vb-text)]">{item.title}</p>
                            <p className="text-xs text-[var(--vb-muted)]">
                              {item.type} · {basis || item.status}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-[var(--vb-text)] shrink-0">
                          {source === 'logged' ? '' : '~'}
                          {formatMinutes(minutes)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--vb-surface-2)]">
                        <div className="vb-bar-fill h-full rounded-full bg-[var(--vb-accent)]" style={{ width: `${widthPct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'new-releases':
        if (releaseItems.length === 0) return null;
        return (
          <section key={id} className="space-y-4">
            <div className="border-b border-[var(--vb-border)] pb-2.5">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                Newest by release date
              </h2>
              <p className="text-xs text-[var(--vb-muted)]">Sorted from release dates recorded in your archive.</p>
            </div>
            {layoutMode === 'hub' ? (
              <CarouselShelf>{releaseItems.map((w) => renderTheatricalWorldCard(w, true))}</CarouselShelf>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {releaseItems.map((w) => renderTheatricalWorldCard(w))}
              </div>
            )}
          </section>
        );

      case 'recent':
        if (recentItems.length === 0) return null;
        return (
          <section key={id} className="space-y-4">
            <div className="flex items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-2.5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                  Recently added
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">Latest additions to your library.</p>
              </div>
              <button
                onClick={onOpenAddManual}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" /> Add manually
              </button>
            </div>
            {layoutMode === 'hub' ? (
              <CarouselShelf>{recentItems.map((w) => renderTheatricalWorldCard(w, true))}</CarouselShelf>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {recentItems.map((w) => renderTheatricalWorldCard(w))}
              </div>
            )}
          </section>
        );

      case 'vault-preview':
        if (!modules.vault) return null;
        return (
          <section key={id} className="space-y-4">
            <div className="flex items-end justify-between gap-4 border-b border-[var(--vb-border)] pb-2.5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)]">
                  Collectible seals in motion
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">
                  Click any seal to inspect it in full 3D foil perspective.
                </p>
              </div>
              <button
                onClick={() => onNavigate('vault')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap shrink-0"
              >
                Trophy Vault <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {closestMilestones.map((ach) => (
                <button
                  key={ach.id}
                  onClick={() => onInspectAchievement(ach)}
                  className="group flex flex-col overflow-hidden border border-[var(--vb-border)] bg-[var(--vb-surface)] text-left transition-all hover:-translate-y-0.5 hover:border-[var(--vb-border-strong)]"
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <div className="relative h-36 w-full overflow-hidden">
                    <TrophyCardArt
                      emblemKey={ach.emblemKey}
                      tier={ach.tier}
                      unlocked={ach.unlocked}
                      customMediaUrl={settings.trophyMedia?.[ach.id]}
                    />
                  </div>
                  <div className="p-3.5 space-y-0.5">
                    <p className="font-mono-num text-[10px] tracking-[0.14em] text-[var(--vb-accent)] uppercase">
                      {ach.tier} · {ach.unlocked ? 'Earned' : `${ach.progress}/${ach.goal}`}
                    </p>
                    <p className="truncate font-display text-sm font-semibold text-[var(--vb-text)]">{ach.name}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
    }
  };

  return (
    <div className="space-y-8">
      {/* Explicit Sample / Demo Data Notice (so users never mistake saved starter data for a mock backend) */}
      {settings.demo && state.items.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] px-4 py-2.5 text-xs"
          style={{ borderRadius: '10px' }}
        >
          <span className="text-[var(--vb-text)]">
            Showing the <strong>{state.items.length}-item sample library</strong> saved in your local vault.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onStartCleanLibrary && !confirmClearDemo && (
              <button
                type="button"
                onClick={() => setConfirmClearDemo(true)}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                Clear & start empty
              </button>
            )}
            {onStartCleanLibrary && confirmClearDemo && (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onStartCleanLibrary();
                    setConfirmClearDemo(false);
                  }}
                  className="bg-red-600 px-2.5 py-1 font-semibold text-white whitespace-nowrap"
                  style={{ borderRadius: '6px' }}
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDemo(false)}
                  className="px-1.5 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  Cancel
                </button>
              </span>
            )}
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="px-2 py-1 font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                Import library
              </button>
            )}
            <button
              type="button"
              onClick={() => onUpdateSettings({ demo: false })}
              className="px-2 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)] whitespace-nowrap"
            >
              Keep as mine
            </button>
          </div>
        </div>
      )}

      {/* Gentle Dismissible Adaptive Setup Banner */}
      {!settings.setupDismissed && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-3 text-xs"
          style={{ borderRadius: '10px' }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-semibold text-[var(--vb-text)]">Tailor Vastbound to you:</span>
            <span className="text-[var(--vb-muted)]">Keep everything quiet or unlock every collector tool.</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_META.filter((p) => p.id !== 'selfhost').map((preset) => {
              const active = settings.profilePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      profilePreset: preset.id,
                      enabledModules: { ...PRESET_MODULES[preset.id] },
                      setupDismissed: true,
                    })
                  }
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-text)] hover:border-[var(--vb-accent)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                  title={preset.description}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="px-2 py-1 text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
            >
              Customize…
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ setupDismissed: true })}
              aria-label="Dismiss setup banner"
              className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Quiet Overview Actions Row (Layout Architecture lives strictly in Settings → Appearance & ⌘K) */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {modules.tonightsPick && (
          <button
            onClick={() => setDealerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              dealerOpen
                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <Dices className="h-3.5 w-3.5" />
            Tonight’s pick
          </button>
        )}

        <button
          onClick={() => setEditingLayout((v) => !v)}
          className="inline-flex items-center gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] transition-colors whitespace-nowrap"
          style={{ borderRadius: '8px' }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {editingLayout ? 'Done arranging' : 'Arrange sections'}
        </button>
      </div>

      {/* Tonight's Pick Backlog Dealer */}
      {modules.tonightsPick && dealerOpen && (
        <TonightPickPanel
          items={state.items}
          onOpenWorld={onOpenWorld}
          onStartTimer={(w) => {
            onStartTimer(w);
            setDealerOpen(false);
          }}
          onClose={() => setDealerOpen(false)}
        />
      )}

      {/* HERO STAGE — Adapts authentically to Cinematic Stage, Editorial Journal, or Media Hub */}
      {layoutMode === 'cinematic' ? (
        <section
          className="relative overflow-hidden border border-[var(--vb-border)]"
          style={{ borderRadius: 'calc(var(--vb-radius) + 4px)' }}
        >
          {/* Ambient Spotlight Backdrop from custom wallpaper or active world */}
          {(settings.customHeroImage || spotlightWorld?.poster) ? (
            <img
              src={settings.customHeroImage || spotlightWorld?.poster}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center ${
                settings.customHeroImage ? 'blur-[2px] scale-102' : 'blur-xl scale-110'
              }`}
              style={{ opacity: 'var(--vb-backdrop-opacity, 0.28)' }}
            />
          ) : null}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: chameleonEnabled
                ? `radial-gradient(ellipse at 82% 24%, ${heroChameleon.glow} 0%, transparent 56%), linear-gradient(105deg, var(--vb-hero-b) 18%, color-mix(in srgb, var(--vb-bg) 78%, transparent) 55%, var(--vb-hero-a) 100%)`
                : 'linear-gradient(105deg, var(--vb-hero-b) 18%, color-mix(in srgb, var(--vb-bg) 78%, transparent) 55%, var(--vb-hero-a) 100%)',
            }}
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-6 py-8 md:grid-cols-[1fr_200px] md:px-10 md:py-10">
            <div className="space-y-4">
              {(settings.curatorName || narrative.kicker) && (
                <p className="font-mono-num text-[11px] tracking-[0.18em] text-[var(--vb-accent)] uppercase">
                  {settings.curatorName ? `${settings.curatorName}’s Archive` : narrative.kicker}
                </p>
              )}
              <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)] text-balance md:text-5xl">
                {narrative.headline}
              </h1>
              {settings.curatorMotto ? (
                <p className="max-w-xl font-display text-base italic text-[var(--vb-text)]/85">
                  “{settings.curatorMotto}”
                </p>
              ) : narrative.body ? (
                <p className="max-w-xl text-sm leading-relaxed text-[var(--vb-muted)] md:text-base">
                  {narrative.body}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {spotlightWorld ? (
                  <>
                    <button
                      onClick={() => onOpenWorld(spotlightWorld)}
                      className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 whitespace-nowrap"
                      style={{ borderRadius: '8px' }}
                    >
                      Resume “{spotlightWorld.title}”
                    </button>
                    <button
                      onClick={() => onLogSession(spotlightWorld)}
                      title="Optional: manually override time spent"
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-4 py-2.5 text-xs font-medium text-[var(--vb-muted)] backdrop-blur-sm hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap"
                      style={{ borderRadius: '8px' }}
                    >
                      <Clock className="h-3.5 w-3.5" /> Time (opt.)
                    </button>
                    {modules.timer && (
                      <button
                        onClick={() => onStartTimer(spotlightWorld)}
                        className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-3.5 py-2.5 text-xs font-medium text-[var(--vb-text)] backdrop-blur-sm hover:border-[var(--vb-accent)] whitespace-nowrap"
                        style={{ borderRadius: '8px' }}
                      >
                        <Timer className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Live timer
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    onClick={() => onNavigate('explore')}
                    className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Discover media
                  </button>
                )}
              </div>
            </div>

            {spotlightWorld && (
              <button
                onClick={() => onOpenWorld(spotlightWorld)}
                className="group hidden md:block text-left transition-transform hover:scale-[1.02] focus-visible:outline-none"
              >
                {modules.physicalShelf ? (
                  <PhysicalMediaObject
                    title={spotlightWorld.title}
                    type={spotlightWorld.type}
                    poster={spotlightWorld.poster}
                    year={spotlightWorld.year}
                    status={spotlightWorld.status}
                    progress={spotlightWorld.progress}
                    size="lg"
                  />
                ) : (
                  <div className="aspect-[2/3] w-full overflow-hidden shadow-2xl" style={{ borderRadius: 'var(--vb-radius)' }}>
                    <PosterArt
                      title={spotlightWorld.title}
                      type={spotlightWorld.type}
                      src={spotlightWorld.poster}
                      year={spotlightWorld.year}
                    />
                  </div>
                )}
              </button>
            )}
          </div>
        </section>
      ) : layoutMode === 'editorial' ? (
        <section className="space-y-6 border-b border-[var(--vb-border-strong)] pb-8 pt-2">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.4fr_1fr] md:items-end">
            <div className="space-y-3">
              {narrative.kicker && (
                <p className="font-mono-num text-[11px] tracking-[0.18em] text-[var(--vb-accent)] uppercase">
                  {narrative.kicker}
                </p>
              )}
              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[var(--vb-text)] text-balance md:text-5xl">
                {narrative.headline}
              </h1>
            </div>
            <div className="space-y-4">
              {narrative.body && (
                <p className="text-sm leading-relaxed text-[var(--vb-muted)]">{narrative.body}</p>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => onNavigate('catalog')}
                  className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                  style={{ borderRadius: '6px' }}
                >
                  Discover media
                </button>
                <button
                  onClick={() => onNavigate('insights')}
                  className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '6px' }}
                >
                  Open Personal Atlas
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : layoutMode === 'topnav' ? (
        /* WIDESCREEN TOP-NAV THEATER STRIP */
        <section
          className="relative overflow-hidden border border-[var(--vb-border)]"
          style={{ borderRadius: 'calc(var(--vb-radius) + 4px)' }}
        >
          {(settings.customHeroImage || spotlightWorld?.banner || spotlightWorld?.poster) ? (
            <img
              src={settings.customHeroImage || spotlightWorld?.banner || spotlightWorld?.poster}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
            />
          ) : null}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: 'linear-gradient(to right, var(--vb-bg) 18%, color-mix(in srgb, var(--vb-bg) 72%, transparent) 62%, transparent 100%)',
            }}
          />
          <div className="relative z-10 flex flex-col justify-between gap-6 px-7 py-9 md:flex-row md:items-end md:px-10 md:py-11">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono-num text-[11px] uppercase tracking-[0.18em] text-[var(--vb-accent)]">
                Widescreen Showcase
              </p>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)] md:text-5xl">
                {narrative.headline}
              </h1>
              {narrative.body && <p className="text-sm text-[var(--vb-muted)]">{narrative.body}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {spotlightWorld && (
                <button
                  onClick={() => onOpenWorld(spotlightWorld)}
                  className="bg-[var(--vb-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)] whitespace-nowrap"
                  style={{ borderRadius: '8px' }}
                >
                  Resume “{spotlightWorld.title}”
                </button>
              )}
              <button
                onClick={() => onNavigate('explore')}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-4 py-2.5 text-xs font-medium text-[var(--vb-text)] backdrop-blur-sm hover:border-[var(--vb-accent)] whitespace-nowrap"
                style={{ borderRadius: '8px' }}
              >
                Discover
              </button>
            </div>
          </div>
        </section>
      ) : layoutMode === 'gallery' ? (
        /* MUSEUM GALLERY EXHIBITION HEADER */
        <section className="mx-auto max-w-2xl space-y-4 py-8 text-center">
          <p className="font-mono-num text-[11px] uppercase tracking-[0.28em] text-[var(--vb-accent)]">
            {settings.curatorName ? `${settings.curatorName} Permanent Collection` : 'Permanent Collection'}
          </p>
          <h1 className="font-display text-4xl font-medium tracking-tight text-[var(--vb-text)] md:text-5xl">
            {narrative.headline}
          </h1>
          {(settings.curatorMotto || narrative.body) && (
            <p className="font-display text-base italic text-[var(--vb-muted)]">
              {settings.curatorMotto ? `“${settings.curatorMotto}”` : narrative.body}
            </p>
          )}
          <div className="mx-auto flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => onNavigate('library')}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '4px' }}
            >
              Enter archive
            </button>
            <button
              onClick={() => onNavigate('explore')}
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '4px' }}
            >
              Acquire new work
            </button>
          </div>
        </section>
      ) : layoutMode === 'command' ? (
        /* COMMAND DESK — ZERO GIANT HERO, COMPACT SPLIT QUEUE & ACTIVITY LEDGER */
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--vb-border)] pb-3">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--vb-text)]">
                {settings.curatorName ? `${settings.curatorName}’s Desk` : 'Command Desk'}
              </h1>
              <p className="text-xs text-[var(--vb-muted)]">
                Dense operational view · {metrics.collected} titles · {metrics.completed} completed · {formatMinutes(metrics.totalMinutes)} total
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigate('explore')}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                Discover
              </button>
              <button
                onClick={onOpenAddManual}
                className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                style={{ borderRadius: '6px' }}
              >
                + Log title
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div
              className="border border-[var(--vb-border)] bg-[var(--vb-surface)]"
              style={{ borderRadius: '8px' }}
            >
              <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-4 py-2.5 text-xs">
                <span className="font-mono-num uppercase tracking-[0.12em] text-[var(--vb-muted)]">Active queue</span>
                <span className="font-mono-num text-[var(--vb-accent)]">{continueItems.length}</span>
              </div>
              <div className="divide-y divide-[var(--vb-border)]">
                {continueItems.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[var(--vb-muted)]">No titles currently in progress.</p>
                ) : (
                  continueItems.slice(0, 5).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenWorld(item)}
                        className="truncate text-left font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]"
                      >
                        {item.title}
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[var(--vb-muted)]">{item.progress}%</span>
                        <button
                          type="button"
                          onClick={() => onQuickStepProgress(item)}
                          className="border border-[var(--vb-border-strong)] px-2 py-0.5 font-mono-num text-[11px] hover:border-[var(--vb-accent)]"
                          style={{ borderRadius: '4px' }}
                        >
                          {item.progressTotal ? '+1' : '+10%'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div
              className="border border-[var(--vb-border)] bg-[var(--vb-surface)]"
              style={{ borderRadius: '8px' }}
            >
              <div className="flex items-center justify-between border-b border-[var(--vb-border)] px-4 py-2.5 text-xs">
                <span className="font-mono-num uppercase tracking-[0.12em] text-[var(--vb-muted)]">Recent ledger</span>
                <button
                  type="button"
                  onClick={() => onNavigate('insights')}
                  className="text-[var(--vb-accent)] hover:underline"
                >
                  Full insights
                </button>
              </div>
              <div className="divide-y divide-[var(--vb-border)]">
                {state.events.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[var(--vb-muted)]">No activity events recorded yet.</p>
                ) : (
                  state.events
                    .slice(0, 5)
                    .map((ev) => {
                      const target = state.items.find((i) => i.id === ev.itemId);
                      return (
                        <div key={ev.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                          <span className="truncate text-[var(--vb-text)]">
                            <span className="capitalize text-[var(--vb-muted)]">{ev.action}</span>{' '}
                            <strong>{target?.title || 'Deleted title'}</strong>
                            {ev.minutes ? ` · ${formatMinutes(ev.minutes)}` : ''}
                          </span>
                          <span className="font-mono-num text-[11px] text-[var(--vb-muted)] shrink-0">
                            {ev.at.slice(0, 10)}
                          </span>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* MEDIA HUB HERO */
        <section
          className="flex flex-col justify-between gap-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6 md:flex-row md:items-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div className="space-y-1.5">
            <p className="font-mono-num text-[11px] tracking-[0.16em] text-[var(--vb-accent)] uppercase">
              Living-Room Media Hub
            </p>
            <h1 className="font-display text-2xl font-semibold text-[var(--vb-text)] md:text-3xl">
              {narrative.headline}
            </h1>
            {narrative.body && <p className="text-xs text-[var(--vb-muted)] max-w-2xl">{narrative.body}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('explore')}
              className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] whitespace-nowrap"
              style={{ borderRadius: '8px' }}
            >
              Discover
            </button>
            <button
              onClick={onOpenAddManual}
              className="border border-[var(--vb-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--vb-text)] whitespace-nowrap"
              style={{ borderRadius: '8px' }}
            >
              Add world
            </button>
          </div>
        </section>
      )}

      {/* Inline Homepage Section Arranger */}
      {editingLayout && (
        <section
          className="space-y-4 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-5"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--vb-text)]">Homepage section order & focus</h2>
              <p className="text-xs text-[var(--vb-muted)]">
                Reorder or hide rows below. Detailed charts stay cleanly inside Insights.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--vb-muted)]">
              <label className="flex items-center gap-2">
                <span>Focus medium</span>
                <select
                  value={settings.homeFocus}
                  onChange={(e) => onUpdateSettings({ homeFocus: e.target.value as MediaType | 'All' })}
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                >
                  <option value="All">All media</option>
                  {MEDIA_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                <span>Cards per row</span>
                <select
                  value={settings.homeCards}
                  onChange={(e) => onUpdateSettings({ homeCards: Number(e.target.value) })}
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                >
                  <option value={4}>4 cards</option>
                  <option value={5}>5 cards</option>
                  <option value={8}>8 cards</option>
                </select>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {settings.homeOrder.map((widgetId, idx) => {
              const meta = HOME_WIDGET_META[widgetId];
              const isHidden = settings.homeHidden.includes(widgetId);
              return (
                <div
                  key={widgetId}
                  className={`flex items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3.5 py-2.5 ${
                    isHidden ? 'opacity-50' : ''
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--vb-text)]">
                      <span className="mr-2 font-mono-num text-[var(--vb-accent)]">0{idx + 1}</span>
                      {meta.label}
                    </p>
                    <p className="truncate text-[11px] text-[var(--vb-muted)]">{meta.description}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => moveWidget(widgetId, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${meta.label} up`}
                      className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => moveWidget(widgetId, 1)}
                      disabled={idx === settings.homeOrder.length - 1}
                      aria-label={`Move ${meta.label} down`}
                      className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => toggleWidgetVisibility(widgetId)}
                      aria-label={isHidden ? `Show ${meta.label}` : `Hide ${meta.label}`}
                      className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                    >
                      {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* EXACTLY FOUR HEADLINE METRICS (Quiet architectural strip — zero bloat) */}
      <section
        aria-label="Headline universe metrics"
        className={
          layoutMode === 'editorial'
            ? 'grid grid-cols-2 divide-y divide-[var(--vb-border)] md:grid-cols-4 md:divide-x md:divide-y-0 border-b border-[var(--vb-border)] pb-6'
            : 'grid grid-cols-2 gap-4 lg:grid-cols-4'
        }
      >
        {[
          {
            label: 'Titles tracked',
            value: String(metrics.collected),
            sub: `Across ${metrics.mediaTypeCount} ${metrics.mediaTypeCount === 1 ? 'format' : 'formats'}`,
          },
          {
            label: 'Completed',
            value: String(metrics.completed),
            sub:
              metrics.collected > 0
                ? `${Math.round((metrics.completed / metrics.collected) * 100)}% of library`
                : 'Ready when you are',
          },
          {
            label: 'Time spent',
            value: formatMinutes(metrics.totalMinutes),
            sub:
              metrics.loggedMinutes > 0
                ? `${formatMinutes(metrics.loggedMinutes)} manual · ${formatMinutes(metrics.estimatedMinutes)} est.`
                : 'Runtimes & avg durations',
          },
          {
            label: 'Average rating',
            value:
              metrics.averageRating !== null
                ? formatRatingCompact(metrics.averageRating, ratingScale)
                : '—',
            sub: metrics.ratedCount > 0 ? `From ${metrics.ratedCount} rated worlds` : 'No ratings yet',
          },
        ].map((m) => (
          <div
            key={m.label}
            className={
              layoutMode === 'editorial'
                ? 'px-4 py-2 first:pl-0'
                : 'border border-[var(--vb-border)] bg-[var(--vb-surface)]/80 px-5 py-4'
            }
            style={layoutMode === 'editorial' ? undefined : { borderRadius: 'var(--vb-radius)' }}
          >
            <p className="text-xs text-[var(--vb-muted)]">{m.label}</p>
            <p
              className={`mt-1.5 font-semibold text-[var(--vb-text)] ${
                layoutMode === 'editorial'
                  ? 'font-display text-4xl tabular-nums'
                  : 'font-mono-num text-2xl md:text-3xl'
              }`}
            >
              {m.value}
            </p>
            <p className="mt-1 text-xs text-[var(--vb-muted)]">{m.sub}</p>
          </div>
        ))}
      </section>

      {/* Archive Memory Echo — Quiet Reflection from Your Own Words */}
      {activeMemory && (
        <section
          className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--vb-border)] py-3.5"
          aria-label="Archive memory echo"
        >
          <button
            type="button"
            onClick={() => onOpenWorld(activeMemory.world)}
            className="flex min-w-0 flex-1 items-baseline gap-3 text-left group"
          >
            <Quote className="h-3.5 w-3.5 shrink-0 text-[var(--vb-accent)] translate-y-0.5" />
            <p className="truncate font-display text-sm italic text-[var(--vb-text)] group-hover:text-[var(--vb-accent)] transition-colors">
              “{activeMemory.text}”
            </p>
            <span className="hidden sm:inline shrink-0 text-xs text-[var(--vb-muted)]">
              — {activeMemory.world.title} · {activeMemory.context}
            </span>
          </button>
          {archiveMemories.length > 1 && (
            <button
              type="button"
              onClick={() => setMemoryIndex((i) => i + 1)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-accent)] whitespace-nowrap shrink-0"
            >
              <Shuffle className="h-3 w-3" /> Echo another
            </button>
          )}
        </section>
      )}

      {/* Personal Hall of Fame — Four Defining Worlds */}
      {hallOfFameWorlds.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display flex items-center gap-2 text-2xl font-semibold text-[var(--vb-text)]">
                <Crown className="h-5 w-5 text-[var(--vb-accent)]" />
                {settings.curatorName ? `${settings.curatorName}’s Hall of Fame` : 'Personal Hall of Fame'}
              </h2>
              <p className="text-xs text-[var(--vb-muted)]">
                Your four defining worlds across every medium—pin or swap any title anytime.
              </p>
            </div>
            {onQuickUpdateWorld && (
              <button
                type="button"
                onClick={() => setEditingHall((v) => !v)}
                className="text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                {editingHall ? 'Done curating' : 'Curate 4 favorites'}
              </button>
            )}
          </div>

          {editingHall && onQuickUpdateWorld && (
            <div
              className="max-h-48 overflow-y-auto grid grid-cols-1 gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-4 sm:grid-cols-2 md:grid-cols-3"
              style={{ borderRadius: 'var(--vb-radius)' }}
            >
              {state.items.map((item) => {
                const pinned = Boolean(item.hallOfFame);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onQuickUpdateWorld(item, { hallOfFame: !pinned })}
                    className={`flex items-center justify-between gap-2 border px-3 py-2 text-left text-xs transition-colors ${
                      pinned
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)] font-semibold'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    <span className="truncate">{item.title}</span>
                    <span className="shrink-0 font-mono-num text-[10px] text-[var(--vb-accent)]">
                      {pinned ? 'Pinned' : item.type}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 items-end gap-x-6 gap-y-8 pt-1 md:grid-cols-4">
            {hallOfFameWorlds.map((world, idx) => (
              <button
                key={world.id}
                type="button"
                onClick={() => onOpenWorld(world)}
                className="group flex flex-col text-left"
              >
                <div className="relative flex flex-col justify-end pb-4">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[-6px] bottom-0 h-[10px] border-t border-[var(--vb-border-strong)] bg-gradient-to-b from-[var(--vb-surface-2)] to-transparent opacity-90"
                  />
                  <div className="relative z-10">
                    {modules.physicalShelf ? (
                      <PhysicalMediaObject
                        title={world.title}
                        type={world.type}
                        poster={world.poster}
                        year={world.year}
                        status={world.status}
                        progress={world.progress}
                        indexLabel={`0${idx + 1}`}
                      />
                    ) : (
                      <div className="aspect-[2/3] w-full overflow-hidden shadow-lg" style={{ borderRadius: 'var(--vb-radius)' }}>
                        <PosterArt title={world.title} type={world.type} src={world.poster} year={world.year} />
                      </div>
                    )}
                  </div>
                </div>
                <p className="mt-2.5 truncate text-sm font-semibold text-[var(--vb-text)] group-hover:text-[var(--vb-accent)] transition-colors">
                  {world.title}
                </p>
                <p className="truncate text-xs text-[var(--vb-muted)] font-mono-num">
                  {modules.physicalShelf ? getPhysicalEditionLabel(world.type) : world.type}
                  {world.rating !== null ? ` · ${formatRatingCompact(world.rating, ratingScale)}` : ''}
                  {world.withWho ? ` · ${world.withWho}` : ''}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Customizable Discovery Widgets */}
      <div className="space-y-10">{settings.homeOrder.map((id) => renderWidget(id))}</div>
    </div>
  );
};
