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
  'In progress',
  'Completed',
  'Paused',
  'Dropped',
] as const;

export type MediaStatus = (typeof MEDIA_STATUSES)[number];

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

export type RarityTier = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface AchievementResult {
  id: string;
  name: string;
  tier: RarityTier;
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
export type FontStyle = 'editorial' | 'modern' | 'archival';
export type PosterSize = 'small' | 'medium' | 'large';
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

export type LayoutMode = 'cinematic' | 'editorial' | 'hub';
export type RatingScale = 'decimal10' | 'stars5' | 'percent100' | 'tiers';
export type SurfaceTexture = 'clean' | 'film-grain' | 'paper-grain';

export interface SmartFilterPreset {
  id: string;
  label: string;
  type?: MediaType | 'All';
  status?: MediaStatus | 'All';
  favoritesOnly?: boolean;
  minRating?: number;
  query?: string;
}

export interface AppearanceSettings {
  curatorName?: string;
  curatorMotto?: string;
  ratingScale?: RatingScale;
  ratingRubrics?: Partial<Record<MediaType, RubricCriterion[]>>;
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
}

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
