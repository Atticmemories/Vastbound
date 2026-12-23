import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Menu,
  MousePointer2,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Type,
} from 'lucide-react';
import { LOCK_THEME_OPTIONS, getThemeSpec } from '../lib/themes';
import { HelpTip } from './HelpTip';
import type {
  AppearanceSettings,
  FontStyle,
  HoverMotionType,
  LockScreenTheme,
  PageId,
  WidePaneAnimation,
} from '../types/vastbound';

interface EverythingCustomPanelProps {
  settings: AppearanceSettings;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onNotify?: (ok: boolean, text: string) => void;
}

const DEFAULT_NAV_ITEMS: Array<{ id: PageId; defaultLabel: string; hint: string }> = [
  { id: 'home', defaultLabel: 'Overview', hint: 'Main landing dashboard with featured worlds and quick actions.' },
  { id: 'library', defaultLabel: 'Library', hint: 'Your complete personal collection grid, filters, and bulk selection.' },
  { id: 'shelves', defaultLabel: 'Shelves', hint: 'Custom collections, themed lists, and personal groupings.' },
  { id: 'explore', defaultLabel: 'Explore', hint: 'Discover new movies, TV, anime, manga, books, games, music, and more.' },
  { id: 'eras', defaultLabel: 'Life Eras', hint: 'Timeline chapters grouping worlds by periods of your life.' },
  { id: 'constellation', defaultLabel: 'Constellation', hint: 'Visual link map connecting sequels, adaptations, and franchises.' },
  { id: 'radar', defaultLabel: 'Release Radar', hint: 'Upcoming releases and yearly progress goals.' },
  { id: 'insights', defaultLabel: 'Insights', hint: 'Reading/watching/playing stats, heatmaps, and taste breakdown.' },
  { id: 'vault', defaultLabel: 'Trophy Vault', hint: 'Milestones, achievements, and custom unlock rules.' },
];

const ALL_FONT_PRESETS: Array<{ id: FontStyle; label: string; sample: string }> = [
  { id: 'editorial', label: 'Editorial Serif', sample: 'Fraunces + Jakarta' },
  { id: 'modern', label: 'Modern Sans', sample: 'Plus Jakarta Sans' },
  { id: 'archival', label: 'Archival Book', sample: 'Fraunces + Georgia' },
  { id: 'mono', label: 'Monospace Lab', sample: 'JetBrains Mono' },
  { id: 'humanist', label: 'Clean Humanist', sample: 'Inter / Segoe UI' },
  { id: 'classic-serif', label: 'Classic Serif', sample: 'Georgia + Palatino' },
  { id: 'system', label: 'System Native', sample: 'OS Default Font' },
];

const HOVER_MOTION_OPTIONS: Array<{ id: HoverMotionType; label: string; desc: string }> = [
  { id: 'lift', label: 'Gentle Lift', desc: 'Rises slightly upward on hover.' },
  { id: 'scale-up', label: 'Scale Up', desc: 'Grows slightly larger to spotlight the poster.' },
  { id: 'scale-down', label: 'Scale Down', desc: 'Subtle press-in shrink effect on hover.' },
  { id: 'fade', label: 'Soft Fade', desc: 'Slightly softens opacity on pointer hover.' },
  { id: 'tilt-glow', label: 'Tilt & Glow', desc: 'Subtle angle tilt with accent rim glow.' },
  { id: 'sheen', label: 'Warm Sheen', desc: 'Diagonal light sweep across the artwork.' },
  { id: 'none', label: 'None (Still)', desc: 'Zero card movement for calm browsing.' },
];

const WIDE_PANE_ANIMS: Array<{ id: WidePaneAnimation; label: string; desc: string }> = [
  { id: 'fade-in', label: 'Fade In', desc: 'Smooth cross-fade into view.' },
  { id: 'scale-up', label: 'Zoom In', desc: 'Expands outward from slightly smaller scale.' },
  { id: 'scale-down', label: 'Settle Down', desc: 'Shrinks gently down into sharp focus.' },
  { id: 'slide-up', label: 'Slide Up', desc: 'Glides upward from below the card.' },
  { id: 'slide-side', label: 'Slide Side', desc: 'Glides inward horizontally.' },
  { id: 'instant', label: 'Instant', desc: 'Appears immediately with zero animation.' },
];

const SCALE_PRESETS: Array<{ pct: number; label: string }> = [
  { pct: 50, label: '50%' },
  { pct: 100, label: '100%' },
  { pct: 150, label: '150%' },
  { pct: 200, label: '200%' },
  { pct: 300, label: '300%' },
  { pct: 500, label: '5×' },
  { pct: 1000, label: '10×' },
  { pct: 5000, label: '50×' },
  { pct: 10000, label: '100×' },
  { pct: 50000, label: '500×' },
];

const LOCK_PREVIEW_STYLES: Record<LockScreenTheme, string> = {
  minimal: 'bg-[#0c0f15] border-white/15',
  cinema: 'bg-[radial-gradient(circle_at_top,#2a2112,#090b10_72%)] border-amber-400/30',
  split: 'bg-[linear-gradient(90deg,#1a2233_0%,#1a2233_44%,#0c0f15_44%,#0c0f15_100%)] border-sky-400/25',
  'vault-gold': 'bg-[#12100b] border-amber-400/50 ring-1 ring-amber-400/25 ring-inset',
  'midnight-aurora': 'bg-[linear-gradient(135deg,#0f172a_0%,#112a26_55%,#1b1533_100%)] border-emerald-400/30',
  'paper-editorial': 'bg-[#f6f1e7] border-[#2e241b]/25',
};

export const EverythingCustomPanel: React.FC<EverythingCustomPanelProps> = ({
  settings,
  onUpdateSettings,
  onNotify,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const spec = getThemeSpec(settings.theme);

  const orderedNavIds: PageId[] = React.useMemo(() => {
    const valid = DEFAULT_NAV_ITEMS.map((i) => i.id);
    const saved = (settings.navOrder || []).filter((id): id is PageId => valid.includes(id));
    for (const id of valid) {
      if (!saved.includes(id)) saved.push(id);
    }
    return saved;
  }, [settings.navOrder]);

  const hiddenSet = new Set(settings.hiddenNavItems || []);
  const currentScalePct = typeof settings.posterScalePct === 'number' && settings.posterScalePct > 0 ? settings.posterScalePct : 100;
  const currentTextPx = typeof settings.textSizePx === 'number' && Number.isFinite(settings.textSizePx) ? settings.textSizePx : 16;
  const currentDelayMs = typeof settings.hoverDelayMs === 'number' ? settings.hoverDelayMs : 220;
  const currentOpacity = typeof settings.hoverPaneOpacity === 'number' ? settings.hoverPaneOpacity : 98;
  const currentTrailerPx = typeof settings.trailerSizePx === 'number' ? settings.trailerSizePx : 460;

  const moveNavItem = (id: PageId, dir: -1 | 1) => {
    const list = [...orderedNavIds];
    const idx = list.indexOf(id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
    onUpdateSettings({ navOrder: list });
  };

  const toggleHideNav = (id: PageId) => {
    const next = new Set(hiddenSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onUpdateSettings({ hiddenNavItems: Array.from(next) });
  };

  const colorRows: Array<{
    key: 'customBgColor' | 'customSurfaceColor' | 'customTextColor' | 'customMutedColor' | 'customHighlightColor';
    label: string;
    fallback: string;
    help: string;
  }> = [
    {
      key: 'customBgColor',
      label: 'Background Color',
      fallback: spec.bg,
      help: 'Main canvas color behind every page and grid. Click Reset to return to your active theme default.',
    },
    {
      key: 'customSurfaceColor',
      label: 'Card & Panel Surface',
      fallback: spec.surface,
      help: 'Color of panels, dialogs, cards, and settings sections.',
    },
    {
      key: 'customTextColor',
      label: 'Primary Text Color',
      fallback: spec.text,
      help: 'Color used for headings, titles, and primary body copy across the app.',
    },
    {
      key: 'customMutedColor',
      label: 'Secondary / Muted Text',
      fallback: spec.muted,
      help: 'Color used for subtitles, dates, hints, and helper labels.',
    },
    {
      key: 'customHighlightColor',
      label: 'Highlight & Selection Color',
      fallback: settings.accent !== 'auto' && /^#[0-9a-fA-F]{6}$/.test(settings.accent) ? settings.accent : spec.accent,
      help: 'Color used for Ctrl/Shift multi-select rings, selected text highlight, and active focus borders.',
    },
  ];

  const handleResetAllCustom = () => {
    onUpdateSettings({
      appName: '',
      conceptLabels: {},
      conceptTaglines: {},
      hiddenNavItems: [],
      navOrder: [],
      customBgColor: '',
      customSurfaceColor: '',
      customTextColor: '',
      customMutedColor: '',
      customHighlightColor: '',
      customFontDisplay: '',
      customFontBody: '',
      textSizePx: undefined,
      textScale: 'default',
      posterScalePct: undefined,
      hoverMotion: 'lift',
      hoverPaneAnim: 'fade-in',
      hoverFadeOut: true,
      hoverDelayMs: 220,
      hoverPaneOpacity: 98,
      trailerSizePx: 460,
      lockScreenTheme: 'minimal',
    });
    setConfirmReset(false);
    onNotify?.(true, 'Reset all custom branding, colors, fonts, zoom, hover, and lock screen overrides. Your library data was untouched.');
  };

  return (
    <section
      className="space-y-8 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6 sm:p-7"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vb-border)] pb-5">
        <div className="space-y-1.5">
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <Sparkles className="h-5 w-5 text-[var(--vb-accent)]" />
            Total Customization Studio
            <HelpTip text="Every single option in this panel updates the live app immediately and saves automatically with your profile. Hover any small ? mark to learn what a setting controls." />
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--vb-muted)]">
            Rename the app, customize every menu option and concept, tune exact colors and highlight rings, pick any font or
            text size, zoom posters up to 500×, customize hover and wide-screen preview animations, and theme your lock screen.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset custom overrides
          </button>
        ) : (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--vb-muted)]">Reset visual & menu overrides?</span>
            <button
              type="button"
              onClick={handleResetAllCustom}
              className="bg-[var(--vb-accent)] px-3 py-1.5 font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '6px' }}
            >
              Yes, reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-2 py-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* 1. App Branding & Name */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Menu className="h-4 w-4 text-[var(--vb-accent)]" />
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">App Identity, Menu Options & Concepts</h3>
          <HelpTip text="Rebrand the entire app name (sidebar, top header, browser tab title, and login screen), rename or hide menu links, change their order, and customize the subtitles of Shelves and Life Eras." />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
              App Name
              <HelpTip text="Replaces 'Vastbound' in the sidebar, mobile menu, top header, browser tab title, and sign-in lock screen. Leave blank to restore 'Vastbound'." />
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={40}
                value={settings.appName || ''}
                onChange={(e) => onUpdateSettings({ appName: e.target.value })}
                placeholder="Vastbound"
                className="flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '8px' }}
              />
              {settings.appName && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ appName: '' })}
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                  style={{ borderRadius: '8px' }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
              Shelves Concept Subtitle
              <HelpTip text="Customize the short description displayed beneath the Shelves page title (for example: 'Collections', 'Moodboards', or 'Playlists')." />
            </label>
            <input
              type="text"
              maxLength={140}
              value={settings.conceptTaglines?.shelves || ''}
              onChange={(e) =>
                onUpdateSettings({
                  conceptTaglines: { ...(settings.conceptTaglines || {}), shelves: e.target.value },
                })
              }
              placeholder="Group worlds into curated collections, mood lists, or franchises."
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
              Life Eras Concept Subtitle
              <HelpTip text="Rename or re-describe the Life Eras timeline concept (for example: 'Seasons', 'Chapters', or 'Years of Taste')." />
            </label>
            <input
              type="text"
              maxLength={140}
              value={settings.conceptTaglines?.eras || ''}
              onChange={(e) =>
                onUpdateSettings({
                  conceptTaglines: { ...(settings.conceptTaglines || {}), eras: e.target.value },
                })
              }
              placeholder="Chronicle your taste across chapters, years, and seasons of life."
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
              style={{ borderRadius: '8px' }}
            />
          </div>
        </div>

        {/* Menu options editor */}
        <div className="space-y-2.5 pt-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
            Menu Option Names, Visibility & Order
            <HelpTip text="Type a custom name to rename any page in the navigation menu. Use the arrows to reorder items from top to bottom, or click the eye icon to hide/show a menu item (Settings always stays visible so you can never lock yourself out)." />
          </p>
          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/40" style={{ borderRadius: '10px' }}>
            {orderedNavIds.map((id, idx) => {
              const meta = DEFAULT_NAV_ITEMS.find((n) => n.id === id);
              if (!meta) return null;
              const isHidden = hiddenSet.has(id);
              const customLabel = settings.conceptLabels?.[id] || '';
              return (
                <div
                  key={id}
                  className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${isHidden ? 'opacity-55' : ''}`}
                >
                  <div className="flex min-w-[160px] flex-1 items-center gap-2">
                    <span className="font-mono-num w-5 text-[11px] text-[var(--vb-muted)]">{idx + 1}.</span>
                    <input
                      type="text"
                      maxLength={28}
                      value={customLabel}
                      onChange={(e) =>
                        onUpdateSettings({
                          conceptLabels: {
                            ...(settings.conceptLabels || {}),
                            [id]: e.target.value,
                          },
                        })
                      }
                      placeholder={meta.defaultLabel}
                      aria-label={`Custom menu label for ${meta.defaultLabel}`}
                      className="w-full max-w-[240px] border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                      style={{ borderRadius: '6px' }}
                    />
                    <HelpTip text={meta.hint} />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveNavItem(id, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${meta.defaultLabel} up`}
                      className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                      style={{ borderRadius: '6px' }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveNavItem(id, 1)}
                      disabled={idx === orderedNavIds.length - 1}
                      aria-label={`Move ${meta.defaultLabel} down`}
                      className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)] disabled:opacity-30"
                      style={{ borderRadius: '6px' }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHideNav(id)}
                      aria-label={isHidden ? `Show ${meta.defaultLabel}` : `Hide ${meta.defaultLabel}`}
                      className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-[11px] font-medium ${
                        isHidden
                          ? 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)]'
                          : 'border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {isHidden ? 'Hidden' : 'Shown'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Exact Colors & Highlight Ring */}
      <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
        <div className="flex items-center gap-2">
          <Paintbrush className="h-4 w-4 text-[var(--vb-accent)]" />
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Exact Colors & Highlight Color</h3>
          <HelpTip text="Override any individual color of the active theme—background, surface cards, primary text, muted text, and highlight/selection color." />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {colorRows.map((row) => {
            const val = settings[row.key] || '';
            const activeHex = /^#[0-9a-fA-F]{6}$/.test(val) ? val : row.fallback;
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 p-3.5"
                style={{ borderRadius: '10px' }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vb-text)]">
                    <span className="truncate">{row.label}</span>
                    <HelpTip text={row.help} />
                  </div>
                  <p className="font-mono-num text-[11px] uppercase text-[var(--vb-muted)]">
                    {val ? val : `Theme (${row.fallback})`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="color"
                    aria-label={row.label}
                    value={activeHex}
                    onChange={(e) => onUpdateSettings({ [row.key]: e.target.value })}
                    className="h-8 w-10 cursor-pointer border border-[var(--vb-border-strong)] bg-transparent p-0"
                    style={{ borderRadius: '6px' }}
                  />
                  {val && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ [row.key]: '' })}
                      className="text-[11px] text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Typography & Exact Text Size */}
      <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
        <div className="flex items-center gap-2">
          <Type className="h-4 w-4 text-[var(--vb-accent)]" />
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Fonts & Exact Text Size</h3>
          <HelpTip text="Choose from 7 curated font pairings, enter any custom CSS font installed on your computer, or dial the root text size anywhere from 10px to 36px." />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {ALL_FONT_PRESETS.map((f) => {
            const active = settings.fontStyle === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    fontStyle: f.id,
                    customFontDisplay: '',
                    customFontBody: '',
                  })
                }
                className={`flex flex-col items-start gap-0.5 border px-3.5 py-2.5 text-left transition-colors ${
                  active && !settings.customFontDisplay && !settings.customFontBody
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                    : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 hover:border-[var(--vb-border-strong)]'
                }`}
                style={{ borderRadius: '8px' }}
              >
                <span className="text-xs font-semibold text-[var(--vb-text)]">{f.label}</span>
                <span className="text-[11px] text-[var(--vb-muted)]">{f.sample}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
                Exact Text Size
                <HelpTip text="Sets the global base text size in pixels (10px–36px). All headings, buttons, and cards scale proportionally." />
              </span>
              <span className="font-mono-num text-[var(--vb-accent)]">{currentTextPx}px</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={10}
                max={32}
                step={0.5}
                value={Math.min(32, Math.max(10, currentTextPx))}
                onChange={(e) => onUpdateSettings({ textSizePx: Number(e.target.value) })}
                className="flex-1 accent-[var(--vb-accent)]"
              />
              <input
                type="number"
                min={10}
                max={36}
                step={0.5}
                value={currentTextPx}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) onUpdateSettings({ textSizePx: Math.max(10, Math.min(36, n)) });
                }}
                className="w-16 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-1 font-mono-num text-xs text-[var(--vb-text)]"
                style={{ borderRadius: '6px' }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
              Custom Heading Font
              <HelpTip text="Optional CSS font-family name installed on your device (e.g. 'Georgia', 'Playfair Display', 'Futura'). Leave blank to use the selected preset." />
            </label>
            <input
              type="text"
              maxLength={100}
              value={settings.customFontDisplay || ''}
              onChange={(e) => onUpdateSettings({ customFontDisplay: e.target.value })}
              placeholder="e.g. Georgia, serif"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
              Custom Body Font
              <HelpTip text="Optional CSS font-family for paragraphs, buttons, and cards (e.g. 'Segoe UI', 'Verdana', 'monospace')." />
            </label>
            <input
              type="text"
              maxLength={100}
              value={settings.customFontBody || ''}
              onChange={(e) => onUpdateSettings({ customFontBody: e.target.value })}
              placeholder="e.g. system-ui, sans-serif"
              className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </div>
        </div>
      </div>

      {/* 4. Poster Zoom up to 500x */}
      <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Maximize2 className="h-4 w-4 text-[var(--vb-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--vb-text)]">Poster Size Multiplier (up to 500×)</h3>
            <HelpTip text="Scales poster cards anywhere from 1% (tiny index cards) up to 50000% (500× massive exhibition view). At extreme sizes above 1200px wide, grids scroll horizontally so nothing crashes or clips." />
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--vb-accent)]">
            {currentScalePct}% ({(currentScalePct / 100).toFixed(currentScalePct >= 1000 ? 0 : 2)}×)
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCALE_PRESETS.map((p) => {
            const active = Math.round(currentScalePct) === p.pct;
            return (
              <button
                key={p.pct}
                type="button"
                onClick={() => onUpdateSettings({ posterScalePct: p.pct })}
                className={`border px-2.5 py-1 font-mono-num text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                    : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {p.label}
              </button>
            );
          })}
          {settings.posterScalePct !== undefined && (
            <button
              type="button"
              onClick={() => onUpdateSettings({ posterScalePct: undefined })}
              className="px-2.5 py-1 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
            >
              Default
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="range"
            min={25}
            max={500}
            step={5}
            value={Math.min(500, Math.max(25, currentScalePct))}
            onChange={(e) => onUpdateSettings({ posterScalePct: Number(e.target.value) })}
            className="min-w-[200px] flex-1 accent-[var(--vb-accent)]"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--vb-muted)]">
            <span>Exact %</span>
            <input
              type="number"
              min={1}
              max={50000}
              step={10}
              value={currentScalePct}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) onUpdateSettings({ posterScalePct: Math.max(1, Math.min(50000, n)) });
              }}
              className="w-24 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2.5 py-1.5 font-mono-num text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            />
          </label>
        </div>
      </div>

      {/* 5. Hover Animation, Wide-Screen Transition & Trailer Size */}
      <div className="space-y-5 border-t border-[var(--vb-border)] pt-6">
        <div className="flex items-center gap-2">
          <MousePointer2 className="h-4 w-4 text-[var(--vb-accent)]" />
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Hover Animation, Wide-Screen Pane & Trailer Size</h3>
          <HelpTip text="Control both how the poster card itself moves when hovered and how the wide floating preview/trailer pane animates in, fades out, waits before opening, how opaque it looks, and how wide it renders." />
        </div>

        <div className="space-y-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
            Poster Card Motion Type
            <HelpTip text="Choose the physical motion applied to the poster card when your mouse rests on it." />
          </span>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {HOVER_MOTION_OPTIONS.map((opt) => {
              const active = (settings.hoverMotion || 'lift') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ hoverMotion: opt.id })}
                  className={`flex flex-col gap-0.5 border p-3 text-left transition-colors ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 hover:border-[var(--vb-border-strong)]'
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <span className="text-xs font-semibold text-[var(--vb-text)]">{opt.label}</span>
                  <span className="text-[11px] leading-snug text-[var(--vb-muted)]">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--vb-text)]">
            Wide-Screen Preview Animation Style
            <HelpTip text="Controls how the expanded wide preview/trailer card enters the screen when hovering a title." />
          </span>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {WIDE_PANE_ANIMS.map((opt) => {
              const active = (settings.hoverPaneAnim || 'fade-in') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ hoverPaneAnim: opt.id })}
                  className={`flex flex-col gap-0.5 border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                      : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 hover:border-[var(--vb-border-strong)]'
                  }`}
                  style={{ borderRadius: '8px' }}
                >
                  <span className="text-xs font-semibold text-[var(--vb-text)]">{opt.label}</span>
                  <span className="text-[10.5px] leading-snug text-[var(--vb-muted)]">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
                Trailer / Pane Width
                <HelpTip text="Width in pixels (260px–960px) of the floating wide-screen preview and trailer window when hovering a poster." />
              </span>
              <span className="font-mono-num text-[var(--vb-accent)]">{currentTrailerPx}px</span>
            </div>
            <input
              type="range"
              min={260}
              max={960}
              step={20}
              value={currentTrailerPx}
              onChange={(e) => onUpdateSettings({ trailerSizePx: Number(e.target.value) })}
              className="w-full accent-[var(--vb-accent)]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
                Hover Delay
                <HelpTip text="How many milliseconds you must pause on a card before the wide preview pane opens. Set 0ms for instant response or higher to avoid accidental popups." />
              </span>
              <span className="font-mono-num text-[var(--vb-accent)]">{currentDelayMs}ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={1500}
              step={40}
              value={currentDelayMs}
              onChange={(e) => onUpdateSettings({ hoverDelayMs: Number(e.target.value) })}
              className="w-full accent-[var(--vb-accent)]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[var(--vb-text)]">
                Pane Opacity
                <HelpTip text="Transparency of the floating preview window (40% translucent glass up to 100% completely solid)." />
              </span>
              <span className="font-mono-num text-[var(--vb-accent)]">{currentOpacity}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              step={2}
              value={currentOpacity}
              onChange={(e) => onUpdateSettings({ hoverPaneOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--vb-accent)]"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 self-center text-xs font-medium text-[var(--vb-text)]">
            <input
              type="checkbox"
              checked={settings.hoverFadeOut !== false}
              onChange={(e) => onUpdateSettings({ hoverFadeOut: e.target.checked })}
              className="accent-[var(--vb-accent)]"
            />
            <span>Smooth fade-out exit</span>
            <HelpTip text="When enabled, the floating preview pane gently fades out instead of disappearing abruptly when you move your mouse away." />
          </label>
        </div>
      </div>

      {/* 6. Lock Screen Theme */}
      <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--vb-accent)]" />
          <h3 className="text-sm font-semibold text-[var(--vb-text)]">Lock / Sign-In Screen Theme</h3>
          <HelpTip text="Choose the visual layout and mood of your login screen. Saved right in your browser so even before signing in, the lock screen reflects your chosen theme and app name." />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LOCK_THEME_OPTIONS.map((lt) => {
            const active = (settings.lockScreenTheme || 'minimal') === lt.id;
            return (
              <button
                key={lt.id}
                type="button"
                onClick={() => onUpdateSettings({ lockScreenTheme: lt.id })}
                className={`flex flex-col gap-3 border p-4 text-left transition-colors ${
                  active
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                    : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)]/50 hover:border-[var(--vb-border-strong)]'
                }`}
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div
                  className={`flex h-16 w-full items-center justify-center border ${LOCK_PREVIEW_STYLES[lt.id]}`}
                  style={{ borderRadius: '8px' }}
                >
                  <div
                    className={`h-8 w-20 rounded border ${
                      lt.id === 'paper-editorial'
                        ? 'border-[#2e241b]/20 bg-white'
                        : 'border-white/15 bg-black/35'
                    }`}
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--vb-text)]">{lt.name}</span>
                    {active && (
                      <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--vb-muted)]">{lt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
