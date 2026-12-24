import React, { useEffect, useState } from 'react';
import { CheckCircle2, DownloadCloud, RefreshCw, Sparkles } from 'lucide-react';
import { HelpTip } from './HelpTip';
import {
  applyAppUpdate,
  checkForAppUpdates,
  fetchSystemVersion,
  type SystemVersionInfo,
  type UpdateCheckResult,
} from '../lib/updater';
import type { AppearanceSettings } from '../types/vastbound';

interface AppUpdatePanelProps {
  settings: AppearanceSettings;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onNotify?: (ok: boolean, text: string) => void;
}

export const AppUpdatePanel: React.FC<AppUpdatePanelProps> = ({
  settings,
  onUpdateSettings,
  onNotify,
}) => {
  const [versionInfo, setVersionInfo] = useState<SystemVersionInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const info = await fetchSystemVersion().catch(() => null);
      if (!active) return;
      if (info) setVersionInfo(info);
      setChecking(true);
      try {
        const res = await checkForAppUpdates();
        if (!active) return;
        setResult(res);
      } catch {
        // Keep calm Up to date default if offline
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    try {
      const info = await fetchSystemVersion().catch(() => null);
      if (info) setVersionInfo(info);
      const res = await checkForAppUpdates();
      setResult(res);
      onUpdateSettings({ lastUpdateCheckAt: res.checkedAt });
      onNotify?.(true, res.message);
    } catch (err: any) {
      onNotify?.(false, err?.message || 'Could not check for updates.');
    } finally {
      setChecking(false);
    }
  };

  const handleUpdateNow = async () => {
    setUpdating(true);
    try {
      const res = await applyAppUpdate();
      onUpdateSettings({ lastUpdateCheckAt: res.appliedAt || new Date().toISOString() });
      onNotify?.(res.ok, `${res.message}`);
      window.setTimeout(() => {
        window.location.reload();
      }, 650);
    } catch (err: any) {
      onNotify?.(false, err?.message || 'Update refresh failed.');
      setUpdating(false);
    }
  };

  const lastCheckedLabel = result?.checkedAt || settings.lastUpdateCheckAt;
  const hasUpdate = Boolean(result?.updateAvailable);

  return (
    <section
      className="space-y-6 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6 sm:p-7"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vb-border)] pb-5">
        <div className="space-y-1.5">
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <DownloadCloud className="h-5 w-5 text-[var(--vb-accent)]" />
            App Updates & Auto-Update
            <HelpTip text="Automatically compares your loaded build against the running server and service worker. Shows Up to date until a newer version or changed build is actually available." />
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--vb-muted)]">
            Keep your app fresh without opening a terminal. Updating clears stale browser and server caches, activates any
            waiting app bundle, and reloads cleanly while keeping all library data and settings intact.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={checking || updating}
            onClick={handleCheck}
            className="inline-flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] disabled:opacity-50"
            style={{ borderRadius: '8px' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking…' : 'Check for updates'}
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={handleUpdateNow}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-opacity disabled:opacity-50 ${
              hasUpdate
                ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)] hover:opacity-95'
                : 'border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/70 text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {updating ? 'Updating…' : hasUpdate ? 'Update & Reload App' : 'Refresh & Reload'}
          </button>
        </div>
      </div>

      {/* Version summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
          <p className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
            Current Version
            <HelpTip text="The installed app version and build fingerprint reported by the running server." />
          </p>
          <p className="font-mono-num text-sm font-semibold text-[var(--vb-text)]">
            v{versionInfo?.version || result?.currentVersion || '0.12.24'}
          </p>
          <p className="font-mono-num text-[11px] text-[var(--vb-muted)]">
            {versionInfo?.branch
              ? `${versionInfo.branch}${versionInfo.commit ? ` · ${versionInfo.commit}` : ''}`
              : versionInfo?.buildId || result?.buildId
                ? `build ${versionInfo?.buildId || result?.buildId}`
                : 'Active server build'}
          </p>
        </div>

        <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
          <p className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
            Update Status
            <HelpTip text="Automatically stays Up to date unless new code, a newer build fingerprint, a newer git commit, or a waiting browser bundle is detected." />
          </p>
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--vb-text)]">
            <span
              className={`h-2 w-2 rounded-full ${
                hasUpdate ? 'bg-amber-400' : checking ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'
              }`}
            />
            {hasUpdate ? 'Update available' : checking ? 'Checking…' : 'Up to date'}
          </p>
        </div>

        <div className="space-y-1 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
          <p className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
            Last Checked
            <HelpTip text="Date and time of your last manual or automatic update check." />
          </p>
          <p className="font-mono-num text-xs font-semibold text-[var(--vb-text)]">
            {lastCheckedLabel
              ? new Date(lastCheckedLabel).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Just now'}
          </p>
        </div>
      </div>

      {hasUpdate && result && (
        <div
          className="flex items-center gap-2.5 border border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] px-4 py-3 text-xs text-[var(--vb-text)]"
          style={{ borderRadius: '8px' }}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--vb-accent)]" />
          <span>{result.message}</span>
        </div>
      )}

      {/* Auto-Update settings */}
      <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Automatic Update Schedule</h3>
          <HelpTip text="When turned on, the app silently checks for new builds in the background using the schedule and action you pick below." />
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <label className="flex cursor-pointer items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4 text-xs" style={{ borderRadius: '10px' }}>
            <span className="flex items-center gap-1.5 font-semibold text-[var(--vb-text)]">
              Enable Auto-Update
              <HelpTip text="Turns background update checks on or off." />
            </span>
            <input
              type="checkbox"
              checked={Boolean(settings.autoUpdateEnabled)}
              onChange={(e) => onUpdateSettings({ autoUpdateEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--vb-accent)]"
            />
          </label>

          <div className="space-y-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vb-text)]">
              Check Frequency
              <HelpTip text="How often to check for updates: once each time you open the app, or automatically every hour, day, or week." />
            </label>
            <select
              disabled={!settings.autoUpdateEnabled}
              value={settings.autoUpdateInterval || 'daily'}
              onChange={(e) =>
                onUpdateSettings({
                  autoUpdateInterval: e.target.value as AppearanceSettings['autoUpdateInterval'],
                })
              }
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)] disabled:opacity-45"
              style={{ borderRadius: '6px' }}
            >
              <option value="startup">On app startup</option>
              <option value="hourly">Every hour</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>

          <div className="space-y-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-4" style={{ borderRadius: '10px' }}>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vb-text)]">
              When Update Found
              <HelpTip text="'Notify me' displays a gentle banner with an Update button. 'Auto-reload' clears stale caches and reloads automatically when a new version is found." />
            </label>
            <select
              disabled={!settings.autoUpdateEnabled}
              value={settings.autoUpdateApply || 'notify'}
              onChange={(e) =>
                onUpdateSettings({
                  autoUpdateApply: e.target.value as AppearanceSettings['autoUpdateApply'],
                })
              }
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)] disabled:opacity-45"
              style={{ borderRadius: '6px' }}
            >
              <option value="notify">Notify me with Update button</option>
              <option value="auto-reload">Auto-update & reload</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );
};
