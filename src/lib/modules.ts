import type { AdaptivePresetId, AppearanceSettings, EnabledModules } from '../types/vastbound';

export type ModuleKey = keyof EnabledModules;
export type ModuleGroup = 'Navigation' | 'World Details' | 'Header & Tools' | 'Advanced';

export interface ModuleDefinition {
  id: ModuleKey;
  group: ModuleGroup;
  label: string;
  description: string;
}

export const MODULE_GROUPS: ModuleGroup[] = [
  'Navigation',
  'World Details',
  'Header & Tools',
  'Advanced',
];

export const MODULE_META: ModuleDefinition[] = [
  {
    id: 'shelves',
    group: 'Navigation',
    label: 'My Shelves',
    description: 'Curated custom collections inside your Library.',
  },
  {
    id: 'insights',
    group: 'Navigation',
    label: 'Insights & Heatmap',
    description: 'Reading/watching stats, taste histogram, and session history.',
  },
  {
    id: 'vault',
    group: 'Navigation',
    label: 'Trophy Vault',
    description: 'Achievements, milestones, and unlock ceremonies.',
  },
  {
    id: 'radar',
    group: 'Navigation',
    label: 'Release Radar',
    description: 'Upcoming and recently released dates from your archive.',
  },
  {
    id: 'eras',
    group: 'Navigation',
    label: 'Life Eras',
    description: 'Group worlds into named chapters of your life.',
  },
  {
    id: 'constellation',
    group: 'Navigation',
    label: 'Constellation Map',
    description: 'Interactive graph of sequels, adaptations, and linked worlds.',
  },
  {
    id: 'physicalShelf',
    group: 'World Details',
    label: 'Collector Shelf & Physical Cases',
    description: 'Tactile book spines, vinyl sleeves, and steelbook displays.',
  },
  {
    id: 'scrapbook',
    group: 'World Details',
    label: 'Memory Scrapbook',
    description: 'Save scene stills, quotes, and audio snippets inside each world.',
  },
  {
    id: 'rubrics',
    group: 'World Details',
    label: 'Weighted Rating Rubrics',
    description: 'Score story, craft, pacing, and sound with a radar chart.',
  },
  {
    id: 'revisits',
    group: 'World Details',
    label: 'Rewatch & Replay Log',
    description: 'Track second readings, rewatches, and shifting ratings over time.',
  },
  {
    id: 'tonightsPick',
    group: 'Header & Tools',
    label: 'Tonight’s Pick',
    description: 'Quick recommendation drawer on your Overview home screen.',
  },
  {
    id: 'timer',
    group: 'Header & Tools',
    label: 'Live Session Timer',
    description: 'Stopwatch in the header and cards to log real session minutes.',
  },
  {
    id: 'couchMode',
    group: 'Header & Tools',
    label: 'Couch / Big-Screen Mode',
    description: 'Enlarged focus rings and keyboard-first TV navigation.',
  },
  {
    id: 'selfHost',
    group: 'Advanced',
    label: 'Self-Host & Jellyfin Sync',
    description: 'Webhook automation, LAN server pull, and Docker setup tools.',
  },
];

export const PRESET_MODULES: Record<Exclude<AdaptivePresetId, 'custom'>, EnabledModules> = {
  minimalist: {
    shelves: false,
    eras: false,
    constellation: false,
    radar: false,
    insights: false,
    vault: false,
    timer: false,
    couchMode: false,
    scrapbook: false,
    rubrics: false,
    revisits: false,
    physicalShelf: false,
    tonightsPick: false,
    selfHost: false,
  },
  balanced: {
    shelves: true,
    eras: false,
    constellation: false,
    radar: true,
    insights: true,
    vault: true,
    timer: false,
    couchMode: false,
    scrapbook: false,
    rubrics: false,
    revisits: false,
    physicalShelf: true,
    tonightsPick: true,
    selfHost: false,
  },
  collector: {
    shelves: true,
    eras: true,
    constellation: true,
    radar: true,
    insights: true,
    vault: true,
    timer: true,
    couchMode: false,
    scrapbook: true,
    rubrics: true,
    revisits: true,
    physicalShelf: true,
    tonightsPick: true,
    selfHost: false,
  },
  selfhost: {
    shelves: true,
    eras: true,
    constellation: true,
    radar: true,
    insights: true,
    vault: true,
    timer: true,
    couchMode: false,
    scrapbook: true,
    rubrics: true,
    revisits: true,
    physicalShelf: true,
    tonightsPick: true,
    selfHost: true,
  },
};

export interface PresetDefinition {
  id: Exclude<AdaptivePresetId, 'custom'>;
  label: string;
  tagline: string;
  description: string;
}

export const PRESET_META: PresetDefinition[] = [
  {
    id: 'minimalist',
    label: 'Minimalist',
    tagline: 'Quiet & focused',
    description: 'Just Overview, Library, Discover, and clean world details. Zero extras.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    tagline: 'Recommended default',
    description: 'Shelves, collector covers, release radar, insights, trophies, and tonight’s pick.',
  },
  {
    id: 'collector',
    label: 'Collector',
    tagline: 'Full personal archive',
    description: 'Adds Life Eras, Constellation graph, scrapbook, rubrics, revisits, and live timer.',
  },
  {
    id: 'selfhost',
    label: 'Self-Hoster',
    tagline: 'Everything enabled',
    description: 'Every archive feature plus Jellyfin webhook sync, server pull, and Docker tools.',
  },
];

const MODULE_KEYS = MODULE_META.map((m) => m.id);

export function getEnabledModules(settings?: AppearanceSettings): EnabledModules {
  const base = PRESET_MODULES.balanced;
  const raw = settings?.enabledModules;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }
  const out = { ...base };
  for (const key of MODULE_KEYS) {
    if (typeof raw[key] === 'boolean') {
      out[key] = raw[key] as boolean;
    }
  }
  return out;
}

export function countEnabledModules(modules: EnabledModules): number {
  return MODULE_KEYS.reduce((n, k) => n + (modules[k] ? 1 : 0), 0);
}

export function detectPreset(modules: EnabledModules): AdaptivePresetId {
  for (const preset of PRESET_META) {
    const target = PRESET_MODULES[preset.id];
    if (MODULE_KEYS.every((k) => Boolean(modules[k]) === Boolean(target[k]))) {
      return preset.id;
    }
  }
  return 'custom';
}

export function isValidPresetId(value: unknown): value is AdaptivePresetId {
  return (
    value === 'minimalist' ||
    value === 'balanced' ||
    value === 'collector' ||
    value === 'selfhost' ||
    value === 'custom'
  );
}

export function sanitizeEnabledModules(raw: unknown): Partial<EnabledModules> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<EnabledModules> = {};
  for (const key of MODULE_KEYS) {
    const val = (raw as Record<string, unknown>)[key];
    if (typeof val === 'boolean') {
      out[key] = val;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
