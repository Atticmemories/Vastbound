import type { CustomFieldDefinition, ExtensionManifest } from '../types/vastbound';

export const OVERRIDABLE_DESIGN_TOKENS: Array<{ key: string; label: string; hint: string }> = [
  { key: '--vb-bg', label: 'Canvas Background', hint: 'e.g. #090b10' },
  { key: '--vb-surface', label: 'Card / Rail Surface', hint: 'e.g. #111520' },
  { key: '--vb-surface-2', label: 'Inset Surface', hint: 'e.g. #181e2c' },
  { key: '--vb-text', label: 'Primary Text', hint: 'e.g. #f4f1ea' },
  { key: '--vb-muted', label: 'Muted Text', hint: 'e.g. #8f9ab0' },
  { key: '--vb-accent', label: 'Primary Accent', hint: 'e.g. #e2a355' },
  { key: '--vb-radius', label: 'Base Radius', hint: 'e.g. 10px' },
];

export const BUILTIN_STARTER_EXTENSION: ExtensionManifest = {
  id: 'vastbound.criterion-pack',
  name: 'Criterion Collector Pack',
  version: '1.0.0',
  author: 'Community Example',
  description: 'Adds physical edition fields (Spine #, Format, Label) and archival warm-linen accents as a safe, toggleable extension.',
  enabled: false,
  capabilities: ['fields', 'tokens', 'shelves'],
  tokenOverrides: {
    '--vb-accent': '#d4a35a',
    '--vb-radius': '6px',
  },
  customFields: [
    { id: 'ext_spine', key: 'spineNumber', label: 'Spine #', kind: 'number', appliesTo: ['Movie', 'TV'] },
    { id: 'ext_edition', key: 'physicalEdition', label: 'Edition / Format', kind: 'text', appliesTo: ['Movie', 'Book', 'Game', 'Music'] },
  ],
  shelfTemplates: ['Criterion Collection', 'Director Spotlights', 'Weekend Double Features'],
  installedAt: new Date().toISOString(),
};

export function createExtensionTemplateJson(): string {
  return JSON.stringify(
    {
      kind: 'vastbound-extension',
      manifestVersion: 1,
      id: 'org.your-handle.my-addon',
      name: 'My Custom Vastbound Add-on',
      version: '0.1.0',
      author: 'Your Name',
      description: 'Declarative extension manifest that survives core updates.',
      capabilities: ['tokens', 'fields', 'shelves'],
      tokenOverrides: {
        '--vb-accent': '#68b0e8',
        '--vb-radius': '8px',
      },
      customFields: [
        {
          id: 'cf_location',
          key: 'storageShelf',
          label: 'Physical Shelf / Box',
          kind: 'text',
        },
      ],
      shelfTemplates: ['Rewatch Queue', 'Borrowed From Friends'],
    },
    null,
    2
  );
}

export function parseExtensionManifestJson(raw: string): {
  ok: boolean;
  manifest?: ExtensionManifest;
  error?: string;
} {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON manifest.' };
    }
    if (parsed.kind && parsed.kind !== 'vastbound-extension') {
      return { ok: false, error: 'Expected kind "vastbound-extension".' };
    }
    const id = String(parsed.id || '').trim();
    const name = String(parsed.name || '').trim();
    if (!id || !name) {
      return { ok: false, error: 'Manifest must include both "id" and "name".' };
    }
    const validCaps = new Set(['tokens', 'fields', 'shelves', 'webhook-template']);
    const capabilities = Array.isArray(parsed.capabilities)
      ? parsed.capabilities.filter((c: unknown) => typeof c === 'string' && validCaps.has(c))
      : [];
    const customFields: CustomFieldDefinition[] = Array.isArray(parsed.customFields)
      ? parsed.customFields
          .filter((f: any) => f && f.key && f.label)
          .map((f: any) => ({
            id: String(f.id || `cf_${f.key}`),
            key: String(f.key).slice(0, 40),
            label: String(f.label).slice(0, 50),
            kind: f.kind === 'number' || f.kind === 'select' || f.kind === 'url' ? f.kind : 'text',
            options: Array.isArray(f.options) ? f.options.map(String) : undefined,
          }))
      : [];
    const tokenOverrides: Record<string, string> = {};
    if (parsed.tokenOverrides && typeof parsed.tokenOverrides === 'object') {
      for (const [k, v] of Object.entries(parsed.tokenOverrides)) {
        if (k.startsWith('--vb-') && typeof v === 'string' && v.trim()) {
          tokenOverrides[k] = v.trim().slice(0, 64);
        }
      }
    }
    return {
      ok: true,
      manifest: {
        id: id.slice(0, 80),
        name: name.slice(0, 80),
        version: String(parsed.version || '1.0.0').slice(0, 24),
        author: parsed.author ? String(parsed.author).slice(0, 60) : undefined,
        description: String(parsed.description || 'Custom Vastbound extension.').slice(0, 220),
        enabled: true,
        capabilities,
        tokenOverrides: Object.keys(tokenOverrides).length > 0 ? tokenOverrides : undefined,
        customFields: customFields.length > 0 ? customFields : undefined,
        shelfTemplates: Array.isArray(parsed.shelfTemplates)
          ? parsed.shelfTemplates.map(String).slice(0, 12)
          : undefined,
        installedAt: new Date().toISOString(),
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse extension JSON.' };
  }
}
