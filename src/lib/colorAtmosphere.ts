import { useEffect, useMemo, useState } from 'react';
import type { ThemeId } from '../types/vastbound';

export interface ChameleonPalette {
  accent: string;
  soft: string;
  glow: string;
  border: string;
  rgb: [number, number, number];
  source: 'sampled' | 'fallback' | 'disabled';
}

const LIGHT_THEMES = new Set<ThemeId>(['paper', 'parchment', 'sakura']);

// Curated cinema-grade fallback hues when external cover hosts block CORS pixel reads
const ARCHIVAL_FALLBACK_HUES = [32, 18, 44, 158, 198, 214, 266, 338, 12, 174];

const sampleCache = new Map<string, [number, number, number] | null>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function buildPaletteFromHsl(
  hue: number,
  sat: number,
  light: number,
  isLightTheme: boolean,
  source: 'sampled' | 'fallback'
): ChameleonPalette {
  const clampedSat = isLightTheme
    ? Math.max(38, Math.min(62, sat))
    : Math.max(42, Math.min(68, sat));
  const clampedLight = isLightTheme
    ? Math.max(34, Math.min(46, light))
    : Math.max(58, Math.min(70, light));

  const rgb = hslToRgb(((hue % 360) + 360) % 360, clampedSat, clampedLight);
  const [r, g, b] = rgb;

  return {
    accent: `rgb(${r}, ${g}, ${b})`,
    soft: `rgba(${r}, ${g}, ${b}, ${isLightTheme ? 0.13 : 0.17})`,
    glow: `rgba(${r}, ${g}, ${b}, ${isLightTheme ? 0.16 : 0.24})`,
    border: `rgba(${r}, ${g}, ${b}, ${isLightTheme ? 0.34 : 0.38})`,
    rgb,
    source,
  };
}

function makeDeterministicFallback(seed: string, isLightTheme: boolean): ChameleonPalette {
  const h = hashString(seed || 'vastbound');
  const hue = ARCHIVAL_FALLBACK_HUES[h % ARCHIVAL_FALLBACK_HUES.length] + ((h % 13) - 6);
  return buildPaletteFromHsl(hue, 52, isLightTheme ? 40 : 64, isLightTheme, 'fallback');
}

function extractDominantRgbFromImage(url: string): Promise<[number, number, number] | null> {
  if (sampleCache.has(url)) {
    return Promise.resolve(sampleCache.get(url) ?? null);
  }
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !url) {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    let settled = false;
    const finish = (rgb: [number, number, number] | null) => {
      if (settled) return;
      settled = true;
      sampleCache.set(url, rgb);
      resolve(rgb);
    };

    const timer = window.setTimeout(() => finish(null), 3200);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // 18 hue buckets (20deg each) weighted by chromatic vibrancy & mid-tone suitability
        const buckets = Array.from({ length: 18 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
        let totalWeight = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const [h, s, l] = rgbToHsl(r, g, b);
          if (l < 14 || l > 88 || s < 16) continue;

          const midToneBonus = 1 - Math.abs(l - 50) / 52;
          const weight = (s / 100) * Math.max(0.2, midToneBonus);
          const idx = Math.floor((((h % 360) + 360) % 360) / 20) % 18;
          buckets[idx].weight += weight;
          buckets[idx].r += r * weight;
          buckets[idx].g += g * weight;
          buckets[idx].b += b * weight;
          totalWeight += weight;
        }

        if (totalWeight <= 0) {
          finish(null);
          return;
        }

        buckets.sort((a, b) => b.weight - a.weight);
        const top = buckets[0];
        finish([
          Math.round(top.r / top.weight),
          Math.round(top.g / top.weight),
          Math.round(top.b / top.weight),
        ]);
      } catch {
        // Cross-origin tainted canvas — gracefully fall back without throwing
        finish(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    img.src = url;
  });
}

const DISABLED_PALETTE: ChameleonPalette = {
  accent: 'var(--vb-accent)',
  soft: 'var(--vb-accent-soft)',
  glow: 'var(--vb-accent-soft)',
  border: 'var(--vb-border-strong)',
  rgb: [226, 163, 85],
  source: 'disabled',
};

export function useChameleonPalette(
  imageUrl: string | undefined,
  fallbackSeed: string,
  enabled: boolean,
  themeId?: ThemeId
): ChameleonPalette {
  const isLightTheme = useMemo(() => {
    if (themeId) return LIGHT_THEMES.has(themeId);
    if (typeof document !== 'undefined') {
      const domTheme = document.documentElement.dataset.theme as ThemeId | undefined;
      if (domTheme) return LIGHT_THEMES.has(domTheme);
    }
    return false;
  }, [themeId]);

  const [sampledRgb, setSampledRgb] = useState<[number, number, number] | null>(() =>
    imageUrl && sampleCache.has(imageUrl) ? (sampleCache.get(imageUrl) ?? null) : null
  );

  useEffect(() => {
    if (!enabled || !imageUrl) {
      setSampledRgb(null);
      return;
    }

    let cancelled = false;
    extractDominantRgbFromImage(imageUrl).then((rgb) => {
      if (!cancelled) setSampledRgb(rgb);
    });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, enabled]);

  return useMemo(() => {
    if (!enabled) return DISABLED_PALETTE;
    if (sampledRgb) {
      const [h, s, l] = rgbToHsl(sampledRgb[0], sampledRgb[1], sampledRgb[2]);
      return buildPaletteFromHsl(h, s, l, isLightTheme, 'sampled');
    }
    return makeDeterministicFallback(fallbackSeed, isLightTheme);
  }, [enabled, sampledRgb, fallbackSeed, isLightTheme]);
}
