import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Calendar,
  Film,
  FolderKanban,
  Frame,
  Gamepad2,
  LayoutGrid,
  Network,
  Palette,
  PanelTop,
  Plus,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { THEME_LIST } from '../lib/themes';
import { getEnabledModules } from '../lib/modules';
import type {
  AppearanceSettings,
  LayoutMode,
  PageId,
  ThemeId,
  VastboundState,
  WorldItem,
} from '../types/vastbound';

interface CommandPaletteModalProps {
  state: VastboundState;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
  onOpenWorld: (world: WorldItem) => void;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onOpenAddManual: () => void;
  onOpenVaultSwitcher?: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  state,
  onClose,
  onNavigate,
  onOpenWorld,
  onUpdateSettings,
  onOpenAddManual,
  onOpenVaultSwitcher,
}) => {
  const [query, setQuery] = useState('');
  const modules = useMemo(() => getEnabledModules(state.settings), [state.settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchingWorlds = useMemo(() => {
    return state.items
      .filter(
        (w) =>
          !q ||
          w.title.toLowerCase().includes(q) ||
          w.type.toLowerCase().includes(q) ||
          w.creator.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [state.items, q]);

  const layouts: Array<{ id: LayoutMode; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'cinematic', label: 'Cinematic Stage', desc: 'Spotlight backdrop & theatrical posters', icon: Film },
    { id: 'editorial', label: 'Editorial Journal', desc: 'Broadsheet rules & serif masthead', icon: BookOpen },
    { id: 'hub', label: 'Media Hub', desc: 'Icon rail & horizontal carousels', icon: LayoutGrid },
    { id: 'topnav', label: 'Top Navigation', desc: 'Full-width bar, no left sidebar', icon: PanelTop },
    { id: 'gallery', label: 'Museum Gallery', desc: 'Airy plates & exhibition captions', icon: Frame },
    { id: 'command', label: 'Command Desk', desc: 'Dense KPI strip & split ledger', icon: Terminal },
  ];

  const matchingThemes = useMemo(
    () => THEME_LIST.filter((t) => !q || t.name.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)),
    [q]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[10vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onClick={onClose}
    >
      <div
        className="flex max-h-[76vh] w-full max-w-xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        style={{ borderRadius: 'var(--vb-radius)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--vb-border)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--vb-accent)] shrink-0" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a world, switch layout, or pick a theme…"
            className="flex-1 bg-transparent text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:outline-none"
          />
          <button onClick={onClose} aria-label="Close palette" className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* Quick Actions */}
          {!q && (
            <div className="space-y-2">
              <p className="px-2 font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-muted)] uppercase">
                Quick actions
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    onClose();
                    onOpenAddManual();
                  }}
                  className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Add a world
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onNavigate('explore');
                  }}
                  className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Discover media
                </button>
                {modules.constellation && (
                  <button
                    onClick={() => {
                      onClose();
                      onNavigate('constellation');
                    }}
                    className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Network className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Constellation Map
                  </button>
                )}
                {modules.radar && (
                  <button
                    onClick={() => {
                      onClose();
                      onNavigate('radar');
                    }}
                    className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Calendar className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Release Radar
                  </button>
                )}
                {modules.eras && (
                  <button
                    onClick={() => {
                      onClose();
                      onNavigate('eras');
                    }}
                    className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <BookMarked className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Life Eras
                  </button>
                )}
                {onOpenVaultSwitcher && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenVaultSwitcher();
                    }}
                    className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <FolderKanban className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Switch Vault Profile
                  </button>
                )}
                <button
                  onClick={() => {
                    onClose();
                    onNavigate('studio');
                  }}
                  className="flex items-center gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                  style={{ borderRadius: '8px' }}
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Settings & Setup
                </button>
                {modules.couchMode && (
                  <button
                    onClick={() => {
                      onUpdateSettings({ couchMode: !state.settings.couchMode });
                      onClose();
                    }}
                    className="col-span-2 flex items-center justify-between gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Gamepad2 className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                      Couch & Gamepad Focus Mode
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--vb-accent)]">
                      {state.settings.couchMode ? 'Active' : 'Off'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Worlds */}
          {matchingWorlds.length > 0 && (
            <div className="space-y-1.5">
              <p className="px-2 font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-muted)] uppercase">
                Your library
              </p>
              {matchingWorlds.map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    onOpenWorld(w);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[var(--vb-surface-2)] transition-colors"
                  style={{ borderRadius: '8px' }}
                >
                  <span className="truncate font-medium text-[var(--vb-text)]">{w.title}</span>
                  <span className="font-mono-num text-xs text-[var(--vb-muted)] shrink-0">
                    {w.type} · {w.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Switch Layout Architecture */}
          <div className="space-y-1.5">
            <p className="px-2 font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-muted)] uppercase">
              Layout architecture
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {layouts.map(({ id, label, desc, icon: Icon }) => {
                const active = state.settings.layoutMode === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      onUpdateSettings({ layoutMode: id });
                      onClose();
                    }}
                    className={`flex flex-col gap-1 border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)]'
                        : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] hover:border-[var(--vb-accent)]'
                    }`}
                    style={{ borderRadius: '8px' }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vb-text)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> {label}
                    </span>
                    <span className="text-[11px] text-[var(--vb-muted)]">{desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Instant Theme Switcher */}
          {matchingThemes.length > 0 && (
            <div className="space-y-1.5">
              <p className="px-2 font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-muted)] uppercase">
                Switch color theme
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {matchingThemes.map((t) => {
                  const active = state.settings.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        onUpdateSettings({ theme: t.id as ThemeId });
                        onClose();
                      }}
                      className={`flex items-center gap-2 border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-text)]'
                          : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                      }`}
                      style={{ borderRadius: '8px' }}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: t.accent }}
                      />
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--vb-border)] px-4 py-2.5 text-[11px] text-[var(--vb-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Playful instant customization
          </span>
          <span className="font-mono-num">ESC to close</span>
        </div>
      </div>
    </div>
  );
};
