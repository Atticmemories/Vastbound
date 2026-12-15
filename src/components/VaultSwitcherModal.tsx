import React, { useState } from 'react';
import { Check, FolderKanban, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { VaultProfile } from '../types/vastbound';

interface VaultSwitcherModalProps {
  vaults: VaultProfile[];
  activeVaultId: string;
  onSelectVault: (vaultId: string) => void;
  onCreateVault: (params: {
    name: string;
    subtitle: string;
    accentColor: string;
    mode: 'blank' | 'demo' | 'duplicate';
  }) => Promise<void>;
  onRenameVault: (vaultId: string, patch: { name: string; subtitle: string; accentColor: string }) => Promise<void>;
  onDeleteVault: (vaultId: string) => Promise<void>;
  onClose: () => void;
}

const VAULT_SWATCHES = ['#e2a355', '#56b881', '#639bff', '#e879a8', '#a78bfa', '#f97316', '#14b8a6'];

export const VaultSwitcherModal: React.FC<VaultSwitcherModalProps> = ({
  vaults,
  activeVaultId,
  onSelectVault,
  onCreateVault,
  onRenameVault,
  onDeleteVault,
  onClose,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newColor, setNewColor] = useState(VAULT_SWATCHES[1]);
  const [newMode, setNewMode] = useState<'blank' | 'demo' | 'duplicate'>('blank');
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editColor, setEditColor] = useState(VAULT_SWATCHES[0]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || busy) return;
    setBusy(true);
    try {
      await onCreateVault({
        name: newName.trim(),
        subtitle: newSubtitle.trim(),
        accentColor: newColor,
        mode: newMode,
      });
      setNewName('');
      setNewSubtitle('');
      setCreating(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim() || busy) return;
    setBusy(true);
    try {
      await onRenameVault(editingId, {
        name: editName.trim(),
        subtitle: editSubtitle.trim(),
        accentColor: editColor,
      });
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Vault Switcher"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        style={{ borderRadius: 'var(--vb-radius)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--vb-border)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
              <FolderKanban className="h-5 w-5 text-[var(--vb-accent)]" /> Switch Vault Profile
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Zero-login local vaults—each keeps its own library, theme, rubrics, Hall of Fame, and Life Eras.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vault switcher"
            className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Vault List */}
          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
            {vaults.map((v) => {
              const active = v.id === activeVaultId;
              const isEditing = editingId === v.id;
              const isConfirmingDelete = confirmDeleteId === v.id;

              if (isEditing) {
                return (
                  <form key={v.id} onSubmit={handleSaveEdit} className="space-y-3 bg-[var(--vb-surface-2)] p-4">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        placeholder="Vault name"
                        className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                      <input
                        value={editSubtitle}
                        onChange={(e) => setEditSubtitle(e.target.value)}
                        placeholder="Subtitle (optional)"
                        className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        {VAULT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setEditColor(hex)}
                            className={`h-5 w-5 border ${editColor === hex ? 'border-white ring-1 ring-[var(--vb-accent)]' : 'border-white/20'}`}
                            style={{ backgroundColor: hex, borderRadius: '4px' }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-[var(--vb-accent)] px-3 py-1 text-xs font-semibold text-[var(--vb-accent-fg)]"
                          style={{ borderRadius: '6px' }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={v.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                    active ? 'bg-[var(--vb-accent-soft)]' : 'hover:bg-[var(--vb-surface-2)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!active) onSelectVault(v.id);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 border border-white/20"
                      style={{ backgroundColor: v.accentColor || '#e2a355', borderRadius: '4px' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[var(--vb-text)]">{v.name}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--vb-accent)]" />}
                      </div>
                      <p className="truncate text-xs text-[var(--vb-muted)]">
                        {v.subtitle ? `${v.subtitle} · ` : ''}
                        <span className="font-mono-num">{v.itemCount ?? 0} worlds</span>
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onDeleteVault(v.id);
                              setConfirmDeleteId(null);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                          style={{ borderRadius: '5px' }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(v.id);
                            setEditName(v.name);
                            setEditSubtitle(v.subtitle || '');
                            setEditColor(v.accentColor || VAULT_SWATCHES[0]);
                          }}
                          aria-label={`Edit ${v.name}`}
                          className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {v.id !== 'main' && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(v.id)}
                            aria-label={`Delete ${v.name}`}
                            className="p-1.5 text-[var(--vb-muted)] hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* New Vault Creator */}
          {!creating ? (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex w-full items-center justify-center gap-2 border border-dashed border-[var(--vb-border-strong)] py-3 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <Plus className="h-4 w-4" /> Create a new vault profile
            </button>
          ) : (
            <form
              onSubmit={handleCreate}
              className="space-y-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] p-4"
              style={{ borderRadius: '8px' }}
            >
              <p className="text-xs font-semibold text-[var(--vb-text)]">New Vault Profile</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  placeholder="e.g. Partner’s Archive, Comfort Vault…"
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                />
                <input
                  value={newSubtitle}
                  onChange={(e) => setNewSubtitle(e.target.value)}
                  placeholder="Short note (optional)…"
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {VAULT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewColor(hex)}
                      aria-label={`Vault color ${hex}`}
                      className={`h-6 w-6 border ${newColor === hex ? 'border-white ring-1 ring-[var(--vb-accent)]' : 'border-white/20'}`}
                      style={{ backgroundColor: hex, borderRadius: '4px' }}
                    />
                  ))}
                </div>
                <select
                  value={newMode}
                  onChange={(e) => setNewMode(e.target.value as 'blank' | 'demo' | 'duplicate')}
                  className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                >
                  <option value="blank">Start clean & empty</option>
                  <option value="demo">Start with demo worlds</option>
                  <option value="duplicate">Clone current vault</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
                  style={{ borderRadius: '6px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newName.trim() || busy}
                  className="bg-[var(--vb-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)] disabled:opacity-40"
                  style={{ borderRadius: '6px' }}
                >
                  {busy ? 'Creating…' : 'Create & open vault'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
