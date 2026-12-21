import React, { useEffect, useRef, useState } from 'react';
import {
  Blocks,
  Code2,
  Copy,
  Download,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  Webhook,
} from 'lucide-react';
import {
  BUILTIN_STARTER_EXTENSION,
  OVERRIDABLE_DESIGN_TOKENS,
  createExtensionTemplateJson,
  parseExtensionManifestJson,
} from '../lib/extensions';
import type {
  AppearanceSettings,
  CustomFieldDefinition,
  ExtensionManifest,
} from '../types/vastbound';

interface LayeredCustomizationPanelProps {
  settings: AppearanceSettings;
  activeVaultId: string;
  onUpdateSettings: (patch: Partial<AppearanceSettings>) => void;
  onNotify: (ok: boolean, text: string) => void;
}

interface OutboundWebhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt: string;
}

const WEBHOOK_EVENTS = ['vault.saved', 'item.added', 'item.completed', 'session.logged'] as const;

export const LayeredCustomizationPanel: React.FC<LayeredCustomizationPanelProps> = ({
  settings,
  activeVaultId,
  onUpdateSettings,
  onNotify,
}) => {
  const manifestInputRef = useRef<HTMLInputElement>(null);

  // Layer 1: Custom Fields
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldKind, setFieldKind] = useState<CustomFieldDefinition['kind']>('text');

  // Layer 2: Scoped Token Overrides
  const [tokenDraft, setTokenDraft] = useState<Record<string, string>>(settings.tokenOverrides || {});

  // Layer 3: Outbound Event Webhooks
  const [webhooks, setWebhooks] = useState<OutboundWebhook[]>([]);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>(['item.completed', 'session.logged']);
  const [testingWhId, setTestingWhId] = useState<string | null>(null);

  useEffect(() => {
    setTokenDraft(settings.tokenOverrides || {});
  }, [settings.tokenOverrides]);

  useEffect(() => {
    fetch('/api/webhooks')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.webhooks)) setWebhooks(d.webhooks);
      })
      .catch(() => {});
  }, []);

  const customFields = settings.customFields || [];
  const extensions = settings.extensions || [];

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = fieldLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32);
    if (!key) return;
    if (customFields.some((f) => f.key === key)) {
      onNotify(false, `A field with key “${key}” already exists.`);
      return;
    }
    const next: CustomFieldDefinition[] = [
      ...customFields,
      { id: `cf_${Date.now().toString(36)}`, key, label: label.slice(0, 40), kind: fieldKind },
    ];
    onUpdateSettings({ customFields: next });
    setFieldLabel('');
    onNotify(true, `Added custom field “${label}”.`);
  };

  const handleRemoveField = (id: string) => {
    onUpdateSettings({ customFields: customFields.filter((f) => f.id !== id) });
  };

  const handleApplyTokens = () => {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(tokenDraft)) {
      const trimmed = v.trim();
      if (trimmed) cleaned[k] = trimmed;
    }
    onUpdateSettings({ tokenOverrides: cleaned });
    onNotify(true, 'Applied scoped CSS design token overrides.');
  };

  const handleResetTokens = () => {
    setTokenDraft({});
    onUpdateSettings({ tokenOverrides: {} });
    onNotify(true, 'Cleared custom design token overrides.');
  };

  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whUrl.trim()) return;
    try {
      const res = await fetch('/api/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: whName.trim() || 'Custom Hook',
          url: whUrl.trim(),
          events: whEvents.length > 0 ? whEvents : ['vault.saved'],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(false, json.error || 'Could not save webhook.');
        return;
      }
      setWebhooks((prev) => [...prev, json.webhook]);
      setWhName('');
      setWhUrl('');
      onNotify(true, `Registered outbound webhook “${json.webhook.name}”.`);
    } catch {
      onNotify(false, 'Could not reach server webhooks API.');
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    await fetch(`/api/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    setWebhooks((prev) => prev.filter((w) => w.id !== id));
    onNotify(true, 'Removed outbound webhook.');
  };

  const handleTestWebhook = async (hook: OutboundWebhook) => {
    setTestingWhId(hook.id);
    try {
      const res = await fetch('/api/webhooks/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: hook.url, event: hook.events[0] || 'vault.test' }),
      });
      const json = await res.json();
      onNotify(
        Boolean(json.ok),
        json.ok
          ? `Test event delivered to “${hook.name}” (HTTP ${json.status}).`
          : json.error || `Endpoint responded with HTTP ${json.status}.`
      );
    } catch {
      onNotify(false, 'Could not send test webhook event.');
    } finally {
      setTestingWhId(null);
    }
  };

  const handleInstallStarterExt = () => {
    if (extensions.some((x) => x.id === BUILTIN_STARTER_EXTENSION.id)) {
      onNotify(false, 'Criterion Collector Pack is already installed.');
      return;
    }
    onUpdateSettings({
      extensions: [...extensions, { ...BUILTIN_STARTER_EXTENSION, enabled: true, installedAt: new Date().toISOString() }],
    });
    onNotify(true, 'Installed & enabled Criterion Collector Pack.');
  };

  const handleToggleExt = (id: string) => {
    onUpdateSettings({
      extensions: extensions.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)),
    });
  };

  const handleRemoveExt = (id: string) => {
    onUpdateSettings({ extensions: extensions.filter((x) => x.id !== id) });
    onNotify(true, 'Removed extension manifest.');
  };

  const handleDownloadSdkTemplate = () => {
    const blob = new Blob([createExtensionTemplateJson()], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-addon.vastbound-ext.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(true, 'Downloaded extension manifest SDK template.');
  };

  const handleImportManifest = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = parseExtensionManifestJson(text);
    if (!res.ok || !res.manifest) {
      onNotify(false, res.error || 'Invalid extension manifest.');
      return;
    }
    const existingIdx = extensions.findIndex((x) => x.id === res.manifest!.id);
    const next: ExtensionManifest[] =
      existingIdx >= 0
        ? extensions.map((x, idx) => (idx === existingIdx ? res.manifest! : x))
        : [...extensions, res.manifest!];
    onUpdateSettings({ extensions: next });
    onNotify(true, `Loaded extension “${res.manifest.name}” v${res.manifest.version}.`);
  };

  const curlExample = `curl "http://localhost:3000/api/vault?vaultId=${activeVaultId}"`;

  return (
    <div className="space-y-6">
      {/* Layer 1 — Custom Fields (No-Code Data Schema) */}
      <section
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div>
          <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--vb-accent)]">
            Layer 1 · Configuration (No-Code)
          </p>
          <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">Custom Schema Fields</h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Define extra data fields stored safely in your archive configuration so upgrades never overwrite them.
          </p>
        </div>

        <form onSubmit={handleAddField} className="flex flex-wrap items-center gap-2">
          <input
            value={fieldLabel}
            onChange={(e) => setFieldLabel(e.target.value)}
            placeholder="Field label (e.g. Shelf Location, Format, Borrowed By)…"
            className="min-w-[220px] flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          />
          <select
            value={fieldKind}
            onChange={(e) => setFieldKind(e.target.value as CustomFieldDefinition['kind'])}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="url">URL</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <Plus className="h-3.5 w-3.5" /> Add field
          </button>
        </form>

        {customFields.length > 0 && (
          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
            {customFields.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-semibold text-[var(--vb-text)]">{f.label}</span>
                  <code className="font-mono-num text-[11px] text-[var(--vb-muted)]">{f.key}</code>
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[var(--vb-accent)]">
                    {f.kind}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveField(f.id)}
                  aria-label={`Remove field ${f.label}`}
                  className="p-1 text-[var(--vb-muted)] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Layer 2 — Scoped CSS Design Token Overrides */}
      <section
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--vb-accent)]">
              Layer 2 · Appearance & Overrides
            </p>
            <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
              <Code2 className="h-5 w-5 text-[var(--vb-accent)]" /> Scoped Design Token Overrides
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Override allowlisted <code>--vb-*</code> CSS variables safely on top of any theme—survives releases with zero core CSS edits.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetTokens}
              className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={handleApplyTokens}
              className="bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '6px' }}
            >
              Apply tokens
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OVERRIDABLE_DESIGN_TOKENS.map((tok) => (
            <label key={tok.key} className="space-y-1 text-xs">
              <span className="flex items-center justify-between gap-2 text-[var(--vb-text)] font-medium">
                <span>{tok.label}</span>
                <code className="font-mono-num text-[10px] text-[var(--vb-muted)]">{tok.key}</code>
              </span>
              <input
                value={tokenDraft[tok.key] || ''}
                onChange={(e) => setTokenDraft((prev) => ({ ...prev, [tok.key]: e.target.value }))}
                placeholder={tok.hint}
                className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-mono-num text-xs text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
                style={{ borderRadius: '6px' }}
              />
            </label>
          ))}
        </div>
      </section>

      {/* Layer 3 — Integrations: Outbound Event Webhooks & Scoped REST API */}
      <section
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div>
          <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--vb-accent)]">
            Layer 3 · Integration (APIs, Webhooks & Hooks)
          </p>
          <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
            <Webhook className="h-5 w-5 text-[var(--vb-accent)]" /> Outbound Event Hooks & REST API
          </h2>
          <p className="text-xs text-[var(--vb-muted)]">
            Register external endpoints to react to lifecycle events, or script directly against the scoped vault REST API.
          </p>
        </div>

        <form onSubmit={handleAddWebhook} className="grid grid-cols-1 gap-3 md:grid-cols-[180px_1fr_auto]">
          <input
            value={whName}
            onChange={(e) => setWhName(e.target.value)}
            placeholder="Hook name (e.g. Discord)"
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          />
          <input
            value={whUrl}
            onChange={(e) => setWhUrl(e.target.value)}
            placeholder="https://example.com/webhook"
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] whitespace-nowrap"
            style={{ borderRadius: '8px' }}
          >
            <Plus className="h-3.5 w-3.5" /> Register hook
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--vb-muted)]">Events:</span>
          {WEBHOOK_EVENTS.map((ev) => {
            const on = whEvents.includes(ev);
            return (
              <button
                key={ev}
                type="button"
                onClick={() =>
                  setWhEvents((prev) => (prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]))
                }
                className={`border px-2.5 py-1 font-mono-num text-[11px] transition-colors ${
                  on
                    ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                    : 'border-[var(--vb-border)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)]'
                }`}
                style={{ borderRadius: '6px' }}
              >
                {ev}
              </button>
            );
          })}
        </div>

        {webhooks.length > 0 && (
          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
            {webhooks.map((hook) => (
              <div key={hook.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-[var(--vb-text)]">{hook.name}</p>
                  <p className="truncate font-mono-num text-[11px] text-[var(--vb-muted)]">{hook.url}</p>
                  <p className="font-mono-num text-[10px] text-[var(--vb-accent)]">{hook.events.join(' · ')}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={testingWhId === hook.id}
                    onClick={() => handleTestWebhook(hook)}
                    className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] px-2.5 py-1 text-xs hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  >
                    <Send className="h-3 w-3" /> {testingWhId === hook.id ? 'Sending…' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteWebhook(hook.id)}
                    aria-label={`Delete webhook ${hook.name}`}
                    className="p-1 text-[var(--vb-muted)] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-4 py-3 text-xs"
          style={{ borderRadius: '8px' }}
        >
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--vb-muted)]">Scoped Vault REST API (vault: <code>{activeVaultId}</code>)</p>
            <code className="block truncate font-mono-num text-[11px] text-[var(--vb-text)]">{curlExample}</code>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(curlExample);
              onNotify(true, 'Copied REST API curl command.');
            }}
            className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline whitespace-nowrap shrink-0"
          >
            <Copy className="h-3 w-3" /> Copy curl
          </button>
        </div>
      </section>

      {/* Layer 4 — Extensions & Manifest SDK */}
      <section
        className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--vb-accent)]">
              Layer 4 · Extensions & Plugins SDK
            </p>
            <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
              <Blocks className="h-5 w-5 text-[var(--vb-accent)]" /> Declarative Extension Manifests
            </h2>
            <p className="text-xs text-[var(--vb-muted)]">
              Package custom tokens, fields, and shelf templates into portable JSON manifests with independent toggle lifecycles.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSdkTemplate}
              className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
              style={{ borderRadius: '8px' }}
            >
              <Download className="h-3.5 w-3.5" /> SDK template
            </button>
            <button
              type="button"
              onClick={() => manifestInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
              style={{ borderRadius: '8px' }}
            >
              <Upload className="h-3.5 w-3.5" /> Import manifest
            </button>
            <input
              ref={manifestInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={handleImportManifest}
            />
          </div>
        </div>

        {extensions.length === 0 ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-[var(--vb-border-strong)] p-4 text-xs"
            style={{ borderRadius: '8px' }}
          >
            <span className="text-[var(--vb-muted)]">
              No extensions installed yet. Try the starter Criterion Collector Pack or import your own manifest.
            </span>
            <button
              type="button"
              onClick={handleInstallStarterExt}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
              style={{ borderRadius: '6px' }}
            >
              Install example pack
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
            {extensions.map((ext) => (
              <div key={ext.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 text-xs">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--vb-text)]">{ext.name}</span>
                    <span className="font-mono-num text-[10px] text-[var(--vb-muted)]">v{ext.version}</span>
                    {ext.author && <span className="text-[11px] text-[var(--vb-muted)]">by {ext.author}</span>}
                  </div>
                  <p className="text-[var(--vb-muted)]">{ext.description}</p>
                  <p className="font-mono-num text-[10px] text-[var(--vb-accent)]">
                    {ext.capabilities.join(' · ') || 'metadata'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ext.enabled}
                    aria-label={`Toggle ${ext.name}`}
                    onClick={() => handleToggleExt(ext.id)}
                    className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
                      ext.enabled
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent)]'
                        : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]'
                    }`}
                  >
                    <span
                      className={`block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                        ext.enabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveExt(ext.id)}
                    aria-label={`Remove ${ext.name}`}
                    className="p-1 text-[var(--vb-muted)] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
