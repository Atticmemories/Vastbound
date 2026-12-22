import type { AppearanceSettings, CardShape, FontStyle, ThemeId } from '../types/vastbound';

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  subtitle: string;
  isLight: boolean;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  accentFg: string;
  accentSoft: string;
  heroA: string;
  heroB: string;
}

export const THEME_LIST: ThemeSpec[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Cinema',
    subtitle: 'Deep theater slate with warm amber brass',
    isLight: false,
    bg: '#0c0f15',
    surface: '#131822',
    surface2: '#1a2130',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    text: '#f3f1eb',
    muted: '#949db0',
    accent: '#d9a441',
    accentFg: '#141008',
    accentSoft: 'rgba(217, 164, 65, 0.14)',
    heroA: '#181e2c',
    heroB: '#12151f',
  },
  {
    id: 'forest',
    name: 'Botanical Archive',
    subtitle: 'Editorial pine darkroom with sage highlight',
    isLight: false,
    bg: '#0b1310',
    surface: '#121d18',
    surface2: '#192822',
    border: 'rgba(220, 245, 232, 0.09)',
    borderStrong: 'rgba(220, 245, 232, 0.18)',
    text: '#eef4ef',
    muted: '#90a69a',
    accent: '#7cc692',
    accentFg: '#0a160f',
    accentSoft: 'rgba(124, 198, 146, 0.15)',
    heroA: '#15241d',
    heroB: '#0f1814',
  },
  {
    id: 'midnight',
    name: 'Midnight Ink',
    subtitle: 'Cool nocturnal indigo with crisp sky blue',
    isLight: false,
    bg: '#0b0f19',
    surface: '#121827',
    surface2: '#192236',
    border: 'rgba(215, 230, 255, 0.09)',
    borderStrong: 'rgba(215, 230, 255, 0.18)',
    text: '#eef2f9',
    muted: '#8d9cb8',
    accent: '#68b0e8',
    accentFg: '#07131f',
    accentSoft: 'rgba(104, 176, 232, 0.15)',
    heroA: '#162036',
    heroB: '#101524',
  },
  {
    id: 'sakura',
    name: 'Sakura Dusk',
    subtitle: 'Muted plum twilight with dusty rose',
    isLight: false,
    bg: '#130e14',
    surface: '#1c151e',
    surface2: '#261d29',
    border: 'rgba(255, 225, 235, 0.09)',
    borderStrong: 'rgba(255, 225, 235, 0.18)',
    text: '#f5eff4',
    muted: '#a896a6',
    accent: '#df8aa5',
    accentFg: '#1b0b11',
    accentSoft: 'rgba(223, 138, 165, 0.15)',
    heroA: '#251926',
    heroB: '#18111a',
  },
  {
    id: 'paper',
    name: 'Nordic Paper',
    subtitle: 'Crisp daylight gallery with deep spruce ink',
    isLight: true,
    bg: '#f6f5f0',
    surface: '#ffffff',
    surface2: '#eeece5',
    border: 'rgba(24, 24, 20, 0.09)',
    borderStrong: 'rgba(24, 24, 20, 0.18)',
    text: '#191916',
    muted: '#60615a',
    accent: '#235a4b',
    accentFg: '#ffffff',
    accentSoft: 'rgba(35, 90, 75, 0.11)',
    heroA: '#eceae1',
    heroB: '#faf9f5',
  },
  {
    id: 'parchment',
    name: 'Warm Parchment',
    subtitle: 'Archival linen ivory with sienna accent',
    isLight: true,
    bg: '#f3ede2',
    surface: '#fcf9f2',
    surface2: '#eae1d1',
    border: 'rgba(46, 34, 22, 0.1)',
    borderStrong: 'rgba(46, 34, 22, 0.2)',
    text: '#221c15',
    muted: '#6b5f52',
    accent: '#9a4d28',
    accentFg: '#ffffff',
    accentSoft: 'rgba(154, 77, 40, 0.12)',
    heroA: '#e8ddca',
    heroB: '#f9f5ec',
  },
];

export const ACCENT_SWATCHES = [
  { id: 'auto', label: 'Theme default', hex: '' },
  { id: '#d9a441', label: 'Brass Gold', hex: '#d9a441' },
  { id: '#7cc692', label: 'Botanical Sage', hex: '#7cc692' },
  { id: '#68b0e8', label: 'Nordic Sky', hex: '#68b0e8' },
  { id: '#df8aa5', label: 'Dusty Rose', hex: '#df8aa5' },
  { id: '#e07a5f', label: 'Terracotta', hex: '#e07a5f' },
  { id: '#a78bfa', label: 'Amethyst', hex: '#a78bfa' },
];

const RADIUS_MAP: Record<CardShape, string> = {
  sharp: '4px',
  soft: '12px',
  rounded: '20px',
};

const FONT_MAP: Record<FontStyle, { display: string; body: string }> = {
  editorial: {
    display: "'Fraunces', Georgia, serif",
    body: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  },
  modern: {
    display: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    body: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  },
  archival: {
    display: "'Fraunces', Georgia, serif",
    body: "Georgia, 'Times New Roman', serif",
  },
};

function hexToSoft(hex: string, alpha = 0.15): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(217, 164, 65, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function readableOnHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#111111' : '#ffffff';
}

export function getThemeSpec(id: ThemeId): ThemeSpec {
  return THEME_LIST.find((t) => t.id === id) || THEME_LIST[0];
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  const root = document.documentElement;
  const spec = getThemeSpec(settings.theme);
  const useCustomAccent = settings.accent && settings.accent !== 'auto' && /^#[0-9a-fA-F]{6}$/.test(settings.accent);
  const accent = useCustomAccent ? settings.accent : spec.accent;
  const accentFg = useCustomAccent ? readableOnHex(accent) : spec.accentFg;
  const accentSoft = useCustomAccent ? hexToSoft(accent, spec.isLight ? 0.12 : 0.16) : spec.accentSoft;
  const fonts = FONT_MAP[settings.fontStyle] || FONT_MAP.editorial;

  const radiusPx =
    typeof settings.customRadiusPx === 'number' && !Number.isNaN(settings.customRadiusPx)
      ? `${Math.max(0, Math.min(24, Math.round(settings.customRadiusPx)))}px`
      : RADIUS_MAP[settings.cardShape] || '12px';

  const backdropPct =
    typeof settings.backdropOpacity === 'number' && !Number.isNaN(settings.backdropOpacity)
      ? Math.max(0, Math.min(60, Math.round(settings.backdropOpacity))) / 100
      : 0.28;

  root.style.setProperty('--vb-bg', spec.bg);
  root.style.setProperty('--vb-surface', spec.surface);
  root.style.setProperty('--vb-surface-2', spec.surface2);
  root.style.setProperty('--vb-border', spec.border);
  root.style.setProperty('--vb-border-strong', spec.borderStrong);
  root.style.setProperty('--vb-text', spec.text);
  root.style.setProperty('--vb-muted', spec.muted);
  root.style.setProperty('--vb-accent', accent);
  root.style.setProperty('--vb-accent-fg', accentFg);
  root.style.setProperty('--vb-accent-soft', accentSoft);
  root.style.setProperty('--vb-hero-a', spec.heroA);
  root.style.setProperty('--vb-hero-b', spec.heroB);
  root.style.setProperty('--vb-radius', radiusPx);
  root.style.setProperty('--vb-backdrop-opacity', String(backdropPct));
  root.style.setProperty('--vb-font-display', fonts.display);
  root.style.setProperty('--vb-font-body', fonts.body);
  root.dataset.theme = spec.id;
  root.dataset.density = settings.density;
  root.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';
  root.dataset.texture = settings.surfaceTexture || 'clean';

  const textSizeMap: Record<string, string> = {
    compact: '14.5px',
    default: '16px',
    large: '17.5px',
    xlarge: '19px',
  };
  const gridGapMap: Record<string, string> = {
    compact: '12px',
    cozy: '16px',
    spacious: '24px',
  };
  root.style.setProperty('--vb-grid-gap', gridGapMap[settings.density] || '16px');
  root.style.fontSize = textSizeMap[settings.textScale || 'default'] || '16px';
  root.dataset.displayScale = settings.displayScale || 'standard';

  // Layer 2 & 4: Scoped allowlisted CSS design token overrides (extension tokens -> user overrides)
  const SAFE_TOKEN_KEYS = new Set([
    '--vb-bg',
    '--vb-surface',
    '--vb-surface-2',
    '--vb-border',
    '--vb-border-strong',
    '--vb-text',
    '--vb-muted',
    '--vb-accent',
    '--vb-accent-fg',
    '--vb-accent-soft',
    '--vb-radius',
  ]);
  const isSafeCssValue = (v: string) => v.length > 0 && v.length <= 64 && !/[{};<>\\]/.test(v);

  for (const ext of settings.extensions || []) {
    if (!ext.enabled || !ext.tokenOverrides) continue;
    for (const [k, v] of Object.entries(ext.tokenOverrides)) {
      if (SAFE_TOKEN_KEYS.has(k) && typeof v === 'string' && isSafeCssValue(v.trim())) {
        root.style.setProperty(k, v.trim());
      }
    }
  }
  if (settings.tokenOverrides) {
    for (const [k, v] of Object.entries(settings.tokenOverrides)) {
      if (SAFE_TOKEN_KEYS.has(k) && typeof v === 'string' && isSafeCssValue(v.trim())) {
        root.style.setProperty(k, v.trim());
      }
    }
  }
}

export interface SkinPresetFile {
  kind: 'vastbound-skin-preset';
  version: 1;
  name: string;
  exportedAt: string;
  skin: Partial<AppearanceSettings>;
}

export function createSkinPresetJson(settings: AppearanceSettings, name = 'Custom Vastbound Skin'): string {
  const payload: SkinPresetFile = {
    kind: 'vastbound-skin-preset',
    version: 1,
    name,
    exportedAt: new Date().toISOString(),
    skin: {
      theme: settings.theme,
      layoutMode: settings.layoutMode,
      accent: settings.accent,
      tone: settings.tone,
      density: settings.density,
      cardShape: settings.cardShape,
      customRadiusPx: settings.customRadiusPx,
      backdropOpacity: settings.backdropOpacity,
      fontStyle: settings.fontStyle,
      posterSize: settings.posterSize,
      ratingScale: settings.ratingScale,
      surfaceTexture: settings.surfaceTexture,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSkinPresetJson(raw: string): { ok: boolean; skin?: Partial<AppearanceSettings>; name?: string; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.kind !== 'vastbound-skin-preset' || !parsed?.skin || typeof parsed.skin !== 'object') {
      return { ok: false, error: 'File is not a valid Vastbound skin preset.' };
    }
    const s = parsed.skin;
    const validThemes = new Set(THEME_LIST.map((t) => t.id));
    const clean: Partial<AppearanceSettings> = {};
    if (typeof s.theme === 'string' && validThemes.has(s.theme as ThemeId)) clean.theme = s.theme as ThemeId;
    if (
      s.layoutMode === 'cinematic' ||
      s.layoutMode === 'editorial' ||
      s.layoutMode === 'hub' ||
      s.layoutMode === 'topnav' ||
      s.layoutMode === 'gallery' ||
      s.layoutMode === 'command'
    ) {
      clean.layoutMode = s.layoutMode;
    }
    if (typeof s.accent === 'string' && (s.accent === 'auto' || /^#[0-9a-fA-F]{6}$/.test(s.accent))) clean.accent = s.accent;
    if (s.tone === 'reflective' || s.tone === 'playful' || s.tone === 'minimal' || s.tone === 'off') clean.tone = s.tone;
    if (s.density === 'compact' || s.density === 'cozy' || s.density === 'spacious') clean.density = s.density;
    if (s.cardShape === 'sharp' || s.cardShape === 'soft' || s.cardShape === 'rounded') clean.cardShape = s.cardShape;
    if (typeof s.customRadiusPx === 'number') clean.customRadiusPx = Math.max(0, Math.min(24, Math.round(s.customRadiusPx)));
    if (typeof s.backdropOpacity === 'number') clean.backdropOpacity = Math.max(0, Math.min(60, Math.round(s.backdropOpacity)));
    if (s.fontStyle === 'editorial' || s.fontStyle === 'modern' || s.fontStyle === 'archival') clean.fontStyle = s.fontStyle;
    if (s.posterSize === 'small' || s.posterSize === 'medium' || s.posterSize === 'large') clean.posterSize = s.posterSize;
    if (s.ratingScale === 'decimal10' || s.ratingScale === 'stars5' || s.ratingScale === 'percent100' || s.ratingScale === 'tiers') clean.ratingScale = s.ratingScale;
    if (s.surfaceTexture === 'clean' || s.surfaceTexture === 'film-grain' || s.surfaceTexture === 'paper-grain') clean.surfaceTexture = s.surfaceTexture;
    return { ok: true, skin: clean, name: typeof parsed.name === 'string' ? parsed.name : 'Imported Skin' };
  } catch {
    return { ok: false, error: 'Could not read skin preset JSON.' };
  }
}
