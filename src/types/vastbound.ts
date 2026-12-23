export const MEDIA_TYPES = [
  'Movie',
  'TV',
  'Anime',
  'Manga',
  'Game',
  'Book',
  'Comic',
  'Music',
  'Podcast',
  'Audiobook',
] as const;

export type MediaType = (typeof MEDIA_TYPES)[number];

export const MEDIA_STATUSES = [
  'Planning',
  'Backlog',
  'In progress',
  'Completed',
  'Paused',
  'Dropped',
] as const;

export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const STATUS_LABELS: Record<MediaStatus, string> = {
  Planning: 'Planned',
  Backlog: 'Backlog',
  'In progress': 'In progress',
  Completed: 'Completed',
  Paused: 'On hold',
  Dropped: 'Dropped',
};

type MediaVerbGroup = 'watch' | 'read' | 'play' | 'listen' | 'generic';

export function getMediaVerbGroup(type?: MediaType | 'All' | null): MediaVerbGroup {
  if (!type || type === 'All') return 'generic';
  switch (type) {
    case 'Movie':
    case 'TV':
    case 'Anime':
      return 'watch';
    case 'Book':
    case 'Manga':
    case 'Comic':
      return 'read';
    case 'Game':
      return 'play';
    case 'Music':
    case 'Podcast':
    case 'Audiobook':
      return 'listen';
    default:
      return 'generic';
  }
}

const CONTEXT_STATUS_LABELS: Record<MediaVerbGroup, Record<MediaStatus, string>> = {
  watch: {
    Planning: 'Watchlist',
    Backlog: 'Backlog',
    'In progress': 'Watching',
    Paused: 'On hold',
    Completed: 'Watched',
    Dropped: 'Dropped',
  },
  read: {
    Planning: 'Reading list',
    Backlog: 'To read',
    'In progress': 'Reading',
    Paused: 'On hold',
    Completed: 'Read',
    Dropped: 'Dropped',
  },
  play: {
    Planning: 'Wishlist',
    Backlog: 'Backlog',
    'In progress': 'Playing',
    Paused: 'On hold',
    Completed: 'Played',
    Dropped: 'Dropped',
  },
  listen: {
    Planning: 'Listen list',
    Backlog: 'Queue',
    'In progress': 'Listening',
    Paused: 'On hold',
    Completed: 'Listened',
    Dropped: 'Dropped',
  },
  generic: STATUS_LABELS,
};

const CONTEXT_STATUS_HINTS: Record<MediaVerbGroup, Record<MediaStatus, string>> = {
  watch: {
    Planning: 'Want to watch later',
    Backlog: 'Saved to watch soon',
    'In progress': 'Currently watching',
    Paused: 'Taking a break from watching',
    Completed: 'Finished watching',
    Dropped: 'Stopped watching',
  },
  read: {
    Planning: 'Want to read later',
    Backlog: 'Owned or queued to read',
    'In progress': 'Currently reading',
    Paused: 'Taking a break from reading',
    Completed: 'Finished reading',
    Dropped: 'Stopped reading',
  },
  play: {
    Planning: 'Want to play later',
    Backlog: 'Owned or queued to play',
    'In progress': 'Currently playing',
    Paused: 'Taking a break from playing',
    Completed: 'Finished playing',
    Dropped: 'Stopped playing',
  },
  listen: {
    Planning: 'Want to listen later',
    Backlog: 'Queued to listen soon',
    'In progress': 'Currently listening',
    Paused: 'Taking a break from listening',
    Completed: 'Finished listening',
    Dropped: 'Stopped listening',
  },
  generic: {
    Planning: 'Saved to start later',
    Backlog: 'Owned or queued up soon',
    'In progress': 'Currently active',
    Paused: 'Taking a temporary break',
    Completed: 'Finished and ready to rate',
    Dropped: 'Quit or abandoned',
  },
};

export function getStatusLabel(status: MediaStatus, type?: MediaType | 'All' | null): string {
  const group = getMediaVerbGroup(type);
  return CONTEXT_STATUS_LABELS[group][status] || STATUS_LABELS[status] || status;
}

export function getStatusHint(status: MediaStatus, type?: MediaType | 'All' | null): string {
  const group = getMediaVerbGroup(type);
  return CONTEXT_STATUS_HINTS[group][status] || CONTEXT_STATUS_HINTS.generic[status] || '';
}

export const WATCH_FORMATS = [
  'Streaming',
  'Theatrical',
  'Rental / Purchase',
  'Library App',
  '4K UHD',
  'Blu-ray',
  'DVD',
  'Digital Owned',
  'Physical Book',
  'eBook / Reader',
  'Vinyl / CD',
] as const;

export const VERSION_TAGS = [
  'Standard',
  "Director's Cut",
  'Extended Cut',
  'Subbed',
  'Dubbed',
  'Dual Audio',
  'IMAX / Large Format',
  'Remastered',
  'OVA / Special',
  "Collector's Edition",
] as const;

export const AVAILABILITY_OPTIONS = [
  { value: 'included', label: 'Included' },
  { value: 'rent-buy', label: 'Rent / Buy' },
  { value: 'ad-supported', label: 'Ad-supported' },
  { value: 'leaving-soon', label: 'Leaving soon' },
  { value: 'owned', label: 'Owned' },
] as const;

export type AvailabilityKind = (typeof AVAILABILITY_OPTIONS)[number]['value'] | '';

export const WATCH_CONTEXTS = [
  { value: 'solo', label: 'Solo' },
  { value: 'group', label: 'Group watch' },
  { value: 'date-night', label: 'Date night' },
  { value: 'family', label: 'Family' },
] as const;

export type WatchContext = (typeof WATCH_CONTEXTS)[number]['value'] | '';

export const REGIONAL_PROVIDERS: Record<string, string[]> = {
  IN: [
    'Netflix',
    'Prime Video',
    'JioHotstar',
    'SonyLIV',
    'ZEE5',
    'Apple TV+',
    'MUBI',
    'Crunchyroll',
    'YouTube Movies',
    'Plex / Jellyfin',
    'Stremio',
    'Steam',
    'Kindle',
  ],
  US: [
    'Netflix',
    'Prime Video',
    'Max',
    'Disney+',
    'Hulu',
    'Apple TV+',
    'Criterion Channel',
    'MUBI',
    'Crunchyroll',
    'Plex / Jellyfin',
    'Stremio',
    'Steam',
    'Libby',
  ],
  GB: [
    'Netflix',
    'Prime Video',
    'Disney+',
    'Apple TV+',
    'BBC iPlayer',
    'BFI Player',
    'MUBI',
    'Crunchyroll',
    'NOW',
    'Plex / Jellyfin',
    'Steam',
  ],
  Global: [
    'Netflix',
    'Prime Video',
    'Disney+',
    'Apple TV+',
    'MUBI',
    'Crunchyroll',
    'YouTube',
    'Plex / Jellyfin',
    'Stremio',
    'Steam',
    'PlayStation',
    'Kindle',
  ],
};

export const PROGRESS_UNITS = [
  'episodes',
  'chapters',
  'volumes',
  'pages',
  'hours',
  'tracks',
  'issues',
  'levels',
  'custom',
] as const;

export type ProgressUnit = (typeof PROGRESS_UNITS)[number];

export const CONNECTION_KINDS = {
  sequel: { label: 'Sequel', inverse: 'prequel', inverseLabel: 'Prequel' },
  prequel: { label: 'Prequel', inverse: 'sequel', inverseLabel: 'Sequel' },
  companion: { label: 'Franchise companion', inverse: 'companion', inverseLabel: 'Franchise companion' },
  adaptation: { label: 'Adaptation of', inverse: 'source', inverseLabel: 'Adapted into' },
  source: { label: 'Adapted into', inverse: 'adaptation', inverseLabel: 'Adaptation of' },
  spinoff: { label: 'Spin-off of', inverse: 'parent', inverseLabel: 'Has spin-off' },
  parent: { label: 'Has spin-off', inverse: 'spinoff', inverseLabel: 'Spin-off of' },
  remake: { label: 'Remake of', inverse: 'original', inverseLabel: 'Remade as' },
  original: { label: 'Remade as', inverse: 'remake', inverseLabel: 'Remake of' },
  season: { label: 'Follow-up season', inverse: 'previousSeason', inverseLabel: 'Previous season' },
  previousSeason: { label: 'Previous season', inverse: 'season', inverseLabel: 'Follow-up season' },
  edition: { label: 'Alternate edition', inverse: 'edition', inverseLabel: 'Alternate edition' },
} as const;

export type ConnectionKind = keyof typeof CONNECTION_KINDS;

export interface WorldConnection {
  targetId: string;
  kind: ConnectionKind;
  addedAt: string;
}

export interface RevisitEntry {
  id: string;
  date: string; // YYYY-MM-DD
  rating: number | null;
  note: string;
  withWho?: string;
}

export interface RubricCriterion {
  id: string;
  label: string;
  weight: number; // 1 to 5
}

export type ScrapbookKind = 'still' | 'quote' | 'audio' | 'note';

export interface ScrapbookMoment {
  id: string;
  kind: ScrapbookKind;
  title?: string;
  content: string;
  imageDataUrl?: string;
  mediaUrl?: string;
  timestampLabel?: string; // e.g. "Ep 12 · 18:42" or "p. 214"
  createdAt: string;
}

export interface LifeEra {
  id: string;
  title: string;
  subtitle?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD or '' for ongoing
  accentColor: string;
  reflection?: string;
}

export interface VaultProfile {
  id: string;
  name: string;
  subtitle?: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  itemCount?: number;
}

export interface WorldItem {
  id: string;
  title: string;
  type: MediaType;
  status: MediaStatus;
  genre: string;
  creator: string;
  year: number | null;
  rating: number | null;
  rubricScores?: Record<string, number>; // criterionId -> 0..10
  progress: number; // 0-100
  progressCurrent: number | null;
  progressTotal: number | null;
  progressUnit: ProgressUnit;
  completedUnits?: number[]; // 1-indexed episode/chapter/issue checklist
  shelves: string; // comma-separated custom shelves
  tags: string; // comma-separated personal tags
  favorite: boolean;
  hallOfFame?: boolean; // Pinned to the 4-slot permanent Hall of Fame shrine
  withWho?: string; // Who recommended it or experienced it with you
  eraId?: string; // Explicit Life Era / Chapter assignment
  watchFormat?: string; // Streaming, Theatrical, 4K UHD, Blu-ray, DVD, Library App, etc.
  versionTag?: string; // Director's Cut, Extended Cut, Subbed, Dubbed, etc.
  platform?: string; // Netflix, Prime Video, JioHotstar, MUBI, Crunchyroll, Plex/Jellyfin, etc.
  trackingSource?: string; // Primary playback/launcher/reader/listener platform
  playbackState?: 'idle' | 'watching' | 'paused' | 'playing' | 'reading' | 'listening';
  currentSeason?: number | null; // Live TV/Anime season number (e.g. 2)
  currentEpisode?: number | null; // Live TV/Anime episode number (e.g. 1)
  episodeProgressPct?: number | null; // % watched inside the current episode (0-100)
  seasonsWatched?: number[]; // Seasons marked fully watched (e.g. [1])
  hoursPlayed?: number | null; // Game hours played (e.g. 42.5)
  lastSyncedAt?: string; // ISO timestamp of last webhook/manual sync
  studio?: string; // Production studio / developer / publisher / label
  cast?: string; // Comma-separated actors / voice cast / key people
  language?: string; // Primary language (e.g. English, Japanese, Hindi)
  imdbRating?: number | null; // 0-10
  rottenTomatoes?: number | null; // 0-100
  tmdbRating?: number | null; // 0-10
  externalIds?: {
    imdb?: string;
    tmdb?: string;
    tvdb?: string;
    anilist?: string;
    kitsu?: string;
    steam?: string;
    openlibrary?: string;
  };
  availability?: AvailabilityKind; // included, rent-buy, ad-supported, leaving-soon, owned
  runtimeMinutes?: number | null; // Optional runtime for time-budget filters (<45m, 90m, 2h+)
  watchContext?: WatchContext; // solo, group, date-night, family
  dropReason?: string; // Optional reason when status is Dropped
  spoilerShield?: boolean; // Hide synopses/notes until toggled open or marked watched
  isPrivate?: boolean; // Exclude from shared watchlists / keep private
  revisits?: RevisitEntry[]; // Rewatch / replay / reread runs
  scrapbook?: ScrapbookMoment[]; // Scene stills, quotes, audio moments
  releaseDate: string; // YYYY-MM-DD or ''
  note: string;
  description: string;
  moods?: string[];
  memorableQuote?: string;
  poster: string;
  banner: string;
  provider: string;
  providerId: string;
  externalUrl: string;
  connections: WorldConnection[];
  createdAt: string;
  updatedAt: string;
  completedAt: string;
}

export type ActivityAction = 'added' | 'updated' | 'completed' | 'rated' | 'session';

export interface SessionEvent {
  id: string;
  itemId: string;
  action: ActivityAction;
  minutes?: number;
  at: string; // ISO string
  note?: string;
}

export type RarityTier = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';

export interface AchievementResult {
  id: string;
  name: string;
  tier: RarityTier;
  phase?: number;
  phaseLabel?: string;
  category?: string;
  requirement?: string;
  description: string;
  hint: string;
  progress: number;
  goal: number;
  unlocked: boolean;
  emblemKey: string;
  isCustom?: boolean;
}

export type CustomRuleMetric =
  | 'total_collected'
  | 'total_completed'
  | 'logged_hours'
  | 'media_types'
  | 'favorites'
  | 'completed_by_type';

export interface CustomAchievementRule {
  id: string;
  name: string;
  description: string;
  tier: RarityTier;
  metric: CustomRuleMetric;
  targetType?: MediaType;
  goal: number;
  createdAt: string;
}

export type GoalMetric = 'completed_total' | 'completed_by_type' | 'logged_hours' | 'collected_total';

export interface AnnualGoal {
  id: string;
  title: string;
  year: number;
  metric: GoalMetric;
  targetType?: MediaType;
  target: number;
  createdAt: string;
}

export type ThemeId =
  | 'obsidian'
  | 'forest'
  | 'midnight'
  | 'sakura'
  | 'paper'
  | 'parchment';

export type NarrativeTone = 'reflective' | 'playful' | 'minimal' | 'off';
export type DensityMode = 'compact' | 'cozy' | 'spacious';
export type CardShape = 'sharp' | 'soft' | 'rounded';
export type FontStyle = 'editorial' | 'modern' | 'archival' | 'mono' | 'humanist' | 'classic-serif' | 'system';
export type PosterSize = 'small' | 'medium' | 'large' | 'xlarge';
export type TextScale = 'compact' | 'default' | 'large' | 'xlarge';
export type DisplayScale = 'standard' | 'wide' | 'theater';
export type PosterLayoutStyle = 'adaptive-bento' | 'uniform-grid' | 'list' | 'table';
export type CardHoverStyle = 'spotlight' | 'trailer' | 'sheen' | 'quiet';
export type HoverMotionType = 'lift' | 'scale-up' | 'scale-down' | 'fade' | 'tilt-glow' | 'sheen' | 'none';
export type WidePaneAnimation = 'fade-in' | 'scale-up' | 'scale-down' | 'slide-up' | 'slide-side' | 'instant';
export type LockScreenTheme = 'minimal' | 'cinema' | 'split' | 'vault-gold' | 'midnight-aurora' | 'paper-editorial';
export type LibraryViewMode = 'grid' | 'physical' | 'list' | 'table' | 'shelf';
export type HomeWidgetId =
  | 'continue'
  | 'for-you'
  | 'because'
  | 'most-time'
  | 'new-releases'
  | 'recent'
  | 'vault-preview';

export type InsightPanelId =
  | 'atlas'
  | 'heatmap'
  | 'media-time'
  | 'top-worlds'
  | 'taste'
  | 'recap'
  | 'chronicle';

export type LayoutMode = 'cinematic' | 'editorial' | 'hub' | 'topnav' | 'gallery' | 'command';
export type RatingScale = 'decimal10' | 'stars5' | 'percent100' | 'tiers';
export type SurfaceTexture = 'clean' | 'film-grain' | 'paper-grain';

export type AdaptivePresetId = 'minimalist' | 'balanced' | 'collector' | 'selfhost' | 'custom';

export interface EnabledModules {
  shelves: boolean;
  eras: boolean;
  constellation: boolean;
  radar: boolean;
  insights: boolean;
  vault: boolean;
  timer: boolean;
  couchMode: boolean;
  scrapbook: boolean;
  rubrics: boolean;
  revisits: boolean;
  physicalShelf: boolean;
  tonightsPick: boolean;
  selfHost: boolean;
}

export interface SmartFilterPreset {
  id: string;
  label: string;
  type?: MediaType | 'All';
  status?: MediaStatus | 'All';
  favoritesOnly?: boolean;
  minRating?: number;
  query?: string;
}

export interface CustomFieldDefinition {
  id: string;
  key: string;
  label: string;
  kind: 'text' | 'number' | 'select' | 'url';
  options?: string[];
  appliesTo?: MediaType[];
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  author?: string;
  description: string;
  enabled: boolean;
  capabilities: Array<'tokens' | 'fields' | 'shelves' | 'webhook-template'>;
  tokenOverrides?: Record<string, string>;
  customFields?: CustomFieldDefinition[];
  shelfTemplates?: string[];
  installedAt: string;
}

export type AutoBackupInterval = 'off' | 'hourly' | 'daily' | 'weekly';

export interface AppearanceSettings {
  profilePreset?: AdaptivePresetId;
  enabledModules?: Partial<EnabledModules>;
  setupDismissed?: boolean;
  curatorName?: string;
  curatorMotto?: string;
  ratingScale?: RatingScale;
  ratingRubrics?: Partial<Record<MediaType, RubricCriterion[]>>;
  customFields?: CustomFieldDefinition[];
  tokenOverrides?: Record<string, string>;
  extensions?: ExtensionManifest[];
  region?: string; // 'IN' | 'US' | 'GB' | 'Global'
  activeSubscriptions?: string[]; // Saved streaming / media services
  surfaceTexture?: SurfaceTexture;
  customHeroImage?: string;
  hiddenMediaTypes?: MediaType[];
  customMoods?: string[];
  smartPresets?: SmartFilterPreset[];
  theme: ThemeId;
  layoutMode: LayoutMode;
  sidebarCollapsed: boolean;
  accent: string; // 'auto' or hex
  chameleonAtmosphere?: boolean; // Sample cover art hues for ambient atmosphere
  tone: NarrativeTone;
  density: DensityMode;
  cardShape: CardShape;
  customRadiusPx?: number; // 0-24 override from Theme Workshop
  backdropOpacity?: number; // 0-60 hero ambient intensity
  fontStyle: FontStyle;
  posterSize: PosterSize;
  posterScalePct?: number; // Custom zoom percentage (25% up to 50000% = 500x)
  textScale?: TextScale;
  textSizePx?: number; // Custom root font size in px (10..36)
  customTextColor?: string; // Hex override for primary text
  customMutedColor?: string; // Hex override for secondary/muted text
  customHighlightColor?: string; // Hex override for selection/highlight rings
  customBgColor?: string; // Hex override for page background
  customSurfaceColor?: string; // Hex override for cards/panels
  customFontDisplay?: string; // Custom CSS font-family for headings
  customFontBody?: string; // Custom CSS font-family for body text
  displayScale?: DisplayScale;
  posterLayout?: PosterLayoutStyle;
  hoverStyle?: CardHoverStyle;
  hoverMotion?: HoverMotionType;
  hoverPaneAnim?: WidePaneAnimation;
  hoverFadeOut?: boolean;
  hoverDelayMs?: number; // 0..1500 ms before floating pane opens
  hoverPaneOpacity?: number; // 50..100% opacity of floating wide pane
  trailerSizePx?: number; // 260..960 px width of floating trailer/preview pane
  lockScreenTheme?: LockScreenTheme;
  appName?: string; // Rebrand app name globally (header, sidebar, login, title)
  conceptLabels?: Partial<Record<PageId, string>>; // Rename any menu page label
  conceptTaglines?: {
    shelves?: string;
    eras?: string;
    library?: string;
    explore?: string;
  };
  hiddenNavItems?: PageId[]; // Hide specific menu items from sidebar/topbar
  navOrder?: PageId[]; // Custom menu item ordering
  posterFit?: 'natural' | 'uniform';
  reducedMotion: boolean;
  couchMode?: boolean;
  soundEffects?: boolean;
  trophyMedia?: Record<string, string>; // custom local clip/GIF/image per achievement id
  libraryView: LibraryViewMode;
  homeOrder: HomeWidgetId[];
  homeHidden: HomeWidgetId[];
  homeCards: number;
  homeFocus: MediaType | 'All';
  insightOrder: InsightPanelId[];
  insightHidden: InsightPanelId[];
  demo: boolean;
  lastBackupAt: string;
  autoBackupEnabled?: boolean;
  autoBackupInterval?: AutoBackupInterval;
  autoBackupDownload?: boolean;
  lastAutoBackupAt?: string;
  autoUpdateEnabled?: boolean;
  autoUpdateInterval?: 'startup' | 'hourly' | 'daily' | 'weekly';
  autoUpdateApply?: 'notify' | 'auto-reload';
  lastUpdateCheckAt?: string;
}

export interface VastboundState {
  schemaVersion: number;
  updatedAt: string;
  items: WorldItem[];
  events: SessionEvent[];
  customRules: CustomAchievementRule[];
  goals?: AnnualGoal[];
  lifeEras?: LifeEra[];
  settings: AppearanceSettings;
}

export interface CatalogResult {
  id: string;
  provider: string;
  providerLabel: string;
  type: MediaType;
  title: string;
  creator: string;
  year: number | null;
  genre: string;
  description: string;
  poster: string;
  banner: string;
  totalUnits: number | null;
  progressUnit: ProgressUnit;
  releaseDate: string;
  externalUrl: string;
  score: number | null;
  studio?: string;
  cast?: string;
  language?: string;
  imdbRating?: number | null;
  rottenTomatoes?: number | null;
  tmdbRating?: number | null;
  externalIds?: WorldItem['externalIds'];
}

export const TRACKING_PLATFORM_GROUPS: Array<{ category: string; platforms: string[] }> = [
  {
    category: 'Streaming Video & Media Servers',
    platforms: ['Netflix', 'Prime Video', 'JioStar', 'JioHotstar', 'Hulu', 'HBO Max', 'Peacock', 'Disney+', 'Apple TV+', 'MUBI', 'Plex', 'Kodi', 'Jellyfin', 'YouTube'],
  },
  {
    category: 'Anime & Manga',
    platforms: ['Crunchyroll', 'Netflix', 'Prime Video', 'HiDive', 'Bilibili', 'Manga Plus', 'Mihon / Tachiyomi', 'Plex', 'Jellyfin'],
  },
  {
    category: 'Games & Launchers',
    platforms: ['Steam', 'Epic Games', 'Heroic', 'Xbox', 'PS5', 'PlayStation', 'Nintendo Switch', 'itch.io', 'Battle.net', 'Rockstar Games Launcher', 'GOG Games', 'Android', 'iOS'],
  },
  {
    category: 'Books & Audiobooks',
    platforms: ['Kindle', 'Rakuten Kobo', 'Google Play Books', 'Audible', 'Libby', 'Apple Books', 'Storytel', 'Hoopla'],
  },
  {
    category: 'Podcasts',
    platforms: ['Spotify', 'Apple Podcasts', 'YouTube Music', 'Amazon Music', 'Kindle', 'Pocket Casts', 'Overcast'],
  },
  {
    category: 'Music, Indie & Radio',
    platforms: [
      'Spotify',
      'Apple Music',
      'YouTube Music',
      'JioSaavn',
      'Gaana',
      'Wynk',
      'Amazon Music',
      'Tidal',
      'Qobuz',
      'Deezer',
      'SoundCloud',
      'Bandcamp',
      'All India Radio',
      'TuneIn',
      'Radio Garden',
      'iTunes',
      '7digital',
      'Hoopla',
      'Freegal',
    ],
  },
];

export type PageId =
  | 'home'
  | 'library'
  | 'eras'
  | 'constellation'
  | 'radar'
  | 'explore'
  | 'catalog'
  | 'shelves'
  | 'insights'
  | 'vault'
  | 'studio';
