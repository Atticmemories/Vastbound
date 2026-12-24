import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Film,
  Frame,
  Gamepad2,
  History,
  ImagePlus,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Palette,
  PanelTop,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Scale,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  disableAccount,
  logoutAllSessions,
  setupAccount,
  updateAccount,
  type AuthStatus,
} from '../lib/auth';
import { PWAInstallButton } from './PWAInstallButton';
import { LayeredCustomizationPanel } from './LayeredCustomizationPanel';
import { EverythingCustomPanel } from './EverythingCustomPanel';
import { AppUpdatePanel } from './AppUpdatePanel';
import { ProfileImportCard } from './ProfileImportCard';
import { HelpTip } from './HelpTip';
import { ACCENT_SWATCHES, THEME_LIST, createSkinPresetJson, parseSkinPresetJson } from '../lib/themes';
import {
  MODULE_GROUPS,
  MODULE_META,
  PRESET_META,
  PRESET_MODULES,
  countEnabledModules,
  detectPreset,
  getEnabledModules,
  type ModuleKey,
} from '../lib/modules';
import {
  createVerifiedBackup,
  exportLibraryCsv,
  formatRating,
  getRubricForType,
  importLibraryCsv,
  parseAndVerifyBackup,
  uid,
} from '../lib/core';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import { commitSmartImport, previewSmartImport, type ImportPreviewReport } from '../lib/importers';
import {
  clearSnapshots,
  deleteSnapshotById,
  listSnapshots,
  persistState,
  restoreSnapshotById,
  type VaultSnapshotMeta,
} from '../lib/storage';
import {
  MEDIA_TYPES,
  REGIONAL_PROVIDERS,
  TRACKING_PLATFORM_GROUPS,
  type AppearanceSettings,
  type AutoBackupInterval,
  type CardHoverStyle,
  type CardShape,
  type DensityMode,
  type FontStyle,
  type LayoutMode,
  type MediaType,
  type NarrativeTone,
  type PageId,
  type PosterLayoutStyle,
  type PosterSize,
  type TextScale,
  type DisplayScale,
  type RatingScale,
  type RubricCriterion,
  type SurfaceTexture,
  type VastboundState,
} from '../types/vastbound';

interface StudioPageProps {
  state: VastboundState;
  activeVaultId: string;
  serverVaultSynced: boolean;
  initialTab?: 'setup' | 'appearance' | 'library' | 'data' | 'selfhost' | 'extensions' | 'security' | 'updates';
  authStatus?: AuthStatus | null;
  onAuthChanged?: (next: AuthStatus) => void;
  onLogout?: () => void;
  onNavigate: (page: PageId) => void;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onReplaceState: (next: VastboundState, message: string) => void;
  onResetToDemo: () => void;
  onStartCleanLibrary: () => void;
  onFactoryResetEverything: () => Promise<void>;
  onRefreshFromServerVault: () => Promise<void>;
}

const JELLYFIN_WEBHOOK_TEMPLATE = `{
  "NotificationType": "{{NotificationType}}",
  "Name": "{{Name}}",
  "SeriesName": "{{SeriesName}}",
  "ItemType": "{{ItemType}}",
  "ItemId": "{{ItemId}}",
  "Year": {{Year}},
  "EpisodeNumber": {{EpisodeNumber}},
  "EpisodeTitle": "{{Name}}",
  "RunTimeTicks": {{RunTimeTicks}},
  "PlaybackPositionTicks": {{PlaybackPositionTicks}},
  "PlayedToCompletion": {{PlayedToCompletion}}
}`;

const LAYOUT_MODES: Array<{
  id: LayoutMode;
  name: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'cinematic',
    name: 'Cinematic Stage',
    desc: 'Ambient hero spotlight driven by your active world, left sidebar rail, and frameless 2:3 theatrical posters.',
    icon: Film,
  },
  {
    id: 'editorial',
    name: 'Editorial Journal',
    desc: 'Broadsheet serif masthead, architectural hairline dividers, oversized numerals, and reading-list rows.',
    icon: BookOpen,
  },
  {
    id: 'hub',
    name: 'Media Hub',
    desc: 'Slim icon-rail navigation paired with living-room horizontal snap-scrolling poster carousels.',
    icon: LayoutGrid,
  },
  {
    id: 'topnav',
    name: 'Top Navigation',
    desc: 'Zero left sidebar—sleek full-width horizontal top bar for an ultra-wide widescreen theater canvas.',
    icon: PanelTop,
  },
  {
    id: 'gallery',
    name: 'Museum Gallery',
    desc: 'Airy exhibition spacing, centered archival typography, and matted caption-below art plates.',
    icon: Frame,
  },
  {
    id: 'command',
    name: 'Command Desk',
    desc: 'No giant hero—tight power-user sidebar, compact KPI ribbon, and split active queue & activity ledger.',
    icon: Terminal,
  },
];

export const StudioPage: React.FC<StudioPageProps> = ({
  state,
  activeVaultId,
  serverVaultSynced,
  initialTab = 'setup',
  authStatus = null,
  onAuthChanged,
  onLogout,
  onNavigate,
  onUpdateSettings,
  onReplaceState,
  onResetToDemo,
  onStartCleanLibrary,
  onFactoryResetEverything,
  onRefreshFromServerVault,
}) => {
  const { settings } = state;
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const verifyInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const smartImportRef = useRef<HTMLInputElement>(null);
  const skinImportRef = useRef<HTMLInputElement>(null);
  const heroWallpaperRef = useRef<HTMLInputElement>(null);

  const [snapshots, setSnapshots] = useState<VaultSnapshotMeta[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);
  const [confirmClearSnapshots, setConfirmClearSnapshots] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [testingJellyfin, setTestingJellyfin] = useState(false);
  const [jfServerUrl, setJfServerUrl] = useState('http://host.docker.internal:8096');
  const [jfApiKey, setJfApiKey] = useState('');
  const [pullingJellyfin, setPullingJellyfin] = useState(false);
  const [sourceStatus, setSourceStatus] = useState<{
    keylessSources: Array<{ name: string; formats: string[] }>;
    optionalEnvKeys: Array<{ envVar: string; label: string; formats: string; signupUrl?: string; active: boolean; configured: boolean }>;
  } | null>(null);
  const [refreshingSources, setRefreshingSources] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreviewReport | null>(null);
  const [draggingImport, setDraggingImport] = useState(false);
  const [newMoodInput, setNewMoodInput] = useState('');
  const [rubricType, setRubricType] = useState<MediaType>('Movie');
  const [newCriterionLabel, setNewCriterionLabel] = useState('');
  const [newCriterionWeight, setNewCriterionWeight] = useState<number>(2);
  const [activeTab, setActiveTab] = useState<'setup' | 'appearance' | 'library' | 'data' | 'selfhost' | 'extensions' | 'security' | 'updates'>(initialTab);
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authCurrentPassword, setAuthCurrentPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [confirmDisableAuth, setConfirmDisableAuth] = useState(false);
  const [disableAuthPassword, setDisableAuthPassword] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const modules = useMemo(() => getEnabledModules(settings), [settings]);
  const activePreset = useMemo(() => detectPreset(modules), [modules]);
  const enabledCount = useMemo(() => countEnabledModules(modules), [modules]);

  const handleApplyPreset = (presetId: Exclude<typeof activePreset, 'custom'>) => {
    const nextModules = { ...PRESET_MODULES[presetId] };
    onUpdateSettings({
      profilePreset: presetId,
      enabledModules: nextModules,
      setupDismissed: true,
    });
    const label = PRESET_META.find((p) => p.id === presetId)?.label || presetId;
    setStatusMessage({
      ok: true,
      text: `Switched to ${label} (${countEnabledModules(nextModules)} of ${MODULE_META.length} optional modules active). Your saved data is untouched.`,
    });
  };

  const handleToggleModule = (key: ModuleKey) => {
    const nextModules = { ...modules, [key]: !modules[key] };
    onUpdateSettings({
      profilePreset: detectPreset(nextModules),
      enabledModules: nextModules,
      setupDismissed: true,
    });
  };

  useEffect(() => {
    listSnapshots(activeVaultId).then(setSnapshots).catch(() => {});
  }, [state.updatedAt, activeVaultId]);

  const refreshSourceStatus = async (notify = false) => {
    setRefreshingSources(true);
    try {
      const r = await fetch('/api/integrations/sources', { cache: 'no-store' });
      const d = r.ok ? await r.json() : null;
      if (d?.keylessSources) {
        setSourceStatus(d);
        if (notify) {
          const activeCount = (d.optionalEnvKeys || []).filter((k: any) => k.configured).length;
          setStatusMessage({
            ok: true,
            text: `Re-checked server status: ${activeCount} optional key${activeCount === 1 ? '' : 's'} active.`,
          });
        }
      }
    } catch {
      if (notify) setStatusMessage({ ok: false, text: 'Could not reach server to check key status.' });
    } finally {
      setRefreshingSources(false);
    }
  };

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.jellyfinWebhookUrl) setWebhookUrl(d.jellyfinWebhookUrl);
      })
      .catch(() => {});
    void refreshSourceStatus(false);
  }, []);

  const effectiveWebhookUrl = useMemo(() => {
    const base = webhookUrl || 'http://your-ubuntu-ip:3000/api/integrations/jellyfin';
    return activeVaultId && activeVaultId !== 'main'
      ? `${base}?vaultId=${encodeURIComponent(activeVaultId)}`
      : base;
  }, [webhookUrl, activeVaultId]);

  const checklistItems = useMemo(() => {
    const hasName = Boolean(settings.curatorName?.trim());
    const hasHallOfFame = state.items.some((i) => i.hallOfFame);
    const hasRubricOrScale =
      (settings.ratingScale && settings.ratingScale !== 'decimal10') ||
      Boolean(settings.ratingRubrics && Object.keys(settings.ratingRubrics).length > 0) ||
      state.items.some((i) => i.rubricScores && Object.keys(i.rubricScores).length > 0);
    const hasEra = (state.lifeEras || []).length > 0;
    const hasScrapbook = state.items.some((i) => (i.scrapbook || []).length > 0);
    const hasBackup = Boolean(settings.lastBackupAt);

    return [
      { id: 'name', label: 'Set your Curator Name & Archive Motto', done: hasName, actionLabel: null, onAction: null },
      { id: 'hof', label: 'Pin your Four Defining Worlds Hall of Fame', done: hasHallOfFame, actionLabel: 'Open Overview', onAction: () => onNavigate('home') },
      { id: 'rubric', label: 'Customize your Rating Scale or Weighted Rubric', done: hasRubricOrScale, actionLabel: null, onAction: null },
      { id: 'era', label: 'Create a personal Life Era chapter', done: hasEra, actionLabel: 'Open Life Eras', onAction: () => onNavigate('eras') },
      { id: 'scrapbook', label: 'Save a favorite still or quote to a world’s Scrapbook', done: hasScrapbook, actionLabel: 'Open Library', onAction: () => onNavigate('library') },
      { id: 'backup', label: 'Export your first verified SHA-256 JSON backup', done: hasBackup, actionLabel: null, onAction: null },
    ];
  }, [settings, state.items, state.lifeEras, onNavigate]);

  const completedChecklistCount = checklistItems.filter((c) => c.done).length;

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setStatusMessage({ ok: true, text: `Copied ${label} to clipboard.` });
    });
  };

  const handleTestJellyfinWebhook = async () => {
    setTestingJellyfin(true);
    try {
      const vaultQuery = activeVaultId !== 'main' ? `?vaultId=${encodeURIComponent(activeVaultId)}` : '';
      const res = await fetch(`/api/integrations/jellyfin${vaultQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vaultId: activeVaultId,
          Name: 'Severance',
          SeriesName: 'Severance',
          ItemType: 'Episode',
          EpisodeNumber: 12,
          EpisodeTitle: 'Synced Episode Check',
          minutes: 48,
          PlayedToCompletion: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Webhook failed');
      await onRefreshFromServerVault();
      setStatusMessage({
        ok: true,
        text: `Jellyfin webhook synced “${json.title}” (${json.minutesLogged}m) directly into vault “${activeVaultId}” with zero duplicates.`,
      });
    } catch (err: any) {
      setStatusMessage({ ok: false, text: err?.message || 'Could not trigger Jellyfin test event.' });
    } finally {
      setTestingJellyfin(false);
    }
  };

  const handlePullJellyfinLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jfServerUrl.trim() || !jfApiKey.trim()) return;
    setPullingJellyfin(true);
    try {
      const res = await fetch('/api/integrations/jellyfin/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vaultId: activeVaultId,
          serverUrl: jfServerUrl.trim(),
          apiKey: jfApiKey.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Jellyfin library pull failed');
      await onRefreshFromServerVault();
      setStatusMessage({
        ok: true,
        text: `Pulled ${json.totalFetched} items from Jellyfin: ${json.added} added, ${json.updated} merged cleanly into vault “${activeVaultId}”.`,
      });
      setJfApiKey('');
    } catch (err: any) {
      setStatusMessage({ ok: false, text: err?.message || 'Could not pull Jellyfin library.' });
    } finally {
      setPullingJellyfin(false);
    }
  };

  const handleExportSkinPreset = () => {
    const json = createSkinPresetJson(settings, `Vastbound ${settings.theme} skin`);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastbound-${settings.theme}.vastbound-skin.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({ ok: true, text: 'Exported shareable .vastbound-skin.json preset.' });
  };

  const handleImportSkinPreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = parseSkinPresetJson(text);
    if (!res.ok || !res.skin) {
      setStatusMessage({ ok: false, text: res.error || 'Invalid skin preset file.' });
      return;
    }
    onUpdateSettings(res.skin);
    setStatusMessage({ ok: true, text: `Applied skin preset “${res.name}”.` });
  };

  const handleUploadHeroWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1440, 810, 0.82);
      onUpdateSettings({ customHeroImage: dataUrl });
      setStatusMessage({ ok: true, text: 'Pinned your custom Overview hero wallpaper.' });
    } catch {
      setStatusMessage({ ok: false, text: 'Could not process image file.' });
    }
  };

  const toggleHiddenMediaType = (t: MediaType) => {
    const current = new Set(settings.hiddenMediaTypes || []);
    if (current.has(t)) current.delete(t);
    else current.add(t);
    onUpdateSettings({ hiddenMediaTypes: Array.from(current) });
  };

  const handleAddCustomMood = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMoodInput.trim();
    if (!clean) return;
    const existing = settings.customMoods || [];
    if (!existing.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      onUpdateSettings({ customMoods: [clean, ...existing] });
    }
    setNewMoodInput('');
  };

  const activeRubric = getRubricForType(settings, rubricType);
  const totalRubricWeight = activeRubric.reduce((sum, c) => sum + (Number(c.weight) || 1), 0);

  const saveRubricForType = (type: MediaType, criteria: RubricCriterion[]) => {
    onUpdateSettings({
      ratingRubrics: {
        ...(settings.ratingRubrics || {}),
        [type]: criteria,
      },
    });
  };

  const handleAddCriterion = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCriterionLabel.trim();
    if (!label || activeRubric.length >= 8) return;
    saveRubricForType(rubricType, [
      ...activeRubric,
      { id: uid('crit'), label: label.slice(0, 40), weight: Math.max(1, Math.min(5, newCriterionWeight)) },
    ]);
    setNewCriterionLabel('');
    setNewCriterionWeight(2);
  };

  const handleUpdateCriterionWeight = (id: string, weight: number) => {
    saveRubricForType(
      rubricType,
      activeRubric.map((c) => (c.id === id ? { ...c, weight } : c))
    );
  };

  const handleRemoveCriterion = (id: string) => {
    if (activeRubric.length <= 1) return;
    saveRubricForType(
      rubricType,
      activeRubric.filter((c) => c.id !== id)
    );
  };

  const handleResetRubric = () => {
    const next = { ...(settings.ratingRubrics || {}) };
    delete next[rubricType];
    onUpdateSettings({ ratingRubrics: next });
    setStatusMessage({ ok: true, text: `Restored default ${rubricType} rating rubric.` });
  };

  const handleSmartImportFile = async (file: File) => {
    const text = await file.text();
    const report = previewSmartImport(state, file.name, text);
    if (report.error) {
      setImportPreview(null);
      setStatusMessage({ ok: false, text: report.error });
      return;
    }
    setImportPreview(report);
  };

  const handleCommitSmartImport = () => {
    if (!importPreview) return;
    const res = commitSmartImport(state, importPreview.candidates);
    onReplaceState(
      res.state,
      `Imported ${importPreview.sourceLabel}: ${res.added} added, ${res.merged} merged cleanly.`
    );
    setStatusMessage({
      ok: true,
      text: `Merged ${importPreview.sourceLabel} into your single canonical archive: ${res.added} new titles, ${res.merged} matched & enriched.`,
    });
    setImportPreview(null);
  };

  const handleDownloadJsonBackup = async () => {
    const json = await createVerifiedBackup(state);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastbound-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onUpdateSettings({ lastBackupAt: new Date().toISOString() });
    setStatusMessage({ ok: true, text: 'Downloaded SHA-256 verified JSON backup.' });
  };

  const handleDownloadCsv = () => {
    const csv = exportLibraryCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastbound-library-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({ ok: true, text: 'Exported formula-safe library CSV.' });
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await parseAndVerifyBackup(text);
    if (!res.valid || !res.state) {
      setStatusMessage({ ok: false, text: res.error || 'Backup validation failed.' });
      return;
    }
    onReplaceState(
      res.state,
      `Restored ${res.itemCount} worlds (${res.verifiedChecksum ? 'SHA-256 verified' : 'legacy backup compatible'}).`
    );
    setStatusMessage({
      ok: true,
      text: `Restored ${res.itemCount} worlds from ${file.name} (${
        res.verifiedChecksum ? 'SHA-256 checksum matched' : 'legacy schema migrated'
      }).`,
    });
  };

  const handleVerifyJsonOnly = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await parseAndVerifyBackup(text);
    if (!res.valid) {
      setStatusMessage({ ok: false, text: `Verification failed: ${res.error}` });
      return;
    }
    setStatusMessage({
      ok: true,
      text: `Backup verified without modifying your library: ${res.itemCount} worlds, ${
        res.verifiedChecksum ? 'SHA-256 checksum intact.' : 'legacy Vastbound JSON structure valid.'
      }`,
    });
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = importLibraryCsv(state, text);
    if (res.added === 0 && res.updated === 0) {
      setStatusMessage({ ok: false, text: 'No valid rows found in CSV file.' });
      return;
    }
    onReplaceState(res.state, `CSV imported: ${res.added} added, ${res.updated} updated.`);
    setStatusMessage({
      ok: true,
      text: `Merged CSV cleanly: ${res.added} new worlds added, ${res.updated} existing updated.`,
    });
  };

  const handleRestoreSnapshot = async (snapId: string) => {
    const restored = await restoreSnapshotById(snapId);
    if (!restored) {
      setStatusMessage({ ok: false, text: 'Could not read snapshot from local IndexedDB.' });
      return;
    }
    onReplaceState(restored, 'Restored library from local rolling snapshot.');
    setStatusMessage({ ok: true, text: 'Restored library from rolling snapshot.' });
  };

  const handleDeleteSnapshot = async (snapId: string) => {
    const ok = await deleteSnapshotById(snapId);
    if (!ok) {
      setStatusMessage({ ok: false, text: 'Could not delete snapshot from local IndexedDB.' });
      return;
    }
    const refreshed = await listSnapshots(activeVaultId);
    setSnapshots(refreshed);
    setStatusMessage({ ok: true, text: 'Deleted recovery snapshot.' });
  };

  const handleClearAllSnapshots = async () => {
    const removed = await clearSnapshots(activeVaultId);
    setSnapshots([]);
    setConfirmClearSnapshots(false);
    setStatusMessage({
      ok: true,
      text: removed > 0 ? `Deleted ${removed} rolling recovery snapshot${removed === 1 ? '' : 's'}.` : 'No snapshots to delete.',
    });
  };

  const handleTakeSnapshotNow = async () => {
    const nowIso = new Date().toISOString();
    const stamped: VastboundState = {
      ...state,
      settings: {
        ...state.settings,
        lastAutoBackupAt: nowIso,
      },
    };
    await persistState(stamped, true, activeVaultId);
    onUpdateSettings({ lastAutoBackupAt: nowIso });
    const refreshed = await listSnapshots(activeVaultId);
    setSnapshots(refreshed);
    setStatusMessage({ ok: true, text: 'Saved a new rolling recovery snapshot.' });
  };

  return (
      <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
          Settings & Setup
        </h1>
        <p className="text-sm text-[var(--vb-muted)]">
          Keep Vastbound calm by turning on only the features you actually want. Turning a module off never deletes your data.
        </p>
      </div>

      {/* Calm 5-Tab Underline Navigation */}
      <nav
        aria-label="Settings sections"
        className="no-scrollbar flex items-center gap-6 overflow-x-auto border-b border-[var(--vb-border)]"
      >
        {(
          [
            ['setup', 'Your Setup'],
            ['appearance', 'Appearance'],
            ['library', 'Library & Rating'],
            ['data', 'Import & Backup'],
            ['selfhost', 'Self-Host'],
            ['extensions', 'Extensions & API'],
            ['security', 'Account & Security'],
            ['updates', 'Updates'],
          ] as const
        ).map(([id, label]) => {
          const isTabActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative pb-3 pt-0.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isTabActive ? 'text-[var(--vb-text)]' : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
            >
              <span>{label}</span>
              {isTabActive && (
                <motion.span
                  layoutId="vb-studio-tab-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vb-accent)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {statusMessage && (
        <div
          className={`flex items-center gap-2 border px-4 py-3 text-xs ${
            statusMessage.ok
              ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
              : 'border-red-500/40 bg-red-500/10 text-red-500'
          }`}
          style={{ borderRadius: '8px' }}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {activeTab === 'setup' && (
        <div className="space-y-8">
          {/* 4 One-Click Adaptive Presets */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">
                  How do you want Vastbound to feel?
                </h2>
                <p className="text-xs text-[var(--vb-muted)]">
                  Start with a preset, then fine-tune individual switches below anytime.
                </p>
              </div>
              <span className="font-mono-num text-xs text-[var(--vb-muted)]">
                {enabledCount} / {MODULE_META.length} optional modules on
                {activePreset === 'custom' ? ' · Custom' : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {PRESET_META.map((preset) => {
                const isSelected = activePreset === preset.id;
                const presetCount = countEnabledModules(PRESET_MODULES[preset.id]);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`flex flex-col justify-between gap-3 border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface)] hover:border-[var(--vb-border-strong)]'
                    }`}
                    style={{ borderRadius: 'var(--vb-radius)' }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--vb-text)]">{preset.label}</span>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-[var(--vb-accent)] shrink-0" />}
                      </div>
                      <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                        {preset.tagline} · {presetCount} on
                      </p>
                      <p className="pt-1 text-xs leading-relaxed text-[var(--vb-muted)]">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Grouped Individual Module Toggles */}
          <section
            className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                Feature Switches
              </h2>
              <p className="text-xs text-[var(--vb-muted)]">
                Turn off anything you don’t use—it vanishes from menus, headers, and detail views right away.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {MODULE_GROUPS.map((group) => {
                const groupItems = MODULE_META.filter((m) => m.group === group);
                return (
                  <div key={group} className="space-y-2.5">
                    <h3 className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--vb-muted)]">
                      {group}
                    </h3>
                    <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
                      {groupItems.map((mod) => {
                        const on = modules[mod.id];
                        return (
                          <label
                            key={mod.id}
                            className="flex cursor-pointer items-center justify-between gap-4 px-3.5 py-3 hover:bg-[var(--vb-surface-2)]/60 transition-colors"
                          >
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold text-[var(--vb-text)]">
                                {mod.label}
                              </span>
                              <span className="block text-[11px] leading-snug text-[var(--vb-muted)]">
                                {mod.description}
                              </span>
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={mod.label}
                              onClick={() => handleToggleModule(mod.id)}
                              className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
                                on
                                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent)]'
                                  : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]'
                              }`}
                            >
                              <span
                                className={`block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                                  on ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Personalization & Launch Checklist */}
          <section
            className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--vb-text)]">
              Archive Setup Checklist
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Make this vault feel unmistakably yours before moving it onto your Ubuntu server.
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--vb-accent)]">
            {completedChecklistCount} / {checklistItems.length} complete
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden bg-[var(--vb-border)]" style={{ borderRadius: '4px' }}>
          <div
            className="h-full bg-[var(--vb-accent)] transition-all duration-300"
            style={{ width: `${Math.round((completedChecklistCount / checklistItems.length) * 100)}%` }}
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {checklistItems.map((step) => (
            <div
              key={step.id}
              className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${
                step.done
                  ? 'border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
                  : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${step.done ? 'text-[var(--vb-accent)]' : 'opacity-35'}`}
                />
                <span className="truncate">{step.label}</span>
              </span>
              {!step.done && step.actionLabel && step.onAction && (
                <button
                  type="button"
                  onClick={step.onAction}
                  className="shrink-0 font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                >
                  {step.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
        </div>
      )}

      {/* Personal Identity & Signature Rituals ("The Vastbound Touch") */}
      {activeTab === 'library' && (
      <section
        className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <Sparkles className="h-5 w-5 text-[var(--vb-accent)]" /> Personal Identity & Signature Rituals
          </h2>
          <p className="mt-0.5 text-xs text-[var(--vb-muted)]">
            Make Vastbound unmistakably yours—your nameplate, rating language, tactile atmosphere, active formats, and personal mood vocabulary.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="space-y-1.5 text-xs text-[var(--vb-muted)]">
            <span className="font-semibold text-[var(--vb-text)]">Your Curator Name</span>
            <input
              value={settings.curatorName || ''}
              onChange={(e) => onUpdateSettings({ curatorName: e.target.value })}
              placeholder="e.g. Damodar, Maya, Midnight Curator…"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>
          <label className="space-y-1.5 text-xs text-[var(--vb-muted)]">
            <span className="font-semibold text-[var(--vb-text)]">Archive Motto / Subtitle</span>
            <input
              value={settings.curatorMotto || ''}
              onChange={(e) => onUpdateSettings({ curatorMotto: e.target.value })}
              placeholder="e.g. Stories I never want to forget."
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            />
          </label>
        </div>

        {/* Region & Active Streaming / Media Subscriptions */}
        <div className="space-y-3 border-t border-[var(--vb-border)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--vb-text)]">Region & Active Subscriptions</h3>
              <p className="text-xs text-[var(--vb-muted)]">
                Save the services you already pay for (India + global platforms) to filter your library with one click.
              </p>
            </div>
            <select
              aria-label="Catalog region"
              value={settings.region || 'IN'}
              onChange={(e) => onUpdateSettings({ region: e.target.value })}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)]"
              style={{ borderRadius: '8px' }}
            >
              <option value="IN">India (IN)</option>
              <option value="US">United States (US)</option>
              <option value="GB">United Kingdom (GB)</option>
              <option value="Global">Global</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {(REGIONAL_PROVIDERS[settings.region || 'IN'] || REGIONAL_PROVIDERS.Global).map((service) => {
              const selected = (settings.activeSubscriptions || []).includes(service);
              return (
                <button
                  key={service}
                  type="button"
                  onClick={() => {
                    const cur = settings.activeSubscriptions || [];
                    const next = selected ? cur.filter((s) => s !== service) : [...cur, service];
                    onUpdateSettings({ activeSubscriptions: next });
                  }}
                  className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {selected ? `✓ ${service}` : service}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Rating Scale + Tactile Surface Texture */}
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--vb-border)] pt-5 lg:grid-cols-2">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--vb-text)]">Signature Rating Scale</span>
              <span className="font-mono-num text-[var(--vb-accent)]">
                Preview: {formatRating(9.2, settings.ratingScale || 'decimal10')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['decimal10', '10-Point Decimal', '9.2 / 10'],
                  ['stars5', '5-Star Classic', '4.5 ★'],
                  ['percent100', '100-Point Critic', '92 / 100'],
                  ['tiers', 'Tier Letters', 'S+ · S · A · B'],
                ] as Array<[RatingScale, string, string]>
              ).map(([val, label, ex]) => {
                const active = (settings.ratingScale || 'decimal10') === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateSettings({ ratingScale: val })}
                    className={`flex flex-col items-start border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '8px' }}
                  >
                    <span className="text-xs font-semibold text-[var(--vb-text)]">{label}</span>
                    <span className="font-mono-num text-[11px] text-[var(--vb-accent)]">{ex}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--vb-text)]">Tactile Surface Texture</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['clean', 'Clean Matte'],
                    ['film-grain', '35mm Grain'],
                    ['paper-grain', 'Archival Paper'],
                  ] as Array<[SurfaceTexture, string]>
                ).map(([val, label]) => {
                  const active = (settings.surfaceTexture || 'clean') === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateSettings({ surfaceTexture: val })}
                      className={`border px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                          : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                      }`}
                      style={{ borderRadius: '8px' }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--vb-text)]">
                Custom Overview Hero Wallpaper
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => heroWallpaperRef.current?.click()}
                  className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Upload still / wallpaper
                </button>
                {settings.customHeroImage && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ customHeroImage: '' })}
                    className="text-xs text-[var(--vb-muted)] hover:text-red-400"
                  >
                    Reset to active world
                  </button>
                )}
                <input
                  ref={heroWallpaperRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleUploadHeroWallpaper}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Active Media Formats + Personal Mood Vocabulary */}
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--vb-border)] pt-5 lg:grid-cols-2">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--vb-text)]">
              Active Media Formats in Library Bar
            </span>
            <p className="text-[11px] text-[var(--vb-muted)]">
              Toggle off formats you don’t track so your workspace stays uncluttered.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {MEDIA_TYPES.map((type) => {
                const hidden = (settings.hiddenMediaTypes || []).includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleHiddenMediaType(type)}
                    className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                      !hidden
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] line-through opacity-55'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--vb-text)]">
              Personal Mood Vocabulary (Completion Stamps)
            </span>
            <form onSubmit={handleAddCustomMood} className="flex gap-2">
              <input
                value={newMoodInput}
                onChange={(e) => setNewMoodInput(e.target.value)}
                placeholder="Add your own mood (e.g. Rainy Sunday, Changed Me)…"
                className="flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              />
              <button
                type="submit"
                className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                style={{ borderRadius: '6px' }}
              >
                Add
              </button>
            </form>
            {(settings.customMoods || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(settings.customMoods || []).map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 border border-[var(--vb-accent)]/50 bg-[var(--vb-accent-soft)] px-2.5 py-0.5 text-xs text-[var(--vb-text)]"
                    style={{ borderRadius: '6px' }}
                  >
                    {m}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          customMoods: (settings.customMoods || []).filter((x) => x !== m),
                        })
                      }
                      aria-label={`Remove mood ${m}`}
                      className="text-[var(--vb-muted)] hover:text-red-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Custom Weighted Rating Rubrics per Format */}
        <div className="space-y-4 border-t border-[var(--vb-border)] pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--vb-text)]">
                <Scale className="h-4 w-4 text-[var(--vb-accent)]" /> Custom Weighted Rating Rubrics
              </h3>
              <p className="mt-0.5 text-xs text-[var(--vb-muted)]">
                Define the exact scoring pillars and weights for each media format. Score any world in its Living Dossier or Completion Stamp to compute its weighted score automatically.
              </p>
              {!modules.rubrics && (
                <p className="mt-1.5 text-xs text-[var(--vb-muted)]">
                  Rubric charts are currently hidden inside world details.{' '}
                  <button
                    type="button"
                    onClick={() => handleToggleModule('rubrics')}
                    className="font-medium text-[var(--vb-accent)] hover:underline"
                  >
                    Turn on Weighted Rating Rubrics
                  </button>
                </p>
              )}
            </div>
            {settings.ratingRubrics?.[rubricType] && (
              <button
                type="button"
                onClick={handleResetRubric}
                className="inline-flex items-center gap-1 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset {rubricType} default
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MEDIA_TYPES.map((t) => {
              const active = rubricType === t;
              const customized = Boolean(settings.ratingRubrics?.[t]);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRubricType(t)}
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {t}
                  {customized ? ' *' : ''}
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/60" style={{ borderRadius: '8px' }}>
            {activeRubric.map((criterion) => {
              const sharePct = totalRubricWeight > 0 ? Math.round((criterion.weight / totalRubricWeight) * 100) : 0;
              return (
                <div key={criterion.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--vb-text)]">{criterion.label}</p>
                    <p className="font-mono-num text-[11px] text-[var(--vb-muted)]">
                      {sharePct}% of final {rubricType.toLowerCase()} score
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1" aria-label={`Weight for ${criterion.label}`}>
                      {[1, 2, 3, 4, 5].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleUpdateCriterionWeight(criterion.id, w)}
                          className={`h-7 w-7 border font-mono-num text-[11px] font-medium transition-colors ${
                            criterion.weight === w
                              ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                              : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                          }`}
                          style={{ borderRadius: '6px' }}
                        >
                          {w}×
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCriterion(criterion.id)}
                      disabled={activeRubric.length <= 1}
                      aria-label={`Remove ${criterion.label}`}
                      className="p-1.5 text-[var(--vb-muted)] hover:text-red-400 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddCriterion} className="flex flex-wrap items-center gap-2">
            <input
              value={newCriterionLabel}
              onChange={(e) => setNewCriterionLabel(e.target.value)}
              placeholder={`Add ${rubricType} pillar (e.g. Cinematography, Ending, Worldbuilding)…`}
              className="min-w-[220px] flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
            <select
              value={newCriterionWeight}
              onChange={(e) => setNewCriterionWeight(Number(e.target.value))}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 font-mono-num text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            >
              <option value={1}>Weight 1×</option>
              <option value={2}>Weight 2×</option>
              <option value={3}>Weight 3×</option>
              <option value={4}>Weight 4×</option>
              <option value={5}>Weight 5×</option>
            </select>
            <button
              type="submit"
              disabled={!newCriterionLabel.trim() || activeRubric.length >= 8}
              className="inline-flex items-center gap-1 bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)] disabled:opacity-40 whitespace-nowrap"
              style={{ borderRadius: '6px' }}
            >
              <Plus className="h-3.5 w-3.5" /> Add pillar
            </button>
          </form>
        </div>
      </section>
      )}

      {activeTab === 'appearance' && (
        <div className="space-y-8">
      {/* 6 Distinct Layout Architectures */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            Layout Architecture
            <HelpTip text="Switch between 6 completely different app shells (sidebar, top navigation, gallery, editorial journal, hub, or command desk)." />
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Six genuinely distinct shells that reshape navigation chrome and your Overview rhythm—also switchable anytime via ⌘K.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LAYOUT_MODES.map(({ id, name, desc, icon: Icon }) => {
            const active = settings.layoutMode === id;
            return (
              <button
                key={id}
                onClick={() => onUpdateSettings({ layoutMode: id })}
                className={`flex flex-col gap-2.5 border p-5 text-left transition-colors ${
                  active
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                    : 'border-[var(--vb-border)] bg-[var(--vb-surface)] hover:border-[var(--vb-border-strong)]'
                }`}
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="flex items-center justify-between">
                  <Icon className="h-5 w-5 text-[var(--vb-accent)]" />
                  {active && (
                    <span className="font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-accent)] uppercase">
                      Active
                    </span>
                  )}
                </div>
                <p className="font-display text-lg font-semibold text-[var(--vb-text)]">{name}</p>
                <p className="text-xs leading-relaxed text-[var(--vb-muted)]">{desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Theme Gallery */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            Color Themes
            <HelpTip text="Pick a built-in dark or daylight palette, then fine-tune any individual color or highlight ring inside Total Customization Studio below." />
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">Six dark and daylight palettes crafted for readability.</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {THEME_LIST.map((theme) => {
            const active = settings.theme === theme.id;
            return (
              <button
                key={theme.id}
                onClick={() => onUpdateSettings({ theme: theme.id })}
                className={`flex flex-col gap-3 border p-4 text-left transition-colors ${
                  active
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-surface)]'
                    : 'border-[var(--vb-border)] bg-[var(--vb-surface)] hover:border-[var(--vb-border-strong)]'
                }`}
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div
                  className="flex h-12 w-full items-center justify-between px-3 border"
                  style={{
                    backgroundColor: theme.bg,
                    borderColor: theme.borderStrong,
                    borderRadius: '8px',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-5 w-5 rounded"
                      style={{ backgroundColor: theme.surface, border: `1px solid ${theme.borderStrong}` }}
                    />
                    <span className="h-5 w-5 rounded" style={{ backgroundColor: theme.accent }} />
                  </div>
                  <span className="text-[11px] font-medium" style={{ color: theme.text }}>
                    Aa
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--vb-text)]">
                    {theme.name}
                    {active ? ' · Active' : ''}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--vb-muted)]">{theme.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Kodi-Grade Theme Workshop */}
      <section
        className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vb-border)] pb-4">
          <div>
            <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
              <Palette className="h-5 w-5 text-[var(--vb-accent)]" /> Theme & Skin Workshop
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Dial in any custom accent color, corner geometry, hero backdrop intensity, and exportable skin presets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportSkinPreset}
              className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <Download className="h-3.5 w-3.5" /> Export skin
            </button>
            <button
              onClick={() => skinImportRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <Upload className="h-3.5 w-3.5" /> Import skin
            </button>
            <input ref={skinImportRef} type="file" accept=".json,application/json" hidden onChange={handleImportSkinPreset} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--vb-text)]">Accent Color</h3>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--vb-muted)]">
                <span>Custom picker</span>
                <input
                  type="color"
                  value={settings.accent !== 'auto' && /^#[0-9a-fA-F]{6}$/.test(settings.accent) ? settings.accent : '#d9a441'}
                  onChange={(e) => onUpdateSettings({ accent: e.target.value })}
                  className="h-6 w-8 cursor-pointer border border-[var(--vb-border-strong)] bg-transparent p-0"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_SWATCHES.map((sw) => {
                const active = settings.accent === sw.id;
                return (
                  <button
                    key={sw.id}
                    onClick={() => onUpdateSettings({ accent: sw.id })}
                    className={`inline-flex items-center gap-2 border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
                        : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    {sw.hex && (
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sw.hex }} aria-hidden="true" />
                    )}
                    {sw.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--vb-text)]">Narrative Voice</h3>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['reflective', 'Reflective'],
                  ['playful', 'Playful'],
                  ['minimal', 'Minimal'],
                  ['off', 'Off'],
                ] as Array<[NarrativeTone, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => onUpdateSettings({ tone: val })}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.tone === val
                      ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                      : 'border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--vb-text)]">Poster & Card Corner Radius</span>
                <span className="font-mono-num text-[var(--vb-accent)]">
                  {settings.customRadiusPx ?? 12}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={settings.customRadiusPx ?? 12}
                onChange={(e) => {
                  const px = Number(e.target.value);
                  const shape: CardShape = px <= 5 ? 'sharp' : px >= 17 ? 'rounded' : 'soft';
                  onUpdateSettings({ customRadiusPx: px, cardShape: shape });
                }}
                className="w-full accent-[var(--vb-accent)]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--vb-text)]">Cinematic Hero Backdrop Intensity</span>
                <span className="font-mono-num text-[var(--vb-accent)]">
                  {settings.backdropOpacity ?? 28}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={settings.backdropOpacity ?? 28}
                onChange={(e) => onUpdateSettings({ backdropOpacity: Number(e.target.value) })}
                className="w-full accent-[var(--vb-accent)]"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--vb-text)]">Typography, Density & Sensory</h3>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['editorial', 'Editorial Serif'],
                  ['modern', 'Modern Sans'],
                  ['archival', 'Classic Archival'],
                ] as Array<[FontStyle, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => onUpdateSettings({ fontStyle: val })}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.fontStyle === val
                      ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                      : 'border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                  }`}
                  style={{ borderRadius: '6px' }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="space-y-1.5">
                  <span className="block font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                    Poster Size
                  </span>
                  <div className="flex gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
                    {([
                      ['small', 'Small'],
                      ['medium', 'Medium'],
                      ['large', 'Large'],
                      ['xlarge', 'Extra Large'],
                    ] as Array<[PosterSize, string]>).map(([sz, label]) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onUpdateSettings({ posterSize: sz })}
                        className={`px-2.5 py-1 text-xs font-medium ${
                          settings.posterSize === sz
                            ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                            : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                    Text Size
                  </span>
                  <div className="flex gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
                    {([
                      ['compact', 'Compact'],
                      ['default', 'Default'],
                      ['large', 'Large'],
                      ['xlarge', 'XL'],
                    ] as Array<[TextScale, string]>).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateSettings({ textScale: val })}
                        className={`px-2.5 py-1 text-xs font-medium ${
                          (settings.textScale || 'default') === val
                            ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                            : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                    Display Width
                  </span>
                  <div className="flex gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
                    {([
                      ['standard', 'Standard'],
                      ['wide', 'Wide'],
                      ['theater', 'Full Theater'],
                    ] as Array<[DisplayScale, string]>).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateSettings({ displayScale: val })}
                        className={`px-2.5 py-1 text-xs font-medium ${
                          (settings.displayScale || 'standard') === val
                            ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                            : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                    Spacing
                  </span>
                  <div className="flex gap-1 bg-[var(--vb-surface-2)] p-1" style={{ borderRadius: '8px' }}>
                    {(['compact', 'cozy', 'spacious'] as DensityMode[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onUpdateSettings({ density: d })}
                        className={`px-2.5 py-1 text-xs font-medium capitalize ${
                          settings.density === d
                            ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                            : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div
                className="flex gap-1 bg-[var(--vb-surface-2)] p-1"
                style={{ borderRadius: '8px' }}
                title="Choose whether thumbnails keep their true natural shape (landscape/square/portrait) or crop into uniform boxes."
              >
                {(
                  [
                    ['natural', 'Natural ratio'],
                    ['uniform', 'Uniform crop'],
                  ] as const
                ).map(([fit, label]) => {
                  const active = (settings.posterFit ?? 'natural') === fit;
                  return (
                    <button
                      key={fit}
                      onClick={() => onUpdateSettings({ posterFit: fit })}
                      className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        active
                          ? 'bg-[var(--vb-surface)] text-[var(--vb-accent)]'
                          : 'text-[var(--vb-muted)]'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-xs text-[var(--vb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.chameleonAtmosphere !== false}
                  onChange={(e) => onUpdateSettings({ chameleonAtmosphere: e.target.checked })}
                />
                <span>Chameleon cover-art atmosphere</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--vb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.soundEffects !== false}
                  onChange={(e) => onUpdateSettings({ soundEffects: e.target.checked })}
                />
                <span>Subtle unlock & stamp chimes</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--vb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                />
                <span>Reduce 3D & transition motion</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--vb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.couchMode)}
                  onChange={(e) => onUpdateSettings({ couchMode: e.target.checked })}
                />
                <span className="inline-flex items-center gap-1.5">
                  <Gamepad2 className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Couch & Gamepad navigation
                </span>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Card Layout & Natural Hover Experience (moved here so pages stay clean & uncluttered) */}
      <section
        className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">
            Poster Layout & Hover Experience
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Applies cleanly across both Discover and My Library — keeps browsing toolbars minimal and uncluttered.
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Default Poster Layout Style</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['adaptive-bento', 'Adaptive Mixed', 'Automatically adapts each card to its real poster shape (landscape, square, or portrait) with zero cropping.'],
                ['uniform-grid', 'Uniform Grid', 'Crisp row-by-row grid with consistent column rhythm.'],
                ['list', 'Details List', 'Editorial rows with poster, creator, synopsis, and quick actions.'],
                ['table', 'Compact Table', 'Sortable high-density spreadsheet view for fast scanning.'],
              ] as Array<[PosterLayoutStyle, string, string]>
            ).map(([val, label, desc]) => {
              const active = (settings.posterLayout ?? 'adaptive-bento') === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateSettings({ posterLayout: val })}
                  className={`flex flex-col gap-1.5 border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/60 hover:border-[var(--vb-border-strong)]'
                  }`}
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--vb-text)]">{label}</span>
                    {active && (
                      <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--vb-muted)]">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--vb-border)] pt-5">
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Card Hover Animation</h3>
          <p className="text-xs text-[var(--vb-muted)]">
            Zero forced poster zooming — choose how cards respond when you rest your pointer on them.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['spotlight', 'Spotlight Pane', 'Calm upward glide plus a wide floating preview pane showing synopsis, rating, and quick actions.'],
                ['trailer', 'Trailer Preview', 'Non-blocking corner preview that plays muted trailers for Games, Anime, Movies & TV (spotlight art for books, manga & comics).'],
                ['sheen', 'Warm Sheen', 'Gentle lift, warm accent rim, and a smooth diagonal light sweep across the poster surface.'],
                ['quiet', 'Quiet & Still', 'Zero hover movement — crisp border focus only for ultra-calm browsing.'],
              ] as Array<[CardHoverStyle, string, string]>
            ).map(([val, label, desc]) => {
              const active = (settings.hoverStyle ?? 'spotlight') === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateSettings({ hoverStyle: val })}
                  className={`flex flex-col gap-1.5 border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/60 hover:border-[var(--vb-border-strong)]'
                  }`}
                  style={{ borderRadius: 'var(--vb-radius)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--vb-text)]">{label}</span>
                    {active && (
                      <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--vb-muted)]">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <EverythingCustomPanel
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onNotify={(ok, text) => setStatusMessage({ ok, text })}
      />
        </div>
      )}

      {activeTab === 'data' && (
        <div className="space-y-8">
      {/* Zero-Friction Smart Importers (No API Keys, No Phone Numbers) */}
      <section
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <FileUp className="h-5 w-5 text-[var(--vb-accent)]" /> Zero-Friction Smart Importers
          </h2>
          <p className="mt-1 text-xs text-[var(--vb-muted)]">
            Drop an export from <strong>Vastbound JSON / CSV</strong>, <strong>Anime-Planet JSON</strong>, <strong>Letterboxd</strong>, <strong>IMDb</strong>,{' '}
            <strong>Trakt</strong>, <strong>Simkl</strong>, <strong>Goodreads</strong>, <strong>The StoryGraph</strong>,{' '}
            <strong>Backloggd / HLTB</strong>, <strong>Steam JSON/CSV</strong>, <strong>Playnite JSON</strong>,{' '}
            <strong>MyAnimeList XML</strong>, <strong>AniList JSON</strong>, <strong>Tachiyomi / Mihon Backup</strong>,{' '}
            <strong>Comic CSV</strong>, <strong>Spotify / Last.fm CSV</strong>, <strong>Yamtrack JSON</strong>, or a{' '}
            <strong>plain-text / Markdown list</strong>. Vastbound auto-detects the format and merges cleanly with zero duplicates.
          </p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingImport(true);
          }}
          onDragLeave={() => setDraggingImport(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingImport(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleSmartImportFile(file);
          }}
          onClick={() => smartImportRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed p-7 text-center transition-colors ${
            draggingImport
              ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
              : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/60 hover:border-[var(--vb-accent)]'
          }`}
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Upload className="h-6 w-6 text-[var(--vb-accent)]" />
          <p className="text-sm font-semibold text-[var(--vb-text)]">
            Drop your export file here, or click to choose
          </p>
          <p className="text-xs text-[var(--vb-muted)]">
            Accepts .csv, .xml, .json, .txt, and .md exports · Parsed 100% locally in your browser
          </p>
          <input
            ref={smartImportRef}
            type="file"
            accept=".csv,.xml,.json,.txt,.md,text/csv,application/xml,text/xml,application/json,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleSmartImportFile(f);
            }}
          />
        </div>

        {importPreview && (
          <div
            className="space-y-3 border border-[var(--vb-accent)] bg-[var(--vb-surface-2)] p-4"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-[var(--vb-accent)] uppercase">
                  Detected: {importPreview.sourceLabel}
                </p>
                <p className="text-sm font-semibold text-[var(--vb-text)]">
                  Ready to merge {importPreview.candidates.length} titles ({importPreview.newCount} new ·{' '}
                  {importPreview.mergeCount} existing updated)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setImportPreview(null)}
                  className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleCommitSmartImport}
                  className="bg-[var(--vb-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                  style={{ borderRadius: '6px' }}
                >
                  Merge into archive
                </button>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto divide-y divide-[var(--vb-border)] text-xs">
              {importPreview.candidates.slice(0, 12).map((c, idx) => (
                <div key={`${c.title}-${idx}`} className="flex items-center justify-between py-1.5">
                  <span className="truncate font-medium text-[var(--vb-text)]">
                    {c.title}{' '}
                    <span className="text-[var(--vb-muted)]">
                      ({c.type}
                      {c.year ? ` · ${c.year}` : ''})
                    </span>
                  </span>
                  <span className="font-mono-num shrink-0 text-[var(--vb-muted)]">
                    {c.status}
                    {c.rating !== null ? ` · ${c.rating}/10` : ''}
                  </span>
                </div>
              ))}
              {importPreview.candidates.length > 12 && (
                <p className="pt-2 text-[11px] text-[var(--vb-muted)]">
                  + {importPreview.candidates.length - 12} more titles ready to merge…
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <ProfileImportCard
        state={state}
        onPreviewReady={(report) => setImportPreview(report)}
        onNotify={(ok, text) => setStatusMessage({ ok, text })}
      />
        </div>
      )}

      {activeTab === 'selfhost' && (
      <div className="space-y-4">
        {!modules.selfHost && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-4 py-3 text-xs"
            style={{ borderRadius: '8px' }}
          >
            <span className="text-[var(--vb-muted)]">
              Self-Host mode is currently switched off in Your Setup, though all Jellyfin & Docker tools remain ready below.
            </span>
            <button
              type="button"
              onClick={() => handleToggleModule('selfHost')}
              className="font-semibold text-[var(--vb-accent)] hover:underline whitespace-nowrap"
            >
              Mark Self-Host active
            </button>
          </div>
        )}
      {/* Self-Hosting on Ubuntu + Canonical Jellyfin Webhook Sync */}
      <section
        className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
              <Server className="h-5 w-5 text-[var(--vb-accent)]" /> Self-Host & Jellyfin Webhook Sync
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Built to run right beside Jellyfin on your Ubuntu server via Docker Compose. Inbound plays update your
              single canonical library directly—eliminating dual-library sync gaps.
            </p>
          </div>
          <button
            onClick={handleTestJellyfinWebhook}
            disabled={testingJellyfin}
            className="inline-flex items-center gap-1.5 border border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--vb-accent)] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <Radio className="h-3.5 w-3.5" />
            {testingJellyfin ? 'Syncing…' : 'Simulate Jellyfin play'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4" style={{ borderRadius: '8px' }}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--vb-text)]">Jellyfin Webhook Plugin URL</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopy(JELLYFIN_WEBHOOK_TEMPLATE, 'Jellyfin JSON template')}
                  className="inline-flex items-center gap-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)] whitespace-nowrap"
                >
                  <Copy className="h-3 w-3" /> JSON template
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(effectiveWebhookUrl, 'Jellyfin webhook URL')}
                  className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                >
                  <Copy className="h-3 w-3" /> Copy URL
                </button>
              </div>
            </div>
            <code className="block break-all font-mono-num text-[11px] text-[var(--vb-muted)]">
              {effectiveWebhookUrl}
            </code>
            <p className="text-[11px] text-[var(--vb-muted)]">
              In Jellyfin → Dashboard → Plugins → Webhook, enable <strong>Playback Stop</strong> and{' '}
              <strong>User Data Saved</strong> with the JSON template above. Syncs directly into active vault{' '}
              <code className="text-[var(--vb-text)]">{activeVaultId}</code>.
            </p>
          </div>

          <div className="space-y-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4" style={{ borderRadius: '8px' }}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--vb-text)]">Ubuntu Docker Launch</span>
              <button
                type="button"
                onClick={() => handleCopy('docker compose up -d --build', 'Docker command')}
                className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline whitespace-nowrap"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
            <code className="block font-mono-num text-[11px] text-[var(--vb-accent)]">
              docker compose up -d --build
            </code>
            <p className="text-[11px] text-[var(--vb-muted)]">
              Uses the included <code>Dockerfile</code>, <code>docker-compose.yml</code>, and <code>SELF_HOST_UBUNTU.md</code>{' '}
              with persistent volume <code>./vastbound-data</code> and <code>host.docker.internal</code> access to Jellyfin.
            </p>
          </div>
        </div>

        {/* One-Click Jellyfin Library Pull */}
        <form
          onSubmit={handlePullJellyfinLibrary}
          className="grid grid-cols-1 gap-3 border-t border-[var(--vb-border)] pt-4 md:grid-cols-[1fr_1fr_auto]"
        >
          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>One-click Jellyfin Server URL (LAN or Docker host)</span>
            <input
              value={jfServerUrl}
              onChange={(e) => setJfServerUrl(e.target.value)}
              placeholder="http://192.168.1.50:8096"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </label>
          <label className="space-y-1 text-xs text-[var(--vb-muted)]">
            <span>Jellyfin API Key (used once, never stored)</span>
            <input
              type="password"
              value={jfApiKey}
              onChange={(e) => setJfApiKey(e.target.value)}
              placeholder="Paste from Jellyfin → Dashboard → API Keys"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={pullingJellyfin || !jfApiKey.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-90 disabled:opacity-45 whitespace-nowrap"
              style={{ borderRadius: '6px' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pullingJellyfin ? 'animate-spin' : ''}`} />
              {pullingJellyfin ? 'Pulling…' : 'Pull Jellyfin library'}
            </button>
          </div>
        </form>
      </section>

      {/* Universal Live Playback & Playtime Tracking Hub */}
      <section
        className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <Radio className="h-5 w-5 text-[var(--vb-accent)]" /> Live Playback & Playtime Tracking
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Track exact watch progress (e.g. Season 1 watched, S2E1 at 42%) and game playtime hours across every platform.
            Local media servers (Plex, Jellyfin, Kodi) and launcher scripts can push live events directly to the webhook below,
            while streaming services without open personal APIs can be logged directly on any card or imported from exports.
          </p>
        </div>

        <div className="space-y-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4" style={{ borderRadius: '8px' }}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--vb-text)]">Universal Scrobble Webhook Endpoint</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    JSON.stringify(
                      {
                        title: 'Stranger Things',
                        type: 'TV',
                        source: 'Netflix',
                        state: 'watching',
                        season: 2,
                        episode: 1,
                        episodeProgressPct: 42,
                        markPreviousSeasonsWatched: true,
                      },
                      null,
                      2
                    ),
                    'Scrobble JSON example'
                  )
                }
                className="inline-flex items-center gap-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              >
                <Copy className="h-3 w-3" /> Example payload
              </button>
              <button
                type="button"
                onClick={() => handleCopy(`${window.location.origin}/api/tracking/scrobble?vault=${activeVaultId}`, 'Scrobble webhook URL')}
                className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline"
              >
                <Copy className="h-3 w-3" /> Copy URL
              </button>
            </div>
          </div>
          <code className="block break-all font-mono-num text-[11px] text-[var(--vb-muted)]">
            POST {window.location.origin}/api/tracking/scrobble?vault={activeVaultId}
          </code>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {TRACKING_PLATFORM_GROUPS.map((group) => (
            <div
              key={group.category}
              className="space-y-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/40 p-3.5"
              style={{ borderRadius: '8px' }}
            >
              <h3 className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                {group.category}
              </h3>
              <p className="text-[11px] leading-relaxed text-[var(--vb-muted)]">
                {group.platforms.join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </section>
      </div>
      )}

      {activeTab === 'data' && (
      <div className="space-y-6">
      {/* Data Vault & Verified Backups */}
      <section
        className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">
              Data Vault & Portable Backups
            </h2>
            <p className="mt-1 text-xs text-[var(--vb-muted)]">
              Full backups include <strong>everything</strong>: library, sessions, Life Eras, Goals, Trophy rules,
              themes, modules, extensions, custom fields, rubrics, curator profile, and trophy media. Stored locally in
              IndexedDB with rolling snapshots{serverVaultSynced ? ' and atomically synced to your server vault.' : '.'}
            </p>
          </div>
          {settings.lastBackupAt && (
            <span className="font-mono-num text-xs text-[var(--vb-muted)]">
              Last exported: {settings.lastBackupAt.slice(0, 10)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleDownloadJsonBackup}
            className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
            style={{ borderRadius: '8px' }}
          >
            <Download className="h-3.5 w-3.5" /> Backup everything (SHA-256 JSON)
          </button>
          <button
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
            style={{ borderRadius: '8px' }}
          >
            <Upload className="h-3.5 w-3.5" /> Restore full backup (JSON)
          </button>
          <button
            onClick={() => verifyInputRef.current?.click()}
            className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
            style={{ borderRadius: '8px' }}
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Verify backup file
          </button>
          <button
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
            style={{ borderRadius: '8px' }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
            style={{ borderRadius: '8px' }}
          >
            <Upload className="h-3.5 w-3.5" /> Import CSV (Yamtrack / Floppy)
          </button>

          <input ref={jsonInputRef} type="file" accept=".json,application/json" hidden onChange={handleRestoreJson} />
          <input ref={verifyInputRef} type="file" accept=".json,application/json" hidden onChange={handleVerifyJsonOnly} />
          <input ref={csvInputRef} type="file" accept=".csv,text/csv" hidden onChange={handleImportCsv} />
        </div>

        {/* Auto-Backup Schedule */}
        <div
          className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--vb-text)]">
                <RefreshCw className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                <span>Automatic backups</span>
              </div>
              <p className="text-[11px] text-[var(--vb-muted)]">
                Automatically saves rolling recovery snapshots (library + all settings & personalizations) on schedule.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--vb-text)]">
                <input
                  type="checkbox"
                  checked={settings.autoBackupEnabled !== false}
                  onChange={(e) => onUpdateSettings({ autoBackupEnabled: e.target.checked })}
                  className="accent-[var(--vb-accent)]"
                />
                Enabled
              </label>
              <select
                value={settings.autoBackupInterval || 'daily'}
                disabled={settings.autoBackupEnabled === false}
                onChange={(e) => onUpdateSettings({ autoBackupInterval: e.target.value as AutoBackupInterval })}
                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)] disabled:opacity-50"
                style={{ borderRadius: '6px' }}
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
              <button
                onClick={handleTakeSnapshotNow}
                className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                <History className="h-3.5 w-3.5" /> Snapshot now
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--vb-border)] pt-2.5 text-[11px]">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--vb-muted)]">
              <input
                type="checkbox"
                checked={Boolean(settings.autoBackupDownload)}
                disabled={settings.autoBackupEnabled === false}
                onChange={(e) => onUpdateSettings({ autoBackupDownload: e.target.checked })}
                className="accent-[var(--vb-accent)]"
              />
              Also auto-download a SHA-256 verified <code className="text-[var(--vb-text)]">.json</code> file on schedule
            </label>
            <span className="font-mono-num text-[var(--vb-muted)]">
              {settings.lastAutoBackupAt
                ? `Last auto-backup: ${settings.lastAutoBackupAt.slice(0, 16).replace('T', ' ')}`
                : 'No auto-backup recorded yet'}
            </span>
          </div>
        </div>

        {/* Rolling Local Recovery Snapshots (with individual & bulk delete) */}
        <div className="space-y-2.5 border-t border-[var(--vb-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--vb-text)]">
              <History className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
              <span>Rolling local recovery snapshots ({snapshots.length}/12)</span>
            </div>
            {snapshots.length > 0 && !confirmClearSnapshots && (
              <button
                onClick={() => setConfirmClearSnapshots(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" /> Delete all snapshots
              </button>
            )}
            {confirmClearSnapshots && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-red-400">Delete all {snapshots.length} snapshots?</span>
                <button
                  onClick={handleClearAllSnapshots}
                  className="bg-red-600 px-2.5 py-1 font-semibold text-white"
                  style={{ borderRadius: '5px' }}
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClearSnapshots(false)}
                  className="px-1.5 py-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {snapshots.length === 0 ? (
            <p className="text-xs text-[var(--vb-muted)]">
              No recovery snapshots stored for this vault yet. Snapshots are created automatically on key edits or via auto-backup.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs"
                  style={{ borderRadius: '6px' }}
                >
                  <span className="font-mono-num text-[var(--vb-muted)] truncate">
                    {snap.savedAt.slice(0, 16).replace('T', ' ')} · {snap.itemCount} worlds · {snap.sessionCount} sessions
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleRestoreSnapshot(snap.id)}
                      className="font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                    >
                      Restore
                    </button>
                    <button
                      onClick={() => handleDeleteSnapshot(snap.id)}
                      title="Delete snapshot"
                      aria-label={`Delete snapshot from ${snap.savedAt.slice(0, 16).replace('T', ' ')}`}
                      className="text-[var(--vb-muted)] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reset Zone */}
        <div className="space-y-3 border-t border-[var(--vb-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={onResetToDemo}
              className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Load curated demo universe
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {!confirmClear ? (
                <button
                  onClick={() => {
                    setConfirmFactoryReset(false);
                    setConfirmClear(true);
                  }}
                  className="inline-flex items-center gap-1.5 border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                  style={{ borderRadius: '8px' }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear library only
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-amber-400">Clear worlds & sessions (keep settings)?</span>
                  <button
                    onClick={() => {
                      onStartCleanLibrary();
                      setConfirmClear(false);
                    }}
                    className="bg-amber-600 px-3 py-1.5 font-semibold text-white"
                    style={{ borderRadius: '6px' }}
                  >
                    Confirm
                  </button>
                  <button onClick={() => setConfirmClear(false)} className="px-2 py-1.5 text-[var(--vb-muted)]">
                    Cancel
                  </button>
                </div>
              )}

              {!confirmFactoryReset && (
                <button
                  onClick={() => {
                    setConfirmClear(false);
                    setConfirmFactoryReset(true);
                  }}
                  className="inline-flex items-center gap-1.5 border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
                  style={{ borderRadius: '8px' }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Factory reset everything
                </button>
              )}
            </div>
          </div>

          {confirmFactoryReset && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 border border-red-500/40 bg-red-500/10 p-3.5 text-xs"
              style={{ borderRadius: '8px' }}
            >
              <div className="space-y-0.5 text-red-200">
                <p className="font-semibold text-red-300">Permanently erase everything?</p>
                <p className="text-[11px] text-red-200/80">
                  Wipes your library, sessions, secondary vaults, settings, themes, extensions, custom rubrics,
                  goals, Life Eras, rolling recovery snapshots, and poster cache. Download a JSON backup first if you
                  want to keep anything.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  disabled={resettingAll}
                  onClick={async () => {
                    setResettingAll(true);
                    try {
                      await onFactoryResetEverything();
                      setSnapshots([]);
                      setConfirmFactoryReset(false);
                      setStatusMessage({
                        ok: true,
                        text: 'Factory reset complete — everything has been reset to a clean slate.',
                      });
                    } finally {
                      setResettingAll(false);
                    }
                  }}
                  className="bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                  style={{ borderRadius: '6px' }}
                >
                  {resettingAll ? 'Resetting…' : 'Erase everything'}
                </button>
                <button
                  disabled={resettingAll}
                  onClick={() => setConfirmFactoryReset(false)}
                  className="px-2 py-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Optional Standalone App Install (tucked calmly out of main navigation chrome) */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="space-y-1 max-w-xl">
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">
            Optional: Install as a standalone app
          </h3>
          <p className="text-xs leading-relaxed text-[var(--vb-muted)]">
            Totally optional—Vastbound works normally in your browser tab. If you self-host on your own domain or LAN, installing it lets you open Vastbound in its own window with offline caching.
          </p>
        </div>
        <PWAInstallButton />
      </section>
      </div>
      )}

      {activeTab === 'extensions' && (
        <div className="space-y-8">
          <section
            className="space-y-5 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6 sm:p-7"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
                  Live Metadata Sources & Optional .env Keys
                  <HelpTip text="Built-in sources work without any keys. Optional provider keys stay strictly inside your server .env file or Docker Compose environment—never inside the browser—so secret keys can never be leaked from client code." />
                </h2>
                <p className="max-w-3xl text-xs leading-relaxed text-[var(--vb-muted)]">
                  All built-in sources below work keyless out of the box. For security, optional API keys cannot be entered,
                  viewed, or edited inside the browser UI—set them in your server&apos;s <code>.env</code> file (or Docker
                  Compose environment) and restart. A green dot means active; a red dot means not configured yet.
                </p>
              </div>
              {sourceStatus && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const lines = [
                        '# Optional Vastbound server-side API keys (leave blank any you do not need)',
                        ...sourceStatus.optionalEnvKeys.map(
                          (k) => `# ${k.label} (${k.formats})\n${k.envVar}=`
                        ),
                      ].join('\n\n');
                      const blob = new Blob([lines + '\n'], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = '.env.example';
                      a.click();
                      URL.revokeObjectURL(url);
                      setStatusMessage({ ok: true, text: 'Downloaded ready-to-fill .env.example template.' });
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 bg-[var(--vb-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-95"
                    style={{ borderRadius: '8px' }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download .env file
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        sourceStatus.optionalEnvKeys.map((k) => `${k.envVar}=`).join('\n'),
                        '.env key template'
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Copy className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                    Copy .env
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `environment:\n${sourceStatus.optionalEnvKeys.map((k) => `  - ${k.envVar}=`).join('\n')}`,
                        'Docker Compose environment block'
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Copy className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                    Copy Docker YAML
                  </button>
                  <button
                    type="button"
                    disabled={refreshingSources}
                    onClick={() => void refreshSourceStatus(true)}
                    className="inline-flex shrink-0 items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] disabled:opacity-50"
                    style={{ borderRadius: '8px' }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingSources ? 'animate-spin' : ''}`} />
                    Re-check status
                  </button>
                </div>
              )}
            </div>

            {/* Super-simple 3-step visual guide */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/40 p-3.5 text-xs" style={{ borderRadius: '10px' }}>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-accent)]">
                  Step 1 · Grab a free key
                </p>
                <p className="leading-relaxed text-[var(--vb-muted)]">
                  Optional! Click any <strong className="text-[var(--vb-text)]">Get key →</strong> link below only for the extra providers you want.
                </p>
              </div>
              <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/40 p-3.5 text-xs" style={{ borderRadius: '10px' }}>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-accent)]">
                  Step 2 · Paste into .env
                </p>
                <p className="leading-relaxed text-[var(--vb-muted)]">
                  Click <strong className="text-[var(--vb-text)]">Download .env file</strong> (rename to <code>.env</code>) or copy a single line, then paste your key right after <code>=</code>.
                </p>
              </div>
              <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/40 p-3.5 text-xs" style={{ borderRadius: '10px' }}>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-accent)]">
                  Step 3 · Restart & confirm
                </p>
                <p className="leading-relaxed text-[var(--vb-muted)]">
                  Restart the server (or <code>docker compose up -d</code>) and click <strong className="text-[var(--vb-text)]">Re-check status</strong> to see the dot turn green.
                </p>
              </div>
            </div>

            {sourceStatus ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-accent)]">
                    Active Keyless Sources ({sourceStatus.keylessSources.length})
                    <HelpTip text="These free catalogs work automatically with zero API keys or setup." />
                  </h3>
                  <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50" style={{ borderRadius: '10px' }}>
                    {sourceStatus.keylessSources.map((src) => (
                      <div key={src.name} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <span className="flex min-w-0 items-center gap-2.5 font-medium text-[var(--vb-text)]">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]" aria-hidden="true" />
                          <span className="truncate">{src.name}</span>
                        </span>
                        <span className="truncate text-right text-[11px] text-[var(--vb-muted)]">
                          {src.formats.join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-accent)]">
                    Optional Server-Side .env Keys
                    <HelpTip text="Click Copy next to any variable name to copy e.g. TMDB_API_KEY=, paste it into your server .env file (or Docker Compose environment), add your key after '=', and restart." />
                  </h3>
                  <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50" style={{ borderRadius: '10px' }}>
                    {sourceStatus.optionalEnvKeys.map((k) => (
                      <div key={k.envVar} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="flex flex-wrap items-center gap-2 font-semibold text-[var(--vb-text)]">
                            <span>{k.label}</span>
                            <code className="font-mono-num text-[11px] font-normal text-[var(--vb-muted)]">
                              {k.envVar}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleCopy(`${k.envVar}=`, `${k.envVar} line`)}
                              title={`Copy ${k.envVar}=`}
                              aria-label={`Copy ${k.envVar}=`}
                              className="inline-flex items-center gap-1 text-[10.5px] font-normal text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            {k.signupUrl && (
                              <a
                                href={k.signupUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[var(--vb-accent)] hover:underline"
                              >
                                Get key <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </p>
                          <p className="text-[11px] text-[var(--vb-muted)]">{k.formats}</p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 font-mono-num text-[11px] font-medium ${
                            k.configured ? 'text-emerald-400' : 'text-red-400'
                          }`}
                          title={
                            k.configured
                              ? `${k.envVar} is set on the server`
                              : `Set ${k.envVar} in your server .env file and restart`
                          }
                        >
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              k.configured
                                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                                : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'
                            }`}
                            aria-hidden="true"
                          />
                          {k.configured ? 'Active' : 'Not configured'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--vb-muted)]">Loading source status…</p>
            )}
          </section>

          <LayeredCustomizationPanel
            settings={settings}
            activeVaultId={activeVaultId}
            onUpdateSettings={onUpdateSettings}
            onNotify={(ok, text) => setStatusMessage({ ok, text })}
          />
        </div>
      )}

      {activeTab === 'security' && (
        <div className="space-y-8">
          <section
            className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6 sm:p-7"
            style={{ borderRadius: 'var(--vb-radius)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="flex items-center gap-2.5 font-display text-xl font-semibold text-[var(--vb-text)]">
                  <Lock className="h-5 w-5 text-[var(--vb-accent)]" />
                  Account & Security
                </h2>
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--vb-muted)]">
                  Protect your archive with a local username and password. Once enabled, repeat visits sign you in
                  automatically and expire 48 hours after your last visit. Passwords are stored salted and hashed on
                  the server.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-2 border px-3 py-1.5 font-mono-num text-[11px] font-medium ${
                  authStatus?.configured
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)]'
                }`}
                style={{ borderRadius: '8px' }}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    authStatus?.configured ? 'bg-emerald-400' : 'bg-[var(--vb-muted)]'
                  }`}
                />
                {authStatus?.configured ? 'Login lock active' : 'Open local mode'}
              </span>
            </div>

            {!authStatus?.configured ? (
              <form
                className="max-w-md space-y-5 border-t border-[var(--vb-border)] pt-6"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (authPassword !== authConfirmPassword) {
                    setStatusMessage({ ok: false, text: 'Passwords do not match.' });
                    return;
                  }
                  setAuthBusy(true);
                  try {
                    const next = await setupAccount(authUsername.trim(), authPassword);
                    onAuthChanged?.(next);
                    setAuthUsername('');
                    setAuthPassword('');
                    setAuthConfirmPassword('');
                    setStatusMessage({
                      ok: true,
                      text: `Login lock enabled for “${next.username}”. Auto sign-in expires 48 hours after your last visit.`,
                    });
                  } catch (err: any) {
                    setStatusMessage({ ok: false, text: err?.message || 'Could not enable login lock.' });
                  } finally {
                    setAuthBusy(false);
                  }
                }}
              >
                <h3 className="text-sm font-semibold text-[var(--vb-text)]">Enable Username & Password Login</h3>
                <div className="space-y-2">
                  <label htmlFor="sec-setup-user" className="block text-xs font-medium text-[var(--vb-text)]">
                    Username (3–40 chars)
                  </label>
                  <input
                    id="sec-setup-user"
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    autoComplete="username"
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="e.g. curator"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2.5 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                    style={{ borderRadius: '8px' }}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="sec-setup-pass" className="block text-xs font-medium text-[var(--vb-text)]">
                    Password (minimum 8 characters)
                  </label>
                  <input
                    id="sec-setup-pass"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2.5 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                    style={{ borderRadius: '8px' }}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="sec-setup-confirm" className="block text-xs font-medium text-[var(--vb-text)]">
                    Confirm password
                  </label>
                  <input
                    id="sec-setup-confirm"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={authConfirmPassword}
                    onChange={(e) => setAuthConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2.5 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                    style={{ borderRadius: '8px' }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-95 disabled:opacity-60"
                  style={{ borderRadius: '8px' }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {authBusy ? 'Enabling…' : 'Enable login lock'}
                </button>
              </form>
            ) : (
              <div className="space-y-7 border-t border-[var(--vb-border)] pt-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
                    <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Signed in as</p>
                    <p className="text-sm font-semibold text-[var(--vb-text)]">{authStatus.username || '—'}</p>
                  </div>
                  <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
                    <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Auto sign-in expires</p>
                    <p className="font-mono-num text-xs font-semibold text-[var(--vb-text)]">
                      {authStatus.expiresAt
                        ? new Date(authStatus.expiresAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '48h after last visit'}
                    </p>
                  </div>
                  <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
                    <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Active sessions</p>
                    <p className="font-mono-num text-sm font-semibold text-[var(--vb-text)]">
                      {authStatus.activeSessionCount}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {onLogout && (
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                      style={{ borderRadius: '8px' }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      try {
                        const next = await logoutAllSessions();
                        onAuthChanged?.(next);
                        setStatusMessage({ ok: true, text: 'Signed out from all devices.' });
                      } catch (err: any) {
                        setStatusMessage({ ok: false, text: err?.message || 'Could not sign out other devices.' });
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    Sign out all devices
                  </button>
                </div>

                <form
                  className="max-w-md space-y-4 border-t border-[var(--vb-border)] pt-6"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (authPassword && authPassword !== authConfirmPassword) {
                      setStatusMessage({ ok: false, text: 'New passwords do not match.' });
                      return;
                    }
                    setAuthBusy(true);
                    try {
                      const next = await updateAccount({
                        currentPassword: authCurrentPassword,
                        newUsername: authUsername.trim() || undefined,
                        newPassword: authPassword || undefined,
                      });
                      onAuthChanged?.(next);
                      setAuthCurrentPassword('');
                      setAuthUsername('');
                      setAuthPassword('');
                      setAuthConfirmPassword('');
                      setStatusMessage({ ok: true, text: 'Account credentials updated cleanly.' });
                    } catch (err: any) {
                      setStatusMessage({ ok: false, text: err?.message || 'Could not update credentials.' });
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                >
                  <h3 className="text-sm font-semibold text-[var(--vb-text)]">Change Username or Password</h3>
                  <div className="space-y-1.5">
                    <label htmlFor="sec-cur-pass" className="block text-xs font-medium text-[var(--vb-text)]">
                      Current password (required)
                    </label>
                    <input
                      id="sec-cur-pass"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={authCurrentPassword}
                      onChange={(e) => setAuthCurrentPassword(e.target.value)}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="sec-new-user" className="block text-xs font-medium text-[var(--vb-text)]">
                      New username (optional)
                    </label>
                    <input
                      id="sec-new-user"
                      type="text"
                      autoComplete="username"
                      value={authUsername}
                      onChange={(e) => setAuthUsername(e.target.value)}
                      placeholder={authStatus.username || 'Keep current username'}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="sec-new-pass" className="block text-xs font-medium text-[var(--vb-text)]">
                      New password (optional, min 8 chars)
                    </label>
                    <input
                      id="sec-new-pass"
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Leave blank to keep current password"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '8px' }}
                    />
                  </div>
                  {authPassword && (
                    <div className="space-y-1.5">
                      <label htmlFor="sec-new-confirm" className="block text-xs font-medium text-[var(--vb-text)]">
                        Confirm new password
                      </label>
                      <input
                        id="sec-new-confirm"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={authConfirmPassword}
                        onChange={(e) => setAuthConfirmPassword(e.target.value)}
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                        style={{ borderRadius: '8px' }}
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="bg-[var(--vb-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-95 disabled:opacity-60"
                    style={{ borderRadius: '8px' }}
                  >
                    {authBusy ? 'Saving…' : 'Save changes'}
                  </button>
                </form>

                <div className="space-y-3 border-t border-[var(--vb-border)] pt-6">
                  {!confirmDisableAuth ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDisableAuth(true)}
                      className="text-xs font-medium text-red-400 hover:underline"
                    >
                      Disable login lock…
                    </button>
                  ) : (
                    <form
                      className="max-w-md space-y-3 border border-red-500/35 bg-red-500/10 p-4"
                      style={{ borderRadius: '10px' }}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setAuthBusy(true);
                        try {
                          const next = await disableAccount(disableAuthPassword);
                          onAuthChanged?.(next);
                          setDisableAuthPassword('');
                          setConfirmDisableAuth(false);
                          setStatusMessage({ ok: true, text: 'Login lock disabled. Archive is back in open local mode.' });
                        } catch (err: any) {
                          setStatusMessage({ ok: false, text: err?.message || 'Incorrect password.' });
                        } finally {
                          setAuthBusy(false);
                        }
                      }}
                    >
                      <p className="text-xs leading-relaxed text-red-200">
                        Enter your current password to remove the login screen and return to open local mode.
                      </p>
                      <input
                        type="password"
                        required
                        value={disableAuthPassword}
                        onChange={(e) => setDisableAuthPassword(e.target.value)}
                        placeholder="Current password"
                        className="w-full border border-red-500/40 bg-[var(--vb-surface)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-red-400 focus:outline-none"
                        style={{ borderRadius: '6px' }}
                      />
                      <div className="flex items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                          style={{ borderRadius: '6px' }}
                        >
                          Confirm disable
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDisableAuth(false);
                            setDisableAuthPassword('');
                          }}
                          className="text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
      {activeTab === 'updates' && (
        <div className="space-y-8">
          <AppUpdatePanel
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onNotify={(ok, text) => setStatusMessage({ ok, text })}
          />
        </div>
      )}
    </div>
  );
};
