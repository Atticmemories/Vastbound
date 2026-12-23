import {
  CONNECTION_KINDS,
  MEDIA_STATUSES,
  MEDIA_TYPES,
  PROGRESS_UNITS,
  type AchievementResult,
  type AnnualGoal,
  type AppearanceSettings,
  type ConnectionKind,
  type CustomAchievementRule,
  type HomeWidgetId,
  type InsightPanelId,
  type LifeEra,
  type MediaStatus,
  type MediaType,
  type NarrativeTone,
  type ProgressUnit,
  type RatingScale,
  type RevisitEntry,
  type RubricCriterion,
  type ScrapbookKind,
  type ScrapbookMoment,
  type SessionEvent,
  type VastboundState,
  type WorldConnection,
  type WorldItem,
} from '../types/vastbound';
import { isValidPresetId, PRESET_MODULES, sanitizeEnabledModules } from './modules';

export const HOME_WIDGET_META: Record<HomeWidgetId, { label: string; description: string }> = {
  continue: { label: 'Continue exploring', description: 'Worlds currently in progress' },
  'for-you': { label: 'Picked for your universe', description: 'Explainable genre matches from your collection' },
  because: { label: 'Because you loved…', description: 'Companion picks anchored to a favorite world' },
  'most-time': { label: 'Most time spent with', description: 'Runtimes, average play/read time, or optional manual logs' },
  'new-releases': { label: 'New & upcoming releases', description: 'Based on release dates in your records' },
  recent: { label: 'Recently added', description: 'Latest additions to your library' },
  'vault-preview': { label: 'Milestones in motion', description: 'Closest trophies in your Trophy Vault' },
};

export const INSIGHT_PANEL_META: Record<InsightPanelId, { label: string; description: string }> = {
  atlas: { label: 'Personal Atlas summary', description: 'Narrative overview & previous-window deltas' },
  heatmap: { label: 'Activity heatmap & rhythm', description: 'Daily chronicle calendar and weekday cadence' },
  'media-time': { label: 'True time by media', description: 'Logged session hours across media formats' },
  'top-worlds': { label: 'Time-ranked worlds', description: 'Titles where you spent the most logged hours' },
  taste: { label: 'Taste Observatory', description: 'Rating histogram and genre rating averages' },
  recap: { label: 'Annual recap', description: 'Year-by-year collection & logged hours archive' },
  chronicle: { label: 'Session chronicle', description: 'Inspect, correct, or remove logged sessions' },
};

export function defaultSettings(): AppearanceSettings {
  return {
    profilePreset: 'balanced',
    enabledModules: { ...PRESET_MODULES.balanced },
    setupDismissed: false,
    curatorName: '',
    curatorMotto: '',
    ratingScale: 'decimal10',
    surfaceTexture: 'clean',
    customHeroImage: '',
    hiddenMediaTypes: [],
    customMoods: [],
    smartPresets: [
      { id: 'preset-masterpieces', label: '9+ Masterpieces', minRating: 9 },
      { id: 'preset-favorites', label: 'Close to Heart', favoritesOnly: true },
      { id: 'preset-active', label: 'Active Now', status: 'In progress' },
    ],
    theme: 'obsidian',
    layoutMode: 'cinematic',
    sidebarCollapsed: false,
    accent: 'auto',
    chameleonAtmosphere: true,
    tone: 'reflective',
    density: 'cozy',
    cardShape: 'soft',
    customRadiusPx: 12,
    backdropOpacity: 28,
    fontStyle: 'editorial',
    posterSize: 'medium',
    textScale: 'default',
    displayScale: 'standard',
    posterLayout: 'adaptive-bento',
    hoverStyle: 'spotlight',
    reducedMotion: false,
    couchMode: false,
    soundEffects: true,
    trophyMedia: {},
    libraryView: 'grid',
    homeOrder: ['continue', 'for-you', 'because', 'most-time', 'new-releases', 'recent', 'vault-preview'],
    homeHidden: [],
    homeCards: 4,
    homeFocus: 'All',
    insightOrder: ['atlas', 'heatmap', 'media-time', 'top-worlds', 'taste', 'recap', 'chronicle'],
    insightHidden: [],
    demo: true,
    lastBackupAt: '',
    autoBackupEnabled: true,
    autoBackupInterval: 'daily',
    autoBackupDownload: false,
    lastAutoBackupAt: '',
  };
}

export function formatRating(rating: number | null | undefined, scale: RatingScale = 'decimal10'): string {
  if (rating === null || rating === undefined || Number.isNaN(Number(rating))) return 'Unrated';
  const r = Math.max(0, Math.min(10, Number(rating)));
  switch (scale) {
    case 'stars5': {
      const stars = Math.round(r) / 2;
      return `${stars % 1 === 0 ? stars.toFixed(0) : stars.toFixed(1)} ★`;
    }
    case 'percent100':
      return `${Math.round(r * 10)} / 100`;
    case 'tiers':
      if (r >= 9.5) return 'S+';
      if (r >= 8.8) return 'S';
      if (r >= 7.8) return 'A';
      if (r >= 6.5) return 'B';
      if (r >= 5.0) return 'C';
      return 'D';
    default:
      return `${r.toFixed(1)} / 10`;
  }
}

export function formatRatingCompact(rating: number | null | undefined, scale: RatingScale = 'decimal10'): string {
  if (rating === null || rating === undefined || Number.isNaN(Number(rating))) return '—';
  const r = Math.max(0, Math.min(10, Number(rating)));
  switch (scale) {
    case 'stars5': {
      const stars = Math.round(r) / 2;
      return `${stars % 1 === 0 ? stars.toFixed(0) : stars.toFixed(1)}★`;
    }
    case 'percent100':
      return `${Math.round(r * 10)}`;
    case 'tiers':
      if (r >= 9.5) return 'S+';
      if (r >= 8.8) return 'S';
      if (r >= 7.8) return 'A';
      if (r >= 6.5) return 'B';
      if (r >= 5.0) return 'C';
      return 'D';
    default:
      return r.toFixed(1);
  }
}

export const DEFAULT_RUBRICS: Record<MediaType, RubricCriterion[]> = {
  Movie: [
    { id: 'story', label: 'Story & Writing', weight: 3 },
    { id: 'direction', label: 'Direction & Craft', weight: 2 },
    { id: 'atmosphere', label: 'Atmosphere', weight: 2 },
    { id: 'soundtrack', label: 'Soundtrack', weight: 2 },
    { id: 'rewatch', label: 'Rewatchability', weight: 1 },
  ],
  TV: [
    { id: 'story', label: 'Story Arc', weight: 3 },
    { id: 'characters', label: 'Characters', weight: 3 },
    { id: 'pacing', label: 'Pacing', weight: 2 },
    { id: 'craft', label: 'Cinematography & Score', weight: 2 },
  ],
  Anime: [
    { id: 'story', label: 'Story & Themes', weight: 3 },
    { id: 'animation', label: 'Animation & Art', weight: 3 },
    { id: 'ost', label: 'OST & Voice Acting', weight: 2 },
    { id: 'emotion', label: 'Emotional Pull', weight: 2 },
  ],
  Manga: [
    { id: 'story', label: 'Story & World', weight: 3 },
    { id: 'paneling', label: 'Art & Paneling', weight: 3 },
    { id: 'characters', label: 'Characters', weight: 2 },
    { id: 'pacing', label: 'Pacing', weight: 2 },
  ],
  Game: [
    { id: 'gameplay', label: 'Gameplay & Feel', weight: 4 },
    { id: 'world', label: 'World & Immersion', weight: 3 },
    { id: 'story', label: 'Narrative', weight: 2 },
    { id: 'audio', label: 'Art & Soundtrack', weight: 2 },
    { id: 'replay', label: 'Replayability', weight: 1 },
  ],
  Book: [
    { id: 'prose', label: 'Prose & Voice', weight: 3 },
    { id: 'world', label: 'World & Ideas', weight: 3 },
    { id: 'characters', label: 'Characters', weight: 2 },
    { id: 'resonance', label: 'Lasting Impact', weight: 2 },
  ],
  Comic: [
    { id: 'art', label: 'Artwork & Color', weight: 3 },
    { id: 'writing', label: 'Writing', weight: 3 },
    { id: 'world', label: 'Mythos & Energy', weight: 2 },
  ],
  Music: [
    { id: 'production', label: 'Production & Texture', weight: 3 },
    { id: 'songwriting', label: 'Songwriting', weight: 3 },
    { id: 'cohesion', label: 'Album Flow', weight: 2 },
    { id: 'replay', label: 'Replay Value', weight: 2 },
  ],
  Podcast: [
    { id: 'depth', label: 'Insight & Depth', weight: 3 },
    { id: 'hosts', label: 'Host Chemistry', weight: 3 },
    { id: 'production', label: 'Audio Craft', weight: 2 },
  ],
  Audiobook: [
    { id: 'narration', label: 'Narration Performance', weight: 4 },
    { id: 'story', label: 'Story & Prose', weight: 3 },
    { id: 'pacing', label: 'Listening Pacing', weight: 2 },
  ],
};

export function getRubricForType(settings: AppearanceSettings, type: MediaType): RubricCriterion[] {
  const custom = settings.ratingRubrics?.[type];
  if (Array.isArray(custom) && custom.length > 0) return custom;
  return DEFAULT_RUBRICS[type] || DEFAULT_RUBRICS.Movie;
}

export function computeWeightedRubricScore(
  criteria: RubricCriterion[],
  scores?: Record<string, number>
): number | null {
  if (!scores || criteria.length === 0) return null;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const c of criteria) {
    const val = scores[c.id];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      const w = Math.max(1, Math.min(5, Number(c.weight) || 1));
      weightedSum += Math.max(0, Math.min(10, val)) * w;
      totalWeight += w;
    }
  }
  if (totalWeight === 0) return null;
  return Number((weightedSum / totalWeight).toFixed(1));
}

export function findEraForWorld(world: WorldItem, eras: LifeEra[] = []): LifeEra | null {
  if (!eras.length) return null;
  if (world.eraId) {
    const explicit = eras.find((e) => e.id === world.eraId);
    if (explicit) return explicit;
  }
  const anchor = dateOnly(world.completedAt || world.updatedAt || world.createdAt);
  if (!anchor) return null;
  return (
    eras.find((e) => {
      const start = dateOnly(e.startDate);
      const end = dateOnly(e.endDate || '');
      if (!start) return false;
      if (anchor < start) return false;
      if (end && anchor > end) return false;
      return true;
    }) || null
  );
}

export function isSafeMediaUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:audio/') ||
    trimmed.startsWith('/')
  );
}

export function isSafeExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

export function uid(prefix = 'w'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function splitList(raw: string): string[] {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function dateOnly(value: string | Date): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const m = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
}

export function formatMinutes(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  if (m === 0) return '0m';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  if (rem === 0) return `${h}h`;
  return `${h}h ${rem}m`;
}

export function defaultUnitForType(type: MediaType): ProgressUnit {
  switch (type) {
    case 'TV':
    case 'Anime':
    case 'Podcast':
      return 'episodes';
    case 'Manga':
      return 'chapters';
    case 'Book':
      return 'pages';
    case 'Comic':
      return 'issues';
    case 'Game':
    case 'Audiobook':
      return 'hours';
    case 'Music':
      return 'tracks';
    default:
      return 'custom';
  }
}

// --- Curated Discovery Pool for Local Explainable Recommendations ---
export interface IdeaSuggestion {
  id: string;
  title: string;
  type: MediaType;
  genre: string;
  year: number;
  creator: string;
  description: string;
}

export const CURATED_IDEA_POOL: IdeaSuggestion[] = [
  {
    id: 'idea-outer-wilds',
    title: 'Outer Wilds',
    type: 'Game',
    genre: 'Mystery, Sci-Fi, Exploration',
    year: 2019,
    creator: 'Mobius Digital',
    description: 'A handcrafted solar system trapped in a 22-minute time loop full of archaeological wonder.',
  },
  {
    id: 'idea-piranesi',
    title: 'Piranesi',
    type: 'Book',
    genre: 'Fantasy, Mystery, Literary',
    year: 2020,
    creator: 'Susanna Clarke',
    description: 'An infinite house of classical statues, rising tides, and quiet discovery.',
  },
  {
    id: 'idea-mushishi',
    title: 'Mushishi',
    type: 'Anime',
    genre: 'Fantasy, Slice of Life, Mystery',
    year: 2005,
    creator: 'Artland',
    description: 'Contemplative journeys through rural mountains investigating primordial spirit-life.',
  },
  {
    id: 'idea-disco-elysium',
    title: 'Disco Elysium',
    type: 'Game',
    genre: 'RPG, Mystery, Psychological',
    year: 2019,
    creator: 'ZA/UM',
    description: 'A deeply written detective story powered by inner monologues and painted expressionism.',
  },
  {
    id: 'idea-andor',
    title: 'Andor',
    type: 'TV',
    genre: 'Sci-Fi, Thriller, Drama',
    year: 2022,
    creator: 'Tony Gilroy',
    description: 'A taut, grounded political thriller charting the quiet spark of rebellion.',
  },
  {
    id: 'idea-left-hand',
    title: 'The Left Hand of Darkness',
    type: 'Book',
    genre: 'Sci-Fi, Philosophy, Adventure',
    year: 1969,
    creator: 'Ursula K. Le Guin',
    description: 'An envoy crosses a frozen world to build understanding across unfamiliar customs.',
  },
  {
    id: 'idea-blade-runner-2049',
    title: 'Blade Runner 2049',
    type: 'Movie',
    genre: 'Sci-Fi, Neo-Noir, Mystery',
    year: 2017,
    creator: 'Denis Villeneuve',
    description: 'A luminous meditation on memory, identity, and what makes a life real.',
  },
  {
    id: 'idea-witch-hat',
    title: 'Witch Hat Atelier',
    type: 'Manga',
    genre: 'Fantasy, Adventure, Art',
    year: 2016,
    creator: 'Kamome Shirahama',
    description: 'Intricate inkwork and a tactile magic system drawn with ink and wonder.',
  },
  {
    id: 'idea-saga',
    title: 'Saga',
    type: 'Comic',
    genre: 'Sci-Fi, Fantasy, Drama',
    year: 2012,
    creator: 'Brian K. Vaughan & Fiona Staples',
    description: 'A sweeping space opera about a small family outrunning two warring galaxies.',
  },
  {
    id: 'idea-nujabes',
    title: 'Modal Soul',
    type: 'Music',
    genre: 'Jazz Hop, Instrumental, Lo-Fi',
    year: 2005,
    creator: 'Nujabes',
    description: 'Warm, melancholic beats and sunlit saxophone lines for late-night focus.',
  },
  {
    id: 'idea-dark',
    title: 'Dark',
    type: 'TV',
    genre: 'Sci-Fi, Mystery, Thriller',
    year: 2017,
    creator: 'Baran bo Odar & Jantje Friese',
    description: 'Four intertwined families across generations in a rain-drenched German town.',
  },
  {
    id: 'idea-mononoke',
    title: 'Princess Mononoke',
    type: 'Movie',
    genre: 'Fantasy, Animation, Adventure',
    year: 1997,
    creator: 'Hayao Miyazaki',
    description: 'An epic clash between ancient forest gods and an iron-making settlement.',
  },
];

// --- Demo Universe (matches Vastbound's authentic curated demo) ---
export function createDemoState(now = new Date()): VastboundState {
  const daysAgo = (d: number, hour = 20): string => {
    const dt = new Date(now.getTime() - d * 86400000);
    dt.setHours(hour, 15, 0, 0);
    return dt.toISOString();
  };

  const items: WorldItem[] = [
    {
      id: 'w_arrival',
      title: 'Arrival',
      type: 'Movie',
      status: 'Completed',
      genre: 'Sci-Fi, Drama, Mystery',
      creator: 'Denis Villeneuve',
      year: 2016,
      rating: 9.5,
      progress: 100,
      progressCurrent: 1,
      progressTotal: 1,
      progressUnit: 'custom',
      shelves: 'Cinema Vault, Comfort Worlds',
      tags: 'Linguistics, Masterpiece, Rewatch',
      favorite: true,
      releaseDate: '2016-11-11',
      note: 'A quiet, unforgettable meditation on language and time.',
      description: 'A linguist works with the military to communicate with alien lifeforms after twelve mysterious spacecraft appear around the world.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-arrival',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(45),
      updatedAt: daysAgo(12),
      completedAt: daysAgo(12),
    },
    {
      id: 'w_hollow_knight',
      title: 'Hollow Knight',
      type: 'Game',
      status: 'In progress',
      genre: 'Metroidvania, Atmospheric, Fantasy',
      creator: 'Team Cherry',
      year: 2017,
      rating: 9.6,
      progress: 72,
      progressCurrent: 36,
      progressTotal: 50,
      progressUnit: 'hours',
      shelves: 'Comfort Worlds, Late Night Sessions',
      tags: 'Hand-drawn, Exploration, Soundtrack',
      favorite: true,
      releaseDate: '2017-02-24',
      note: 'City of Tears rain soundtrack never gets old.',
      description: 'Forge your own path in Hollow Knight! An epic action adventure through a vast ruined kingdom of insects and heroes.',
      poster: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900_2x.jpg',
      banner: '',
      provider: 'steam',
      providerId: '367520',
      externalUrl: 'https://store.steampowered.com/app/367520/',
      connections: [{ targetId: 'w_celeste', kind: 'companion', addedAt: daysAgo(15) }],
      createdAt: daysAgo(62),
      updatedAt: daysAgo(1),
      completedAt: '',
    },
    {
      id: 'w_frieren',
      title: 'Frieren: Beyond Journey’s End',
      type: 'Anime',
      status: 'Completed',
      genre: 'Fantasy, Adventure, Slice of Life',
      creator: 'Madhouse',
      year: 2023,
      rating: 9.8,
      progress: 100,
      progressCurrent: 28,
      progressTotal: 28,
      progressUnit: 'episodes',
      shelves: 'Comfort Worlds, All-Time Favorites',
      tags: 'Reflective, Cozy, Masterpiece',
      favorite: true,
      releaseDate: '2023-09-29',
      note: 'What happens after the hero party defeats the demon king — gentle and deeply moving.',
      description: 'After a ten-year quest to defeat the Demon King, elven mage Frieren sets out to understand humanity and cherish fleeting moments.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-frieren',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(50),
      updatedAt: daysAgo(5),
      completedAt: daysAgo(5),
    },
    {
      id: 'w_dune',
      title: 'Dune',
      type: 'Book',
      status: 'Completed',
      genre: 'Sci-Fi, Epic, Philosophy',
      creator: 'Frank Herbert',
      year: 1965,
      rating: 9.2,
      progress: 100,
      progressCurrent: 688,
      progressTotal: 688,
      progressUnit: 'pages',
      shelves: 'Sci-Fi Canon',
      tags: 'Worldbuilding, Classic',
      favorite: true,
      releaseDate: '1965-08-01',
      note: 'Dense ecology and myth-making that still sets the bar.',
      description: 'Set on the desert planet Arrakis, Dune is the story of the boy Paul Atreides, heir to a noble family tasked with ruling an inhospitable world.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-dune',
      externalUrl: '',
      connections: [{ targetId: 'w_arrival', kind: 'companion', addedAt: daysAgo(20) }],
      createdAt: daysAgo(80),
      updatedAt: daysAgo(22),
      completedAt: daysAgo(22),
    },
    {
      id: 'w_vinland',
      title: 'Vinland Saga',
      type: 'Manga',
      status: 'In progress',
      genre: 'Historical, Drama, Adventure',
      creator: 'Makoto Yukimura',
      year: 2005,
      rating: 9.4,
      progress: 64,
      progressCurrent: 134,
      progressTotal: 210,
      progressUnit: 'chapters',
      shelves: 'Weekend Reading',
      tags: 'Character Study, Redemption',
      favorite: false,
      releaseDate: '2005-04-13',
      note: 'Farmland arc is one of the finest turns in serialized fiction.',
      description: 'Raised on tales of Vinland, young Thorfinn searches for meaning beyond vengeance in eleventh-century Northern Europe.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-vinland',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(35),
      updatedAt: daysAgo(2),
      completedAt: '',
    },
    {
      id: 'w_severance',
      title: 'Severance',
      type: 'TV',
      status: 'In progress',
      genre: 'Sci-Fi, Mystery, Thriller',
      creator: 'Dan Erickson',
      year: 2022,
      rating: 9.3,
      progress: 55,
      progressCurrent: 11,
      progressTotal: 20,
      progressUnit: 'episodes',
      shelves: 'Late Night Sessions',
      tags: 'Surreal, Design, Mystery',
      favorite: true,
      releaseDate: '2025-01-17',
      note: 'Every hallway shot looks like an architectural photograph.',
      description: 'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-severance',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(28),
      updatedAt: daysAgo(3),
      completedAt: '',
    },
    {
      id: 'w_spirited',
      title: 'Spirited Away',
      type: 'Movie',
      status: 'Completed',
      genre: 'Fantasy, Animation, Adventure',
      creator: 'Hayao Miyazaki',
      year: 2001,
      rating: 9.7,
      progress: 100,
      progressCurrent: 1,
      progressTotal: 1,
      progressUnit: 'custom',
      shelves: 'Cinema Vault, Comfort Worlds',
      tags: 'Ghibli, Nostalgia, Rewatch',
      favorite: true,
      releaseDate: '2001-07-20',
      note: 'The train scene across the flooded plains is pure cinema.',
      description: 'During her family’s move to the suburbs, ten-year-old Chihiro wanders into a world ruled by gods, witches, and spirits.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-spirited',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(90),
      updatedAt: daysAgo(30),
      completedAt: daysAgo(30),
    },
    {
      id: 'w_sandman',
      title: 'The Sandman',
      type: 'Comic',
      status: 'Planning',
      genre: 'Fantasy, Gothic, Mythology',
      creator: 'Neil Gaiman',
      year: 1989,
      rating: null,
      progress: 0,
      progressCurrent: 0,
      progressTotal: 75,
      progressUnit: 'issues',
      shelves: 'Weekend Reading',
      tags: 'Mythology, Anthology',
      favorite: false,
      releaseDate: '1989-01-01',
      note: 'Starting with Preludes & Nocturnes this autumn.',
      description: 'Follow Morpheus, the Lord of Dreams, as he rebuilds his realm after decades of imprisonment.',
      poster: '',
      banner: '',
      provider: 'demo',
      providerId: 'demo-sandman',
      externalUrl: '',
      connections: [],
      createdAt: daysAgo(14),
      updatedAt: daysAgo(14),
      completedAt: '',
    },
    {
      id: 'w_celeste',
      title: 'Celeste',
      type: 'Game',
      status: 'Completed',
      genre: 'Platformer, Indie, Atmospheric',
      creator: 'Maddy Makes Games',
      year: 2018,
      rating: 9.1,
      progress: 100,
      progressCurrent: 14,
      progressTotal: 14,
      progressUnit: 'hours',
      shelves: 'Comfort Worlds',
      tags: 'Soundtrack, Precision',
      favorite: false,
      releaseDate: '2018-01-25',
      note: 'Tough climbs, compassionate checkpoints, unforgettable synth score.',
      description: 'Help Madeline survive her inner demons on her journey to the top of Celeste Mountain.',
      poster: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/504230/library_600x900_2x.jpg',
      banner: '',
      provider: 'steam',
      providerId: '504230',
      externalUrl: 'https://store.steampowered.com/app/504230/',
      connections: [],
      createdAt: daysAgo(70),
      updatedAt: daysAgo(18),
      completedAt: daysAgo(18),
    },
  ];

  // Explicit, honest logged sessions (never inferred from status!)
  const events: SessionEvent[] = [
    { id: 'ev_1', itemId: 'w_hollow_knight', action: 'session', minutes: 115, at: daysAgo(1, 21), note: 'Deepnest & Mantis Lords' },
    { id: 'ev_2', itemId: 'w_vinland', action: 'session', minutes: 55, at: daysAgo(2, 19), note: 'Chapters 125–134' },
    { id: 'ev_3', itemId: 'w_severance', action: 'session', minutes: 52, at: daysAgo(3, 22), note: 'Episode 11' },
    { id: 'ev_4', itemId: 'w_frieren', action: 'session', minutes: 96, at: daysAgo(5, 20), note: 'Final 4 episodes' },
    { id: 'ev_5', itemId: 'w_hollow_knight', action: 'session', minutes: 140, at: daysAgo(6, 17), note: 'City of Tears exploration' },
    { id: 'ev_6', itemId: 'w_severance', action: 'session', minutes: 100, at: daysAgo(8, 21), note: 'Two episodes back-to-back' },
    { id: 'ev_7', itemId: 'w_arrival', action: 'session', minutes: 116, at: daysAgo(12, 20), note: 'Full rewatch' },
    { id: 'ev_8', itemId: 'w_hollow_knight', action: 'session', minutes: 95, at: daysAgo(14, 18), note: 'Greenpath & Hornet' },
    { id: 'ev_9', itemId: 'w_celeste', action: 'session', minutes: 130, at: daysAgo(18, 16), note: 'Summit climb' },
    { id: 'ev_10', itemId: 'w_dune', action: 'session', minutes: 85, at: daysAgo(22, 21), note: 'Finished final chapters' },
    { id: 'ev_11', itemId: 'w_frieren', action: 'session', minutes: 120, at: daysAgo(26, 19), note: 'First-Class Mage exam' },
    { id: 'ev_12', itemId: 'w_spirited', action: 'session', minutes: 125, at: daysAgo(30, 20), note: 'Evening cinema night' },
    { id: 'ev_13', itemId: 'w_dune', action: 'session', minutes: 110, at: daysAgo(38, 21), note: 'Book Two: Muad’Dib' },
    { id: 'ev_14', itemId: 'w_vinland', action: 'session', minutes: 60, at: daysAgo(41, 18), note: 'Evening reading' },
    { id: 'ev_15', itemId: 'w_celeste', action: 'session', minutes: 165, at: daysAgo(52, 15), note: 'Chapters 4–6' },
  ];

  const currentYear = now.getFullYear();
  const goals: AnnualGoal[] = [
    {
      id: 'goal_demo_worlds',
      title: 'Complete 12 stories across any format',
      year: currentYear,
      metric: 'completed_total',
      target: 12,
      createdAt: now.toISOString(),
    },
    {
      id: 'goal_demo_hours',
      title: 'Log 40 real hours in the Chronicle',
      year: currentYear,
      metric: 'logged_hours',
      target: 40,
      createdAt: now.toISOString(),
    },
    {
      id: 'goal_demo_games',
      title: 'Finish 4 video games',
      year: currentYear,
      metric: 'completed_by_type',
      targetType: 'Game',
      target: 4,
      createdAt: now.toISOString(),
    },
  ];

  const lifeEras: LifeEra[] = [
    {
      id: 'era_winter_craft',
      title: 'Quiet Winter Immersion',
      subtitle: 'Deep worlds, atmospheric soundtracks & slow late-night chapters',
      startDate: daysAgo(90).slice(0, 10),
      endDate: '',
      accentColor: '#e2a355',
      reflection: 'A stretch of long evenings dedicated to worlds with unforgettable craft and patience.',
    },
  ];

  return {
    schemaVersion: 2,
    updatedAt: now.toISOString(),
    items,
    events,
    customRules: [],
    goals,
    lifeEras,
    settings: defaultSettings(),
  };
}

export function createEmptyState(now = new Date()): VastboundState {
  const settings = defaultSettings();
  settings.demo = false;
  return {
    schemaVersion: 2,
    updatedAt: now.toISOString(),
    items: [],
    events: [],
    customRules: [],
    goals: [],
    lifeEras: [],
    settings,
  };
}

// --- Canonical State Mutations ---

export function upsertWorld(
  state: VastboundState,
  draft: Partial<WorldItem> & { title: string; type: MediaType },
  now = new Date()
): { state: VastboundState; item: WorldItem; isNew: boolean } {
  const iso = now.toISOString();
  const existing = draft.id ? state.items.find((i) => i.id === draft.id) : undefined;

  const progressCurrent =
    draft.progressCurrent !== undefined && draft.progressCurrent !== null && !Number.isNaN(Number(draft.progressCurrent))
      ? Math.max(0, Number(draft.progressCurrent))
      : existing?.progressCurrent ?? null;

  const progressTotal =
    draft.progressTotal !== undefined && draft.progressTotal !== null && Number(draft.progressTotal) > 0
      ? Number(draft.progressTotal)
      : existing?.progressTotal ?? null;

  let progress =
    draft.progress !== undefined && !Number.isNaN(Number(draft.progress))
      ? Math.max(0, Math.min(100, Math.round(Number(draft.progress))))
      : existing?.progress ?? 0;

  if (progressCurrent !== null && progressTotal !== null && progressTotal > 0 && draft.progress === undefined) {
    progress = Math.max(0, Math.min(100, Math.round((progressCurrent / progressTotal) * 100)));
  }

  const status: MediaStatus = draft.status || existing?.status || 'Planning';
  if (status === 'Completed' && progress < 100) {
    progress = 100;
  }

  const rating =
    draft.rating === null
      ? null
      : draft.rating !== undefined && !Number.isNaN(Number(draft.rating))
        ? Math.max(0, Math.min(10, Number(Number(draft.rating).toFixed(1))))
        : existing?.rating ?? null;

  const item: WorldItem = {
    id: existing?.id || draft.id || uid('w'),
    title: draft.title.trim(),
    type: draft.type,
    status,
    genre: (draft.genre ?? existing?.genre ?? '').trim(),
    creator: (draft.creator ?? existing?.creator ?? '').trim(),
    year: draft.year !== undefined ? draft.year : existing?.year ?? null,
    rating,
    rubricScores: draft.rubricScores !== undefined ? draft.rubricScores : existing?.rubricScores,
    progress,
    progressCurrent,
    progressTotal,
    progressUnit: draft.progressUnit || existing?.progressUnit || defaultUnitForType(draft.type),
    completedUnits: draft.completedUnits ?? existing?.completedUnits ?? [],
    shelves: (draft.shelves ?? existing?.shelves ?? '').trim(),
    tags: (draft.tags ?? existing?.tags ?? '').trim(),
    favorite: draft.favorite ?? existing?.favorite ?? false,
    hallOfFame: draft.hallOfFame ?? existing?.hallOfFame ?? false,
    withWho: (draft.withWho ?? existing?.withWho ?? '').trim(),
    eraId: draft.eraId !== undefined ? draft.eraId : existing?.eraId ?? '',
    watchFormat: draft.watchFormat !== undefined ? draft.watchFormat.trim() : existing?.watchFormat ?? '',
    versionTag: draft.versionTag !== undefined ? draft.versionTag.trim() : existing?.versionTag ?? '',
    platform: draft.platform !== undefined ? draft.platform.trim() : existing?.platform ?? '',
    trackingSource: draft.trackingSource !== undefined ? draft.trackingSource.trim() : existing?.trackingSource ?? '',
    playbackState: draft.playbackState !== undefined ? draft.playbackState : existing?.playbackState ?? 'idle',
    currentSeason: draft.currentSeason !== undefined ? draft.currentSeason : existing?.currentSeason ?? null,
    currentEpisode: draft.currentEpisode !== undefined ? draft.currentEpisode : existing?.currentEpisode ?? null,
    episodeProgressPct:
      draft.episodeProgressPct !== undefined ? draft.episodeProgressPct : existing?.episodeProgressPct ?? null,
    seasonsWatched: draft.seasonsWatched !== undefined ? draft.seasonsWatched : existing?.seasonsWatched ?? [],
    hoursPlayed: draft.hoursPlayed !== undefined ? draft.hoursPlayed : existing?.hoursPlayed ?? null,
    lastSyncedAt: draft.lastSyncedAt !== undefined ? draft.lastSyncedAt : existing?.lastSyncedAt ?? '',
    studio: draft.studio !== undefined ? draft.studio.trim() : existing?.studio ?? '',
    cast: draft.cast !== undefined ? draft.cast.trim() : existing?.cast ?? '',
    language: draft.language !== undefined ? draft.language.trim() : existing?.language ?? '',
    imdbRating: draft.imdbRating !== undefined ? draft.imdbRating : existing?.imdbRating ?? null,
    rottenTomatoes: draft.rottenTomatoes !== undefined ? draft.rottenTomatoes : existing?.rottenTomatoes ?? null,
    tmdbRating: draft.tmdbRating !== undefined ? draft.tmdbRating : existing?.tmdbRating ?? null,
    externalIds: draft.externalIds !== undefined ? draft.externalIds : existing?.externalIds,
    availability: draft.availability !== undefined ? draft.availability : existing?.availability ?? '',
    runtimeMinutes:
      draft.runtimeMinutes !== undefined
        ? draft.runtimeMinutes !== null && Number.isFinite(Number(draft.runtimeMinutes)) && Number(draft.runtimeMinutes) > 0
          ? Math.round(Number(draft.runtimeMinutes))
          : null
        : existing?.runtimeMinutes ?? null,
    watchContext: draft.watchContext !== undefined ? draft.watchContext : existing?.watchContext ?? '',
    dropReason: draft.dropReason !== undefined ? draft.dropReason.trim() : existing?.dropReason ?? '',
    spoilerShield: draft.spoilerShield ?? existing?.spoilerShield ?? false,
    isPrivate: draft.isPrivate ?? existing?.isPrivate ?? false,
    revisits: draft.revisits ?? existing?.revisits ?? [],
    scrapbook: draft.scrapbook ?? existing?.scrapbook ?? [],
    releaseDate: dateOnly(draft.releaseDate ?? existing?.releaseDate ?? ''),
    note: (draft.note ?? existing?.note ?? '').trim(),
    description: (draft.description ?? existing?.description ?? '').trim(),
    moods: draft.moods ?? existing?.moods ?? [],
    memorableQuote: (draft.memorableQuote ?? existing?.memorableQuote ?? '').trim(),
    poster: (draft.poster ?? existing?.poster ?? '').trim(),
    banner: (draft.banner ?? existing?.banner ?? '').trim(),
    provider: draft.provider ?? existing?.provider ?? 'manual',
    providerId: draft.providerId ?? existing?.providerId ?? '',
    externalUrl: draft.externalUrl ?? existing?.externalUrl ?? '',
    connections: draft.connections ?? existing?.connections ?? [],
    createdAt: existing?.createdAt || iso,
    updatedAt: iso,
    completedAt:
      status === 'Completed'
        ? existing?.completedAt || iso
        : existing?.status === 'Completed'
          ? ''
          : existing?.completedAt || '',
  };

  const items = existing
    ? state.items.map((i) => (i.id === item.id ? item : i))
    : [item, ...state.items];

  const newEvents: SessionEvent[] = [...state.events];
  if (!existing) {
    newEvents.unshift({ id: uid('ev'), itemId: item.id, action: 'added', at: iso });
  } else if (status === 'Completed' && existing.status !== 'Completed') {
    newEvents.unshift({ id: uid('ev'), itemId: item.id, action: 'completed', at: iso });
  }

  return {
    isNew: !existing,
    item,
    state: {
      ...state,
      updatedAt: iso,
      items,
      events: newEvents,
    },
  };
}

export function deleteWorlds(state: VastboundState, ids: string[], now = new Date()): VastboundState {
  const removeSet = new Set(ids);
  const items = state.items
    .filter((i) => !removeSet.has(i.id))
    .map((i) => ({
      ...i,
      connections: i.connections.filter((c) => !removeSet.has(c.targetId)),
    }));
  const events = state.events.filter((e) => !removeSet.has(e.itemId));
  return {
    ...state,
    updatedAt: now.toISOString(),
    items,
    events,
  };
}

export function logSession(
  state: VastboundState,
  itemId: string,
  minutes: number,
  dateStr: string,
  note = ''
): VastboundState {
  const safeMinutes = Math.max(1, Math.min(1440, Math.round(minutes)));
  const cleanDate = dateOnly(dateStr) || new Date().toISOString().slice(0, 10);
  const at = `${cleanDate}T12:00:00.000Z`;
  const ev: SessionEvent = {
    id: uid('ev'),
    itemId,
    action: 'session',
    minutes: safeMinutes,
    at,
    note: note.trim(),
  };
  const nowIso = new Date().toISOString();
  return {
    ...state,
    updatedAt: nowIso,
    items: state.items.map((i) => (i.id === itemId ? { ...i, updatedAt: nowIso } : i)),
    events: [ev, ...state.events],
  };
}

export function updateSessionEvent(
  state: VastboundState,
  eventId: string,
  minutes: number,
  dateStr: string,
  note = ''
): VastboundState {
  const safeMinutes = Math.max(1, Math.min(1440, Math.round(minutes)));
  const cleanDate = dateOnly(dateStr) || new Date().toISOString().slice(0, 10);
  const at = `${cleanDate}T12:00:00.000Z`;
  return {
    ...state,
    updatedAt: new Date().toISOString(),
    events: state.events.map((e) =>
      e.id === eventId ? { ...e, minutes: safeMinutes, at, note: note.trim() } : e
    ),
  };
}

export function deleteSessionEvent(state: VastboundState, eventId: string): VastboundState {
  return {
    ...state,
    updatedAt: new Date().toISOString(),
    events: state.events.filter((e) => e.id !== eventId),
  };
}

// --- Connected Worlds (explicit links + derived reverse links + universe graph) ---

export interface ResolvedConnection {
  target: WorldItem;
  kind: ConnectionKind;
  label: string;
  direction: 'outgoing' | 'incoming';
}

export function getConnectionsFor(state: VastboundState, itemId: string): ResolvedConnection[] {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const current = byId.get(itemId);
  if (!current) return [];

  const result: ResolvedConnection[] = [];
  const seen = new Set<string>();

  for (const conn of current.connections) {
    const target = byId.get(conn.targetId);
    if (!target || target.id === itemId || seen.has(target.id)) continue;
    const spec = CONNECTION_KINDS[conn.kind];
    if (!spec) continue;
    seen.add(target.id);
    result.push({ target, kind: conn.kind, label: spec.label, direction: 'outgoing' });
  }

  for (const other of state.items) {
    if (other.id === itemId || seen.has(other.id)) continue;
    const hit = other.connections.find((c) => c.targetId === itemId);
    if (!hit) continue;
    const spec = CONNECTION_KINDS[hit.kind];
    if (!spec) continue;
    seen.add(other.id);
    result.push({
      target: other,
      kind: spec.inverse as ConnectionKind,
      label: spec.inverseLabel,
      direction: 'incoming',
    });
  }

  return result;
}

export function getConnectedUniverse(state: VastboundState, rootId: string): WorldItem[] {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  if (!byId.has(rootId)) return [];
  const visited = new Set<string>([rootId]);
  const queue = [rootId];
  const cluster: WorldItem[] = [];

  while (queue.length > 0 && visited.size < 80) {
    const curr = queue.shift()!;
    const neighbors = getConnectionsFor(state, curr);
    for (const n of neighbors) {
      if (!visited.has(n.target.id)) {
        visited.add(n.target.id);
        cluster.push(n.target);
        queue.push(n.target.id);
      }
    }
  }
  return cluster;
}

export function linkWorlds(
  state: VastboundState,
  fromId: string,
  toId: string,
  kind: ConnectionKind
): VastboundState {
  if (fromId === toId) return state;
  const existsFrom = state.items.some((i) => i.id === fromId);
  const existsTo = state.items.some((i) => i.id === toId);
  if (!existsFrom || !existsTo) return state;

  // Prevent reverse duplicates
  const alreadyLinked = getConnectionsFor(state, fromId).some((c) => c.target.id === toId);
  if (alreadyLinked) return state;

  const iso = new Date().toISOString();
  const nextConn: WorldConnection = { targetId: toId, kind, addedAt: iso };
  return {
    ...state,
    updatedAt: iso,
    items: state.items.map((i) =>
      i.id === fromId ? { ...i, connections: [...i.connections, nextConn], updatedAt: iso } : i
    ),
  };
}

export function unlinkWorlds(state: VastboundState, aId: string, bId: string): VastboundState {
  const iso = new Date().toISOString();
  return {
    ...state,
    updatedAt: iso,
    items: state.items.map((i) => {
      if (i.id !== aId && i.id !== bId) return i;
      return {
        ...i,
        connections: i.connections.filter((c) => c.targetId !== aId && c.targetId !== bId),
        updatedAt: iso,
      };
    }),
  };
}

// --- Smart Automatic Time Estimation (Manual Sessions Always Override) ---

export type ItemTimeSource = 'logged' | 'runtime' | 'estimated' | 'none';

export interface ItemTimeEstimate {
  minutes: number;
  source: ItemTimeSource;
  basis: string;
}

/** Realistic baseline durations (minutes) used when a title has no explicit session or runtime. */
export const AVERAGE_MEDIA_MINUTES: Record<MediaType, number> = {
  Movie: 115,      // ~1h 55m avg film
  TV: 45,          // avg episode
  Anime: 24,       // avg episode
  Manga: 12,       // avg chapter
  Game: 1200,      // ~20h avg game playtime
  Book: 420,       // ~7h avg book readtime
  Comic: 20,       // avg issue
  Music: 42,       // avg album
  Podcast: 48,     // avg episode
  Audiobook: 480,  // ~8h avg audiobook
};

export function estimateItemMinutes(
  item: WorldItem,
  loggedMinutesForItem = 0
): ItemTimeEstimate {
  // Manual logged sessions always win as an explicit override
  if (loggedMinutesForItem > 0) {
    return {
      minutes: Math.round(loggedMinutesForItem),
      source: 'logged',
      basis: 'Manual log override',
    };
  }

  const isCompleted = item.status === 'Completed';
  const curUnits = Math.max(
    item.progressCurrent ?? 0,
    Array.isArray(item.completedUnits) ? item.completedUnits.length : 0
  );
  const pct = Math.max(0, Math.min(100, item.progress || 0));
  const isStarted = pct > 0 || curUnits > 0;

  if (!isCompleted && !isStarted) {
    return { minutes: 0, source: 'none', basis: 'Not started' };
  }

  const unit = (item.progressUnit || '').trim().toLowerCase();
  const hasRuntime =
    typeof item.runtimeMinutes === 'number' &&
    Number.isFinite(item.runtimeMinutes) &&
    item.runtimeMinutes > 0;
  const rt = hasRuntime ? item.runtimeMinutes! : 0;

  const baseTotal = Math.max(item.progressTotal ?? 0, 0);
  const ratioCompleted = isCompleted
    ? 1
    : baseTotal > 0 && curUnits > 0
      ? Math.min(1, curUnits / baseTotal)
      : pct > 0
        ? pct / 100
        : 0.5;

  const rawUnits = isCompleted
    ? baseTotal > 0
      ? baseTotal
      : curUnits > 0
        ? curUnits
        : 1
    : curUnits > 0
      ? curUnits
      : baseTotal > 0
        ? Math.max(0, Math.round((pct / 100) * baseTotal * 10) / 10)
        : 0;

  const revisits = Array.isArray(item.revisits) ? item.revisits.length : 0;
  const runMultiplier = isCompleted ? 1 + revisits : 1;

  const explicitRecordedUnits =
    curUnits > 0 ? curUnits : baseTotal > 0 ? baseTotal : 0;

  const isHourUnit = unit.startsWith('hr') || unit.startsWith('hour');
  const isMinUnit = unit.startsWith('min');
  const isPageUnit = unit.includes('page') || unit === 'pg' || unit === 'pgs';
  const isVolUnit = unit.includes('vol');
  const isSeasonUnit = unit.includes('season');
  const isChapterUnit = unit.includes('ch');
  const isTrackUnit = unit.includes('track') || unit.includes('song');

  let minutes = 0;
  let source: ItemTimeSource = 'estimated';
  let basis = '';

  if (isHourUnit && explicitRecordedUnits > 0) {
    const hrs =
      isCompleted && baseTotal > 0 ? baseTotal : explicitRecordedUnits;
    minutes = hrs * 60;
    source = 'runtime';
    basis = `${hrs}h recorded`;
  } else if (isMinUnit && explicitRecordedUnits > 0) {
    const mins =
      isCompleted && baseTotal > 0 ? baseTotal : explicitRecordedUnits;
    minutes = mins;
    source = 'runtime';
    basis = `${mins}m recorded`;
  } else {
    switch (item.type) {
      case 'Movie': {
        const perFilm = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Movie;
        const count = isCompleted ? Math.max(1, baseTotal || 1) : Math.max(0.1, ratioCompleted);
        minutes = perFilm * count;
        source = hasRuntime ? 'runtime' : 'estimated';
        basis = hasRuntime ? `${rt}m runtime` : `~${AVERAGE_MEDIA_MINUTES.Movie}m avg film`;
        break;
      }
      case 'TV': {
        const perEp = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.TV;
        const defaultEps = baseTotal > 0 ? baseTotal : 10;
        const eps = isSeasonUnit
          ? Math.max(1, rawUnits) * 8
          : rawUnits > 0
            ? rawUnits
            : Math.max(1, ratioCompleted * defaultEps);
        minutes = perEp * eps;
        source = hasRuntime ? 'runtime' : 'estimated';
        basis = hasRuntime ? `${rt}m/ep runtime` : `~${AVERAGE_MEDIA_MINUTES.TV}m/ep avg`;
        break;
      }
      case 'Anime': {
        const perEp = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Anime;
        const defaultEps = baseTotal > 0 ? baseTotal : 12;
        const eps = isSeasonUnit
          ? Math.max(1, rawUnits) * 12
          : rawUnits > 0
            ? rawUnits
            : Math.max(1, ratioCompleted * defaultEps);
        minutes = perEp * eps;
        source = hasRuntime ? 'runtime' : 'estimated';
        basis = hasRuntime ? `${rt}m/ep runtime` : `~${AVERAGE_MEDIA_MINUTES.Anime}m/ep avg`;
        break;
      }
      case 'Manga': {
        const count = rawUnits > 0 ? rawUnits : Math.max(1, ratioCompleted * 10);
        if (isVolUnit) {
          minutes = count * (hasRuntime ? rt : 50);
          basis = hasRuntime ? `${rt}m/vol` : '~50m/vol avg read';
        } else if (isPageUnit) {
          minutes = count * 0.8;
          basis = '~0.8m/page avg read';
        } else {
          minutes = count * (hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Manga);
          basis = hasRuntime ? `${rt}m/ch` : `~${AVERAGE_MEDIA_MINUTES.Manga}m/ch avg read`;
        }
        source = hasRuntime ? 'runtime' : 'estimated';
        break;
      }
      case 'Comic': {
        const count = rawUnits > 0 ? rawUnits : Math.max(1, ratioCompleted * 6);
        if (isVolUnit) {
          minutes = count * (hasRuntime ? rt : 110);
          basis = hasRuntime ? `${rt}m/vol` : '~110m/vol avg read';
        } else if (isPageUnit) {
          minutes = count * 1.2;
          basis = '~1.2m/page avg read';
        } else {
          minutes = count * (hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Comic);
          basis = hasRuntime ? `${rt}m/issue` : `~${AVERAGE_MEDIA_MINUTES.Comic}m/issue avg read`;
        }
        source = hasRuntime ? 'runtime' : 'estimated';
        break;
      }
      case 'Book': {
        if (isPageUnit && rawUnits > 0) {
          minutes = rawUnits * 1.8;
          source = 'estimated';
          basis = '~1.8m/page avg read';
        } else if (isChapterUnit && rawUnits > 0) {
          minutes = rawUnits * (hasRuntime && rt <= 90 ? rt : 32);
          source = hasRuntime && rt <= 90 ? 'runtime' : 'estimated';
          basis = hasRuntime && rt <= 90 ? `${rt}m/ch` : '~32m/ch avg read';
        } else {
          const perBook = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Book;
          minutes = perBook * ratioCompleted;
          source = hasRuntime ? 'runtime' : 'estimated';
          basis = hasRuntime ? `${formatMinutes(rt)} runtime` : '~7h avg readtime';
        }
        break;
      }
      case 'Game': {
        const gameTotal = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Game;
        minutes = gameTotal * ratioCompleted;
        source = hasRuntime ? 'runtime' : 'estimated';
        basis = hasRuntime ? `${formatMinutes(rt)} playtime` : '~20h avg playtime';
        break;
      }
      case 'Music': {
        if (isTrackUnit && rawUnits > 0) {
          minutes = rawUnits * (hasRuntime && rt <= 20 ? rt : 4);
          source = hasRuntime && rt <= 20 ? 'runtime' : 'estimated';
          basis = hasRuntime && rt <= 20 ? `${rt}m/track` : '~4m/track avg';
        } else {
          const perAlbum = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Music;
          minutes = perAlbum * ratioCompleted;
          source = hasRuntime ? 'runtime' : 'estimated';
          basis = hasRuntime ? `${rt}m runtime` : '~42m avg album';
        }
        break;
      }
      case 'Podcast': {
        const perEp = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Podcast;
        const eps = rawUnits > 0 ? rawUnits : Math.max(1, ratioCompleted * (baseTotal || 1));
        minutes = perEp * eps;
        source = hasRuntime ? 'runtime' : 'estimated';
        basis = hasRuntime ? `${rt}m/ep runtime` : `~${AVERAGE_MEDIA_MINUTES.Podcast}m/ep avg`;
        break;
      }
      case 'Audiobook': {
        if (isChapterUnit && rawUnits > 0) {
          minutes = rawUnits * (hasRuntime && rt <= 90 ? rt : 38);
          source = hasRuntime && rt <= 90 ? 'runtime' : 'estimated';
          basis = hasRuntime && rt <= 90 ? `${rt}m/ch` : '~38m/ch avg listen';
        } else {
          const perBook = hasRuntime ? rt : AVERAGE_MEDIA_MINUTES.Audiobook;
          minutes = perBook * ratioCompleted;
          source = hasRuntime ? 'runtime' : 'estimated';
          basis = hasRuntime ? `${formatMinutes(rt)} runtime` : '~8h avg audiobook';
        }
        break;
      }
    }
  }

  return {
    minutes: Math.max(0, Math.round(minutes * runMultiplier)),
    source,
    basis,
  };
}

export function computeLibraryTimeMap(state: VastboundState): {
  byItem: Map<string, ItemTimeEstimate>;
  loggedByItem: Map<string, number>;
  loggedMinutes: number;
  estimatedMinutes: number;
  totalMinutes: number;
} {
  const itemIds = new Set(state.items.map((i) => i.id));
  const loggedByItem = new Map<string, number>();
  for (const ev of state.events) {
    if (ev.action === 'session' && itemIds.has(ev.itemId) && ev.minutes) {
      loggedByItem.set(ev.itemId, (loggedByItem.get(ev.itemId) || 0) + ev.minutes);
    }
  }
  const byItem = new Map<string, ItemTimeEstimate>();
  let loggedMinutes = 0;
  let estimatedMinutes = 0;
  for (const item of state.items) {
    const manual = loggedByItem.get(item.id) || 0;
    const est = estimateItemMinutes(item, manual);
    byItem.set(item.id, est);
    if (est.source === 'logged') loggedMinutes += est.minutes;
    else estimatedMinutes += est.minutes;
  }
  return {
    byItem,
    loggedByItem,
    loggedMinutes,
    estimatedMinutes,
    totalMinutes: loggedMinutes + estimatedMinutes,
  };
}

// --- Headline Metrics & Narrative ---

export interface HeadlineMetrics {
  collected: number;
  completed: number;
  loggedMinutes: number;
  estimatedMinutes: number;
  totalMinutes: number;
  averageRating: number | null;
  ratedCount: number;
  mediaTypeCount: number;
}

export function computeHeadlineMetrics(state: VastboundState): HeadlineMetrics {
  const collected = state.items.length;
  const completed = state.items.filter((i) => i.status === 'Completed').length;
  const timeTotals = computeLibraryTimeMap(state);
  const rated = state.items.filter((i) => i.rating !== null);
  const averageRating =
    rated.length > 0
      ? Number((rated.reduce((s, i) => s + (i.rating || 0), 0) / rated.length).toFixed(1))
      : null;
  const mediaTypeCount = new Set(state.items.map((i) => i.type)).size;
  return {
    collected,
    completed,
    loggedMinutes: timeTotals.loggedMinutes,
    estimatedMinutes: timeTotals.estimatedMinutes,
    totalMinutes: timeTotals.totalMinutes,
    averageRating,
    ratedCount: rated.length,
    mediaTypeCount,
  };
}

export function getOverviewNarrative(state: VastboundState, tone: NarrativeTone): { kicker: string; headline: string; body: string } {
  const m = computeHeadlineMetrics(state);
  const hours = (m.totalMinutes / 60).toFixed(1);

  if (tone === 'off') {
    return { kicker: '', headline: 'Your Library', body: '' };
  }

  if (m.collected === 0) {
    return {
      kicker: 'Welcome to your universe',
      headline: 'An open archive, ready for its first world.',
      body: 'Add a movie, game, book, anime, or album from live discovery or by hand. Everything stays canonical and under your control.',
    };
  }

  if (tone === 'minimal') {
    return {
      kicker: 'Overview',
      headline: `${m.collected} titles across ${m.mediaTypeCount} media formats`,
      body: `${m.completed} completed · ${m.totalMinutes > 0 ? `${hours}h total watch/read/play time` : 'no started titles yet'}.`,
    };
  }

  if (tone === 'playful') {
    return {
      kicker: 'Universe dispatch',
      headline: `${m.collected} titles in orbit, and counting.`,
      body: `You’ve finished ${m.completed} stories across ${m.mediaTypeCount} formats${m.totalMinutes > 0 ? ` — around ${hours} hours watched, read, played, and heard` : ''}. Pick up where you left off or discover something new.`,
    };
  }

  return {
    kicker: 'Welcome to your universe',
    headline: 'Your story, so far.',
    body: `You’re tracking ${m.collected} titles across ${m.mediaTypeCount} ${m.mediaTypeCount === 1 ? 'medium' : 'media'}—with ${m.completed} completed${m.totalMinutes > 0 ? ` and ${hours} hours estimated from runtimes and progress` : ''}.`,
  };
}

// --- Local Explainable Recommendations ---

export function getPickedForUniverse(state: VastboundState, limit = 4): Array<IdeaSuggestion & { reason: string }> {
  const owned = new Set(state.items.map((i) => i.title.toLowerCase()));
  const genreWeights = new Map<string, number>();

  for (const item of state.items) {
    const boost = (item.favorite ? 3 : 1) + (item.rating && item.rating >= 8.5 ? 2 : 0);
    for (const g of splitList(item.genre)) {
      const k = g.toLowerCase();
      genreWeights.set(k, (genreWeights.get(k) || 0) + boost);
    }
  }

  return CURATED_IDEA_POOL.filter((idea) => !owned.has(idea.title.toLowerCase()))
    .map((idea) => {
      const matched = splitList(idea.genre).filter((g) => genreWeights.has(g.toLowerCase()));
      const score = matched.reduce((s, g) => s + (genreWeights.get(g.toLowerCase()) || 0), 0);
      const reason =
        matched.length > 0
          ? `Matches your taste in ${matched.slice(0, 2).join(' & ')}`
          : `Expands your ${idea.type.toLowerCase()} shelf`;
      return { ...idea, score, reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getBecauseYouLoved(state: VastboundState): { anchor: WorldItem; match: IdeaSuggestion; reason: string } | null {
  const favorites = state.items.filter((i) => i.favorite || (i.rating !== null && i.rating >= 9));
  if (favorites.length === 0) return null;
  const owned = new Set(state.items.map((i) => i.title.toLowerCase()));
  const anchor = favorites[0];
  const anchorGenres = new Set(splitList(anchor.genre).map((g) => g.toLowerCase()));

  let best: IdeaSuggestion | null = null;
  let bestOverlap: string[] = [];

  for (const idea of CURATED_IDEA_POOL) {
    if (owned.has(idea.title.toLowerCase())) continue;
    const overlap = splitList(idea.genre).filter((g) => anchorGenres.has(g.toLowerCase()));
    if (overlap.length > bestOverlap.length) {
      bestOverlap = overlap;
      best = idea;
    }
  }

  if (!best) {
    const fallback = CURATED_IDEA_POOL.find((i) => !owned.has(i.title.toLowerCase()));
    if (!fallback) return null;
    return {
      anchor,
      match: fallback,
      reason: `A thoughtful companion to ${anchor.title}.`,
    };
  }

  return {
    anchor,
    match: best,
    reason: `Shares ${bestOverlap.slice(0, 2).join(' & ')} sensibilities with ${anchor.title}.`,
  };
}

// --- 5 Progression Phases & 60 Deterministic Achievements + Custom Rules Engine ---

export interface TrophyPhaseMeta {
  phase: number;
  roman: string;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const TROPHY_PHASES: TrophyPhaseMeta[] = [
  {
    phase: 1,
    roman: 'I',
    label: 'Phase I · First Spark',
    shortLabel: 'First Spark',
    subtitle: 'Your opening entries, first ratings, and early archive habits.',
  },
  {
    phase: 2,
    roman: 'II',
    label: "Phase II · Collector's Rhythm",
    shortLabel: "Collector's Rhythm",
    subtitle: 'Steady momentum across cinema, reading, games, and audio.',
  },
  {
    phase: 3,
    roman: 'III',
    label: 'Phase III · Deep Archivist',
    shortLabel: 'Deep Archivist',
    subtitle: 'Reflection, shelves, connected worlds, eras, and revisits.',
  },
  {
    phase: 4,
    roman: 'IV',
    label: 'Phase IV · Canon Master',
    shortLabel: 'Canon Master',
    subtitle: 'Substantial libraries, format mastery, and deep time spent.',
  },
  {
    phase: 5,
    roman: 'V',
    label: 'Phase V · Mythic Curator',
    shortLabel: 'Mythic Curator',
    subtitle: 'Lifelong prestige across every corner of your universe.',
  },
];

const PHASE_MAP = new Map(TROPHY_PHASES.map((p) => [p.phase, p]));

function makeAchievement(
  def: Omit<AchievementResult, 'progress' | 'unlocked' | 'phaseLabel'> & {
    phase: number;
    current: number;
  }
): AchievementResult {
  const phaseMeta = PHASE_MAP.get(def.phase);
  return {
    id: def.id,
    name: def.name,
    tier: def.tier,
    phase: def.phase,
    phaseLabel: phaseMeta?.label || `Phase ${def.phase}`,
    category: def.category,
    requirement: def.requirement,
    description: def.description,
    hint: def.hint,
    progress: Math.min(def.goal, Math.max(0, def.current)),
    goal: def.goal,
    unlocked: def.current >= def.goal,
    emblemKey: def.emblemKey,
  };
}

export function evaluateAchievements(state: VastboundState): AchievementResult[] {
  const items = state.items;
  const itemIds = new Set(items.map((i) => i.id));
  const sessions = state.events.filter((e) => e.action === 'session' && itemIds.has(e.itemId));
  const timeTotals = computeLibraryTimeMap(state);
  const totalMinutes = timeTotals.totalMinutes;
  const totalHours = Math.floor(totalMinutes / 60);

  const collected = items.length;
  const completed = items.filter((i) => i.status === 'Completed').length;
  const inProgressCount = items.filter((i) => i.status === 'In progress').length;
  const planningCount = items.filter((i) => i.status === 'Planning').length;
  const distinctTypes = new Set(items.map((i) => i.type)).size;
  const completedTypes = new Set(items.filter((i) => i.status === 'Completed').map((i) => i.type)).size;

  const moviesCollected = items.filter((i) => i.type === 'Movie').length;
  const moviesCompleted = items.filter((i) => i.type === 'Movie' && i.status === 'Completed').length;
  const tvOrAnimeCompleted = items.filter(
    (i) => (i.type === 'TV' || i.type === 'Anime') && i.status === 'Completed'
  ).length;
  const animeCompleted = items.filter((i) => i.type === 'Anime' && i.status === 'Completed').length;
  const gamesCollected = items.filter((i) => i.type === 'Game').length;
  const gamesCompleted = items.filter((i) => i.type === 'Game' && i.status === 'Completed').length;
  const booksCompleted = items.filter((i) => i.type === 'Book' && i.status === 'Completed').length;
  const mangaOrComicCollected = items.filter((i) => i.type === 'Manga' || i.type === 'Comic').length;
  const booksMangaCompleted = items.filter(
    (i) => (i.type === 'Book' || i.type === 'Manga' || i.type === 'Comic') && i.status === 'Completed'
  ).length;
  const audioItems = items.filter((i) => i.type === 'Music' || i.type === 'Podcast' || i.type === 'Audiobook').length;
  const audioCompleted = items.filter(
    (i) => (i.type === 'Music' || i.type === 'Podcast' || i.type === 'Audiobook') && i.status === 'Completed'
  ).length;

  const favorites = items.filter((i) => i.favorite).length;
  const hallOfFameCount = items.filter((i) => i.hallOfFame).length;
  const noted = items.filter((i) => i.note.trim().length >= 12).length;
  const quotedCount = items.filter((i) => (i.memorableQuote || '').trim().length >= 6).length;
  const rated = items.filter((i) => i.rating !== null).length;
  const perfectRatings = items.filter((i) => i.rating !== null && i.rating >= 9.5).length;
  const withWhoCount = items.filter((i) => (i.withWho || '').trim().length >= 2).length;

  const shelvesCount = new Set(items.flatMap((i) => splitList(i.shelves).map((s) => s.toLowerCase()))).size;
  const tagsCount = new Set(items.flatMap((i) => splitList(i.tags).map((t) => t.toLowerCase()))).size;
  const distinctGenres = new Set(items.flatMap((i) => splitList(i.genre).map((g) => g.toLowerCase()))).size;
  const distinctCreators = new Set(items.map((i) => (i.creator || '').trim().toLowerCase()).filter(Boolean)).size;
  const distinctDecades = new Set(
    items.map((i) => (i.year && i.year >= 1880 ? Math.floor(i.year / 10) * 10 : null)).filter((d): d is number => d !== null)
  ).size;

  const connectedCount = items.reduce((s, i) => s + i.connections.length, 0);
  const revisitCount = items.reduce((s, i) => s + (i.revisits?.length || 0), 0);
  const scrapbookCount = items.reduce((s, i) => s + (i.scrapbook?.length || 0), 0);
  const checklistCount = items.reduce((s, i) => s + (i.completedUnits?.length || 0), 0);
  const erasCount = state.lifeEras?.length || 0;
  const goalsCount = state.goals?.length || 0;

  const distinctSessionDays = new Set(sessions.map((e) => dateOnly(e.at))).size;
  const maxSingleWorldHours = Math.floor(
    Math.max(0, ...Array.from(timeTotals.byItem.values()).map((v) => v.minutes)) / 60
  );

  const builtIn: AchievementResult[] = [
    // =========================================================================
    // PHASE I · FIRST SPARK (10 trophies — onboarding & first actions)
    // =========================================================================
    makeAchievement({
      id: 'first-light',
      phase: 1,
      category: 'Collection',
      name: 'First Light',
      tier: 'Common',
      requirement: 'Collect 1 title of any media type',
      description: 'Add your very first world to the archive and light the first lantern.',
      hint: 'Add any Movie, Show, Anime, Game, Book, Comic, or Album to your library.',
      current: collected,
      goal: 1,
      emblemKey: 'star',
    }),
    makeAchievement({
      id: 'double-feature',
      phase: 1,
      category: 'Collection',
      name: 'Double Feature',
      tier: 'Common',
      requirement: 'Collect 2 titles in your library',
      description: 'Two entries turn a single spark into the start of a real catalog.',
      hint: 'Save a second title so your archive holds more than one world.',
      current: collected,
      goal: 2,
      emblemKey: 'reel',
    }),
    makeAchievement({
      id: 'finisher',
      phase: 1,
      category: 'Completion',
      name: 'The Finisher',
      tier: 'Common',
      requirement: 'Mark 1 title as Completed',
      description: 'Carry a world all the way to its final chapter or closing credits.',
      hint: 'Open any entry in your library and change its status to Completed.',
      current: completed,
      goal: 1,
      emblemKey: 'crown',
    }),
    makeAchievement({
      id: 'keepsake',
      phase: 1,
      category: 'Curation',
      name: 'Keepsake',
      tier: 'Common',
      requirement: 'Favorite 1 title',
      description: 'Set aside a work that stayed with you after the final scene.',
      hint: 'Toggle the Favorite heart on any title dossier.',
      current: favorites,
      goal: 1,
      emblemKey: 'heart',
    }),
    makeAchievement({
      id: 'first-impression',
      phase: 1,
      category: 'Reflection',
      name: 'First Impression',
      tier: 'Common',
      requirement: 'Rate 1 title',
      description: 'Put a personal score next to a work for your future self to revisit.',
      hint: 'Assign a score on any title using your chosen rating scale.',
      current: rated,
      goal: 1,
      emblemKey: 'scale',
    }),
    makeAchievement({
      id: 'clock-in',
      phase: 1,
      category: 'Time',
      name: 'Clock In',
      tier: 'Common',
      requirement: 'Log 1 time session',
      description: 'Begin keeping real, honest time inside your Chronicle.',
      hint: 'Use the Log Session action or Focus Timer on any title.',
      current: sessions.length,
      goal: 1,
      emblemKey: 'hourglass',
    }),
    makeAchievement({
      id: 'opening-page',
      phase: 1,
      category: 'Reflection',
      name: 'Opening Page',
      tier: 'Common',
      requirement: 'Write a personal note (12+ chars) on 1 title',
      description: 'Capture why a story mattered while the feeling is still fresh.',
      hint: 'Add a short reflection in the Notes section of any dossier.',
      current: noted,
      goal: 1,
      emblemKey: 'quill',
    }),
    makeAchievement({
      id: 'shelf-starter',
      phase: 1,
      category: 'Curation',
      name: 'Shelf Starter',
      tier: 'Common',
      requirement: 'Create 1 custom shelf',
      description: 'Group your collection the way your mind actually remembers it.',
      hint: 'Assign any title to a custom shelf name (e.g. Comfort, Late Night).',
      current: shelvesCount,
      goal: 1,
      emblemKey: 'shelf',
    }),
    makeAchievement({
      id: 'future-horizon',
      phase: 1,
      category: 'Collection',
      name: 'Future Horizon',
      tier: 'Common',
      requirement: 'Have 1 title in Planning',
      description: 'Bookmark what comes next so your queue stays intentional.',
      hint: 'Set at least 1 title status to Planning.',
      current: planningCount,
      goal: 1,
      emblemKey: 'horizon',
    }),
    makeAchievement({
      id: 'first-echo',
      phase: 1,
      category: 'Reflection',
      name: 'First Echo',
      tier: 'Common',
      requirement: 'Save 1 memorable quote or scrapbook moment',
      description: 'Preserve a single line, frame, or sound that refused to fade.',
      hint: 'Record a quote in a title dossier or add a moment to its Scrapbook.',
      current: quotedCount + scrapbookCount,
      goal: 1,
      emblemKey: 'prism',
    }),

    // =========================================================================
    // PHASE II · COLLECTOR'S RHYTHM (14 trophies — steady momentum)
    // =========================================================================
    makeAchievement({
      id: 'growing-archive',
      phase: 2,
      category: 'Collection',
      name: 'Growing Archive',
      tier: 'Common',
      requirement: 'Collect 5 titles of any media type',
      description: 'A handful of worlds starts hinting at the shape of your taste.',
      hint: 'Keep adding titles until your archive reaches 5 entries.',
      current: collected,
      goal: 5,
      emblemKey: 'shelf',
    }),
    makeAchievement({
      id: 'steady-hand',
      phase: 2,
      category: 'Completion',
      name: 'Steady Hand',
      tier: 'Common',
      requirement: 'Complete 5 titles',
      description: 'Finish what you start — five stories seen through to the end.',
      hint: 'Mark 5 titles as Completed.',
      current: completed,
      goal: 5,
      emblemKey: 'crown',
    }),
    makeAchievement({
      id: 'active-queue',
      phase: 2,
      category: 'Collection',
      name: 'In Rotation',
      tier: 'Common',
      requirement: 'Have 3 titles In progress at once',
      description: 'Juggle a movie night, a long read, and a late-night game seamlessly.',
      hint: 'Keep 3 entries marked In progress simultaneously.',
      current: inProgressCount,
      goal: 3,
      emblemKey: 'orbit',
    }),
    makeAchievement({
      id: 'crossroads',
      phase: 2,
      category: 'Exploration',
      name: 'Crossroads',
      tier: 'Rare',
      requirement: 'Collect titles from 4 distinct media types',
      description: 'Explore stories across at least four distinct creative mediums.',
      hint: 'Mix formats like Movie, TV, Anime, Manga, Game, Book, Comic, or Music.',
      current: distinctTypes,
      goal: 4,
      emblemKey: 'compass',
    }),
    makeAchievement({
      id: 'critic',
      phase: 2,
      category: 'Reflection',
      name: 'The Critic',
      tier: 'Rare',
      requirement: 'Rate 5 titles',
      description: 'Give thoughtful ratings to five works across your collection.',
      hint: 'Score 5 titles using your preferred rating scale.',
      current: rated,
      goal: 5,
      emblemKey: 'scale',
    }),
    makeAchievement({
      id: 'collector',
      phase: 2,
      category: 'Curation',
      name: 'Curator',
      tier: 'Rare',
      requirement: 'Create 3 distinct custom shelves',
      description: 'Organize your worlds into three personal themed shelves.',
      hint: 'Add 3 unique shelf names across your library entries.',
      current: shelvesCount,
      goal: 3,
      emblemKey: 'shelf',
    }),
    makeAchievement({
      id: 'matinee-regular',
      phase: 2,
      category: 'Cinema',
      name: 'Matinee Regular',
      tier: 'Rare',
      requirement: 'Complete 3 Movies',
      description: 'Three feature films logged and finished in your private theater.',
      hint: 'Mark 3 Movie entries as Completed.',
      current: moviesCompleted,
      goal: 3,
      emblemKey: 'reel',
    }),
    makeAchievement({
      id: 'booklight',
      phase: 2,
      category: 'Reading',
      name: 'Booklight',
      tier: 'Rare',
      requirement: 'Complete 2 Books, Manga, or Comics',
      description: 'Two written or illustrated works carried past the back cover.',
      hint: 'Complete 2 titles from Book, Manga, or Comic.',
      current: booksMangaCompleted,
      goal: 2,
      emblemKey: 'book',
    }),
    makeAchievement({
      id: 'episode-runner',
      phase: 2,
      category: 'Series',
      name: 'Episode Runner',
      tier: 'Rare',
      requirement: 'Complete 2 TV or Anime series',
      description: 'Two multi-episode arcs followed from pilot to finale.',
      hint: 'Mark 2 TV or Anime titles as Completed.',
      current: tvOrAnimeCompleted,
      goal: 2,
      emblemKey: 'portal',
    }),
    makeAchievement({
      id: 'press-start',
      phase: 2,
      category: 'Gaming',
      name: 'Press Start',
      tier: 'Rare',
      requirement: 'Complete 2 Games',
      description: 'Two interactive worlds conquered through play.',
      hint: 'Mark 2 Game titles as Completed.',
      current: gamesCompleted,
      goal: 2,
      emblemKey: 'flame',
    }),
    makeAchievement({
      id: 'listeners',
      phase: 2,
      category: 'Audio',
      name: 'Listening Room',
      tier: 'Rare',
      requirement: 'Collect 2 Music, Podcast, or Audiobook titles',
      description: 'Welcome soundscapes and spoken stories into your archive.',
      hint: 'Add 2 items typed as Music, Podcast, or Audiobook.',
      current: audioItems,
      goal: 2,
      emblemKey: 'wave',
    }),
    makeAchievement({
      id: 'curiosity',
      phase: 2,
      category: 'Collection',
      name: 'Open Roads',
      tier: 'Rare',
      requirement: 'Have 3 titles in Planning',
      description: 'Keep horizons ahead on a deliberate, unhurried backlog.',
      hint: 'Maintain at least 3 titles with status Planning.',
      current: planningCount,
      goal: 3,
      emblemKey: 'horizon',
    }),
    makeAchievement({
      id: 'timekeeper',
      phase: 2,
      category: 'Time',
      name: 'Timekeeper',
      tier: 'Rare',
      requirement: 'Log 10 hours across sessions',
      description: 'Record ten real hours of focused time inside your Chronicle.',
      hint: 'Log sessions totaling at least 600 minutes.',
      current: totalHours,
      goal: 10,
      emblemKey: 'hourglass',
    }),
    makeAchievement({
      id: 'weekender',
      phase: 2,
      category: 'Time',
      name: 'Weekender',
      tier: 'Rare',
      requirement: 'Log sessions on 3 distinct calendar days',
      description: 'Return to your chronicle across three separate days.',
      hint: 'Record at least one session on 3 different dates.',
      current: distinctSessionDays,
      goal: 3,
      emblemKey: 'calendar',
    }),

    // =========================================================================
    // PHASE III · DEEP ARCHIVIST (15 trophies — reflection, depth & craft)
    // =========================================================================
    makeAchievement({
      id: 'film-reel',
      phase: 3,
      category: 'Cinema',
      name: 'Silver Screen',
      tier: 'Epic',
      requirement: 'Complete 5 Movies',
      description: 'Five feature films permanently cataloged in your cinema wing.',
      hint: 'Mark 5 Movie entries as Completed.',
      current: moviesCompleted,
      goal: 5,
      emblemKey: 'reel',
    }),
    makeAchievement({
      id: 'panel-collector',
      phase: 3,
      category: 'Reading',
      name: 'Panel Collector',
      tier: 'Rare',
      requirement: 'Collect 3 Comics or Manga',
      description: 'Ink, speech bubbles, and sequential art earn their own shelf.',
      hint: 'Add 3 titles typed as Comic or Manga.',
      current: mangaOrComicCollected,
      goal: 3,
      emblemKey: 'book',
    }),
    makeAchievement({
      id: 'page-turner',
      phase: 3,
      category: 'Reading',
      name: 'Page Turner',
      tier: 'Epic',
      requirement: 'Complete 5 Books, Manga, or Comics',
      description: 'Five printed or illustrated journeys finished from cover to cover.',
      hint: 'Complete 5 titles across Book, Manga, or Comic.',
      current: booksMangaCompleted,
      goal: 5,
      emblemKey: 'quill',
    }),
    makeAchievement({
      id: 'storykeeper',
      phase: 3,
      category: 'Reflection',
      name: 'Storykeeper',
      tier: 'Epic',
      requirement: 'Write personal notes (12+ chars) on 5 titles',
      description: 'Leave lasting notes on five worlds so memories stay sharp.',
      hint: 'Write a 12+ character reflection on 5 different titles.',
      current: noted,
      goal: 5,
      emblemKey: 'quill',
    }),
    makeAchievement({
      id: 'sharp-eye',
      phase: 3,
      category: 'Reflection',
      name: 'Sharp Eye',
      tier: 'Rare',
      requirement: 'Rate 10 titles',
      description: 'Ten calibrated judgments reveal the contour of your taste.',
      hint: 'Score 10 titles in your library.',
      current: rated,
      goal: 10,
      emblemKey: 'scale',
    }),
    makeAchievement({
      id: 'trophy-curator',
      phase: 3,
      category: 'Curation',
      name: 'Inner Circle',
      tier: 'Rare',
      requirement: 'Favorite 5 titles',
      description: 'Five works elevated above the rest as enduring favorites.',
      hint: 'Mark 5 titles as Favorite.',
      current: favorites,
      goal: 5,
      emblemKey: 'heart',
    }),
    makeAchievement({
      id: 'hall-of-famer',
      phase: 3,
      category: 'Curation',
      name: 'Hall of Famer',
      tier: 'Epic',
      requirement: 'Pin 4 titles to your Hall of Fame',
      description: 'Fill all four shrine pedestals with the cornerstones of your life.',
      hint: 'Pin 4 favorite works to the permanent Hall of Fame inside their dossiers.',
      current: hallOfFameCount,
      goal: 4,
      emblemKey: 'crown',
    }),
    makeAchievement({
      id: 'worldhopper',
      phase: 3,
      category: 'Exploration',
      name: 'Worldhopper',
      tier: 'Epic',
      requirement: 'Complete titles in 4 distinct media types',
      description: 'Not just collected — finished across four separate art forms.',
      hint: 'Reach Completed status in 4 different media types.',
      current: completedTypes,
      goal: 4,
      emblemKey: 'portal',
    }),
    makeAchievement({
      id: 'many-moods',
      phase: 3,
      category: 'Exploration',
      name: 'Many Moods',
      tier: 'Epic',
      requirement: 'Collect titles spanning 10 distinct genres',
      description: 'Curate an expansive palette of ten unique genres.',
      hint: 'Make sure genre tags across your archive cover 10 distinct values.',
      current: distinctGenres,
      goal: 10,
      emblemKey: 'prism',
    }),
    makeAchievement({
      id: 'decade-drifter',
      phase: 3,
      category: 'Exploration',
      name: 'Decade Drifter',
      tier: 'Rare',
      requirement: 'Collect titles from 3 distinct decades',
      description: 'Travel across eras from classic archival releases to this year.',
      hint: 'Include release years spanning 3 different decades (e.g. 1990s, 2010s, 2020s).',
      current: distinctDecades,
      goal: 3,
      emblemKey: 'compass',
    }),
    makeAchievement({
      id: 'handpicked',
      phase: 3,
      category: 'Connection',
      name: 'Handpicked',
      tier: 'Epic',
      requirement: 'Create 3 Connected World links',
      description: 'Weave sequels, adaptations, and companions into your Constellation.',
      hint: 'Link related titles together inside any dossier Connections panel.',
      current: connectedCount,
      goal: 3,
      emblemKey: 'chain',
    }),
    makeAchievement({
      id: 'shared-table',
      phase: 3,
      category: 'Connection',
      name: 'Shared Table',
      tier: 'Rare',
      requirement: 'Tag "With / Recommended by" on 3 titles',
      description: 'Remember the friends and voices behind the stories you love.',
      hint: 'Fill the "With / Recommended by" field on 3 entries.',
      current: withWhoCount,
      goal: 3,
      emblemKey: 'heart',
    }),
    makeAchievement({
      id: 'scrapbooker',
      phase: 3,
      category: 'Reflection',
      name: 'Scrapbooker',
      tier: 'Rare',
      requirement: 'Add 3 Scrapbook moments',
      description: 'Keep scene stills, lines, and audio fragments right beside your notes.',
      hint: 'Add 3 entries to the Scrapbook tab inside title dossiers.',
      current: scrapbookCount,
      goal: 3,
      emblemKey: 'prism',
    }),
    makeAchievement({
      id: 'rewatch-club',
      phase: 3,
      category: 'Completion',
      name: 'Revisit Club',
      tier: 'Rare',
      requirement: 'Log 1 revisit (rewatch, replay, or reread)',
      description: 'Some worlds deserve a second pass with older eyes.',
      hint: 'Add a Revisit entry inside any completed or active title dossier.',
      current: revisitCount,
      goal: 1,
      emblemKey: 'orbit',
    }),
    makeAchievement({
      id: 'life-chapters',
      phase: 3,
      category: 'Curation',
      name: 'Life Chapters',
      tier: 'Rare',
      requirement: 'Create 1 Life Era',
      description: 'Frame your media history into personal seasons and chapters.',
      hint: 'Create a Life Era on the Life Eras page.',
      current: erasCount,
      goal: 1,
      emblemKey: 'horizon',
    }),
    makeAchievement({
      id: 'chronicle-keeper',
      phase: 3,
      category: 'Time',
      name: 'Chronicle Keeper',
      tier: 'Epic',
      requirement: 'Log 25 hours across sessions',
      description: 'Twenty-five documented hours carved into your personal history.',
      hint: 'Accumulate 25 hours of logged time across sessions.',
      current: totalHours,
      goal: 25,
      emblemKey: 'hourglass',
    }),
    makeAchievement({
      id: 'daybook',
      phase: 3,
      category: 'Time',
      name: 'The Daybook',
      tier: 'Epic',
      requirement: 'Log sessions on 10 distinct calendar days',
      description: 'A quiet, consistent ritual spanning ten separate calendar days.',
      hint: 'Record sessions across 10 unique dates.',
      current: distinctSessionDays,
      goal: 10,
      emblemKey: 'calendar',
    }),
    makeAchievement({
      id: 'wanderer',
      phase: 3,
      category: 'Time',
      name: 'Return Visitor',
      tier: 'Epic',
      requirement: 'Log 15 individual sessions',
      description: 'Fifteen deliberate check-ins captured inside your Chronicle.',
      hint: 'Record 15 explicit session entries.',
      current: sessions.length,
      goal: 15,
      emblemKey: 'orbit',
    }),

    // =========================================================================
    // PHASE IV · CANON MASTER (12 trophies — serious mastery & depth)
    // =========================================================================
    makeAchievement({
      id: 'constellation',
      phase: 4,
      category: 'Collection',
      name: 'Constellation',
      tier: 'Legendary',
      requirement: 'Collect 25 titles in your library',
      description: 'Assemble twenty-five worlds into a living personal archive.',
      hint: 'Reach 25 total entries in your vault.',
      current: collected,
      goal: 25,
      emblemKey: 'constellation',
    }),
    makeAchievement({
      id: 'master-archivist',
      phase: 4,
      category: 'Completion',
      name: 'Master Archivist',
      tier: 'Epic',
      requirement: 'Complete 20 titles',
      description: 'Twenty complete journeys logged from beginning to final credit.',
      hint: 'Mark 20 titles as Completed.',
      current: completed,
      goal: 20,
      emblemKey: 'crown',
    }),
    makeAchievement({
      id: 'several-horizons',
      phase: 4,
      category: 'Exploration',
      name: 'Several Horizons',
      tier: 'Legendary',
      requirement: 'Collect titles across 7 distinct media types',
      description: 'Touch seven or more different creative formats inside one library.',
      hint: 'Have entries spanning 7 unique media types.',
      current: distinctTypes,
      goal: 7,
      emblemKey: 'astrolabe',
    }),
    makeAchievement({
      id: 'directors-chair',
      phase: 4,
      category: 'Cinema',
      name: "Director's Chair",
      tier: 'Epic',
      requirement: 'Complete 10 Movies',
      description: 'A ten-film retrospective curated entirely by your own taste.',
      hint: 'Complete 10 Movie entries.',
      current: moviesCompleted,
      goal: 10,
      emblemKey: 'reel',
    }),
    makeAchievement({
      id: 'grand-library',
      phase: 4,
      category: 'Reading',
      name: 'Grand Library',
      tier: 'Epic',
      requirement: 'Complete 10 Books, Manga, or Comics',
      description: 'Ten finished volumes standing tall on your personal bookshelf.',
      hint: 'Complete 10 titles across Book, Manga, or Comic.',
      current: booksMangaCompleted,
      goal: 10,
      emblemKey: 'book',
    }),
    makeAchievement({
      id: 'series-completionist',
      phase: 4,
      category: 'Series',
      name: 'Series Completionist',
      tier: 'Epic',
      requirement: 'Complete 5 TV or Anime series',
      description: 'Five full-length series seen through every twist and finale.',
      hint: 'Complete 5 TV or Anime entries.',
      current: tvOrAnimeCompleted,
      goal: 5,
      emblemKey: 'portal',
    }),
    makeAchievement({
      id: 'seasoned-player',
      phase: 4,
      category: 'Gaming',
      name: 'Seasoned Player',
      tier: 'Epic',
      requirement: 'Complete 5 Games',
      description: 'Five worlds explored interactively through to their endings.',
      hint: 'Complete 5 Game titles.',
      current: gamesCompleted,
      goal: 5,
      emblemKey: 'flame',
    }),
    makeAchievement({
      id: 'deep-listening',
      phase: 4,
      category: 'Audio',
      name: 'High Fidelity',
      tier: 'Epic',
      requirement: 'Complete 5 Music, Podcast, or Audiobook titles',
      description: 'Five sonic journeys absorbed from opening track to fade-out.',
      hint: 'Complete 5 Music, Podcast, or Audiobook entries.',
      current: audioCompleted,
      goal: 5,
      emblemKey: 'wave',
    }),
    makeAchievement({
      id: 'web-of-worlds',
      phase: 4,
      category: 'Connection',
      name: 'Web of Worlds',
      tier: 'Legendary',
      requirement: 'Create 10 Connected World links',
      description: 'Your catalog becomes a true graph of influences and lineages.',
      hint: 'Link related titles together 10 times across your archive.',
      current: connectedCount,
      goal: 10,
      emblemKey: 'chain',
    }),
    makeAchievement({
      id: 'seasoned-critic',
      phase: 4,
      category: 'Reflection',
      name: 'Seasoned Critic',
      tier: 'Epic',
      requirement: 'Rate 20 titles',
      description: 'Twenty considered scores anchor a dependable personal canon.',
      hint: 'Assign ratings to 20 entries in your library.',
      current: rated,
      goal: 20,
      emblemKey: 'scale',
    }),
    makeAchievement({
      id: 'memory-vault',
      phase: 4,
      category: 'Reflection',
      name: 'Memory Vault',
      tier: 'Epic',
      requirement: 'Write personal notes (12+ chars) on 15 titles',
      description: 'Fifteen thoughtful entries preserve who you were when you finished them.',
      hint: 'Write reflections on 15 titles.',
      current: noted,
      goal: 15,
      emblemKey: 'quill',
    }),
    makeAchievement({
      id: 'deep-dive',
      phase: 4,
      category: 'Time',
      name: 'Deep Dive',
      tier: 'Legendary',
      requirement: 'Log 50 hours across sessions',
      description: 'Fifty real hours spent deeply immersed in your collected worlds.',
      hint: 'Accumulate 50 explicitly logged hours.',
      current: totalHours,
      goal: 50,
      emblemKey: 'abyss',
    }),
    makeAchievement({
      id: 'slow-burn',
      phase: 4,
      category: 'Time',
      name: 'A Long Goodbye',
      tier: 'Legendary',
      requirement: 'Log 20 hours on a single title',
      description: 'Spend twenty logged hours living inside one unforgettable world.',
      hint: 'Record 20+ total hours of sessions on any single entry.',
      current: maxSingleWorldHours,
      goal: 20,
      emblemKey: 'flame',
    }),

    // =========================================================================
    // PHASE V · MYTHIC CURATOR (9 trophies — lifelong prestige)
    // =========================================================================
    makeAchievement({
      id: 'centurion',
      phase: 5,
      category: 'Collection',
      name: 'Centurion',
      tier: 'Mythic',
      requirement: 'Collect 100 titles in your library',
      description: 'One hundred curated works forming a lifelong personal museum.',
      hint: 'Grow your archive to 100 total titles.',
      current: collected,
      goal: 100,
      emblemKey: 'constellation',
    }),
    makeAchievement({
      id: 'century-completed',
      phase: 5,
      category: 'Completion',
      name: 'Half-Century Finisher',
      tier: 'Mythic',
      requirement: 'Complete 50 titles',
      description: 'Fifty worlds completed — an extraordinary record of devotion.',
      hint: 'Reach Completed status on 50 titles.',
      current: completed,
      goal: 50,
      emblemKey: 'crown',
    }),
    makeAchievement({
      id: 'omnimedia',
      phase: 5,
      category: 'Exploration',
      name: 'Omnimedia',
      tier: 'Mythic',
      requirement: 'Collect all 10 media types',
      description: 'Every single medium in Vastbound represented under one roof.',
      hint: 'Add at least 1 title in each of the 10 supported media types.',
      current: distinctTypes,
      goal: 10,
      emblemKey: 'astrolabe',
    }),
    makeAchievement({
      id: 'timeless',
      phase: 5,
      category: 'Time',
      name: 'Timeless',
      tier: 'Mythic',
      requirement: 'Log 100 hours across sessions',
      description: 'A full hundred hours of documented cultural life in your Chronicle.',
      hint: 'Accumulate 100 explicitly logged hours.',
      current: totalHours,
      goal: 100,
      emblemKey: 'abyss',
    }),
    makeAchievement({
      id: 'odyssey',
      phase: 5,
      category: 'Time',
      name: 'Odyssey',
      tier: 'Legendary',
      requirement: 'Log 50 hours on a single title',
      description: 'An epic fifty-hour devotion to one singular masterpiece.',
      hint: 'Record 50+ hours of sessions on one title.',
      current: maxSingleWorldHours,
      goal: 50,
      emblemKey: 'flame',
    }),
    makeAchievement({
      id: 'living-history',
      phase: 5,
      category: 'Time',
      name: 'Living History',
      tier: 'Legendary',
      requirement: 'Log sessions on 30 distinct calendar days',
      description: 'Thirty separate days marked with honest memory and attention.',
      hint: 'Record sessions on 30 different calendar dates.',
      current: distinctSessionDays,
      goal: 30,
      emblemKey: 'calendar',
    }),
    makeAchievement({
      id: 'infinite-shelf',
      phase: 5,
      category: 'Curation',
      name: 'Infinite Shelf',
      tier: 'Legendary',
      requirement: 'Create 10 distinct custom shelves',
      description: 'Ten personal taxonomy wings organizing every mood and memory.',
      hint: 'Create at least 10 unique custom shelves.',
      current: shelvesCount,
      goal: 10,
      emblemKey: 'shelf',
    }),
    makeAchievement({
      id: 'grand-constellation',
      phase: 5,
      category: 'Connection',
      name: 'Grand Constellation',
      tier: 'Mythic',
      requirement: 'Create 25 Connected World links',
      description: 'A sprawling star map connecting adaptations, universes, and echoes.',
      hint: 'Create 25 explicit world connections across your archive.',
      current: connectedCount,
      goal: 25,
      emblemKey: 'constellation',
    }),
    makeAchievement({
      id: 'pantheon-voices',
      phase: 5,
      category: 'Exploration',
      name: 'Pantheon of Voices',
      tier: 'Legendary',
      requirement: 'Collect works from 25 distinct creators',
      description: 'Twenty-five directors, authors, studios, and composers under one dome.',
      hint: 'Include 25 unique creator credits across your archive.',
      current: distinctCreators,
      goal: 25,
      emblemKey: 'star',
    }),
    // Extra targeted bonus seals across formats & craft for completionists
    makeAchievement({
      id: 'cinema-vault',
      phase: 3,
      category: 'Cinema',
      name: 'Cinema Wing',
      tier: 'Rare',
      requirement: 'Collect 5 Movies',
      description: 'Five motion pictures ready for a quiet weekend double feature.',
      hint: 'Add 5 Movie entries to your library.',
      current: moviesCollected,
      goal: 5,
      emblemKey: 'reel',
    }),
    makeAchievement({
      id: 'arcade-shelf',
      phase: 3,
      category: 'Gaming',
      name: 'Arcade Shelf',
      tier: 'Rare',
      requirement: 'Collect 3 Games',
      description: 'Three interactive worlds saved in your gaming rack.',
      hint: 'Add 3 Game entries to your library.',
      current: gamesCollected,
      goal: 3,
      emblemKey: 'flame',
    }),
    makeAchievement({
      id: 'anime-pilgrim',
      phase: 3,
      category: 'Series',
      name: 'Anime Pilgrim',
      tier: 'Rare',
      requirement: 'Complete 3 Anime series or films',
      description: 'Three animated journeys carried to their ending themes.',
      hint: 'Mark 3 Anime entries as Completed.',
      current: animeCompleted,
      goal: 3,
      emblemKey: 'star',
    }),
    makeAchievement({
      id: 'book-club-of-one',
      phase: 4,
      category: 'Reading',
      name: 'Book Club of One',
      tier: 'Epic',
      requirement: 'Complete 5 Books',
      description: 'Five standalone books read cleanly from prologue to epilogue.',
      hint: 'Mark 5 Book entries as Completed.',
      current: booksCompleted,
      goal: 5,
      emblemKey: 'book',
    }),
    makeAchievement({
      id: 'checklist-habit',
      phase: 2,
      category: 'Completion',
      name: 'One Chapter at a Time',
      tier: 'Common',
      requirement: 'Check off 5 episodes, chapters, or issues',
      description: 'Track steady progress unit by unit instead of waiting for the end.',
      hint: 'Tick 5 items inside any title unit checklist.',
      current: checklistCount,
      goal: 5,
      emblemKey: 'calendar',
    }),
    makeAchievement({
      id: 'tag-weaver',
      phase: 2,
      category: 'Curation',
      name: 'Tag Weaver',
      tier: 'Common',
      requirement: 'Add 5 distinct personal tags',
      description: 'Build subtle cross-cutting threads beyond broad genres.',
      hint: 'Assign 5 unique personal tags across your entries.',
      current: tagsCount,
      goal: 5,
      emblemKey: 'chain',
    }),
    makeAchievement({
      id: 'goal-setter',
      phase: 2,
      category: 'Curation',
      name: 'Intentional Year',
      tier: 'Common',
      requirement: 'Set 1 annual goal',
      description: 'Give this year a gentle compass without turning taste into a chore.',
      hint: 'Create an annual goal in Insights or Overview.',
      current: goalsCount,
      goal: 1,
      emblemKey: 'compass',
    }),
    makeAchievement({
      id: 'modern-classic',
      phase: 3,
      category: 'Reflection',
      name: 'Standing Ovation',
      tier: 'Rare',
      requirement: 'Give 1 title a 9.5+ rating',
      description: 'Reserve your highest praise for a work that truly moved you.',
      hint: 'Rate any standout entry 9.5/10 or higher.',
      current: perfectRatings,
      goal: 1,
      emblemKey: 'star',
    }),
  ];

  const customResults: AchievementResult[] = (state.customRules || []).map((rule) => {
    let val = 0;
    let reqText = `Reach ${rule.goal} (${rule.metric.replace(/_/g, ' ')})`;
    switch (rule.metric) {
      case 'total_collected':
        val = collected;
        reqText = `Collect ${rule.goal} titles`;
        break;
      case 'total_completed':
        val = completed;
        reqText = `Complete ${rule.goal} titles`;
        break;
      case 'logged_hours':
        val = totalHours;
        reqText = `Log ${rule.goal} hours`;
        break;
      case 'media_types':
        val = distinctTypes;
        reqText = `Collect ${rule.goal} distinct media types`;
        break;
      case 'favorites':
        val = favorites;
        reqText = `Favorite ${rule.goal} titles`;
        break;
      case 'completed_by_type':
        val = items.filter((i) => i.status === 'Completed' && i.type === (rule.targetType || 'Movie')).length;
        reqText = `Complete ${rule.goal} ${rule.targetType || 'Movie'} titles`;
        break;
    }
    return {
      id: rule.id,
      name: rule.name,
      tier: rule.tier,
      phase: 0,
      phaseLabel: 'Custom Seal',
      category: 'Custom',
      requirement: reqText,
      description: rule.description || 'Custom personal milestone.',
      hint: `${reqText}.`,
      progress: Math.min(rule.goal, val),
      goal: rule.goal,
      unlocked: val >= rule.goal,
      emblemKey: 'custom',
      isCustom: true,
    };
  });

  return [...builtIn, ...customResults];
}

// --- Shared Canonical Title / Year / External-ID Matching (Discover ↔ Imports ↔ Dedupe) ---

export function normalizeMatchTitle(title: string): string {
  return String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/\((?:19|20)\d{2}\)\s*$/g, '')
    .replace(/\([^)]*(unabridged|abridged|deluxe|remaster|edition|anniversary|soundtrack|vol\.?\s*\d+|original motion picture|directors? cut|extended)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[-:–—]\s*(deluxe|special|expanded|collector'?s|complete|anniversary|remastered|original soundtrack).*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeMatchTitleNoArticle(title: string): string {
  return normalizeMatchTitle(title).replace(/^the\s+/, '');
}

export function buildOwnedMatchIndex(items: WorldItem[]): {
  ids: Set<string>;
  titleYears: Map<string, Array<number | null>>;
} {
  const ids = new Set<string>();
  const titleYears = new Map<string, Array<number | null>>();
  const pushTitleYear = (key: string, year: number | null) => {
    if (!key) return;
    const arr = titleYears.get(key);
    if (arr) arr.push(year);
    else titleYears.set(key, [year]);
  };
  for (const item of items) {
    if (item.provider && item.providerId) {
      ids.add(`${item.provider.toLowerCase()}:${String(item.providerId).toLowerCase()}`);
    }
    if (item.externalIds && typeof item.externalIds === 'object') {
      for (const [k, v] of Object.entries(item.externalIds)) {
        if (v) ids.add(`ext:${k.toLowerCase()}:${String(v).toLowerCase()}`);
      }
    }
    const norm = normalizeMatchTitle(item.title);
    const noArt = normalizeMatchTitleNoArticle(item.title);
    const yr = typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : null;
    if (norm) pushTitleYear(`${item.type}:${norm}`, yr);
    if (noArt && noArt !== norm) pushTitleYear(`${item.type}:${noArt}`, yr);
  }
  return { ids, titleYears };
}

export function isCatalogResultOwned(
  candidate: {
    id?: string;
    provider?: string;
    type: MediaType;
    title: string;
    year?: number | null;
    externalIds?: WorldItem['externalIds'];
  },
  index: ReturnType<typeof buildOwnedMatchIndex>
): boolean {
  if (candidate.provider && candidate.id) {
    if (index.ids.has(`${candidate.provider.toLowerCase()}:${String(candidate.id).toLowerCase()}`)) {
      return true;
    }
  }
  if (candidate.externalIds && typeof candidate.externalIds === 'object') {
    for (const [k, v] of Object.entries(candidate.externalIds)) {
      if (v && index.ids.has(`ext:${k.toLowerCase()}:${String(v).toLowerCase()}`)) return true;
    }
  }
  const candYear = typeof candidate.year === 'number' && Number.isFinite(candidate.year) ? candidate.year : null;
  const checkKey = (key: string): boolean => {
    const years = index.titleYears.get(key);
    if (!years || years.length === 0) return false;
    // If either side lacks a year, treat title+type match as owned.
    // If both sides have years, require within ±1 year so remakes (e.g. Dune 1984 vs 2021) stay distinct.
    return years.some((y) => y === null || candYear === null || Math.abs(y - candYear) <= 1);
  };
  const norm = normalizeMatchTitle(candidate.title);
  if (norm && checkKey(`${candidate.type}:${norm}`)) return true;
  const noArt = normalizeMatchTitleNoArticle(candidate.title);
  if (noArt && noArt !== norm && checkKey(`${candidate.type}:${noArt}`)) return true;
  return false;
}

export function findMatchingWorldItem(
  items: WorldItem[],
  candidate: {
    type: MediaType;
    title: string;
    year?: number | null;
    provider?: string;
    providerId?: string;
    externalIds?: WorldItem['externalIds'];
  }
): WorldItem | undefined {
  if (candidate.provider && candidate.providerId) {
    const pLower = candidate.provider.toLowerCase();
    const pidLower = String(candidate.providerId).toLowerCase();
    const byPid = items.find(
      (i) => i.provider?.toLowerCase() === pLower && String(i.providerId || '').toLowerCase() === pidLower
    );
    if (byPid) return byPid;
  }
  if (candidate.externalIds && typeof candidate.externalIds === 'object') {
    for (const [k, v] of Object.entries(candidate.externalIds)) {
      if (!v) continue;
      const needle = String(v).toLowerCase();
      const byExt = items.find((i) => {
        const val = (i.externalIds as Record<string, string | undefined> | undefined)?.[k];
        return typeof val === 'string' && val.toLowerCase() === needle;
      });
      if (byExt) return byExt;
    }
  }
  const cNorm = normalizeMatchTitleNoArticle(candidate.title);
  if (!cNorm) return undefined;
  const cYear = typeof candidate.year === 'number' && Number.isFinite(candidate.year) ? candidate.year : null;
  return items.find((i) => {
    if (i.type !== candidate.type) return false;
    if (normalizeMatchTitleNoArticle(i.title) !== cNorm) return false;
    const iYear = typeof i.year === 'number' && Number.isFinite(i.year) ? i.year : null;
    if (iYear !== null && cYear !== null && Math.abs(iYear - cYear) >= 2) return false;
    return true;
  });
}

// --- SHA-256 Verified Full-Library Backup & Legacy v0.2–v0.16 Compatibility ---

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createVerifiedBackup(state: VastboundState): Promise<string> {
  const payload = JSON.stringify(state);
  const checksum = await sha256Hex(payload);
  const pkg = {
    kind: 'vastbound-full-backup',
    version: 2,
    createdAt: new Date().toISOString(),
    sha256: checksum,
    state,
  };
  return JSON.stringify(pkg, null, 2);
}

export async function parseAndVerifyBackup(
  rawText: string
): Promise<{ valid: boolean; verifiedChecksum: boolean; state?: VastboundState; error?: string; itemCount?: number }> {
  try {
    const parsed = JSON.parse(rawText);
    let candidate: any = parsed;
    let verifiedChecksum = false;

    if (parsed?.kind === 'vastbound-full-backup' && parsed?.state) {
      candidate = parsed.state;
      if (typeof parsed.sha256 === 'string') {
        const expected = await sha256Hex(JSON.stringify(parsed.state));
        if (expected !== parsed.sha256) {
          return {
            valid: false,
            verifiedChecksum: false,
            error: 'SHA-256 integrity check failed — this backup file may have been altered or truncated.',
          };
        }
        verifiedChecksum = true;
      }
    } else if (parsed?.state && Array.isArray(parsed.state.items)) {
      candidate = parsed.state;
    } else if (parsed?.vault && Array.isArray(parsed.vault.items)) {
      candidate = parsed.vault;
    } else if (Array.isArray(parsed) && parsed.some((r: any) => r && typeof r.title === 'string')) {
      candidate = { items: parsed };
    }

    if (!candidate || !Array.isArray(candidate.items)) {
      return { valid: false, verifiedChecksum: false, error: 'Unrecognized backup format (missing items array).' };
    }

    const normalized = normalizeImportedState(candidate);
    return {
      valid: true,
      verifiedChecksum,
      state: normalized,
      itemCount: normalized.items.length,
    };
  } catch (err: any) {
    return { valid: false, verifiedChecksum: false, error: err?.message || 'Invalid JSON file.' };
  }
}

export function normalizeImportedState(raw: any): VastboundState {
  const baseSettings = defaultSettings();
  const rawSettings = raw?.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const validTypeSet = new Set<string>(MEDIA_TYPES);
  const validStatusSet = new Set<string>(MEDIA_STATUSES);
  const validUnitSet = new Set<string>(PROGRESS_UNITS);

  const items: WorldItem[] = (Array.isArray(raw?.items) ? raw.items : [])
    .filter((i: any) => i && typeof i.title === 'string' && i.title.trim())
    .map((i: any) => {
      const type: MediaType = validTypeSet.has(i.type) ? i.type : 'Movie';
      const status: MediaStatus = validStatusSet.has(i.status) ? i.status : 'Planning';
      const unit: ProgressUnit = validUnitSet.has(i.progressUnit) ? i.progressUnit : defaultUnitForType(type);
      const rawConns = Array.isArray(i.connections) ? i.connections : [];
      const parsedYear = i.year !== null && i.year !== undefined && i.year !== '' ? Number(i.year) : NaN;
      return {
        id: String(i.id || uid('w')),
        title: String(i.title).trim().slice(0, 160),
        type,
        status,
        genre: String(i.genre || '').slice(0, 120),
        creator: String(i.creator || '').slice(0, 120),
        year: Number.isFinite(parsedYear) && parsedYear > 1800 && parsedYear < 2100 ? Math.round(parsedYear) : null,
        rating:
          i.rating !== null && i.rating !== undefined && i.rating !== '' && !Number.isNaN(Number(i.rating))
            ? Math.max(0, Math.min(10, Number(Number(i.rating).toFixed(1))))
            : null,
        rubricScores:
          i.rubricScores && typeof i.rubricScores === 'object'
            ? Object.fromEntries(
                Object.entries(i.rubricScores)
                  .filter(([, v]) => typeof v === 'number' && !Number.isNaN(v))
                  .map(([k, v]) => [String(k).slice(0, 40), Math.max(0, Math.min(10, Number(Number(v).toFixed(1))))])
              )
            : undefined,
        progress: Math.max(0, Math.min(100, Math.round(Number(i.progress) || 0))),
        progressCurrent:
          i.progressCurrent !== null && i.progressCurrent !== undefined && !Number.isNaN(Number(i.progressCurrent))
            ? Number(i.progressCurrent)
            : null,
        progressTotal:
          i.progressTotal !== null && i.progressTotal !== undefined && Number(i.progressTotal) > 0
            ? Number(i.progressTotal)
            : null,
        progressUnit: unit,
        completedUnits: Array.isArray(i.completedUnits)
          ? i.completedUnits.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
          : [],
        shelves: String(i.shelves || '').slice(0, 200),
        tags: String(i.tags || '').slice(0, 200),
        favorite: Boolean(i.favorite),
        hallOfFame: Boolean(i.hallOfFame),
        withWho: String(i.withWho || '').slice(0, 120),
        eraId: String(i.eraId || '').slice(0, 60),
        watchFormat: String(i.watchFormat || '').slice(0, 60),
        versionTag: String(i.versionTag || '').slice(0, 60),
        platform: String(i.platform || '').slice(0, 80),
        availability: (['included', 'rent-buy', 'ad-supported', 'leaving-soon', 'owned'].includes(i.availability)
          ? i.availability
          : '') as WorldItem['availability'],
        runtimeMinutes:
          i.runtimeMinutes !== null && i.runtimeMinutes !== undefined && Number(i.runtimeMinutes) > 0
            ? Math.min(10000, Math.round(Number(i.runtimeMinutes)))
            : null,
        watchContext: (['solo', 'group', 'date-night', 'family'].includes(i.watchContext)
          ? i.watchContext
          : '') as WorldItem['watchContext'],
        dropReason: String(i.dropReason || '').slice(0, 240),
        spoilerShield: Boolean(i.spoilerShield),
        isPrivate: Boolean(i.isPrivate),
        revisits: Array.isArray(i.revisits)
          ? (i.revisits as RevisitEntry[])
              .filter((r) => r && typeof r.date === 'string')
              .slice(0, 40)
              .map((r) => ({
                id: String(r.id || uid('rev')),
                date: dateOnly(r.date) || new Date().toISOString().slice(0, 10),
                rating:
                  r.rating !== null && r.rating !== undefined && !Number.isNaN(Number(r.rating))
                    ? Math.max(0, Math.min(10, Number(Number(r.rating).toFixed(1))))
                    : null,
                note: String(r.note || '').slice(0, 400),
                withWho: r.withWho ? String(r.withWho).slice(0, 100) : '',
              }))
          : [],
        scrapbook: Array.isArray(i.scrapbook)
          ? (i.scrapbook as ScrapbookMoment[])
              .filter((m) => m && typeof m.content === 'string')
              .slice(0, 60)
              .map((m) => ({
                id: String(m.id || uid('mem')),
                kind: (['still', 'quote', 'audio', 'note'].includes(m.kind) ? m.kind : 'note') as ScrapbookKind,
                title: m.title ? String(m.title).slice(0, 120) : '',
                content: String(m.content || '').slice(0, 800),
                imageDataUrl: m.imageDataUrl && isSafeMediaUrl(m.imageDataUrl) ? String(m.imageDataUrl) : undefined,
                mediaUrl: m.mediaUrl && isSafeMediaUrl(m.mediaUrl) ? String(m.mediaUrl).slice(0, 500) : undefined,
                timestampLabel: m.timestampLabel ? String(m.timestampLabel).slice(0, 60) : '',
                createdAt: String(m.createdAt || new Date().toISOString()),
              }))
          : [],
        releaseDate: dateOnly(i.releaseDate || ''),
        note: String(i.note || '').slice(0, 1000),
        description: String(i.description || '').slice(0, 1000),
        moods: Array.isArray(i.moods) ? i.moods.map(String).slice(0, 8) : [],
        memorableQuote: String(i.memorableQuote || '').slice(0, 300),
        poster: isSafeMediaUrl(i.poster) ? String(i.poster) : '',
        banner: isSafeMediaUrl(i.banner) ? String(i.banner) : '',
        provider: String(i.provider || 'manual'),
        providerId: String(i.providerId || ''),
        externalUrl: isSafeExternalUrl(i.externalUrl) ? String(i.externalUrl) : '',
        trackingSource: i.trackingSource ? String(i.trackingSource).slice(0, 60) : '',
        playbackState: (['idle', 'playing', 'paused'].includes(i.playbackState)
          ? i.playbackState
          : 'idle') as WorldItem['playbackState'],
        currentSeason:
          i.currentSeason !== null && i.currentSeason !== undefined && Number.isFinite(Number(i.currentSeason))
            ? Number(i.currentSeason)
            : null,
        currentEpisode:
          i.currentEpisode !== null && i.currentEpisode !== undefined && Number.isFinite(Number(i.currentEpisode))
            ? Number(i.currentEpisode)
            : null,
        episodeProgressPct:
          i.episodeProgressPct !== null &&
          i.episodeProgressPct !== undefined &&
          Number.isFinite(Number(i.episodeProgressPct))
            ? Math.max(0, Math.min(100, Number(i.episodeProgressPct)))
            : null,
        seasonsWatched: Array.isArray(i.seasonsWatched)
          ? i.seasonsWatched.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
          : [],
        hoursPlayed:
          i.hoursPlayed !== null && i.hoursPlayed !== undefined && Number.isFinite(Number(i.hoursPlayed))
            ? Number(i.hoursPlayed)
            : null,
        lastSyncedAt: i.lastSyncedAt ? String(i.lastSyncedAt) : '',
        studio: i.studio ? String(i.studio).slice(0, 120) : '',
        cast: i.cast ? String(i.cast).slice(0, 300) : '',
        language: i.language ? String(i.language).slice(0, 60) : '',
        imdbRating:
          i.imdbRating !== null && i.imdbRating !== undefined && Number.isFinite(Number(i.imdbRating))
            ? Math.max(0, Math.min(10, Number(i.imdbRating)))
            : null,
        rottenTomatoes:
          i.rottenTomatoes !== null && i.rottenTomatoes !== undefined && Number.isFinite(Number(i.rottenTomatoes))
            ? Math.max(0, Math.min(100, Math.round(Number(i.rottenTomatoes))))
            : null,
        tmdbRating:
          i.tmdbRating !== null && i.tmdbRating !== undefined && Number.isFinite(Number(i.tmdbRating))
            ? Math.max(0, Math.min(10, Number(i.tmdbRating)))
            : null,
        externalIds:
          i.externalIds && typeof i.externalIds === 'object'
            ? Object.fromEntries(
                Object.entries(i.externalIds)
                  .filter(([, v]) => typeof v === 'string' && v.trim())
                  .map(([k, v]) => [String(k).slice(0, 24), String(v).trim().slice(0, 64)])
              )
            : undefined,
        connections: rawConns
          .filter((c: any) => c && typeof c.targetId === 'string' && c.kind in CONNECTION_KINDS)
          .map((c: any) => ({
            targetId: String(c.targetId),
            kind: c.kind as ConnectionKind,
            addedAt: String(c.addedAt || new Date().toISOString()),
          })),
        createdAt: String(i.createdAt || new Date().toISOString()),
        updatedAt: String(i.updatedAt || new Date().toISOString()),
        completedAt: String(i.completedAt || ''),
      };
    });

  // Remove dangling connection references
  const itemIds = new Set(items.map((i) => i.id));
  for (const item of items) {
    item.connections = item.connections.filter((c) => itemIds.has(c.targetId) && c.targetId !== item.id);
  }

  const events: SessionEvent[] = (Array.isArray(raw?.events) ? raw.events : [])
    .filter((e: any) => e && itemIds.has(String(e.itemId)))
    .map((e: any) => ({
      id: String(e.id || uid('ev')),
      itemId: String(e.itemId),
      action: e.action === 'session' ? 'session' : e.action || 'updated',
      minutes: e.action === 'session' ? Math.max(1, Math.min(1440, Math.round(Number(e.minutes) || 30))) : undefined,
      at: String(e.at || new Date().toISOString()),
      note: e.note ? String(e.note).slice(0, 200) : undefined,
    }));

  const customRules: CustomAchievementRule[] = Array.isArray(raw?.customRules) ? raw.customRules : [];
  const goals: AnnualGoal[] = Array.isArray(raw?.goals) ? raw.goals : [];
  const lifeEras: LifeEra[] = Array.isArray(raw?.lifeEras)
    ? raw.lifeEras
        .filter((e: any) => e && typeof e.title === 'string' && e.title.trim())
        .slice(0, 50)
        .map((e: any) => ({
          id: String(e.id || uid('era')),
          title: String(e.title).trim().slice(0, 90),
          subtitle: e.subtitle ? String(e.subtitle).trim().slice(0, 140) : '',
          startDate: dateOnly(e.startDate) || new Date().toISOString().slice(0, 10),
          endDate: dateOnly(e.endDate || ''),
          accentColor: typeof e.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(e.accentColor) ? e.accentColor : '#e2a355',
          reflection: e.reflection ? String(e.reflection).trim().slice(0, 500) : '',
        }))
    : [];

  return {
    schemaVersion: 2,
    updatedAt: String(raw?.updatedAt || new Date().toISOString()),
    items,
    events,
    customRules,
    goals,
    lifeEras,
    settings: {
      ...baseSettings,
      ...rawSettings,
      profilePreset: isValidPresetId(rawSettings.profilePreset)
        ? rawSettings.profilePreset
        : baseSettings.profilePreset,
      enabledModules: sanitizeEnabledModules(rawSettings.enabledModules) ?? baseSettings.enabledModules,
      setupDismissed:
        typeof rawSettings.setupDismissed === 'boolean'
          ? rawSettings.setupDismissed
          : baseSettings.setupDismissed,
      homeOrder: Array.isArray(rawSettings.homeOrder) ? rawSettings.homeOrder : baseSettings.homeOrder,
      homeHidden: Array.isArray(rawSettings.homeHidden) ? rawSettings.homeHidden : baseSettings.homeHidden,
      insightOrder: Array.isArray(rawSettings.insightOrder) ? rawSettings.insightOrder : baseSettings.insightOrder,
      insightHidden: Array.isArray(rawSettings.insightHidden) ? rawSettings.insightHidden : baseSettings.insightHidden,
      trophyMedia:
        rawSettings.trophyMedia && typeof rawSettings.trophyMedia === 'object'
          ? Object.fromEntries(
              Object.entries(rawSettings.trophyMedia).filter(
                ([, val]) => typeof val === 'string' && isSafeMediaUrl(val)
              )
            )
          : {},
      autoBackupEnabled:
        typeof rawSettings.autoBackupEnabled === 'boolean'
          ? rawSettings.autoBackupEnabled
          : baseSettings.autoBackupEnabled,
      autoBackupInterval:
        rawSettings.autoBackupInterval === 'off' ||
        rawSettings.autoBackupInterval === 'hourly' ||
        rawSettings.autoBackupInterval === 'daily' ||
        rawSettings.autoBackupInterval === 'weekly'
          ? rawSettings.autoBackupInterval
          : baseSettings.autoBackupInterval,
      autoBackupDownload:
        typeof rawSettings.autoBackupDownload === 'boolean'
          ? rawSettings.autoBackupDownload
          : baseSettings.autoBackupDownload,
      lastAutoBackupAt:
        typeof rawSettings.lastAutoBackupAt === 'string' ? rawSettings.lastAutoBackupAt : '',
    },
  };
}

// --- Formula-Safe CSV Export & Import (Yamtrack / Floppy / Vastbound compatible) ---

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[\t\r\n ]*[=+@]/.test(str) || /^[\t\r\n ]*-[^0-9]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

export function exportLibraryCsv(state: VastboundState): string {
  const header = [
    'Title',
    'Type',
    'Status',
    'Genre',
    'Creator',
    'Year',
    'Rating',
    'Progress',
    'Progress Current',
    'Progress Total',
    'Progress Unit',
    'Favorite',
    'Shelves',
    'Tags',
    'Release Date',
    'Notes',
  ];
  const rows = state.items.map((i) =>
    [
      i.title,
      i.type,
      i.status,
      i.genre,
      i.creator,
      i.year ?? '',
      i.rating ?? '',
      i.progress,
      i.progressCurrent ?? '',
      i.progressTotal ?? '',
      i.progressUnit,
      i.favorite ? 'true' : 'false',
      i.shelves,
      i.tags,
      i.releaseDate,
      i.note,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\r\n');
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

export function importLibraryCsv(
  state: VastboundState,
  csvText: string
): { state: VastboundState; added: number; updated: number } {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return { state, added: 0, updated: 0 };

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (r: string[], names: string[]): string => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx !== -1 && r[idx] !== undefined) return r[idx].trim();
    }
    return '';
  };

  let next = state;
  let added = 0;
  let updated = 0;

  for (let rIdx = 1; rIdx < rows.length; rIdx++) {
    const r = rows[rIdx];
    const title = col(r, ['title', 'name', 'media']);
    if (!title) continue;

    const rawType = col(r, ['type', 'media_type', 'category']);
    const type = (MEDIA_TYPES.find((t) => t.toLowerCase() === rawType.toLowerCase()) || 'Movie') as MediaType;

    const rawStatus = col(r, ['status', 'state']);
    const lowerStatus = rawStatus.toLowerCase();
    const status = (MEDIA_STATUSES.find((s) => s.toLowerCase() === lowerStatus) ||
      (lowerStatus.includes('to-read') ||
      lowerStatus.includes('to read') ||
      lowerStatus.includes('reading list') ||
      lowerStatus.includes('want to') ||
      lowerStatus.includes('plan') ||
      lowerStatus.includes('watchlist') ||
      lowerStatus.includes('wishlist') ||
      lowerStatus.includes('backlog')
        ? 'Planning'
        : lowerStatus.includes('drop') || lowerStatus.includes('abandon')
          ? 'Dropped'
          : lowerStatus.includes('pause') || lowerStatus.includes('hold')
            ? 'Paused'
            : lowerStatus.includes('watch') ||
                lowerStatus.includes('play') ||
                lowerStatus.includes('reading') ||
                lowerStatus.includes('listen') ||
                lowerStatus.includes('progress')
              ? 'In progress'
              : lowerStatus.includes('complet') ||
                  lowerStatus.includes('finish') ||
                  lowerStatus.includes('done') ||
                  lowerStatus === 'watched' ||
                  lowerStatus === 'played' ||
                  lowerStatus === 'read'
                ? 'Completed'
                : 'Planning')) as MediaStatus;

    const ratingRaw = col(r, ['rating', 'score']);
    const rating = ratingRaw && !Number.isNaN(Number(ratingRaw)) ? Number(ratingRaw) : null;
    const progressRaw = col(r, ['progress', 'percent']);
    const progress =
      progressRaw && !Number.isNaN(Number(progressRaw)) ? Number(progressRaw) : status === 'Completed' ? 100 : 0;
    const curRaw = col(r, ['progress current', 'progress_current']);
    const totRaw = col(r, ['progress total', 'progress_total']);
    const unitRaw = col(r, ['progress unit', 'progress_unit']);
    const yearRaw = Number(col(r, ['year']));
    const year = Number.isFinite(yearRaw) && yearRaw > 1800 && yearRaw < 2100 ? Math.round(yearRaw) : null;
    const existing = findMatchingWorldItem(next.items, { title, type, year });

    const res = upsertWorld(next, {
      id: existing?.id,
      title,
      type,
      status,
      genre: col(r, ['genre', 'genres']) || existing?.genre,
      creator: col(r, ['creator', 'author', 'director', 'studio']) || existing?.creator,
      year: year ?? existing?.year,
      rating: rating ?? existing?.rating,
      progress: Math.max(existing?.progress ?? 0, progress),
      progressCurrent: curRaw && !Number.isNaN(Number(curRaw)) ? Number(curRaw) : existing?.progressCurrent,
      progressTotal: totRaw && Number(totRaw) > 0 ? Number(totRaw) : existing?.progressTotal,
      progressUnit: (PROGRESS_UNITS.find((u) => u.toLowerCase() === unitRaw.toLowerCase()) ||
        existing?.progressUnit) as ProgressUnit | undefined,
      shelves: col(r, ['shelves', 'lists', 'collections']) || existing?.shelves,
      tags: col(r, ['tags']) || existing?.tags,
      favorite: col(r, ['favorite', 'favourite']).toLowerCase() === 'true' || existing?.favorite,
      releaseDate: col(r, ['release date', 'release_date']) || existing?.releaseDate,
      note: col(r, ['notes', 'note', 'review']) || existing?.note,
      poster: col(r, ['poster', 'cover', 'image']) || existing?.poster,
      banner: col(r, ['banner']) || existing?.banner,
    });
    next = res.state;
    if (res.isNew) added++;
    else updated++;
  }

  return { state: next, added, updated };
}
