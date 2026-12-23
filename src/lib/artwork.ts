import type { MediaType } from '../types/vastbound';

export const SQUARE_MEDIA_TYPES = new Set<MediaType>(['Music', 'Podcast', 'Audiobook']);

const LANDSCAPE_URL_HINTS =
  /header\.jpg|capsule_|_landscape|backdrop|widescreen|16x9|hero|banner|freetogame\.com\/g\//i;

export function isPortraitSteamUrl(url?: string): boolean {
  return Boolean(url && url.includes('library_600x900'));
}

export function looksLandscapeUrl(url?: string): boolean {
  if (!url) return false;
  return LANDSCAPE_URL_HINTS.test(url) && !isPortraitSteamUrl(url);
}

export function getSteamVerticalCover(provider?: string, id?: string): string | undefined {
  if (!id || !/^\d+$/.test(id)) return undefined;
  if (provider === 'steam' || provider === 'cheapshark') {
    return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`;
  }
  return undefined;
}

export interface PreferredArtwork {
  primaryUrl?: string;
  fallbackUrl?: string;
  /** True landscape URL for 16:9 hover preview cards when available. */
  previewBannerUrl?: string;
  /** True only when no portrait artwork exists or the primary URL itself is clearly landscape. */
  inferredLandscape: boolean;
  isSquareType: boolean;
}

/**
 * Portrait-first artwork selection shared across Discover and Library bento grids:
 * - Audio formats (Music, Podcast, Audiobook) prefer square 1:1 covers.
 * - Games from Steam/CheapShark prefer official vertical library_600x900_2x.jpg
 *   (which server.ts stores in `banner` while `poster` holds `header.jpg`).
 * - All other formats strictly prefer `poster` first and only fall back to `banner`
 *   when no portrait cover exists or it fails to load.
 */
export function getPreferredArtwork(opts: {
  type: MediaType;
  provider?: string;
  id?: string;
  poster?: string;
  banner?: string;
}): PreferredArtwork {
  const isSquareType = SQUARE_MEDIA_TYPES.has(opts.type);
  const poster = opts.poster?.trim() || undefined;
  const banner = opts.banner?.trim() || undefined;

  if (isSquareType) {
    const primaryUrl = poster || banner;
    const fallbackUrl = banner && banner !== primaryUrl ? banner : undefined;
    return {
      primaryUrl,
      fallbackUrl,
      previewBannerUrl: primaryUrl,
      inferredLandscape: false,
      isSquareType: true,
    };
  }

  // Handle Steam/CheapShark where `banner` is already library_600x900_2x.jpg or derivable by numeric app ID
  if (opts.type === 'Game') {
    const portraitCandidate =
      isPortraitSteamUrl(poster)
        ? poster
        : isPortraitSteamUrl(banner)
          ? banner
          : getSteamVerticalCover(opts.provider, opts.id);

    if (portraitCandidate) {
      const landscapeFallback =
        poster && poster !== portraitCandidate && !isPortraitSteamUrl(poster)
          ? poster
          : banner && banner !== portraitCandidate && !isPortraitSteamUrl(banner)
            ? banner
            : undefined;
      return {
        primaryUrl: portraitCandidate,
        fallbackUrl: landscapeFallback,
        previewBannerUrl: landscapeFallback || banner || poster,
        // Wait for real natural dimensions; if 600x900 404s and header.jpg loads, ratio > 1.2 flips it wide.
        inferredLandscape: false,
        isSquareType: false,
      };
    }
  }

  const primaryUrl = poster || banner;
  const fallbackUrl =
    primaryUrl === poster
      ? banner && banner !== poster
        ? banner
        : undefined
      : poster && poster !== banner
        ? poster
        : undefined;

  const previewBannerUrl =
    banner && !isPortraitSteamUrl(banner)
      ? banner
      : poster && looksLandscapeUrl(poster)
        ? poster
        : banner || poster;

  // Only infer landscape pre-load when no portrait URL exists or the primary URL itself is unmistakably landscape
  const inferredLandscape =
    Boolean(primaryUrl) &&
    ((!poster && Boolean(banner) && !isPortraitSteamUrl(banner)) || looksLandscapeUrl(primaryUrl));

  return {
    primaryUrl,
    fallbackUrl,
    previewBannerUrl,
    inferredLandscape,
    isSquareType: false,
  };
}

export type BentoOrientation = 'portrait' | 'square' | 'landscape';

export interface BentoSlotLayout {
  orientation: BentoOrientation;
  colSpanClass: string;
  aspectRatio: string;
}

/**
 * Classifies a bento card slot solely by real detected image orientation (with safe pre-load hints).
 * Never forces wide 16:9 frames by array index.
 */
export function resolveBentoSlot(opts: {
  detectedRatio?: number;
  inferredLandscape: boolean;
  isSquareType: boolean;
}): BentoSlotLayout {
  const { detectedRatio, inferredLandscape, isSquareType } = opts;

  if (detectedRatio && Number.isFinite(detectedRatio) && detectedRatio > 0) {
    if (detectedRatio > 1.2) {
      return {
        orientation: 'landscape',
        colSpanClass: 'col-span-2',
        aspectRatio: `${Math.max(1.33, Math.min(2.15, detectedRatio)).toFixed(3)}`,
      };
    }
    if (detectedRatio >= 0.85) {
      return {
        orientation: 'square',
        colSpanClass: 'col-span-1',
        aspectRatio: '1',
      };
    }
    return {
      orientation: 'portrait',
      colSpanClass: 'col-span-1',
      aspectRatio: `${Math.max(0.62, Math.min(0.82, detectedRatio)).toFixed(3)}`,
    };
  }

  if (inferredLandscape) {
    return {
      orientation: 'landscape',
      colSpanClass: 'col-span-2',
      aspectRatio: '1.778',
    };
  }

  if (isSquareType) {
    return {
      orientation: 'square',
      colSpanClass: 'col-span-1',
      aspectRatio: '1',
    };
  }

  return {
    orientation: 'portrait',
    colSpanClass: 'col-span-1',
    aspectRatio: '0.667',
  };
}
