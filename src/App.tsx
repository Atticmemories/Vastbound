import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookMarked,
  Calendar,
  ChevronsUpDown,
  Command,
  Compass,
  Gamepad2,
  Home,
  Layers,
  Library,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sliders,
  Timer,
  X,
} from 'lucide-react';
import {
  createDemoState,
  createEmptyState,
  deleteSessionEvent,
  deleteWorlds,
  evaluateAchievements,
  getRubricForType,
  linkWorlds,
  logSession,
  normalizeImportedState,
  splitList,
  unlinkWorlds,
  upsertWorld,
  type IdeaSuggestion,
} from './lib/core';
import {
  createVaultProfile,
  deleteVaultProfile,
  getActiveVaultId,
  listVaultProfiles,
  loadInitialState,
  persistState,
  setActiveVaultId,
  updateVaultProfile,
} from './lib/storage';
import { applyAppearanceToDocument } from './lib/themes';
import { useCouchNavigation } from './lib/useCouchNavigation';
import type {
  AchievementResult,
  AnnualGoal,
  AppearanceSettings,
  CatalogResult,
  ConnectionKind,
  CustomAchievementRule,
  LibraryViewMode,
  LifeEra,
  MediaType,
  PageId,
  VastboundState,
  VaultProfile,
  WorldItem,
} from './types/vastbound';
import { OverviewPage } from './components/OverviewPage';
import { LibraryPage } from './components/LibraryPage';
import { LifeErasPage } from './components/LifeErasPage';
import { ShelvesPage } from './components/ShelvesPage';
import { ExploreCatalogPage } from './components/ExploreCatalogPage';
import { InsightsPage } from './components/InsightsPage';
import { VaultPage } from './components/VaultPage';
import { StudioPage } from './components/StudioPage';
import { ConstellationPage } from './components/ConstellationPage';
import { ReleaseRadarPage } from './components/ReleaseRadarPage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LivingDossierModal } from './components/LivingDossierModal';
import { DiscoveryDossierModal } from './components/DiscoveryDossierModal';
import { AddWorldModal } from './components/AddWorldModal';
import { SessionModal } from './components/SessionModal';
import { UnlockCeremonyModal } from './components/UnlockCeremonyModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { SessionTimerDock } from './components/SessionTimerDock';
import { CompletionStampModal } from './components/CompletionStampModal';
import { VaultSwitcherModal } from './components/VaultSwitcherModal';

interface PrimaryZone {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  pages: PageId[];
  subTabs?: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const PRIMARY_ZONES: PrimaryZone[] = [
  { id: 'home', label: 'Overview', icon: Home, pages: ['home'] },
  {
    id: 'library',
    label: 'Library',
    icon: Library,
    pages: ['library', 'shelves', 'explore', 'catalog'],
    subTabs: [
      { id: 'library', label: 'All Worlds', icon: Library },
      { id: 'shelves', label: 'My Shelves', icon: Layers },
      { id: 'explore', label: 'Explore Atlas', icon: Compass },
      { id: 'catalog', label: 'Find Media', icon: Search },
    ],
  },
  {
    id: 'eras',
    label: 'Chronicle',
    icon: BookMarked,
    pages: ['eras', 'constellation', 'radar'],
    subTabs: [
      { id: 'eras', label: 'Life Eras', icon: BookMarked },
      { id: 'constellation', label: 'Constellation', icon: Network },
      { id: 'radar', label: 'Release Radar', icon: Calendar },
    ],
  },
  { id: 'insights', label: 'Insights', icon: BarChart3, pages: ['insights'] },
  { id: 'vault', label: 'Trophy Vault', icon: Award, pages: ['vault'] },
];

export default function App() {
  const [state, setState] = useState<VastboundState | null>(null);
  const [activeVaultId, setActiveVaultIdState] = useState<string>(() => getActiveVaultId());
  const [vaults, setVaults] = useState<VaultProfile[]>([]);
  const [vaultSwitcherOpen, setVaultSwitcherOpen] = useState(false);
  const [page, setPage] = useState<PageId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [serverVaultSynced, setServerVaultSynced] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Active modals
  const [activeWorldId, setActiveWorldId] = useState<string | null>(null);
  const [inspectResult, setInspectResult] = useState<CatalogResult | null>(null);
  const [sessionWorld, setSessionWorld] = useState<WorldItem | null>(null);
  const [addManualSeed, setAddManualSeed] = useState<{ open: boolean; type?: MediaType; title?: string }>({
    open: false,
  });
  const [ceremonyAch, setCeremonyAch] = useState<AchievementResult | null>(null);
  const [timerWorldId, setTimerWorldId] = useState<string | null>(null);
  const [stampWorld, setStampWorld] = useState<WorldItem | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const unlockedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadInitialState(activeVaultId), listVaultProfiles()]).then(([{ state: loaded, source }, profiles]) => {
      if (!active) return;
      unlockedIdsRef.current = new Set(
        evaluateAchievements(loaded)
          .filter((a) => a.unlocked)
          .map((a) => a.id)
      );
      setState(loaded);
      setVaults(profiles);
      setServerVaultSynced(source === 'server');
      applyAppearanceToDocument(loaded.settings);
    });
    return () => {
      active = false;
    };
  }, [activeVaultId]);

  useEffect(() => {
    if (state) applyAppearanceToDocument(state.settings);
  }, [state?.settings]);

  // Global shortcuts: Cmd/Ctrl+K opens Command Palette, `/` focuses search, Esc closes drawers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setPaletteOpen(false);
        setVaultSwitcherOpen(false);
        setActiveWorldId(null);
        setInspectResult(null);
        setSessionWorld(null);
        setAddManualSeed({ open: false });
        setCeremonyAch(null);
        setStampWorld(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commitState = useCallback(
    async (
      nextState: VastboundState,
      {
        toastMessage,
        snapshot = false,
        checkUnlocks = true,
      }: { toastMessage?: string; snapshot?: boolean; checkUnlocks?: boolean } = {}
    ) => {
      setState(nextState);
      const res = await persistState(nextState, snapshot, activeVaultId);
      setServerVaultSynced(res.serverSynced);
      setVaults((prev) =>
        prev.map((v) =>
          v.id === activeVaultId ? { ...v, itemCount: nextState.items.length, updatedAt: nextState.updatedAt } : v
        )
      );
      if (!res.ok) {
        showToast(res.error || 'Storage write failed.', true);
        return;
      }

      if (checkUnlocks) {
        const evaluated = evaluateAchievements(nextState);
        const newlyUnlocked = evaluated.find((a) => a.unlocked && !unlockedIdsRef.current.has(a.id));
        unlockedIdsRef.current = new Set(evaluated.filter((a) => a.unlocked).map((a) => a.id));
        if (newlyUnlocked) {
          setCeremonyAch(newlyUnlocked);
        }
      } else {
        unlockedIdsRef.current = new Set(
          evaluateAchievements(nextState)
            .filter((a) => a.unlocked)
            .map((a) => a.id)
        );
      }

      if (toastMessage) showToast(toastMessage);
    },
    [showToast, activeVaultId]
  );

  const activeWorld = useMemo(
    () => (state && activeWorldId ? state.items.find((i) => i.id === activeWorldId) || null : null),
    [state, activeWorldId]
  );

  const timerWorld = useMemo(
    () => (state && timerWorldId ? state.items.find((i) => i.id === timerWorldId) || null : null),
    [state, timerWorldId]
  );

  useCouchNavigation(Boolean(state?.settings.couchMode));

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--vb-bg)] text-sm text-[var(--vb-muted)]">
        Opening your universe…
      </div>
    );
  }

  const collapsed = Boolean(state.settings.sidebarCollapsed);

  const handleUpdateSettings = (patch: Partial<AppearanceSettings>) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      settings: { ...state.settings, ...patch },
    };
    commitState(next, { checkUnlocks: false });
  };

  const handleSaveWorld = (draft: Partial<WorldItem> & { title: string; type: MediaType }) => {
    const prev = draft.id ? state.items.find((i) => i.id === draft.id) : undefined;
    const { state: next, item, isNew } = upsertWorld(state, draft);
    commitState(next, {
      toastMessage: isNew ? `Added “${item.title}” to your archive.` : `Saved changes to “${item.title}”.`,
      snapshot: isNew,
    });
    if (item.status === 'Completed' && prev && prev.status !== 'Completed') {
      setStampWorld(item);
    }
  };

  const handleQuickUpdateWorld = (world: WorldItem, patch: Partial<WorldItem>) => {
    const { state: next, item } = upsertWorld(state, { ...world, ...patch });
    commitState(next, { toastMessage: `Updated “${world.title}”.` });
    if (item.status === 'Completed' && world.status !== 'Completed') {
      setStampWorld(item);
    }
  };

  const handleQuickStepProgress = (world: WorldItem) => {
    if (world.progressTotal && world.progressTotal > 0) {
      const nextCur = Math.min(world.progressTotal, (world.progressCurrent || 0) + 1);
      const nextPct = Math.round((nextCur / world.progressTotal) * 100);
      handleQuickUpdateWorld(world, {
        progressCurrent: nextCur,
        progress: nextPct,
        status: nextPct >= 100 ? 'Completed' : 'In progress',
      });
    } else {
      const nextPct = Math.min(100, world.progress + 10);
      handleQuickUpdateWorld(world, {
        progress: nextPct,
        status: nextPct >= 100 ? 'Completed' : 'In progress',
      });
    }
  };

  const handleStartTimer = (world: WorldItem) => {
    setTimerWorldId(world.id);
    showToast(`Live session timer started for “${world.title}”.`);
  };

  const handleCompleteTimedSession = (worldId: string, minutes: number, note: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const next = logSession(state, worldId, minutes, today, note);
    const title = state.items.find((i) => i.id === worldId)?.title || 'world';
    setTimerWorldId(null);
    commitState(next, { toastMessage: `Stamped ${minutes}m live session for “${title}”.` });
  };

  const handleAttachTrophyMedia = (achievementId: string, mediaUrl: string) => {
    const nextMap = { ...(state.settings.trophyMedia || {}) };
    if (mediaUrl) nextMap[achievementId] = mediaUrl;
    else delete nextMap[achievementId];
    handleUpdateSettings({ trophyMedia: nextMap });
    showToast(mediaUrl ? 'Attached custom media loop to trophy card.' : 'Restored handcrafted vector seal art.');
  };

  const handleToggleSound = () => {
    const nextVal = state.settings.soundEffects === false;
    handleUpdateSettings({ soundEffects: nextVal });
    showToast(nextVal ? 'Trophy & stamp chimes enabled.' : 'Sound chimes muted.');
  };

  const handleBulkUpdate = (ids: string[], patch: Partial<WorldItem>) => {
    let next = state;
    for (const id of ids) {
      const target = next.items.find((i) => i.id === id);
      if (target) next = upsertWorld(next, { ...target, ...patch }).state;
    }
    commitState(next, { toastMessage: `Updated ${ids.length} worlds.`, snapshot: true });
  };

  const handleDeleteWorlds = (ids: string[]) => {
    const next = deleteWorlds(state, ids);
    if (activeWorldId && ids.includes(activeWorldId)) setActiveWorldId(null);
    commitState(next, {
      toastMessage: ids.length === 1 ? 'Removed world from archive.' : `Removed ${ids.length} worlds.`,
      snapshot: true,
      checkUnlocks: false,
    });
  };

  const handleLogSession = (itemId: string, minutes: number, dateStr: string, note: string) => {
    const next = logSession(state, itemId, minutes, dateStr, note);
    const title = state.items.find((i) => i.id === itemId)?.title || 'world';
    commitState(next, { toastMessage: `Logged ${minutes}m for “${title}”.` });
  };

  const handleDeleteSession = (eventId: string) => {
    const next = deleteSessionEvent(state, eventId);
    commitState(next, { toastMessage: 'Removed session from Chronicle.', checkUnlocks: false });
  };

  const handleLinkWorlds = (fromId: string, toId: string, kind: ConnectionKind) => {
    const next = linkWorlds(state, fromId, toId, kind);
    commitState(next, { toastMessage: 'Connected worlds linked.' });
  };

  const handleUnlinkWorlds = (aId: string, bId: string) => {
    const next = unlinkWorlds(state, aId, bId);
    commitState(next, { toastMessage: 'Removed world connection.', checkUnlocks: false });
  };

  const handleAddIdea = (idea: IdeaSuggestion) => {
    const { state: next } = upsertWorld(state, {
      title: idea.title,
      type: idea.type,
      status: 'Planning',
      genre: idea.genre,
      year: idea.year,
      creator: idea.creator,
      description: idea.description,
      provider: 'curated',
      providerId: idea.id,
    });
    commitState(next, { toastMessage: `Added “${idea.title}” to Planning.`, snapshot: true });
  };

  const handleQuickSaveCatalog = (result: CatalogResult) => {
    const { state: next } = upsertWorld(state, {
      title: result.title,
      type: result.type,
      status: 'Planning',
      genre: result.genre,
      creator: result.creator,
      year: result.year,
      progressTotal: result.totalUnits,
      progressUnit: result.progressUnit,
      releaseDate: result.releaseDate,
      description: result.description,
      poster: result.poster,
      banner: result.banner,
      provider: result.provider,
      providerId: result.id,
      externalUrl: result.externalUrl,
    });
    commitState(next, { toastMessage: `Collected “${result.title}”.`, snapshot: true });
  };

  const handleAssignShelf = (worldId: string, shelfName: string) => {
    const world = state.items.find((i) => i.id === worldId);
    if (!world) return;
    const existing = splitList(world.shelves);
    if (!existing.some((s) => s.toLowerCase() === shelfName.toLowerCase())) {
      existing.push(shelfName);
    }
    const { state: next } = upsertWorld(state, { ...world, shelves: existing.join(', ') });
    commitState(next, { toastMessage: `Placed “${world.title}” on “${shelfName}”.` });
  };

  const handleAddCustomRule = (rule: CustomAchievementRule) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      customRules: [...(state.customRules || []), rule],
    };
    commitState(next, { toastMessage: `Forged personal seal “${rule.name}”.` });
  };

  const handleDeleteCustomRule = (id: string) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      customRules: (state.customRules || []).filter((r) => r.id !== id),
    };
    commitState(next, { toastMessage: 'Deleted custom seal.', checkUnlocks: false });
  };

  const handleAddGoal = (goal: AnnualGoal) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      goals: [...(state.goals || []), goal],
    };
    commitState(next, { toastMessage: `Added annual goal “${goal.title}”.`, checkUnlocks: false });
  };

  const handleDeleteGoal = (id: string) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      goals: (state.goals || []).filter((g) => g.id !== id),
    };
    commitState(next, { toastMessage: 'Removed annual goal.', checkUnlocks: false });
  };

  const handleSaveEra = (era: LifeEra) => {
    const existing = state.lifeEras || [];
    const exists = existing.some((e) => e.id === era.id);
    const nextEras = exists ? existing.map((e) => (e.id === era.id ? era : e)) : [era, ...existing];
    commitState(
      {
        ...state,
        updatedAt: new Date().toISOString(),
        lifeEras: nextEras,
      },
      { toastMessage: exists ? `Updated chapter “${era.title}”.` : `Created Life Era “${era.title}”.`, checkUnlocks: false }
    );
  };

  const handleDeleteEra = (eraId: string) => {
    const next: VastboundState = {
      ...state,
      updatedAt: new Date().toISOString(),
      lifeEras: (state.lifeEras || []).filter((e) => e.id !== eraId),
      items: state.items.map((w) => (w.eraId === eraId ? { ...w, eraId: '' } : w)),
    };
    commitState(next, { toastMessage: 'Removed Life Era chapter.', checkUnlocks: false });
  };

  const handleSwitchVault = (vaultId: string) => {
    if (vaultId === activeVaultId) return;
    setActiveVaultId(vaultId);
    setActiveWorldId(null);
    setTimerWorldId(null);
    setActiveVaultIdState(vaultId);
    const label = vaults.find((v) => v.id === vaultId)?.name || vaultId;
    showToast(`Switched to vault “${label}”.`);
  };

  const handleCreateVault = async (params: {
    name: string;
    subtitle: string;
    accentColor: string;
    mode: 'blank' | 'demo' | 'duplicate';
  }) => {
    const { profile } = await createVaultProfile({
      name: params.name,
      subtitle: params.subtitle,
      accentColor: params.accentColor,
      seedDemo: params.mode === 'demo',
      initialState: params.mode === 'duplicate' ? state : undefined,
    });
    const refreshed = await listVaultProfiles();
    setVaults(refreshed);
    setActiveVaultId(profile.id);
    setActiveWorldId(null);
    setTimerWorldId(null);
    setActiveVaultIdState(profile.id);
    setVaultSwitcherOpen(false);
    showToast(`Created and opened vault “${profile.name}”.`);
  };

  const handleRenameVault = async (
    vaultId: string,
    patch: { name: string; subtitle: string; accentColor: string }
  ) => {
    const refreshed = await updateVaultProfile(vaultId, patch);
    setVaults(refreshed);
    showToast(`Updated vault “${patch.name}”.`);
  };

  const handleDeleteVault = async (vaultId: string) => {
    const refreshed = await deleteVaultProfile(vaultId);
    setVaults(refreshed);
    if (activeVaultId === vaultId) {
      setActiveVaultId('main');
      setActiveVaultIdState('main');
    }
    showToast('Deleted vault profile.');
  };

  const handleReplaceState = (next: VastboundState, message: string) => {
    commitState(next, { toastMessage: message, snapshot: true, checkUnlocks: false });
  };

  const handleResetToDemo = () => {
    const demo = createDemoState();
    demo.settings = {
      ...demo.settings,
      theme: state.settings.theme,
      layoutMode: state.settings.layoutMode,
      accent: state.settings.accent,
    };
    commitState(demo, { toastMessage: 'Loaded curated demo universe.', snapshot: true, checkUnlocks: false });
  };

  const handleStartClean = () => {
    const clean = createEmptyState();
    clean.settings = {
      ...clean.settings,
      theme: state.settings.theme,
      layoutMode: state.settings.layoutMode,
      accent: state.settings.accent,
    };
    commitState(clean, { toastMessage: 'Started clean empty archive.', snapshot: true, checkUnlocks: false });
  };

  const handleRefreshFromServerVault = async () => {
    const query = activeVaultId === 'main' ? '' : `?vaultId=${encodeURIComponent(activeVaultId)}`;
    const res = await fetch(`/api/vault${query}`);
    if (!res.ok) return;
    const json = await res.json();
    if (json?.exists && json?.state) {
      const normalized = normalizeImportedState(json.state);
      commitState(normalized, { toastMessage: 'Synced latest server vault state.', checkUnlocks: true });
    }
  };

  const activeVaultProfile = vaults.find((v) => v.id === activeVaultId) || {
    id: activeVaultId,
    name: activeVaultId === 'main' ? 'Main Archive' : activeVaultId,
    accentColor: '#e2a355',
    createdAt: '',
    updatedAt: '',
  };

  const densityPad =
    state.settings.density === 'compact'
      ? 'px-4 py-5 md:px-7 md:py-6'
      : state.settings.density === 'spacious'
        ? 'px-6 py-8 md:px-12 md:py-10'
        : 'px-5 py-6 md:px-9 md:py-8';

  const isInspectSaved = inspectResult
    ? state.items.some(
        (i) =>
          (i.provider === inspectResult.provider && i.providerId === inspectResult.id) ||
          (i.type === inspectResult.type && i.title.toLowerCase() === inspectResult.title.toLowerCase())
      )
    : false;

  const navigate = (nextPage: PageId) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: state.settings.reducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="flex min-h-screen bg-[var(--vb-bg)] text-[var(--vb-text)]">
      {/* Desktop Collapsible Sidebar (supports both full rail and sleek icon-rail for Media Hub) */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--vb-border)] bg-[var(--vb-surface)] transition-[width] duration-200 ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-[var(--vb-border)] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          {!collapsed && (
            <button
              onClick={() => navigate('home')}
              className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)] whitespace-nowrap"
            >
              Vast<span className="text-[var(--vb-accent)]">bound</span>
            </button>
          )}
          <button
            onClick={() => handleUpdateSettings({ sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
          {PRIMARY_ZONES.map(({ id, label, icon: Icon, pages }) => {
            const active = pages.includes(page);
            return (
              <button
                key={id}
                onClick={() => navigate(id)}
                title={collapsed ? label : undefined}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center transition-colors ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-3 px-3.5 py-2.5'
                } text-sm font-medium ${
                  active
                    ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                    : 'text-[var(--vb-muted)] hover:bg-[var(--vb-surface-2)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '8px' }}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && label}
                </span>
                {!collapsed && id === 'library' && (
                  <span className="font-mono-num text-xs opacity-75">{state.items.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        {!collapsed ? (
          <div className="border-t border-[var(--vb-border)] p-3.5 text-xs text-[var(--vb-muted)] space-y-2">
            <button
              type="button"
              onClick={() => navigate('studio')}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium transition-colors ${
                page === 'studio'
                  ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'text-[var(--vb-muted)] hover:bg-[var(--vb-surface-2)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0" />
              <span>Appearance Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setVaultSwitcherOpen(true)}
              className="flex w-full items-center justify-between gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-left transition-colors hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
              title="Switch or create local vault profile"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: activeVaultProfile.accentColor || '#e2a355', borderRadius: '3px' }}
                />
                <span className="truncate font-semibold text-[var(--vb-text)]">
                  {state.settings.curatorName ? `${state.settings.curatorName} · ${activeVaultProfile.name}` : activeVaultProfile.name}
                </span>
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--vb-muted)]" />
            </button>
            <PWAInstallButton compact />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 border-t border-[var(--vb-border)] p-3">
            <button
              type="button"
              onClick={() => navigate('studio')}
              title="Appearance Studio"
              aria-label="Appearance Studio"
              className={`flex h-9 w-9 items-center justify-center transition-colors ${
                page === 'studio'
                  ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'text-[var(--vb-muted)] hover:bg-[var(--vb-surface-2)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <Sliders className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setVaultSwitcherOpen(true)}
              title={`Switch Vault (${activeVaultProfile.name})`}
              aria-label="Switch vault profile"
              className="flex h-9 w-9 items-center justify-center border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <span
                className="h-3 w-3"
                style={{ backgroundColor: activeVaultProfile.accentColor || '#e2a355', borderRadius: '3px' }}
              />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col border-r border-[var(--vb-border)] bg-[var(--vb-surface)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--vb-border)] px-5">
              <span className="font-display text-xl font-semibold text-[var(--vb-text)]">
                Vast<span className="text-[var(--vb-accent)]">bound</span>
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {PRIMARY_ZONES.map(({ id, label, icon: Icon, pages }) => {
                const active = pages.includes(page);
                return (
                  <button
                    key={id}
                    onClick={() => navigate(id)}
                    className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                        : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '8px' }}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {label}
                    </span>
                    {id === 'library' && <span className="font-mono-num text-xs">{state.items.length}</span>}
                  </button>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-[var(--vb-border)] p-3">
              <button
                type="button"
                onClick={() => navigate('studio')}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-xs font-medium ${
                  page === 'studio'
                    ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                    : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '8px' }}
              >
                <Sliders className="h-3.5 w-3.5" /> Appearance Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setVaultSwitcherOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs"
                style={{ borderRadius: '8px' }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: activeVaultProfile.accentColor || '#e2a355', borderRadius: '3px' }}
                  />
                  <span className="truncate font-semibold text-[var(--vb-text)]">{activeVaultProfile.name}</span>
                </span>
                <ChevronsUpDown className="h-3.5 w-3.5 text-[var(--vb-muted)]" />
              </button>
              <PWAInstallButton compact />
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          collapsed ? 'lg:pl-[74px]' : 'lg:pl-64'
        }`}
      >
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--vb-border)] bg-[var(--vb-bg)]/90 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-lg font-semibold text-[var(--vb-text)] lg:hidden">
              Vast<span className="text-[var(--vb-accent)]">bound</span>
            </span>
          </div>

          <div className="flex flex-1 max-w-lg items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vb-muted)]" />
              <input
                ref={searchInputRef}
                type="search"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (page !== 'library' && e.target.value.trim()) setPage('library');
                }}
                placeholder="Search your library… (press /)"
                aria-label="Search your library"
                className="w-full border border-[var(--vb-border)] bg-[var(--vb-surface)] py-2 pl-9 pr-3 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '8px' }}
              />
            </div>

            <button
              onClick={() => setPaletteOpen(true)}
              title="Open Quick Command Palette (⌘K)"
              className="hidden sm:inline-flex items-center gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] px-2.5 py-2 font-mono-num text-xs text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap shrink-0"
              style={{ borderRadius: '8px' }}
            >
              <Command className="h-3.5 w-3.5" /> K
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                const next = !state.settings.couchMode;
                handleUpdateSettings({ couchMode: next });
                showToast(
                  next
                    ? 'Couch & Gamepad Focus Mode enabled — use Arrow keys or D-pad.'
                    : 'Couch Focus Mode turned off.'
                );
              }}
              title="Toggle Couch & Gamepad spatial navigation"
              aria-pressed={Boolean(state.settings.couchMode)}
              className={`hidden md:inline-flex items-center gap-1.5 border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                state.settings.couchMode
                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Couch</span>
            </button>
            {!timerWorld && state.items.length > 0 && (
              <button
                onClick={() => {
                  const target = state.items.find((i) => i.status === 'In progress') || state.items[0];
                  if (target) handleStartTimer(target);
                }}
                title="Start live session timer for your active world"
                className="hidden sm:inline-flex items-center gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] px-3 py-2 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap"
                style={{ borderRadius: '8px' }}
              >
                <Timer className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Timer
              </button>
            )}
            <button
              onClick={() => setAddManualSeed({ open: true })}
              className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              style={{ borderRadius: '8px' }}
            >
              <Plus className="h-4 w-4" /> Add world
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className={`mx-auto w-full max-w-[1380px] flex-1 ${densityPad}`}>
          {/* Quiet Architectural Zone Sub-Navigation (when inside Library or Chronicle zone) */}
          {(() => {
            const activeZone = PRIMARY_ZONES.find((z) => z.pages.includes(page));
            if (!activeZone?.subTabs) return null;
            return (
              <nav
                aria-label={`${activeZone.label} sections`}
                className="no-scrollbar mb-6 flex items-center gap-6 overflow-x-auto border-b border-[var(--vb-border)]"
              >
                {activeZone.subTabs.map(({ id, label, icon: SubIcon }) => {
                  const subActive = page === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigate(id)}
                      className={`relative inline-flex items-center gap-1.5 pb-3 pt-0.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        subActive
                          ? 'text-[var(--vb-text)]'
                          : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                      }`}
                    >
                      <SubIcon className={`h-3.5 w-3.5 ${subActive ? 'text-[var(--vb-accent)]' : 'opacity-70'}`} />
                      <span>{label}</span>
                      {subActive && (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vb-accent)]" />
                      )}
                    </button>
                  );
                })}
              </nav>
            );
          })()}

          {page === 'home' && (
            <OverviewPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onLogSession={(w) => setSessionWorld(w)}
              onStartTimer={handleStartTimer}
              onQuickStepProgress={handleQuickStepProgress}
              onQuickUpdateWorld={handleQuickUpdateWorld}
              onAddIdea={handleAddIdea}
              onNavigate={navigate}
              onUpdateSettings={handleUpdateSettings}
              onOpenAddManual={() => setAddManualSeed({ open: true })}
              onInspectAchievement={setCeremonyAch}
            />
          )}

          {page === 'library' && (
            <LibraryPage
              state={state}
              globalSearch={globalSearch}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onLogSession={(w) => setSessionWorld(w)}
              onOpenAddManual={() => setAddManualSeed({ open: true })}
              onQuickUpdateWorld={handleQuickUpdateWorld}
              onBulkUpdate={handleBulkUpdate}
              onBulkDelete={handleDeleteWorlds}
              onViewModeChange={(v: LibraryViewMode) => handleUpdateSettings({ libraryView: v })}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {page === 'eras' && (
            <LifeErasPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onSaveEra={handleSaveEra}
              onDeleteEra={handleDeleteEra}
              onQuickUpdateWorld={handleQuickUpdateWorld}
            />
          )}

          {page === 'constellation' && (
            <ConstellationPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onLinkWorlds={handleLinkWorlds}
              onUnlinkWorlds={handleUnlinkWorlds}
            />
          )}

          {page === 'radar' && (
            <ReleaseRadarPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onQuickUpdateWorld={handleQuickUpdateWorld}
              onAddGoal={handleAddGoal}
              onDeleteGoal={handleDeleteGoal}
            />
          )}

          {page === 'explore' && (
            <ExploreCatalogPage
              mode="explore"
              state={state}
              onInspectResult={setInspectResult}
              onQuickSaveResult={handleQuickSaveCatalog}
              onOpenAddManual={(t, q) => setAddManualSeed({ open: true, type: t, title: q })}
            />
          )}

          {page === 'catalog' && (
            <ExploreCatalogPage
              mode="catalog"
              state={state}
              onInspectResult={setInspectResult}
              onQuickSaveResult={handleQuickSaveCatalog}
              onOpenAddManual={(t, q) => setAddManualSeed({ open: true, type: t, title: q })}
            />
          )}

          {page === 'shelves' && (
            <ShelvesPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onAssignShelf={handleAssignShelf}
            />
          )}

          {page === 'insights' && (
            <InsightsPage
              state={state}
              onOpenWorld={(w) => setActiveWorldId(w.id)}
              onDeleteSession={handleDeleteSession}
              onUpdateSettings={handleUpdateSettings}
              onAddGoal={handleAddGoal}
              onDeleteGoal={handleDeleteGoal}
            />
          )}

          {page === 'vault' && (
            <VaultPage
              state={state}
              onAddCustomRule={handleAddCustomRule}
              onDeleteCustomRule={handleDeleteCustomRule}
              onPreviewCeremony={setCeremonyAch}
              onToggleSound={handleToggleSound}
            />
          )}

          {page === 'studio' && (
            <StudioPage
              state={state}
              activeVaultId={activeVaultId}
              serverVaultSynced={serverVaultSynced}
              onNavigate={navigate}
              onUpdateSettings={handleUpdateSettings}
              onReplaceState={handleReplaceState}
              onResetToDemo={handleResetToDemo}
              onStartCleanLibrary={handleStartClean}
              onRefreshFromServerVault={handleRefreshFromServerVault}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      {paletteOpen && (
        <CommandPaletteModal
          state={state}
          onClose={() => setPaletteOpen(false)}
          onNavigate={navigate}
          onOpenWorld={(w) => setActiveWorldId(w.id)}
          onUpdateSettings={handleUpdateSettings}
          onOpenAddManual={() => setAddManualSeed({ open: true })}
          onOpenVaultSwitcher={() => setVaultSwitcherOpen(true)}
        />
      )}

      {vaultSwitcherOpen && (
        <VaultSwitcherModal
          vaults={vaults.length > 0 ? vaults : [activeVaultProfile]}
          activeVaultId={activeVaultId}
          onSelectVault={handleSwitchVault}
          onCreateVault={handleCreateVault}
          onRenameVault={handleRenameVault}
          onDeleteVault={handleDeleteVault}
          onClose={() => setVaultSwitcherOpen(false)}
        />
      )}

      {activeWorld && (
        <LivingDossierModal
          world={activeWorld}
          state={state}
          onClose={() => setActiveWorldId(null)}
          onSelectWorld={(w) => setActiveWorldId(w.id)}
          onSaveWorld={handleSaveWorld}
          onDeleteWorld={(id) => handleDeleteWorlds([id])}
          onLogSession={handleLogSession}
          onStartTimer={handleStartTimer}
          onDeleteSession={handleDeleteSession}
          onLinkWorlds={handleLinkWorlds}
          onUnlinkWorlds={handleUnlinkWorlds}
        />
      )}

      {inspectResult && (
        <DiscoveryDossierModal
          result={inspectResult}
          alreadySaved={isInspectSaved}
          onClose={() => setInspectResult(null)}
          onSaveToLibrary={handleSaveWorld}
        />
      )}

      {addManualSeed.open && (
        <AddWorldModal
          initialType={addManualSeed.type}
          initialTitle={addManualSeed.title}
          onClose={() => setAddManualSeed({ open: false })}
          onSave={handleSaveWorld}
        />
      )}

      {sessionWorld && (
        <SessionModal
          world={sessionWorld}
          onClose={() => setSessionWorld(null)}
          onSubmit={handleLogSession}
        />
      )}

      {ceremonyAch && (
        <UnlockCeremonyModal
          achievement={ceremonyAch}
          customMediaUrl={state.settings.trophyMedia?.[ceremonyAch.id]}
          soundEnabled={state.settings.soundEffects !== false}
          onAttachMedia={handleAttachTrophyMedia}
          onToggleSound={handleToggleSound}
          onClose={() => setCeremonyAch(null)}
        />
      )}

      {stampWorld && (
        <CompletionStampModal
          world={stampWorld}
          soundEnabled={state.settings.soundEffects !== false}
          customMoods={state.settings.customMoods}
          ratingScale={state.settings.ratingScale}
          rubricCriteria={getRubricForType(state.settings, stampWorld.type)}
          lifeEras={state.lifeEras || []}
          onStamp={(patch) => {
            const { state: next } = upsertWorld(state, { ...stampWorld, ...patch });
            setStampWorld(null);
            commitState(next, { toastMessage: `Stamped completion memories for “${stampWorld.title}”.` });
          }}
          onClose={() => setStampWorld(null)}
        />
      )}

      {timerWorld && (
        <SessionTimerDock
          world={timerWorld}
          soundEnabled={state.settings.soundEffects !== false}
          onComplete={handleCompleteTimedSession}
          onDiscard={() => {
            setTimerWorldId(null);
            showToast('Discarded session timer.');
          }}
        />
      )}

      <OfflineIndicator />

      {state.settings.couchMode && (
        <div
          className="fixed bottom-4 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-3 border border-[var(--vb-accent)] bg-[var(--vb-surface)]/95 px-4 py-2 text-xs text-[var(--vb-text)] shadow-xl backdrop-blur-md md:flex"
          style={{ borderRadius: '10px' }}
        >
          <Gamepad2 className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
          <span>Arrow keys / Gamepad D-pad to move · Enter / A to open · Esc / B to close</span>
          <button
            type="button"
            onClick={() => handleUpdateSettings({ couchMode: false })}
            className="ml-1 font-medium text-[var(--vb-accent)] hover:underline"
          >
            Exit
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.isError
              ? 'border-red-500/50 bg-red-950/95 text-red-100'
              : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-text)]'
          }`}
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
