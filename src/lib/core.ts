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

export const HOME_WIDGET_META: Record<HomeWidgetId, { label: string; description: string }> = {
  continue: { label: 'Continue exploring', description: 'Worlds currently in progress' },
  'for-you': { label: 'Picked for your universe', description: 'Explainable genre matches from your collection' },
  because: { label: 'Because you loved…', description: 'Companion picks anchored to a favorite world' },
  'most-time': { label: 'Most time spent with', description: 'Ranked strictly by logged session minutes' },
  'new-releases': { label: 'New & upcoming releases', description: 'Based on release dates in your records' },
  recent: { label: 'Recently collected', description: 'Latest additions to your archive' },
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

// --- Headline Metrics & Narrative ---

export interface HeadlineMetrics {
  collected: number;
  completed: number;
  loggedMinutes: number;
  averageRating: number | null;
  ratedCount: number;
  mediaTypeCount: number;
}

export function computeHeadlineMetrics(state: VastboundState): HeadlineMetrics {
  const itemIds = new Set(state.items.map((i) => i.id));
  const collected = state.items.length;
  const completed = state.items.filter((i) => i.status === 'Completed').length;
  const loggedMinutes = state.events
    .filter((e) => e.action === 'session' && itemIds.has(e.itemId))
    .reduce((sum, e) => sum + (e.minutes || 0), 0);
  const rated = state.items.filter((i) => i.rating !== null);
  const averageRating =
    rated.length > 0
      ? Number((rated.reduce((s, i) => s + (i.rating || 0), 0) / rated.length).toFixed(1))
      : null;
  const mediaTypeCount = new Set(state.items.map((i) => i.type)).size;
  return { collected, completed, loggedMinutes, averageRating, ratedCount: rated.length, mediaTypeCount };
}

export function getOverviewNarrative(state: VastboundState, tone: NarrativeTone): { kicker: string; headline: string; body: string } {
  const m = computeHeadlineMetrics(state);
  const hours = (m.loggedMinutes / 60).toFixed(1);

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
      headline: `${m.collected} worlds across ${m.mediaTypeCount} media formats`,
      body: `${m.completed} completed · ${m.loggedMinutes > 0 ? `${hours} hours explicitly logged` : 'no sessions logged yet'}.`,
    };
  }

  if (tone === 'playful') {
    return {
      kicker: 'Universe dispatch',
      headline: `${m.collected} worlds in orbit, and counting.`,
      body: `You’ve wrapped ${m.completed} stories across ${m.mediaTypeCount} formats${m.loggedMinutes > 0 ? ` and clocked ${hours} real hours along the way` : ''}. Pick up where you left off or chart somewhere new.`,
    };
  }

  return {
    kicker: 'Welcome to your universe',
    headline: 'Your story, so far.',
    body: `You’ve made room for ${m.collected} worlds across ${m.mediaTypeCount} ${m.mediaTypeCount === 1 ? 'medium' : 'media'}—with ${m.completed} completed${m.loggedMinutes > 0 ? ` and ${hours} explicitly logged hours` : ''}.`,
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

// --- 21 Deterministic Achievements + Custom Rules Engine ---

export function evaluateAchievements(state: VastboundState): AchievementResult[] {
  const items = state.items;
  const itemIds = new Set(items.map((i) => i.id));
  const sessions = state.events.filter((e) => e.action === 'session' && itemIds.has(e.itemId));
  const totalMinutes = sessions.reduce((s, e) => s + (e.minutes || 0), 0);
  const totalHours = Math.floor(totalMinutes / 60);

  const collected = items.length;
  const completed = items.filter((i) => i.status === 'Completed').length;
  const distinctTypes = new Set(items.map((i) => i.type)).size;
  const completedTypes = new Set(items.filter((i) => i.status === 'Completed').map((i) => i.type)).size;
  const moviesCompleted = items.filter((i) => i.type === 'Movie' && i.status === 'Completed').length;
  const booksMangaCompleted = items.filter(
    (i) => (i.type === 'Book' || i.type === 'Manga' || i.type === 'Comic') && i.status === 'Completed'
  ).length;
  const audioItems = items.filter((i) => i.type === 'Music' || i.type === 'Podcast' || i.type === 'Audiobook').length;
  const favorites = items.filter((i) => i.favorite).length;
  const noted = items.filter((i) => i.note.trim().length >= 12).length;
  const rated = items.filter((i) => i.rating !== null).length;
  const shelvesCount = new Set(items.flatMap((i) => splitList(i.shelves).map((s) => s.toLowerCase()))).size;
  const distinctGenres = new Set(items.flatMap((i) => splitList(i.genre).map((g) => g.toLowerCase()))).size;
  const connectedCount = items.reduce((s, i) => s + i.connections.length, 0);
  const distinctSessionDays = new Set(sessions.map((e) => dateOnly(e.at))).size;
  const minutesByItem = new Map<string, number>();
  for (const s of sessions) {
    minutesByItem.set(s.itemId, (minutesByItem.get(s.itemId) || 0) + (s.minutes || 0));
  }
  const maxSingleWorldHours = Math.floor(Math.max(0, ...minutesByItem.values()) / 60);
  const planningCount = items.filter((i) => i.status === 'Planning').length;

  const builtIn: AchievementResult[] = [
    {
      id: 'first-light',
      name: 'First Light',
      tier: 'Common',
      description: 'Add your very first world to the archive.',
      hint: 'Collect 1 title of any media type.',
      progress: Math.min(1, collected),
      goal: 1,
      unlocked: collected >= 1,
      emblemKey: 'star',
    },
    {
      id: 'finisher',
      name: 'The Finisher',
      tier: 'Common',
      description: 'Carry a world all the way to its final chapter or credits.',
      hint: 'Mark 1 title as Completed.',
      progress: Math.min(1, completed),
      goal: 1,
      unlocked: completed >= 1,
      emblemKey: 'crown',
    },
    {
      id: 'keepsake',
      name: 'Keepsake',
      tier: 'Common',
      description: 'Mark a title to keep close to heart.',
      hint: 'Favorite 1 title in your library.',
      progress: Math.min(1, favorites),
      goal: 1,
      unlocked: favorites >= 1,
      emblemKey: 'heart',
    },
    {
      id: 'crossroads',
      name: 'Crossroads',
      tier: 'Rare',
      description: 'Explore stories across at least four distinct media formats.',
      hint: 'Collect worlds from 4 different media types.',
      progress: Math.min(4, distinctTypes),
      goal: 4,
      unlocked: distinctTypes >= 4,
      emblemKey: 'compass',
    },
    {
      id: 'timekeeper',
      name: 'Timekeeper',
      tier: 'Rare',
      description: 'Log ten real hours inside your Chronicle.',
      hint: 'Record 10 hours across explicit sessions.',
      progress: Math.min(10, totalHours),
      goal: 10,
      unlocked: totalHours >= 10,
      emblemKey: 'hourglass',
    },
    {
      id: 'collector',
      name: 'Curator',
      tier: 'Rare',
      description: 'Organize your worlds into three personal shelves.',
      hint: 'Create at least 3 distinct custom shelves.',
      progress: Math.min(3, shelvesCount),
      goal: 3,
      unlocked: shelvesCount >= 3,
      emblemKey: 'shelf',
    },
    {
      id: 'critic',
      name: 'The Critic',
      tier: 'Rare',
      description: 'Give thoughtful ratings to at least five worlds.',
      hint: 'Rate 5 titles on the 0–10 scale.',
      progress: Math.min(5, rated),
      goal: 5,
      unlocked: rated >= 5,
      emblemKey: 'scale',
    },
    {
      id: 'booklight',
      name: 'Booklight',
      tier: 'Rare',
      description: 'Complete two written works (books, manga, or comics).',
      hint: 'Finish 2 Books, Manga, or Comics.',
      progress: Math.min(2, booksMangaCompleted),
      goal: 2,
      unlocked: booksMangaCompleted >= 2,
      emblemKey: 'book',
    },
    {
      id: 'curiosity',
      name: 'Open Roads',
      tier: 'Rare',
      description: 'Keep horizons ahead on your Planning backlog.',
      hint: 'Have at least 3 worlds in Planning.',
      progress: Math.min(3, planningCount),
      goal: 3,
      unlocked: planningCount >= 3,
      emblemKey: 'horizon',
    },
    {
      id: 'listeners',
      name: 'Listening Room',
      tier: 'Rare',
      description: 'Welcome sound into your archive.',
      hint: 'Collect 2 Music albums, Podcasts, or Audiobooks.',
      progress: Math.min(2, audioItems),
      goal: 2,
      unlocked: audioItems >= 2,
      emblemKey: 'wave',
    },
    {
      id: 'film-reel',
      name: 'Silver Screen',
      tier: 'Epic',
      description: 'Complete five feature films in your cinema archive.',
      hint: 'Complete 5 Movies.',
      progress: Math.min(5, moviesCompleted),
      goal: 5,
      unlocked: moviesCompleted >= 5,
      emblemKey: 'reel',
    },
    {
      id: 'storykeeper',
      name: 'Storykeeper',
      tier: 'Epic',
      description: 'Leave personal notes on five worlds so memories endure.',
      hint: 'Write personal reflections on 5 titles.',
      progress: Math.min(5, noted),
      goal: 5,
      unlocked: noted >= 5,
      emblemKey: 'quill',
    },
    {
      id: 'worldhopper',
      name: 'Worldhopper',
      tier: 'Epic',
      description: 'Finish worlds across at least four different media formats.',
      hint: 'Complete titles in 4 distinct media types.',
      progress: Math.min(4, completedTypes),
      goal: 4,
      unlocked: completedTypes >= 4,
      emblemKey: 'portal',
    },
    {
      id: 'many-moods',
      name: 'Many Moods',
      tier: 'Epic',
      description: 'Curate a universe spanning ten distinct genres.',
      hint: 'Collect worlds covering 10 unique genres.',
      progress: Math.min(10, distinctGenres),
      goal: 10,
      unlocked: distinctGenres >= 10,
      emblemKey: 'prism',
    },
    {
      id: 'daybook',
      name: 'The Daybook',
      tier: 'Epic',
      description: 'Record sessions across ten distinct calendar days.',
      hint: 'Log sessions on 10 different dates.',
      progress: Math.min(10, distinctSessionDays),
      goal: 10,
      unlocked: distinctSessionDays >= 10,
      emblemKey: 'calendar',
    },
    {
      id: 'wanderer',
      name: 'Return Visitor',
      tier: 'Epic',
      description: 'Log fifteen individual sessions in your Chronicle.',
      hint: 'Record 15 explicit sessions.',
      progress: Math.min(15, sessions.length),
      goal: 15,
      unlocked: sessions.length >= 15,
      emblemKey: 'orbit',
    },
    {
      id: 'handpicked',
      name: 'Handpicked',
      tier: 'Epic',
      description: 'Weave worlds together with explicit franchise or thematic links.',
      hint: 'Create 3 Connected World links.',
      progress: Math.min(3, connectedCount),
      goal: 3,
      unlocked: connectedCount >= 3,
      emblemKey: 'chain',
    },
    {
      id: 'constellation',
      name: 'Constellation',
      tier: 'Legendary',
      description: 'Assemble twenty-five worlds into a living personal archive.',
      hint: 'Collect 25 titles in your library.',
      progress: Math.min(25, collected),
      goal: 25,
      unlocked: collected >= 25,
      emblemKey: 'constellation',
    },
    {
      id: 'deep-dive',
      name: 'Deep Dive',
      tier: 'Legendary',
      description: 'Log fifty real hours of time across your universe.',
      hint: 'Accumulate 50 explicitly logged hours.',
      progress: Math.min(50, totalHours),
      goal: 50,
      unlocked: totalHours >= 50,
      emblemKey: 'abyss',
    },
    {
      id: 'slow-burn',
      name: 'A Long Goodbye',
      tier: 'Legendary',
      description: 'Spend at least twenty logged hours inside a single world.',
      hint: 'Log 20 hours on one title.',
      progress: Math.min(20, maxSingleWorldHours),
      goal: 20,
      unlocked: maxSingleWorldHours >= 20,
      emblemKey: 'flame',
    },
    {
      id: 'several-horizons',
      name: 'Several Horizons',
      tier: 'Legendary',
      description: 'Touch seven or more different media formats in one library.',
      hint: 'Collect worlds across 7 distinct media types.',
      progress: Math.min(7, distinctTypes),
      goal: 7,
      unlocked: distinctTypes >= 7,
      emblemKey: 'astrolabe',
    },
  ];

  const customResults: AchievementResult[] = (state.customRules || []).map((rule) => {
    let val = 0;
    switch (rule.metric) {
      case 'total_collected':
        val = collected;
        break;
      case 'total_completed':
        val = completed;
        break;
      case 'logged_hours':
        val = totalHours;
        break;
      case 'media_types':
        val = distinctTypes;
        break;
      case 'favorites':
        val = favorites;
        break;
      case 'completed_by_type':
        val = items.filter((i) => i.status === 'Completed' && i.type === (rule.targetType || 'Movie')).length;
        break;
    }
    return {
      id: rule.id,
      name: rule.name,
      tier: rule.tier,
      description: rule.description || 'Custom personal milestone.',
      hint: `Reach ${rule.goal} (${rule.metric.replace(/_/g, ' ')}).`,
      progress: Math.min(rule.goal, val),
      goal: rule.goal,
      unlocked: val >= rule.goal,
      emblemKey: 'custom',
      isCustom: true,
    };
  });

  return [...builtIn, ...customResults];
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
      return {
        id: String(i.id || uid('w')),
        title: String(i.title).trim().slice(0, 160),
        type,
        status,
        genre: String(i.genre || '').slice(0, 120),
        creator: String(i.creator || '').slice(0, 120),
        year: typeof i.year === 'number' ? i.year : null,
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
        poster: String(i.poster || ''),
        banner: String(i.banner || ''),
        provider: String(i.provider || 'manual'),
        providerId: String(i.providerId || ''),
        externalUrl: String(i.externalUrl || ''),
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
      homeOrder: Array.isArray(rawSettings.homeOrder) ? rawSettings.homeOrder : baseSettings.homeOrder,
      homeHidden: Array.isArray(rawSettings.homeHidden) ? rawSettings.homeHidden : baseSettings.homeHidden,
      insightOrder: Array.isArray(rawSettings.insightOrder) ? rawSettings.insightOrder : baseSettings.insightOrder,
      insightHidden: Array.isArray(rawSettings.insightHidden) ? rawSettings.insightHidden : baseSettings.insightHidden,
      trophyMedia:
        rawSettings.trophyMedia && typeof rawSettings.trophyMedia === 'object' ? rawSettings.trophyMedia : {},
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

  const existingByKey = new Map<string, WorldItem>();
  for (const item of state.items) {
    existingByKey.set(`${item.title.toLowerCase()}|${item.type}`, item);
  }

  for (let rIdx = 1; rIdx < rows.length; rIdx++) {
    const r = rows[rIdx];
    const title = col(r, ['title', 'name', 'media']);
    if (!title) continue;

    const rawType = col(r, ['type', 'media_type', 'category']);
    const type = (MEDIA_TYPES.find((t) => t.toLowerCase() === rawType.toLowerCase()) || 'Movie') as MediaType;

    const rawStatus = col(r, ['status', 'state']);
    const status = (MEDIA_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      (rawStatus.toLowerCase().includes('watch') || rawStatus.toLowerCase().includes('play')
        ? 'In progress'
        : rawStatus.toLowerCase().includes('finish') || rawStatus.toLowerCase().includes('done')
          ? 'Completed'
          : 'Planning')) as MediaStatus;

    const ratingRaw = col(r, ['rating', 'score']);
    const rating = ratingRaw && !Number.isNaN(Number(ratingRaw)) ? Number(ratingRaw) : null;
    const progressRaw = col(r, ['progress', 'percent']);
    const progress = progressRaw && !Number.isNaN(Number(progressRaw)) ? Number(progressRaw) : status === 'Completed' ? 100 : 0;

    const key = `${title.toLowerCase()}|${type}`;
    const existing = existingByKey.get(key);

    const res = upsertWorld(next, {
      id: existing?.id,
      title,
      type,
      status,
      genre: col(r, ['genre', 'genres']),
      creator: col(r, ['creator', 'author', 'director', 'studio']),
      year: Number(col(r, ['year'])) || null,
      rating,
      progress,
      shelves: col(r, ['shelves', 'lists', 'collections']),
      tags: col(r, ['tags']),
      favorite: col(r, ['favorite', 'favourite']).toLowerCase() === 'true',
      releaseDate: col(r, ['release date', 'release_date']),
      note: col(r, ['notes', 'note', 'review']),
    });
    next = res.state;
    if (res.isNew) added++;
    else updated++;
  }

  return { state: next, added, updated };
}
