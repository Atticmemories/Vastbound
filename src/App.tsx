import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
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
  createVerifiedBackup,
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
  clearAllIndexedDbPrimary,
  clearLocalVaultCaches,
  clearSnapshots,
  createVaultProfile,
  deleteVaultProfile,
  getActiveVaultId,
  listVaultProfiles,
  loadInitialState,
  persistState,
  setActiveVaultId,
  updateVaultProfile,
} from './lib/storage';
import { applyAppearanceToDocument, getDisplayBrandName } from './lib/themes';
import { getEnabledModules } from './lib/modules';
import { fetchAuthStatus, logoutAccount, type AuthStatus } from './lib/auth';
import { applyAppUpdate, checkForAppUpdates } from './lib/updater';
import { useCouchNavigation } from './lib/useCouchNavigation';
import {
  getStatusLabel,
  type AchievementResult,
  type AnnualGoal,
  type AppearanceSettings,
  type CatalogResult,
  type ConnectionKind,
  type CustomAchievementRule,
  type LibraryViewMode,
  type LifeEra,
  type MediaStatus,
  type MediaType,
  type PageId,
  type VastboundState,
  type VaultProfile,
  type WorldItem,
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
import { LoginPage } from './components/LoginPage';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPages?: PageId[];
  badge?: number;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export default function App() {
  const [state, setState] = useState<VastboundState | null>(null);
  const [activeVaultId, setActiveVaultIdState] = useState<string>(() => getActiveVaultId());
  const [vaults, setVaults] = useState<VaultProfile[]>([]);
  const [vaultSwitcherOpen, setVaultSwitcherOpen] = useState(false);
  const [page, setPage] = useState<PageId>('home');
  const [studioInitialTab, setStudioInitialTab] = useState<'setup' | 'appearance' | 'library' | 'data' | 'selfhost' | 'extensions' | 'security' | 'updates'>('setup');
  const [updateBanner, setUpdateBanner] = useState<{ message: string; applying?: boolean } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [serverVaultSynced, setServerVaultSynced] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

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
  const [toast, setToast] = useState<{ text: string; isError?: boolean; onUndo?: () => void } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const unlockedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const enrichedGameIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((text: string, isError = false, onUndo?: () => void) => {
    setToast({ text, isError, onUndo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), onUndo ? 6000 : 3400);
  }, []);

  // Universal Escape key closes the topmost open modal/overlay cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (ceremonyAch) {
        setCeremonyAch(null);
      } else if (stampWorld) {
        setStampWorld(null);
      } else if (sessionWorld) {
        setSessionWorld(null);
      } else if (inspectResult) {
        setInspectResult(null);
      } else if (activeWorldId) {
        setActiveWorldId(null);
      } else if (addManualSeed.open) {
        setAddManualSeed({ open: false });
      } else if (paletteOpen) {
        setPaletteOpen(false);
      } else if (vaultSwitcherOpen) {
        setVaultSwitcherOpen(false);
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ceremonyAch, stampWorld, sessionWorld, inspectResult, activeWorldId, addManualSeed.open, paletteOpen, vaultSwitcherOpen, mobileMenuOpen]);

  useEffect(() => {
    let active = true;
    fetchAuthStatus().then((status) => {
      if (!active) return;
      setAuthStatus(status);
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const authLocked = Boolean(authStatus?.configured && !authStatus.authenticated);

  useEffect(() => {
    if (!authChecked || authLocked) return;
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
  }, [activeVaultId, authChecked, authLocked]);

  useEffect(() => {
    if (state) applyAppearanceToDocument(state.settings);
  }, [state?.settings]);

  // Automatically fetch real HowLongToBeat average playtimes for saved games missing runtimeMinutes
  useEffect(() => {
    if (!state) return;
    const missing = state.items.filter(
      (i) => i.type === 'Game' && !(typeof i.runtimeMinutes === 'number' && i.runtimeMinutes > 0) && !enrichedGameIdsRef.current.has(i.id)
    );
    if (missing.length === 0) return;

    missing.forEach((g) => enrichedGameIdsRef.current.add(g.id));
    let active = true;

    fetch('/api/catalog/playtimes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: missing.map((g) => ({
          id: g.id,
          title: g.title,
          provider: g.provider || '',
          providerId: g.providerId || '',
        })),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.playtimes) return;
        const map = data.playtimes as Record<string, { runtimeMinutes: number }>;
        const matchedIds = Object.keys(map);
        if (matchedIds.length === 0) return;

        setState((prev) => {
          if (!prev) return prev;
          let changed = false;
          const nextItems = prev.items.map((item) => {
            const hit = map[item.id];
            if (hit && !(typeof item.runtimeMinutes === 'number' && item.runtimeMinutes > 0)) {
              changed = true;
              return { ...item, runtimeMinutes: hit.runtimeMinutes };
            }
            return item;
          });
          if (!changed) return prev;
          const updated = { ...prev, items: nextItems, updatedAt: new Date().toISOString() };
          void persistState(updated, false, activeVaultId);
          return updated;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [state?.items.length, activeVaultId]);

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

      if (checkUnlocks && getEnabledModules(nextState.settings).vault) {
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

  const modules = useMemo(() => getEnabledModules(state?.settings), [state?.settings]);

  const navGroups = useMemo<NavGroup[]>(() => {
    const customLabels = state?.settings.conceptLabels || {};
    const hiddenSet = new Set<PageId>(state?.settings.hiddenNavItems || []);
    const orderList = state?.settings.navOrder || [];
    const labelFor = (id: PageId, fallback: string) => customLabels[id]?.trim() || fallback;
    const applyOrder = (items: NavItem[]): NavItem[] => {
      const visible = items.filter((item) => !hiddenSet.has(item.id));
      if (orderList.length === 0) return visible;
      return [...visible].sort((a, b) => {
        const ia = orderList.indexOf(a.id);
        const ib = orderList.indexOf(b.id);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    };

    const groups: NavGroup[] = [];
    const homeItems = applyOrder([{ id: 'home', label: labelFor('home', 'Overview'), icon: Home }]);
    if (homeItems.length > 0) {
      groups.push({ id: 'home', label: 'Home', items: homeItems });
    }

    const colItems = applyOrder([
      { id: 'library', label: labelFor('library', 'My Library'), icon: Library, badge: state?.items.length ?? 0 },
      ...(modules.shelves ? [{ id: 'shelves' as PageId, label: labelFor('shelves', 'My Shelves'), icon: Layers }] : []),
      { id: 'explore', label: labelFor('explore', 'Discover'), icon: Compass, matchPages: ['explore', 'catalog'] },
    ]);
    if (colItems.length > 0) {
      groups.push({ id: 'collection', label: 'Collection', items: colItems });
    }

    const rawExplore: NavItem[] = [];
    if (modules.eras) rawExplore.push({ id: 'eras', label: labelFor('eras', 'Life Eras'), icon: BookMarked });
    if (modules.constellation) rawExplore.push({ id: 'constellation', label: labelFor('constellation', 'Constellation'), icon: Network });
    if (modules.radar) rawExplore.push({ id: 'radar', label: labelFor('radar', 'Release Radar'), icon: Calendar });
    const exploreItems = applyOrder(rawExplore);
    if (exploreItems.length > 0) {
      groups.push({ id: 'explore-time', label: 'Explore & Time', items: exploreItems });
    }

    const rawActivity: NavItem[] = [];
    if (modules.insights) rawActivity.push({ id: 'insights', label: labelFor('insights', 'Insights'), icon: BarChart3 });
    if (modules.vault) rawActivity.push({ id: 'vault', label: labelFor('vault', 'Trophy Vault'), icon: Award });
    const activityItems = applyOrder(rawActivity);
    if (activityItems.length > 0) {
      groups.push({ id: 'activity', label: 'Activity', items: activityItems });
    }

    return groups;
  }, [modules, state?.items.length, state?.settings.conceptLabels, state?.settings.hiddenNavItems, state?.settings.navOrder]);

  const flatNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  // Gracefully fall back if a module backing the current page is turned off
  useEffect(() => {
    if (!state) return;
    const isDisabled =
      (page === 'shelves' && !modules.shelves) ||
      (page === 'eras' && !modules.eras) ||
      (page === 'constellation' && !modules.constellation) ||
      (page === 'radar' && !modules.radar) ||
      (page === 'insights' && !modules.insights) ||
      (page === 'vault' && !modules.vault);
    if (isDisabled) setPage('home');
    if (!modules.timer && timerWorldId) setTimerWorldId(null);
    if (!modules.vault && ceremonyAch) setCeremonyAch(null);
  }, [state, page, modules, timerWorldId, ceremonyAch]);

  const activeWorld = useMemo(
    () => (state && activeWorldId ? state.items.find((i) => i.id === activeWorldId) || null : null),
    [state, activeWorldId]
  );

  const timerWorld = useMemo(
    () => (state && timerWorldId ? state.items.find((i) => i.id === timerWorldId) || null : null),
    [state, timerWorldId]
  );

  useCouchNavigation(modules.couchMode && Boolean(state?.settings.couchMode));

  const latestStateRef = useRef<VastboundState | null>(null);
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  // Automatic rolling recovery snapshot scheduler (plus optional auto-download JSON backup)
  useEffect(() => {
    if (!state) return;
    const enabled = state.settings.autoBackupEnabled !== false;
    const interval = state.settings.autoBackupInterval || 'daily';
    if (!enabled || interval === 'off') return;

    const intervalMs =
      interval === 'hourly'
        ? 60 * 60 * 1000
        : interval === 'weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

    const runCheck = async () => {
      const current = latestStateRef.current;
      if (!current) return;
      const lastIso = current.settings.lastAutoBackupAt || '';
      const lastMs = lastIso ? Date.parse(lastIso) : 0;
      const nowMs = Date.now();
      if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < intervalMs) return;

      const nowIso = new Date(nowMs).toISOString();
      const stamped: VastboundState = {
        ...current,
        settings: {
          ...current.settings,
          lastAutoBackupAt: nowIso,
          ...(current.settings.autoBackupDownload ? { lastBackupAt: nowIso } : {}),
        },
      };

      setState(stamped);
      const res = await persistState(stamped, true, activeVaultId);
      setServerVaultSynced(res.serverSynced);

      if (current.settings.autoBackupDownload && current.items.length > 0) {
        try {
          const json = await createVerifiedBackup(stamped);
          const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `vastbound-auto-backup-${nowIso.slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
        } catch {
          // ignore download failure silently in background
        }
      }
    };

    const initTimer = window.setTimeout(() => {
      void runCheck();
    }, 8000);
    const pollTimer = window.setInterval(() => {
      void runCheck();
    }, 5 * 60 * 1000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(pollTimer);
    };
  }, [
    Boolean(state),
    state?.settings.autoBackupEnabled,
    state?.settings.autoBackupInterval,
    state?.settings.autoBackupDownload,
    state?.settings.lastAutoBackupAt,
    activeVaultId,
  ]);

  // Automatic app update scheduler (startup / hourly / daily / weekly)
  useEffect(() => {
    if (!state?.settings.autoUpdateEnabled) return;
    const mode = state.settings.autoUpdateInterval || 'daily';
    const intervalMs =
      mode === 'hourly'
        ? 60 * 60 * 1000
        : mode === 'weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : mode === 'startup'
            ? 0
            : 24 * 60 * 60 * 1000;

    let cancelled = false;
    const runUpdateCheck = async (forceStartup = false) => {
      const current = latestStateRef.current;
      if (!current || cancelled) return;
      if (!forceStartup && intervalMs > 0) {
        const lastIso = current.settings.lastUpdateCheckAt || '';
        const lastMs = lastIso ? Date.parse(lastIso) : 0;
        if (Number.isFinite(lastMs) && lastMs > 0 && Date.now() - lastMs < intervalMs) return;
      }

      const res = await checkForAppUpdates().catch(() => null);
      if (!res || cancelled) return;

      const latest = latestStateRef.current;
      if (latest) {
        const stamped: VastboundState = {
          ...latest,
          settings: {
            ...latest.settings,
            lastUpdateCheckAt: res.checkedAt,
          },
        };
        setState(stamped);
        void persistState(stamped, false, activeVaultId);
      }

      if (res.updateAvailable) {
        if ((latestStateRef.current?.settings.autoUpdateApply || 'notify') === 'auto-reload') {
          setUpdateBanner({ message: 'Applying new update…', applying: true });
          await applyAppUpdate();
          window.setTimeout(() => window.location.reload(), 650);
        } else {
          setUpdateBanner({ message: res.message || 'A new update is ready to apply.' });
        }
      }
    };

    const startTimer = window.setTimeout(() => {
      void runUpdateCheck(mode === 'startup');
    }, 10000);
    const pollTimer =
      intervalMs > 0
        ? window.setInterval(() => {
            void runUpdateCheck(false);
          }, Math.max(15 * 60 * 1000, Math.min(intervalMs, 60 * 60 * 1000)))
        : null;

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [
    Boolean(state),
    state?.settings.autoUpdateEnabled,
    state?.settings.autoUpdateInterval,
    state?.settings.autoUpdateApply,
    activeVaultId,
  ]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--vb-bg)] text-sm text-[var(--vb-muted)]">
        Checking session…
      </div>
    );
  }

  if (authLocked) {
    return (
      <LoginPage
        onAuthenticated={(next) => {
          setAuthStatus(next);
          setState(null);
        }}
      />
    );
  }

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
    const previousState = state;
    const removedTitle = ids.length === 1 ? state.items.find((i) => i.id === ids[0])?.title : undefined;
    const next = deleteWorlds(state, ids);
    if (activeWorldId && ids.includes(activeWorldId)) setActiveWorldId(null);
    commitState(next, { snapshot: true, checkUnlocks: false });
    showToast(
      ids.length === 1
        ? `Removed “${removedTitle || 'item'}” from archive.`
        : `Removed ${ids.length} items from archive.`,
      false,
      () => {
        commitState(previousState, { toastMessage: 'Restored removed items.', checkUnlocks: false });
      }
    );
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

  const handleAddIdea = (idea: IdeaSuggestion, status: MediaStatus = 'Planning', poster?: string) => {
    const label = getStatusLabel(status, idea.type);
    const { state: next } = upsertWorld(state, {
      title: idea.title,
      type: idea.type,
      status,
      progress: status === 'Completed' ? 100 : 0,
      genre: idea.genre,
      year: idea.year,
      creator: idea.creator,
      description: idea.description,
      poster: poster || '',
      banner: poster || '',
      provider: 'curated',
      providerId: idea.id,
    });
    commitState(next, { toastMessage: `Added “${idea.title}” to ${label}.`, snapshot: true });
  };

  const handleQuickSaveCatalog = (result: CatalogResult, status: MediaStatus = 'Planning') => {
    const label = getStatusLabel(status, result.type);
    const { state: next } = upsertWorld(state, {
      title: result.title,
      type: result.type,
      status,
      progress: status === 'Completed' ? 100 : 0,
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
    commitState(next, { toastMessage: `Added “${result.title}” to ${label}.`, snapshot: true });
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
      profilePreset: state.settings.profilePreset,
      enabledModules: state.settings.enabledModules,
      setupDismissed: state.settings.setupDismissed,
      theme: state.settings.theme,
      layoutMode: state.settings.layoutMode,
      accent: state.settings.accent,
      fontStyle: state.settings.fontStyle,
      density: state.settings.density,
      cardShape: state.settings.cardShape,
      customRadiusPx: state.settings.customRadiusPx,
      backdropOpacity: state.settings.backdropOpacity,
      chameleonAtmosphere: state.settings.chameleonAtmosphere,
      curatorName: state.settings.curatorName,
      curatorMotto: state.settings.curatorMotto,
      ratingScale: state.settings.ratingScale,
    };
    commitState(demo, { toastMessage: 'Loaded sample demo library (9 titles).', snapshot: true, checkUnlocks: false });
  };

  const handleStartClean = () => {
    const clean = createEmptyState();
    clean.settings = {
      ...clean.settings,
      profilePreset: state.settings.profilePreset,
      enabledModules: state.settings.enabledModules,
      setupDismissed: state.settings.setupDismissed,
      theme: state.settings.theme,
      layoutMode: state.settings.layoutMode,
      accent: state.settings.accent,
      fontStyle: state.settings.fontStyle,
      density: state.settings.density,
      cardShape: state.settings.cardShape,
      customRadiusPx: state.settings.customRadiusPx,
      backdropOpacity: state.settings.backdropOpacity,
      chameleonAtmosphere: state.settings.chameleonAtmosphere,
      curatorName: state.settings.curatorName,
      curatorMotto: state.settings.curatorMotto,
      ratingScale: state.settings.ratingScale,
    };
    commitState(clean, { toastMessage: 'Cleared sample data — your vault is now empty and ready.', snapshot: true, checkUnlocks: false });
  };

  const handleFactoryResetEverything = async () => {
    // Delete any secondary vault profiles (cannot delete 'main')
    try {
      const existingVaults = await listVaultProfiles();
      for (const v of existingVaults) {
        if (v.id !== 'main') {
          await deleteVaultProfile(v.id);
        }
      }
    } catch {
      // continue wiping active state regardless
    }

    // Wipe IndexedDB primary store, ALL rolling snapshots, localStorage fallbacks & poster cache
    await clearSnapshots();
    await clearAllIndexedDbPrimary();
    clearLocalVaultCaches(true);

    setActiveVaultId('main');
    setActiveVaultIdState('main');
    unlockedIdsRef.current = new Set();

    const fresh = createEmptyState();
    fresh.settings = {
      ...fresh.settings,
      demo: false,
      setupDismissed: false,
      lastBackupAt: '',
      lastAutoBackupAt: '',
    };

    setState(fresh);
    const res = await persistState(fresh, false, 'main');
    setServerVaultSynced(res.serverSynced);
    const refreshedVaults = await listVaultProfiles();
    setVaults(refreshedVaults);
    navigate('home');
    showToast('Factory reset complete — library, settings, snapshots, and caches cleared.');
  };

  const openStudioTab = (tab: 'setup' | 'appearance' | 'library' | 'data' | 'selfhost' | 'extensions' | 'security') => {
    setStudioInitialTab(tab);
    navigate('studio');
  };

  const handleLogout = async () => {
    try {
      const next = await logoutAccount();
      setAuthStatus(next);
      if (next.configured) {
        setState(null);
      }
      showToast('Signed out cleanly.');
    } catch (err: any) {
      showToast(err?.message || 'Could not sign out.', true);
    }
  };

  const handleRefreshFromServerVault = async () => {
    const query = activeVaultId === 'main' ? '' : `?vaultId=${encodeURIComponent(activeVaultId)}`;
    const res = await fetch(`/api/vault${query}`, {
      credentials: 'include',
      headers: { 'X-Requested-With': 'vastbound' },
    });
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

  const layoutMode = state.settings.layoutMode || 'cinematic';
  const isTopNav = layoutMode === 'topnav';
  const isCommand = layoutMode === 'command';
  const isGallery = layoutMode === 'gallery';
  const isHub = layoutMode === 'hub';

  const densityPad = isCommand
    ? 'px-6 py-6 md:px-8 md:py-7'
    : isGallery
      ? 'px-8 py-10 md:px-14 md:py-12'
      : state.settings.density === 'compact'
        ? 'px-6 py-7 md:px-9 md:py-8'
        : state.settings.density === 'spacious'
          ? 'px-8 py-12 md:px-16 md:py-14'
          : 'px-7 py-9 md:px-12 md:py-11';

  const mainMaxWidth =
    state.settings.displayScale === 'theater'
      ? 'max-w-none'
      : state.settings.displayScale === 'wide'
        ? 'max-w-[1760px]'
        : isTopNav
          ? 'max-w-[1480px]'
          : isHub
            ? 'max-w-[1560px]'
            : isGallery
              ? 'max-w-[1300px]'
              : isCommand
                ? 'max-w-[1540px]'
                : 'max-w-[1380px]';

  const effectiveCollapsed = !isTopNav && (isHub ? true : collapsed);
  const sidebarWidthClass = effectiveCollapsed ? 'lg:w-[74px]' : isCommand ? 'lg:w-56' : 'lg:w-64';
  const mainOffsetClass = isTopNav ? 'lg:pl-0' : effectiveCollapsed ? 'lg:pl-[74px]' : isCommand ? 'lg:pl-56' : 'lg:pl-64';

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

  const isNavItemActive = (item: NavItem) =>
    item.matchPages ? item.matchPages.includes(page) : page === item.id;

  return (
    <MotionConfig reducedMotion={state.settings.reducedMotion ? 'always' : 'user'}>
    <div className="flex min-h-screen bg-[var(--vb-bg)] text-[var(--vb-text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-[var(--vb-accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--vb-accent-fg)]"
      >
        Skip to main content
      </a>
      {/* Desktop Categorized Sidebar (hidden completely in Top Navigation architecture) */}
      {!isTopNav && (
        <aside
          className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--vb-border)] bg-[var(--vb-surface)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${sidebarWidthClass}`}
        >
          <div
            className={`flex h-16 items-center border-b border-[var(--vb-border)] ${
              effectiveCollapsed ? 'justify-center px-2' : 'justify-between px-5'
            }`}
          >
            {!effectiveCollapsed && (
              <button
                onClick={() => navigate('home')}
                className="font-display text-xl font-semibold tracking-tight text-[var(--vb-text)] whitespace-nowrap"
              >
                {(() => {
                  const brand = getDisplayBrandName(state.settings);
                  const splitAt = brand.length > 4 ? Math.ceil(brand.length / 2) : brand.length;
                  return (
                    <>
                      {brand.slice(0, splitAt)}
                      <span className="text-[var(--vb-accent)]">{brand.slice(splitAt)}</span>
                    </>
                  );
                })()}
              </button>
            )}
            <button
              onClick={() =>
                isHub
                  ? openStudioTab('appearance')
                  : handleUpdateSettings({ sidebarCollapsed: !collapsed })
              }
              aria-label={isHub ? 'Change layout architecture' : effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isHub ? 'Media Hub rail (change layout in Settings)' : effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              {effectiveCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
            {navGroups.map((group) => (
              <div key={group.id} className="space-y-1">
                {!effectiveCollapsed ? (
                  <p className="px-3 pb-1 font-mono-num text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--vb-muted)]">
                    {group.label}
                  </p>
                ) : (
                  <div className="mx-auto mb-1 h-px w-6 bg-[var(--vb-border)]" />
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(item);
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.id)}
                      title={effectiveCollapsed ? `${group.label} · ${item.label}` : undefined}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex w-full items-center transition-colors ${
                        effectiveCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2.5 px-3 py-2'
                      } text-[13px] font-medium ${
                        active
                          ? 'text-[var(--vb-accent)]'
                          : 'text-[var(--vb-muted)] hover:bg-[var(--vb-surface-2)]/70 hover:text-[var(--vb-text)]'
                      }`}
                      style={{ borderRadius: '8px' }}
                    >
                      {active && (
                        <motion.span
                          layoutId="vb-sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 bg-[var(--vb-accent-soft)] border border-[var(--vb-accent)]/20"
                          style={{ borderRadius: '8px' }}
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 whitespace-nowrap">
                        <Icon className="h-4 w-4 shrink-0" />
                        {!effectiveCollapsed && item.label}
                      </span>
                      {!effectiveCollapsed && typeof item.badge === 'number' && (
                        <span className="relative z-10 font-mono-num text-[11px] opacity-75">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {!effectiveCollapsed ? (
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
                <span>Settings & Setup</span>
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
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 border-t border-[var(--vb-border)] p-3">
              <button
                type="button"
                onClick={() => navigate('studio')}
                title="Settings & Setup"
                aria-label="Settings & Setup"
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
      )}

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative z-10 flex w-72 flex-col border-r border-[var(--vb-border)] bg-[var(--vb-surface)] shadow-2xl"
            >
            <div className="flex h-16 items-center justify-between border-b border-[var(--vb-border)] px-5">
              <span className="font-display text-xl font-semibold text-[var(--vb-text)]">
                {getDisplayBrandName(state.settings)}
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto p-3.5">
              {navGroups.map((group) => (
                <div key={group.id} className="space-y-1">
                  <p className="px-3 pb-1 font-mono-num text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--vb-muted)]">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item);
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-sm font-medium ${
                          active
                            ? 'bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                            : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '8px' }}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </span>
                        {typeof item.badge === 'number' && (
                          <span className="font-mono-num text-xs opacity-75">{item.badge}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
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
                <Sliders className="h-3.5 w-3.5" /> Settings & Setup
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
            </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${mainOffsetClass}`}>
        {/* Top Bar (becomes primary horizontal nav bar in Top Navigation layout mode) */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--vb-border)] bg-[var(--vb-bg)]/92 px-5 backdrop-blur-md md:px-10">
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => navigate('home')}
              className={`font-display text-lg font-semibold tracking-tight text-[var(--vb-text)] whitespace-nowrap ${
                isTopNav ? 'inline-flex' : 'lg:hidden'
              }`}
            >
              {getDisplayBrandName(state.settings)}
            </button>
          </div>

          {isTopNav ? (
            <nav
              aria-label="Top navigation"
              className="no-scrollbar hidden lg:flex items-center gap-1 overflow-x-auto px-2"
            >
              {flatNavItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[var(--vb-accent)]'
                        : 'text-[var(--vb-muted)] hover:bg-[var(--vb-surface-2)]/70 hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '7px' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="vb-topnav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 bg-[var(--vb-accent-soft)] border border-[var(--vb-accent)]/25"
                        style={{ borderRadius: '7px' }}
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{item.label}</span>
                    {typeof item.badge === 'number' && (
                      <span className="relative z-10 font-mono-num text-[10px] opacity-70">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          ) : null}

          <div className={`flex flex-1 items-center gap-2 ${isTopNav ? 'max-w-xs' : 'max-w-lg'}`}>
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
                placeholder={isTopNav ? 'Search… (/)' : 'Search your library… (press /)'}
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
            {isTopNav && (
              <>
                <button
                  type="button"
                  onClick={() => setVaultSwitcherOpen(true)}
                  title={`Switch Vault (${activeVaultProfile.name})`}
                  aria-label="Switch vault profile"
                  className="hidden lg:inline-flex items-center justify-center h-9 w-9 border border-[var(--vb-border)] bg-[var(--vb-surface)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <span
                    className="h-2.5 w-2.5"
                    style={{ backgroundColor: activeVaultProfile.accentColor || '#e2a355', borderRadius: '3px' }}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('studio')}
                  title="Settings & Setup"
                  aria-label="Settings & Setup"
                  className={`hidden lg:inline-flex items-center justify-center h-9 w-9 border transition-colors ${
                    page === 'studio'
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <Sliders className="h-4 w-4" />
                </button>
              </>
            )}
            {modules.couchMode && !isTopNav && (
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
            )}
            {modules.timer && !timerWorld && state.items.length > 0 && !isTopNav && (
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
        <main id="main-content" tabIndex={-1} className={`mx-auto w-full ${mainMaxWidth} flex-1 ${densityPad} focus:outline-none`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 18, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.995 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >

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
              onStartCleanLibrary={handleStartClean}
              onOpenImport={() => openStudioTab('data')}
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
              onStartCleanLibrary={handleStartClean}
              onOpenImport={() => openStudioTab('data')}
              onDiscover={() => navigate('explore')}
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
              onUpdateSettings={handleUpdateSettings}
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
              initialTab={studioInitialTab}
              authStatus={authStatus}
              onAuthChanged={(next) => {
                setAuthStatus(next);
                if (next.configured && !next.authenticated) {
                  setState(null);
                }
              }}
              onLogout={handleLogout}
              onNavigate={navigate}
              onUpdateSettings={handleUpdateSettings}
              onReplaceState={handleReplaceState}
              onResetToDemo={handleResetToDemo}
              onStartCleanLibrary={handleStartClean}
              onFactoryResetEverything={handleFactoryResetEverything}
              onRefreshFromServerVault={handleRefreshFromServerVault}
            />
          )}
            </motion.div>
          </AnimatePresence>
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

      {modules.vault && ceremonyAch && (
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

      {updateBanner && (
        <div
          className="fixed bottom-5 left-5 z-50 flex max-w-sm items-center gap-3 border border-[var(--vb-accent)] bg-[var(--vb-surface)]/95 px-4 py-3 text-xs text-[var(--vb-text)] shadow-2xl backdrop-blur-md"
          style={{ borderRadius: 'var(--vb-radius)' }}
          role="status"
        >
          <span className="flex-1 leading-snug">{updateBanner.message}</span>
          {!updateBanner.applying && (
            <>
              <button
                type="button"
                onClick={async () => {
                  setUpdateBanner({ message: 'Updating app…', applying: true });
                  await applyAppUpdate();
                  window.setTimeout(() => window.location.reload(), 650);
                }}
                className="shrink-0 bg-[var(--vb-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--vb-accent-fg)]"
                style={{ borderRadius: '6px' }}
              >
                Update
              </button>
              <button
                type="button"
                onClick={() => setUpdateBanner(null)}
                aria-label="Dismiss update notification"
                className="text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {modules.couchMode && state.settings.couchMode && (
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

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.text}
            role={toast.isError ? 'alert' : 'status'}
            aria-live={toast.isError ? 'assertive' : 'polite'}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 border px-4 py-3 text-xs font-medium shadow-xl ${
              toast.isError
                ? 'border-red-500/50 bg-red-950 text-red-100'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <span className="flex-1 leading-snug">{toast.text}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.onUndo;
                  setToast(null);
                  fn?.();
                }}
                className="shrink-0 rounded border border-[var(--vb-accent)]/50 bg-[var(--vb-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--vb-accent)] hover:border-[var(--vb-accent)]"
              >
                Undo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
