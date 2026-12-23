import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Camera,
  Check,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Grid3x3,
  Heart,
  ImagePlus,
  Link2,
  Music2,
  Network,
  Pencil,
  Play,
  Quote,
  Radio,
  Repeat,
  Scale,
  Sparkles,
  Timer,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import {
  AVAILABILITY_OPTIONS,
  CONNECTION_KINDS,
  MEDIA_STATUSES,
  MEDIA_TYPES,
  PROGRESS_UNITS,
  REGIONAL_PROVIDERS,
  TRACKING_PLATFORM_GROUPS,
  getStatusLabel,
  VERSION_TAGS,
  WATCH_CONTEXTS,
  WATCH_FORMATS,
  type AvailabilityKind,
  type ConnectionKind,
  type MediaStatus,
  type MediaType,
  type ProgressUnit,
  type RevisitEntry,
  type ScrapbookKind,
  type ScrapbookMoment,
  type VastboundState,
  type WatchContext,
  type WorldItem,
} from '../types/vastbound';
import {
  computeWeightedRubricScore,
  dateOnly,
  findEraForWorld,
  formatMinutes,
  estimateItemMinutes,
  formatRating,
  formatRatingCompact,
  getConnectedUniverse,
  getConnectionsFor,
  getRubricForType,
  isSafeExternalUrl,
  isSafeMediaUrl,
  splitList,
  uid,
} from '../lib/core';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import { useChameleonPalette } from '../lib/colorAtmosphere';
import { getEnabledModules } from '../lib/modules';
import { PhysicalMediaObject, getPhysicalEditionLabel } from './PhysicalMediaObject';
import { RubricRadarChart } from './RubricRadarChart';
import { IdentifyModal } from './IdentifyModal';
import { CinemaTrailerPlayer, TRAILER_SUPPORTED_TYPES, useTrailerLookup } from './CinemaTrailerPlayer';

interface LivingDossierModalProps {
  world: WorldItem;
  state: VastboundState;
  onClose: () => void;
  onSelectWorld: (world: WorldItem) => void;
  onSaveWorld: (patch: Partial<WorldItem> & { id: string; title: string; type: MediaType }) => void;
  onDeleteWorld: (id: string) => void;
  onLogSession: (itemId: string, minutes: number, dateStr: string, note: string) => void;
  onStartTimer?: (world: WorldItem) => void;
  onDeleteSession: (eventId: string) => void;
  onLinkWorlds: (fromId: string, toId: string, kind: ConnectionKind) => void;
  onUnlinkWorlds: (aId: string, bId: string) => void;
}

type DossierTab = 'overview' | 'scrapbook' | 'connections' | 'chronicle' | 'edit';

export const LivingDossierModal: React.FC<LivingDossierModalProps> = ({
  world,
  state,
  onClose,
  onSelectWorld,
  onSaveWorld,
  onDeleteWorld,
  onLogSession,
  onStartTimer,
  onDeleteSession,
  onLinkWorlds,
  onUnlinkWorlds,
}) => {
  const [tab, setTab] = useState<DossierTab>('overview');
  const [showEntireUniverse, setShowEntireUniverse] = useState(false);

  // Connection picker state
  const [linkQuery, setLinkQuery] = useState('');
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkKind, setLinkKind] = useState<ConnectionKind>('sequel');

  // Session quick-log state
  const [sessionMinutes, setSessionMinutes] = useState('45');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionNote, setSessionNote] = useState('');

  // Episode / Chapter tile grid state
  const [unitPage, setUnitPage] = useState(0);
  const [fillMode, setFillMode] = useState(false);
  const [quickTotalInput, setQuickTotalInput] = useState('');

  // Custom poster override & destructive confirmation state
  const modules = useMemo(() => getEnabledModules(state.settings), [state.settings]);
  const [editingPoster, setEditingPoster] = useState(false);
  const [identifyOpen, setIdentifyOpen] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const canWatchTrailer = TRAILER_SUPPORTED_TYPES.has(world.type);
  const { trailer: dossierTrailer, loading: dossierTrailerLoading } = useTrailerLookup(
    showTrailer,
    {
      provider: world.provider,
      id: world.providerId,
      title: world.title,
      type: world.type,
      year: world.year,
    }
  );
  const [posterUrlDraft, setPosterUrlDraft] = useState(world.poster || '');
  const [posterError, setPosterError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const posterFileRef = useRef<HTMLInputElement>(null);

  // Weighted Rubric interactive state
  const rubricCriteria = useMemo(
    () => getRubricForType(state.settings, world.type),
    [state.settings, world.type]
  );
  const [editingRubric, setEditingRubric] = useState(false);
  const [rubricDraft, setRubricDraft] = useState<Record<string, number>>(() => {
    const base: Record<string, number> = { ...(world.rubricScores || {}) };
    if (Object.keys(base).length === 0) {
      const seed = world.rating ?? 8.0;
      for (const c of rubricCriteria) base[c.id] = seed;
    }
    return base;
  });

  // Scene Scrapbook & Quote Drawer state
  const [momentKind, setMomentKind] = useState<ScrapbookKind>('still');
  const [momentTitle, setMomentTitle] = useState('');
  const [momentContent, setMomentContent] = useState('');
  const [momentTimestamp, setMomentTimestamp] = useState('');
  const [momentImageDataUrl, setMomentImageDataUrl] = useState('');
  const [momentMediaUrl, setMomentMediaUrl] = useState('');
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null);
  const scrapbookFileRef = useRef<HTMLInputElement>(null);

  // Revisit / Rewatch / Replay run state
  const [revisitDate, setRevisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [revisitRating, setRevisitRating] = useState(world.rating !== null ? String(world.rating) : '');
  const [revisitWithWho, setRevisitWithWho] = useState('');
  const [revisitNote, setRevisitNote] = useState('');

  // Edit form state
  const [title, setTitle] = useState(world.title);
  const [type, setType] = useState<MediaType>(world.type);
  const [status, setStatus] = useState<MediaStatus>(world.status);
  const [genre, setGenre] = useState(world.genre);
  const [creator, setCreator] = useState(world.creator);
  const [rating, setRating] = useState(world.rating !== null ? String(world.rating) : '');
  const [progress, setProgress] = useState(String(world.progress));
  const [progressCurrent, setProgressCurrent] = useState(
    world.progressCurrent !== null ? String(world.progressCurrent) : ''
  );
  const [progressTotal, setProgressTotal] = useState(
    world.progressTotal !== null ? String(world.progressTotal) : ''
  );
  const [progressUnit, setProgressUnit] = useState<ProgressUnit>(world.progressUnit);
  const [shelves, setShelves] = useState(world.shelves);
  const [tags, setTags] = useState(world.tags);
  const [favorite, setFavorite] = useState(world.favorite);
  const [withWho, setWithWho] = useState(world.withWho || '');
  const [eraId, setEraId] = useState(world.eraId || '');
  const [watchFormat, setWatchFormat] = useState(world.watchFormat || '');
  const [versionTag, setVersionTag] = useState(world.versionTag || '');
  const [platform, setPlatform] = useState(world.platform || '');
  const [availability, setAvailability] = useState<AvailabilityKind>(world.availability || '');
  const [runtimeMinutes, setRuntimeMinutes] = useState(
    world.runtimeMinutes ? String(world.runtimeMinutes) : ''
  );
  const [watchContext, setWatchContext] = useState<WatchContext>(world.watchContext || '');
  const [dropReason, setDropReason] = useState(world.dropReason || '');
  const [spoilerShield, setSpoilerShield] = useState(Boolean(world.spoilerShield));
  const [isPrivate, setIsPrivate] = useState(Boolean(world.isPrivate));
  const [spoilersRevealed, setSpoilersRevealed] = useState(false);
  const [releaseDate, setReleaseDate] = useState(world.releaseDate);
  const [note, setNote] = useState(world.note);

  // Sync drafts only when switching to a different world while modal stays open
  useEffect(() => {
    setTab('overview');
    setEditingPoster(false);
    setIdentifyOpen(false);
    setShowTrailer(false);
    setEditingRubric(false);
    setConfirmDelete(false);
    setPosterError('');
    setPosterUrlDraft(world.poster || '');
    setTitle(world.title);
    setType(world.type);
    setStatus(world.status);
    setGenre(world.genre);
    setCreator(world.creator);
    setRating(world.rating !== null ? String(world.rating) : '');
    setProgress(String(world.progress));
    setProgressCurrent(world.progressCurrent !== null ? String(world.progressCurrent) : '');
    setProgressTotal(world.progressTotal !== null ? String(world.progressTotal) : '');
    setProgressUnit(world.progressUnit);
    setShelves(world.shelves);
    setTags(world.tags);
    setFavorite(world.favorite);
    setWithWho(world.withWho || '');
    setEraId(world.eraId || '');
    setWatchFormat(world.watchFormat || '');
    setVersionTag(world.versionTag || '');
    setPlatform(world.platform || '');
    setAvailability(world.availability || '');
    setRuntimeMinutes(world.runtimeMinutes ? String(world.runtimeMinutes) : '');
    setWatchContext(world.watchContext || '');
    setDropReason(world.dropReason || '');
    setSpoilerShield(Boolean(world.spoilerShield));
    setIsPrivate(Boolean(world.isPrivate));
    setSpoilersRevealed(false);
    setReleaseDate(world.releaseDate);
    setNote(world.note);
    setRevisitRating(world.rating !== null ? String(world.rating) : '');

    const nextRubric: Record<string, number> = { ...(world.rubricScores || {}) };
    if (Object.keys(nextRubric).length === 0) {
      const seed = world.rating ?? 8.0;
      for (const c of rubricCriteria) nextRubric[c.id] = seed;
    }
    setRubricDraft(nextRubric);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.id]);

  useEffect(() => {
    if (tab === 'scrapbook' && !modules.scrapbook) {
      setTab('overview');
    }
  }, [tab, modules.scrapbook]);

  // Chameleon Atmosphere derived from real cover art
  const chameleonEnabled = state.settings.chameleonAtmosphere !== false;
  const chameleon = useChameleonPalette(
    world.banner || world.poster,
    `${world.title}-${world.type}`,
    chameleonEnabled,
    state.settings.theme
  );

  const ratingScale = state.settings.ratingScale || 'decimal10';
  const matchedEra = useMemo(
    () => findEraForWorld(world, state.lifeEras || []),
    [world, state.lifeEras]
  );
  const computedDraftScore = useMemo(
    () => computeWeightedRubricScore(rubricCriteria, rubricDraft),
    [rubricCriteria, rubricDraft]
  );
  const scrapbookMoments = world.scrapbook || [];
  const hasSavedRubric = Boolean(world.rubricScores && Object.keys(world.rubricScores).length > 0);
  const activeRadarScores = editingRubric ? rubricDraft : (world.rubricScores || {});

  const directConnections = useMemo(() => getConnectionsFor(state, world.id), [state, world.id]);
  const universeCluster = useMemo(() => getConnectedUniverse(state, world.id), [state, world.id]);

  const worldSessions = useMemo(
    () =>
      state.events
        .filter((e) => e.action === 'session' && e.itemId === world.id)
        .sort((a, b) => b.at.localeCompare(a.at)),
    [state.events, world.id]
  );

  const totalLoggedMinutes = useMemo(
    () => worldSessions.reduce((s, e) => s + (e.minutes || 0), 0),
    [worldSessions]
  );

  const linkCandidates = useMemo(() => {
    const linkedIds = new Set(directConnections.map((c) => c.target.id));
    linkedIds.add(world.id);
    const q = linkQuery.trim().toLowerCase();
    return state.items.filter(
      (i) => !linkedIds.has(i.id) && (!q || i.title.toLowerCase().includes(q) || i.type.toLowerCase().includes(q))
    );
  }, [state.items, directConnections, world.id, linkQuery]);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveWorld({
      id: world.id,
      title: title.trim(),
      type,
      status,
      genre,
      creator,
      rating: rating.trim() === '' ? null : Number(rating),
      progress: Number(progress) || 0,
      progressCurrent: progressCurrent.trim() === '' ? null : Number(progressCurrent),
      progressTotal: progressTotal.trim() === '' ? null : Number(progressTotal),
      progressUnit,
      shelves,
      tags,
      favorite,
      withWho,
      eraId,
      watchFormat,
      versionTag,
      platform,
      availability,
      runtimeMinutes: runtimeMinutes.trim() ? Number(runtimeMinutes) : null,
      watchContext,
      dropReason,
      spoilerShield,
      isPrivate,
      releaseDate,
      note,
    });
    setTab('overview');
  };

  const handleSaveRubricScores = () => {
    const weighted = computeWeightedRubricScore(rubricCriteria, rubricDraft);
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      rubricScores: rubricDraft,
      ...(weighted !== null ? { rating: weighted } : {}),
    });
    if (weighted !== null) setRating(String(weighted));
    setEditingRubric(false);
  };

  const handleUploadScrapbookStill = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1200, 900, 0.84);
      setMomentImageDataUrl(dataUrl);
    } catch {
      // Ignore unreadable file
    }
  };

  const handleAddScrapbookMoment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedContent = momentContent.trim();
    const cleanedUrl = momentMediaUrl.trim();
    if (!cleanedContent && !momentImageDataUrl && !cleanedUrl) return;
    const safeImg = momentImageDataUrl && isSafeMediaUrl(momentImageDataUrl) ? momentImageDataUrl : undefined;
    const safeUrl = cleanedUrl && isSafeMediaUrl(cleanedUrl) ? cleanedUrl : undefined;

    const nextMoment: ScrapbookMoment = {
      id: uid('mem'),
      kind: momentKind,
      title: momentTitle.trim(),
      content: cleanedContent || momentTitle.trim() || 'Saved scene still',
      imageDataUrl: safeImg,
      mediaUrl: safeUrl,
      timestampLabel: momentTimestamp.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      scrapbook: [nextMoment, ...scrapbookMoments],
    });
    setMomentTitle('');
    setMomentContent('');
    setMomentTimestamp('');
    setMomentImageDataUrl('');
    setMomentMediaUrl('');
  };

  const handleDeleteScrapbookMoment = (memId: string) => {
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      scrapbook: scrapbookMoments.filter((m) => m.id !== memId),
    });
  };

  const handleUploadCustomPoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 640, 960, 0.84);
      onSaveWorld({
        id: world.id,
        title: world.title,
        type: world.type,
        poster: dataUrl,
      });
      setPosterUrlDraft(dataUrl);
      setEditingPoster(false);
    } catch {
      // Ignore unreadable file
    }
  };

  const handleAddRevisit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: RevisitEntry = {
      id: uid('rev'),
      date: revisitDate || new Date().toISOString().slice(0, 10),
      rating: revisitRating.trim() === '' ? null : Number(revisitRating),
      note: revisitNote.trim(),
      withWho: revisitWithWho.trim(),
    };
    const nextRevisits = [entry, ...(world.revisits || [])];
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      revisits: nextRevisits,
    });
    setRevisitNote('');
    setRevisitWithWho('');
  };

  const handleDeleteRevisit = (revId: string) => {
    const nextRevisits = (world.revisits || []).filter((r) => r.id !== revId);
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      revisits: nextRevisits,
    });
  };

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(sessionMinutes);
    if (!mins || mins < 1) return;
    onLogSession(world.id, mins, sessionDate, sessionNote);
    setSessionNote('');
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTargetId) return;
    onLinkWorlds(world.id, linkTargetId, linkKind);
    setLinkTargetId('');
    setLinkQuery('');
  };

  // Episode / Chapter checklist computation
  const completedUnitSet = useMemo(() => {
    if (Array.isArray(world.completedUnits) && world.completedUnits.length > 0) {
      return new Set(world.completedUnits);
    }
    const count = world.progressCurrent ?? 0;
    const set = new Set<number>();
    for (let i = 1; i <= count; i++) set.add(i);
    return set;
  }, [world.completedUnits, world.progressCurrent]);

  const commitUnits = (nextSet: Set<number>, total: number) => {
    const sorted = Array.from(nextSet)
      .filter((n) => n >= 1 && n <= total)
      .sort((a, b) => a - b);
    const count = sorted.length;
    const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;
    const nextStatus: MediaStatus =
      count >= total && total > 0 ? 'Completed' : count > 0 ? 'In progress' : 'Planning';
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      progressCurrent: count,
      progressTotal: total,
      progress: pct,
      status: nextStatus,
      completedUnits: sorted,
    });
  };

  const handleToggleUnit = (unitNum: number) => {
    const total = world.progressTotal || 0;
    if (total <= 0) return;
    const next = new Set(completedUnitSet);
    if (fillMode) {
      for (let i = 1; i <= unitNum; i++) next.add(i);
    } else if (next.has(unitNum)) {
      next.delete(unitNum);
    } else {
      next.add(unitNum);
    }
    commitUnits(next, total);
  };

  const handleSetQuickTotal = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.max(1, Math.min(2000, Math.round(Number(quickTotalInput))));
    if (!n || Number.isNaN(n)) return;
    const defaultUnit: ProgressUnit =
      world.type === 'Anime' || world.type === 'TV' || world.type === 'Podcast'
        ? 'episodes'
        : world.type === 'Manga' || world.type === 'Book' || world.type === 'Audiobook'
          ? 'chapters'
          : world.type === 'Comic'
            ? 'issues'
            : world.type === 'Music'
              ? 'tracks'
              : world.progressUnit;
    onSaveWorld({
      id: world.id,
      title: world.title,
      type: world.type,
      progressTotal: n,
      progressCurrent: world.progressCurrent ?? 0,
      progressUnit: defaultUnit,
    });
    setQuickTotalInput('');
  };

  const supportsUnitGrid =
    ['TV', 'Anime', 'Manga', 'Comic', 'Podcast', 'Music'].includes(world.type) &&
    (world.progressTotal === null || world.progressTotal > 1);

  const supportsLiveTracking = ['TV', 'Anime', 'Podcast'].includes(world.type);

  const backdropSrc = world.banner || world.poster;
  const editionLabel = getPhysicalEditionLabel(world.type);

  return (
    <div
      className="vb-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${world.title} collector monograph`}
      onClick={onClose}
    >
      <div
        className="vb-modal-enter relative flex h-[94vh] sm:h-[90vh] w-full max-w-5xl flex-col overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        style={{ borderRadius: 'calc(var(--vb-radius) + 4px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Close Button (never moves while scrolling inside details) */}
        <button
          onClick={onClose}
          aria-label="Close monograph"
          className="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
          style={{ borderRadius: '8px' }}
        >
          <X className="h-4 w-4" />
        </button>

        {/* Scrollable Collector's Monograph Canvas */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* FULL-BLEED CHAMELEON ATMOSPHERIC HEADER */}
          <div className="relative overflow-hidden border-b border-[var(--vb-border)]">
            {backdropSrc && (
              <img
                src={backdropSrc}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                style={{ opacity: 0.14 }}
              />
            )}
            {/* Chameleon cover-art ambient wash + readability scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: chameleonEnabled
                  ? `radial-gradient(ellipse at 18% 15%, ${chameleon.glow} 0%, transparent 62%), linear-gradient(180deg, rgba(12,15,21,0.35) 0%, var(--vb-surface) 94%)`
                  : 'linear-gradient(180deg, var(--vb-surface-2) 0%, var(--vb-surface) 96%)',
              }}
            />

            <div className="relative z-10 grid grid-cols-1 gap-6 px-6 pb-6 pt-7 md:grid-cols-[176px_1fr] md:items-end md:gap-8 md:px-9 md:pb-7 md:pt-9">
              {/* Physical Media Object Showcase */}
              <div className="mx-auto w-36 space-y-2.5 md:mx-0 md:w-full">
                <PhysicalMediaObject
                  title={world.title}
                  type={world.type}
                  poster={world.poster}
                  year={world.year}
                  status={world.status}
                  progress={world.progress}
                  size="lg"
                />
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setIdentifyOpen(true)}
                    className="inline-flex w-full items-center justify-center gap-1.5 border border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] py-1.5 text-[11px] font-semibold text-[var(--vb-accent)] transition-colors hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '6px' }}
                  >
                    <Sparkles className="h-3 w-3" />
                    Identify & search posters
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPosterUrlDraft(world.poster || '');
                      setEditingPoster((v) => !v);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-[11px] font-medium text-[var(--vb-muted)] transition-colors hover:text-[var(--vb-text)]"
                  >
                    <ImagePlus className="h-3 w-3" style={{ color: chameleon.accent }} />
                    {editingPoster ? 'Close cover editor' : 'Custom URL / upload'}
                  </button>
                </div>

                {editingPoster && (
                  <div
                    className="space-y-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-2.5 shadow-lg"
                    style={{ borderRadius: '8px' }}
                  >
                    <input
                      type="url"
                      value={posterUrlDraft}
                      onChange={(e) => {
                        setPosterUrlDraft(e.target.value);
                        if (posterError) setPosterError('');
                      }}
                      placeholder="Paste cover URL…"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-1.5 text-[11px] text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                    {posterError && (
                      <p className="text-[11px] leading-snug text-red-500" role="alert">
                        {posterError}
                      </p>
                    )}
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = posterUrlDraft.trim();
                          if (trimmed && !isSafeMediaUrl(trimmed)) {
                            setPosterError('Enter a valid http(s):// image URL or upload a file.');
                            return;
                          }
                          setPosterError('');
                          onSaveWorld({
                            id: world.id,
                            title: world.title,
                            type: world.type,
                            poster: trimmed,
                          });
                          setEditingPoster(false);
                        }}
                        className="flex-1 bg-[var(--vb-accent)] py-1 text-[11px] font-semibold text-[var(--vb-accent-fg)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => posterFileRef.current?.click()}
                        className="flex-1 border border-[var(--vb-border-strong)] py-1 text-[11px] text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Upload
                      </button>
                    </div>
                    <input
                      ref={posterFileRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={handleUploadCustomPoster}
                    />
                  </div>
                )}
              </div>

              {/* Editorial Monograph Title & Vitals */}
              <div className="min-w-0 space-y-4 pr-0 md:pr-10">
                <div className="space-y-1.5">
                  <p className="font-mono-num text-[11px] tracking-[0.14em] uppercase" style={{ color: chameleon.accent }}>
                    {editionLabel}
                    {world.year ? ` · ${world.year}` : ''}
                    {world.creator ? ` · ${world.creator}` : ''}
                  </p>
                  <h2 className="font-display text-3xl font-semibold leading-[1.08] tracking-tight text-[var(--vb-text)] text-balance md:text-4xl">
                    {world.title}
                  </h2>
                </div>

                {/* Quiet Architectural Vital Strip with Quick Status Switcher */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-[var(--vb-border)] py-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Status</span>
                    <select
                      aria-label="Quick change status"
                      value={world.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as MediaStatus;
                        onSaveWorld({
                          id: world.id,
                          title: world.title,
                          type: world.type,
                          status: nextStatus,
                          ...(nextStatus === 'Completed' ? { progress: 100 } : {}),
                        });
                      }}
                      className="bg-transparent font-semibold text-[var(--vb-text)] focus:outline-none cursor-pointer"
                    >
                      {MEDIA_STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-[#11151d] text-white">
                          {getStatusLabel(s, world.type)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="h-6 w-px bg-[var(--vb-border)]" aria-hidden="true" />
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Rating</span>
                    <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                      {formatRating(world.rating, ratingScale)}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-[var(--vb-border)]" aria-hidden="true" />
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">Progress</span>
                    <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                      {world.type === 'Movie'
                        ? world.status === 'Completed' || world.progress >= 100
                          ? 'Watched'
                          : `${world.progress}%`
                        : world.progressCurrent !== null && world.progressTotal && world.progressTotal > 1
                          ? `${world.progressCurrent}/${world.progressTotal} ${world.progressUnit}`
                          : `${world.progress}%`}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-[var(--vb-border)]" aria-hidden="true" />
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-[var(--vb-muted)]">
                      Time spent
                    </span>
                    {(() => {
                      const est = estimateItemMinutes(world, totalLoggedMinutes);
                      return (
                        <span
                          className="font-mono-num font-semibold text-[var(--vb-text)]"
                          title={est.basis}
                        >
                          {est.minutes > 0
                            ? `${est.source === 'logged' ? '' : '~'}${formatMinutes(est.minutes)}`
                            : 'Not started'}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Primary Monograph Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {canWatchTrailer && (
                    <button
                      type="button"
                      onClick={() => setShowTrailer((v) => !v)}
                      className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                        showTrailer
                          ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                          : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-text)] hover:border-[var(--vb-accent)]'
                      }`}
                      style={{ borderRadius: '8px' }}
                    >
                      <Play className="h-3.5 w-3.5" fill={showTrailer ? 'currentColor' : 'none'} />
                      {showTrailer ? 'Hide Trailer' : 'Watch Trailer'}
                    </button>
                  )}
                  <button
                    onClick={() => setTab('chronicle')}
                    title="Optional: manually record or override time spent"
                    className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-3.5 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                    style={{ borderRadius: '8px' }}
                  >
                    <Clock className="h-3.5 w-3.5 text-[var(--vb-muted)]" /> Override time (opt.)
                  </button>
                  {modules.timer && onStartTimer && (
                    <button
                      onClick={() => {
                        onStartTimer(world);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-3.5 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                      style={{ borderRadius: '8px' }}
                    >
                      <Timer className="h-3.5 w-3.5" style={{ color: chameleon.accent }} /> Live timer
                    </button>
                  )}
                  <button
                    onClick={() =>
                      onSaveWorld({
                        id: world.id,
                        title: world.title,
                        type: world.type,
                        hallOfFame: !world.hallOfFame,
                      })
                    }
                    title={world.hallOfFame ? 'Pinned to Hall of Fame' : 'Pin to Personal Hall of Fame'}
                    aria-label="Toggle Hall of Fame pin"
                    className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      world.hallOfFame
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                        : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '8px' }}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{world.hallOfFame ? 'In Hall of Fame' : 'Hall of Fame'}</span>
                  </button>
                  <button
                    onClick={() =>
                      onSaveWorld({
                        id: world.id,
                        title: world.title,
                        type: world.type,
                        favorite: !world.favorite,
                      })
                    }
                    aria-label="Toggle favorite"
                    className={`p-2 border transition-colors ${
                      world.favorite
                        ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                        : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                    style={{ borderRadius: '8px' }}
                  >
                    <Heart className="h-3.5 w-3.5" fill={world.favorite ? 'currentColor' : 'none'} />
                  </button>
                  {world.externalUrl && isSafeExternalUrl(world.externalUrl) && (
                    <a
                      href={world.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open source reference"
                      className="inline-flex items-center gap-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)]/80 px-3 py-2 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)] whitespace-nowrap"
                      style={{ borderRadius: '8px' }}
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* ARCHITECTURAL UNDERLINE TAB BAR */}
            <div className="relative z-10 flex items-center gap-6 overflow-x-auto px-6 md:px-9">
              {(
                [
                  ['overview', 'Monograph'],
                  ...(modules.scrapbook ? ([['scrapbook', `Scrapbook (${scrapbookMoments.length})`]] as const) : []),
                  ['connections', `Connected (${directConnections.length})`],
                  ['chronicle', `Chronicle (${worldSessions.length})`],
                  ['edit', 'Edit details'],
                ] as const
              ).map(([id, label]) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`relative pb-3 pt-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-[var(--vb-text)]' : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                    }`}
                  >
                    {label}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2px]"
                        style={{ backgroundColor: chameleon.accent }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* MONOGRAPH BODY */}
          <div className="px-6 py-7 md:px-9 md:py-8">
            {showTrailer && canWatchTrailer && (
              <div
                className="mb-6 overflow-hidden border border-[var(--vb-border-strong)] bg-black"
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <CinemaTrailerPlayer
                  trailer={dossierTrailer}
                  loading={dossierTrailerLoading}
                  title={world.title}
                  posterUrl={world.banner || world.poster}
                  instantFallbackUrl={world.poster}
                  defaultMuted={false}
                  variant="full"
                  showClose
                  onClose={() => setShowTrailer(false)}
                />
              </div>
            )}
            {tab === 'overview' && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.25fr_0.95fr]">
                {/* LEFT COLUMN: Editorial Narrative, Metadata & Episode/Chapter Grid */}
                <div className="space-y-6">
                  {world.spoilerShield && !spoilersRevealed && world.status !== 'Completed' ? (
                    <section
                      className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/70 p-4 text-xs"
                      style={{ borderRadius: '8px' }}
                    >
                      <span className="text-[var(--vb-muted)]">
                        Spoiler guard is on for this title — synopsis and reflections stay hidden until revealed or completed.
                      </span>
                      <button
                        type="button"
                        onClick={() => setSpoilersRevealed(true)}
                        className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1 font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Reveal spoilers
                      </button>
                    </section>
                  ) : (
                    <>
                      {world.description && (
                        <section className="space-y-1.5">
                          <p className="font-mono-num text-[10px] tracking-[0.16em] text-[var(--vb-muted)] uppercase">
                            Synopsis
                          </p>
                          <p className="text-sm leading-[1.7] text-[var(--vb-text)]/90">{world.description}</p>
                        </section>
                      )}

                      {world.note && (
                        <section className="space-y-1.5 border-t border-[var(--vb-border)] pt-5">
                          <p
                            className="font-mono-num text-[10px] tracking-[0.16em] uppercase"
                            style={{ color: chameleon.accent }}
                          >
                            Personal reflection
                          </p>
                          <p className="font-display text-base leading-relaxed text-[var(--vb-text)]">“{world.note}”</p>
                        </section>
                      )}

                      {world.memorableQuote && (
                        <section className="space-y-1.5 border-t border-[var(--vb-border)] pt-5">
                          <p
                            className="inline-flex items-center gap-1.5 font-mono-num text-[10px] tracking-[0.16em] uppercase"
                            style={{ color: chameleon.accent }}
                          >
                            <Quote className="h-3 w-3" /> Stamped memory
                          </p>
                          <p className="font-display text-base italic leading-relaxed text-[var(--vb-text)]">
                            “{world.memorableQuote}”
                          </p>
                        </section>
                      )}
                    </>
                  )}

                  {world.status === 'Dropped' && world.dropReason && (
                    <section className="space-y-1 border-l-2 border-red-500/60 pl-3 text-xs">
                      <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-red-400">
                        Why dropped
                      </p>
                      <p className="text-[var(--vb-text)]/90">{world.dropReason}</p>
                    </section>
                  )}

                  {/* Unboxed Archival Catalogue Details */}
                  <section className="space-y-2 border-t border-[var(--vb-border)] pt-5 text-xs text-[var(--vb-muted)]">
                    {(world.watchFormat || world.versionTag || world.platform || world.availability) && (
                      <div className="flex flex-wrap items-center gap-2 pb-1">
                        {world.watchFormat && (
                          <span className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--vb-text)]" style={{ borderRadius: '5px' }}>
                            {world.watchFormat}
                          </span>
                        )}
                        {world.versionTag && (
                          <span className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-2 py-0.5 text-[11px] text-[var(--vb-text)]" style={{ borderRadius: '5px' }}>
                            {world.versionTag}
                          </span>
                        )}
                        {world.platform && (
                          <span className="border border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--vb-accent)]" style={{ borderRadius: '5px' }}>
                            {world.platform}
                          </span>
                        )}
                        {world.availability && (
                          <span className="border border-[var(--vb-border-strong)] px-2 py-0.5 text-[11px] text-[var(--vb-muted)]" style={{ borderRadius: '5px' }}>
                            {AVAILABILITY_OPTIONS.find((o) => o.value === world.availability)?.label || world.availability}
                          </span>
                        )}
                        {world.isPrivate && (
                          <span className="border border-[var(--vb-border-strong)] px-2 py-0.5 text-[11px] text-[var(--vb-muted)]" style={{ borderRadius: '5px' }}>
                            Private
                          </span>
                        )}
                      </div>
                    )}
                    {/* Live Platform Playback / Season-Episode Tracker (TV, Anime & Podcasts only) */}
                    {supportsLiveTracking && (
                    <div
                      className="mb-3 space-y-3 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/50 p-3.5"
                      style={{ borderRadius: '8px' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vb-accent)]">
                          <Radio className="h-3 w-3" /> Live Tracking & Platform
                        </span>
                        <select
                          aria-label="Tracking platform"
                          value={world.trackingSource || world.platform || ''}
                          onChange={(e) =>
                            onSaveWorld({
                              id: world.id,
                              title: world.title,
                              type: world.type,
                              trackingSource: e.target.value,
                              platform: e.target.value || world.platform,
                              lastSyncedAt: new Date().toISOString(),
                            })
                          }
                          className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-1 text-[11px] text-[var(--vb-text)]"
                          style={{ borderRadius: '6px' }}
                        >
                          <option value="">Select platform…</option>
                          {TRACKING_PLATFORM_GROUPS.map((grp) => (
                            <optgroup key={grp.category} label={grp.category}>
                              {grp.platforms.map((p) => (
                                <option key={`${grp.category}-${p}`} value={p}>
                                  {p}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>

                      {world.type === 'Podcast' && (() => {
                        const curE = world.currentEpisode || 1;
                        const epPct = world.episodeProgressPct ?? 0;
                        return (
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <label className="inline-flex items-center gap-1 text-[var(--vb-muted)]">
                              <span>Episode</span>
                              <input
                                type="number"
                                min={1}
                                max={9999}
                                value={curE}
                                onChange={(e) =>
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    currentEpisode: Math.max(1, Number(e.target.value) || 1),
                                    playbackState: 'playing',
                                    status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                    lastSyncedAt: new Date().toISOString(),
                                  })
                                }
                                className="w-14 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-1.5 py-0.5 font-mono-num text-[var(--vb-text)]"
                                style={{ borderRadius: '5px' }}
                              />
                            </label>
                            <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                              Ep {curE} · {epPct}% listened
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onSaveWorld({
                                  id: world.id,
                                  title: world.title,
                                  type: world.type,
                                  currentEpisode: curE + 1,
                                  episodeProgressPct: 0,
                                  playbackState: 'playing',
                                  status: 'In progress',
                                  lastSyncedAt: new Date().toISOString(),
                                })
                              }
                              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                              style={{ borderRadius: '5px' }}
                            >
                              Next Ep
                            </button>
                          </div>
                        );
                      })()}

                      {(world.type === 'TV' || world.type === 'Anime') && (() => {
                        const curS = world.currentSeason || 1;
                        const curE = world.currentEpisode || 1;
                        const epPct = world.episodeProgressPct ?? 0;
                        const watchedSeasons = Array.isArray(world.seasonsWatched) ? world.seasonsWatched : [];
                        return (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <label className="inline-flex items-center gap-1 text-[var(--vb-muted)]">
                                <span>Season</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={curS}
                                  onChange={(e) =>
                                    onSaveWorld({
                                      id: world.id,
                                      title: world.title,
                                      type: world.type,
                                      currentSeason: Math.max(1, Number(e.target.value) || 1),
                                      playbackState: 'watching',
                                      status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                      lastSyncedAt: new Date().toISOString(),
                                    })
                                  }
                                  className="w-12 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-1.5 py-0.5 font-mono-num text-[var(--vb-text)]"
                                  style={{ borderRadius: '5px' }}
                                />
                              </label>
                              <label className="inline-flex items-center gap-1 text-[var(--vb-muted)]">
                                <span>Ep</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={9999}
                                  value={curE}
                                  onChange={(e) =>
                                    onSaveWorld({
                                      id: world.id,
                                      title: world.title,
                                      type: world.type,
                                      currentEpisode: Math.max(1, Number(e.target.value) || 1),
                                      playbackState: 'watching',
                                      status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                      lastSyncedAt: new Date().toISOString(),
                                    })
                                  }
                                  className="w-14 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-1.5 py-0.5 font-mono-num text-[var(--vb-text)]"
                                  style={{ borderRadius: '5px' }}
                                />
                              </label>
                              <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                                S{curS} E{curE} · {epPct}% watched
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={epPct}
                                onChange={(e) =>
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    currentSeason: curS,
                                    currentEpisode: curE,
                                    episodeProgressPct: Number(e.target.value),
                                    playbackState: Number(e.target.value) >= 100 ? 'idle' : 'watching',
                                    status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                    lastSyncedAt: new Date().toISOString(),
                                  })
                                }
                                className="flex-1 accent-[var(--vb-accent)]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    currentSeason: curS,
                                    currentEpisode: curE + 1,
                                    episodeProgressPct: 0,
                                    playbackState: 'watching',
                                    status: 'In progress',
                                    lastSyncedAt: new Date().toISOString(),
                                  })
                                }
                                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                                style={{ borderRadius: '5px' }}
                              >
                                Next Ep
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextSet = new Set(watchedSeasons);
                                  nextSet.add(curS);
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    seasonsWatched: Array.from(nextSet).sort((a, b) => a - b),
                                    currentSeason: curS + 1,
                                    currentEpisode: 1,
                                    episodeProgressPct: 0,
                                    lastSyncedAt: new Date().toISOString(),
                                  });
                                }}
                                className="border border-[var(--vb-accent)]/40 bg-[var(--vb-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--vb-accent)] whitespace-nowrap"
                                style={{ borderRadius: '5px' }}
                              >
                                Mark S{curS} watched
                              </button>
                            </div>

                            {watchedSeasons.length > 0 && (
                              <p className="text-[11px] text-[var(--vb-muted)]">
                                Seasons watched:{' '}
                                <span className="font-mono-num text-[var(--vb-text)]">
                                  {watchedSeasons.map((s) => `S${s}`).join(', ')}
                                </span>
                              </p>
                            )}
                          </div>
                        );
                      })()}

                    </div>
                    )}

                    {/* Minimal Hours Played strip for Games (no streaming/episode tracking chrome) */}
                    {world.type === 'Game' && (() => {
                        const hrs = world.hoursPlayed ?? (world.progressUnit === 'hours' ? world.progressCurrent || 0 : 0);
                        const targetHrs =
                          world.progressUnit === 'hours' && world.progressTotal
                            ? world.progressTotal
                            : world.runtimeMinutes
                              ? Math.round((world.runtimeMinutes / 60) * 10) / 10
                              : null;
                        const pct = targetHrs ? Math.min(100, Math.round((hrs / targetHrs) * 100)) : world.progress;
                        return (
                          <div
                            className="mb-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/50 px-3.5 py-2.5 text-[11px]"
                            style={{ borderRadius: '8px' }}
                          >
                            <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                              {hrs}h played{targetHrs ? ` / ${targetHrs}h avg (${pct}%)` : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextH = Math.round((hrs + 1) * 10) / 10;
                                  const nextPct = targetHrs ? Math.min(100, Math.round((nextH / targetHrs) * 100)) : world.progress;
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    hoursPlayed: nextH,
                                    progressCurrent: world.progressUnit === 'hours' ? nextH : world.progressCurrent,
                                    progress: nextPct,
                                    playbackState: 'playing',
                                    status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                    lastSyncedAt: new Date().toISOString(),
                                  });
                                }}
                                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                                style={{ borderRadius: '5px' }}
                              >
                                +1h
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextH = Math.round((hrs + 5) * 10) / 10;
                                  const nextPct = targetHrs ? Math.min(100, Math.round((nextH / targetHrs) * 100)) : world.progress;
                                  onSaveWorld({
                                    id: world.id,
                                    title: world.title,
                                    type: world.type,
                                    hoursPlayed: nextH,
                                    progressCurrent: world.progressUnit === 'hours' ? nextH : world.progressCurrent,
                                    progress: nextPct,
                                    playbackState: 'playing',
                                    status: world.status === 'Planning' || world.status === 'Backlog' ? 'In progress' : world.status,
                                    lastSyncedAt: new Date().toISOString(),
                                  });
                                }}
                                className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                                style={{ borderRadius: '5px' }}
                              >
                                +5h
                              </button>
                            </div>
                          </div>
                        );
                    })()}

                    {(world.imdbRating || world.rottenTomatoes || world.tmdbRating) && (
                      <div className="flex flex-wrap items-center gap-2 pb-1">
                        {world.imdbRating ? (
                          <span className="border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-amber-300" style={{ borderRadius: '5px' }}>
                            IMDb {world.imdbRating.toFixed(1)}
                          </span>
                        ) : null}
                        {world.rottenTomatoes ? (
                          <span className="border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-red-300" style={{ borderRadius: '5px' }}>
                            RT {world.rottenTomatoes}%
                          </span>
                        ) : null}
                        {world.tmdbRating ? (
                          <span className="border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-sky-300" style={{ borderRadius: '5px' }}>
                            TMDB {world.tmdbRating.toFixed(1)}
                          </span>
                        ) : null}
                      </div>
                    )}

                    {world.studio && (
                      <p>
                        Studio · <span className="text-[var(--vb-text)]">{world.studio}</span>
                      </p>
                    )}
                    {world.cast && (
                      <p>
                        Cast · <span className="text-[var(--vb-text)]">{world.cast}</span>
                      </p>
                    )}
                    {world.language && (
                      <p>
                        Language · <span className="text-[var(--vb-text)]">{world.language}</span>
                      </p>
                    )}
                    {world.runtimeMinutes && (
                      <p>
                        Runtime · <span className="font-mono-num text-[var(--vb-text)]">{formatMinutes(world.runtimeMinutes)}</span>
                      </p>
                    )}
                    {world.watchContext && (
                      <p>
                        Watch context ·{' '}
                        <span className="text-[var(--vb-text)]">
                          {WATCH_CONTEXTS.find((c) => c.value === world.watchContext)?.label || world.watchContext}
                        </span>
                      </p>
                    )}
                    {world.genre && (
                      <p>
                        Genres · <span className="text-[var(--vb-text)]">{world.genre}</span>
                      </p>
                    )}
                    {world.moods && world.moods.length > 0 && (
                      <p>
                        Stamped moods ·{' '}
                        <span style={{ color: chameleon.accent }}>{world.moods.join(' · ')}</span>
                      </p>
                    )}
                    {splitList(world.shelves).length > 0 && (
                      <p>
                        Shelves · <span className="text-[var(--vb-text)]">{splitList(world.shelves).join(' · ')}</span>
                      </p>
                    )}
                    {splitList(world.tags).length > 0 && (
                      <p>
                        Personal tags ·{' '}
                        <span className="text-[var(--vb-text)]">{splitList(world.tags).join(' · ')}</span>
                      </p>
                    )}
                    {world.withWho && (
                      <p className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" style={{ color: chameleon.accent }} />
                        <span>
                          Companion / Recommended by · <span className="text-[var(--vb-text)]">{world.withWho}</span>
                        </span>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px]">
                      <span className="text-[var(--vb-muted)]">Lookup:</span>
                      <a
                        href={`https://www.justwatch.com/in/search?q=${encodeURIComponent(world.title)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline"
                      >
                        JustWatch <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                      <a
                        href={`https://trakt.tv/search?query=${encodeURIComponent(world.title)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline"
                      >
                        Trakt <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                      {world.type === 'Anime' || world.type === 'Manga' ? (
                        <a
                          href={`https://myanimelist.net/search/all?q=${encodeURIComponent(world.title)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--vb-accent)] hover:underline"
                        >
                          MyAnimeList <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : null}
                    </div>
                    {modules.revisits && world.revisits && world.revisits.length > 0 && (
                      <p>
                        Revisits logged ·{' '}
                        <span className="font-mono-num" style={{ color: chameleon.accent }}>
                          {world.revisits.length} {world.revisits.length === 1 ? 'return run' : 'return runs'}
                        </span>
                      </p>
                    )}
                    {modules.eras && matchedEra && (
                      <p className="inline-flex items-center gap-1.5">
                        <BookMarked className="h-3.5 w-3.5" style={{ color: matchedEra.accentColor }} />
                        <span>
                          Life Era · <span className="font-medium text-[var(--vb-text)]">{matchedEra.title}</span>
                        </span>
                      </p>
                    )}
                    {world.releaseDate && (
                      <p>
                        Release date · <span className="font-mono-num text-[var(--vb-text)]">{world.releaseDate}</span>
                      </p>
                    )}
                  </section>

                  {/* Episode / Chapter / Issue Tile Grid */}
                  {supportsUnitGrid && (
                    <section
                      className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4"
                      style={{ borderRadius: '10px' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Grid3x3 className="h-4 w-4" style={{ color: chameleon.accent }} />
                          <p className="text-xs font-semibold text-[var(--vb-text)]">
                            {world.progressTotal
                              ? `${completedUnitSet.size} / ${world.progressTotal} ${world.progressUnit}`
                              : 'Episode & chapter checklist'}
                          </p>
                        </div>

                        {world.progressTotal && world.progressTotal > 0 && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setFillMode((v) => !v)}
                              className={`border px-2 py-1 text-[11px] font-medium transition-colors ${
                                fillMode
                                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                                  : 'border-[var(--vb-border-strong)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                              }`}
                              style={{ borderRadius: '6px' }}
                              title="When enabled, clicking any tile marks every unit from 1 through that tile as completed"
                            >
                              {fillMode ? 'Fill 1–N: On' : 'Fill 1–N'}
                            </button>
                            {completedUnitSet.size < world.progressTotal && (
                              <button
                                type="button"
                                onClick={() => {
                                  const all = new Set<number>();
                                  for (let i = 1; i <= (world.progressTotal || 0); i++) all.add(i);
                                  commitUnits(all, world.progressTotal || 0);
                                }}
                                className="border border-[var(--vb-border-strong)] px-2 py-1 text-[11px] font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                                style={{ borderRadius: '6px' }}
                              >
                                Check all
                              </button>
                            )}
                            {completedUnitSet.size > 0 && (
                              <button
                                type="button"
                                onClick={() => commitUnits(new Set(), world.progressTotal || 0)}
                                className="border border-[var(--vb-border-strong)] px-2 py-1 text-[11px] font-medium text-[var(--vb-muted)] hover:text-red-400"
                                style={{ borderRadius: '6px' }}
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {!world.progressTotal ? (
                        <form onSubmit={handleSetQuickTotal} className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={2000}
                            value={quickTotalInput}
                            onChange={(e) => setQuickTotalInput(e.target.value)}
                            placeholder="Total episodes / chapters…"
                            className="w-48 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1.5 font-mono-num text-xs text-[var(--vb-text)]"
                            style={{ borderRadius: '6px' }}
                          />
                          <button
                            type="submit"
                            className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                            style={{ borderRadius: '6px' }}
                          >
                            Enable tile grid
                          </button>
                        </form>
                      ) : (
                        (() => {
                          const total = world.progressTotal;
                          const pageSize = 50;
                          const pageCount = Math.ceil(total / pageSize);
                          const safePage = Math.min(unitPage, Math.max(0, pageCount - 1));
                          const start = safePage * pageSize + 1;
                          const end = Math.min(total, start + pageSize - 1);
                          const tiles: number[] = [];
                          for (let n = start; n <= end; n++) tiles.push(n);

                          return (
                            <div className="space-y-2.5">
                              {pageCount > 1 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {Array.from({ length: pageCount }, (_, idx) => {
                                    const a = idx * pageSize + 1;
                                    const b = Math.min(total, (idx + 1) * pageSize);
                                    return (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setUnitPage(idx)}
                                        className={`px-2 py-0.5 font-mono-num text-[11px] border ${
                                          safePage === idx
                                            ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)] font-semibold'
                                            : 'border-[var(--vb-border)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                                        }`}
                                        style={{ borderRadius: '5px' }}
                                      >
                                        {a}–{b}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
                                {tiles.map((num) => {
                                  const done = completedUnitSet.has(num);
                                  return (
                                    <button
                                      key={num}
                                      type="button"
                                      onClick={() => handleToggleUnit(num)}
                                      aria-pressed={done}
                                      title={
                                        fillMode
                                          ? `Mark ${world.progressUnit} 1–${num} complete`
                                          : `${done ? 'Uncheck' : 'Check'} #${num}`
                                      }
                                      className={`relative flex h-8 items-center justify-center border font-mono-num text-xs transition-colors ${
                                        done
                                          ? 'border-[var(--vb-accent)] bg-[var(--vb-accent)] font-semibold text-[var(--vb-accent-fg)]'
                                          : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]'
                                      }`}
                                      style={{ borderRadius: '6px' }}
                                    >
                                      {num}
                                      {done && (
                                        <Check className="pointer-events-none absolute top-0.5 right-0.5 h-2.5 w-2.5 opacity-80" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()
                      )}
                    </section>
                  )}
                </div>

                {/* RIGHT COLUMN: Weighted Rubric Radar Chart + Scrapbook Preview Strip */}
                <div className="space-y-6">
                  {/* Weighted Rating Rubric with Live SVG Radar */}
                  {modules.rubrics && (
                  <section
                    className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Scale className="h-4 w-4" style={{ color: chameleon.accent }} />
                        <p className="text-xs font-semibold text-[var(--vb-text)]">
                          {world.type} Rating Rubric
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingRubric((v) => !v)}
                        className="text-xs font-medium hover:underline whitespace-nowrap"
                        style={{ color: chameleon.accent }}
                      >
                        {editingRubric ? 'Done' : hasSavedRubric ? 'Adjust scores' : 'Score with rubric'}
                      </button>
                    </div>

                    {hasSavedRubric || editingRubric ? (
                      <RubricRadarChart
                        criteria={rubricCriteria}
                        scores={activeRadarScores}
                        accentColor={chameleon.accent}
                        centerLabel={
                          editingRubric
                            ? computedDraftScore !== null
                              ? formatRatingCompact(computedDraftScore, ratingScale)
                              : '—'
                            : world.rating !== null
                              ? formatRatingCompact(world.rating, ratingScale)
                              : '—'
                        }
                      />
                    ) : (
                      <div className="space-y-2 py-2">
                        <p className="text-xs leading-relaxed text-[var(--vb-muted)]">
                          Map your personal taste fingerprint across{' '}
                          <span className="text-[var(--vb-text)]">
                            {rubricCriteria.map((c) => c.label).join(', ')}
                          </span>
                          —weighted automatically into your final score.
                        </p>
                      </div>
                    )}

                    {editingRubric && (
                      <div className="space-y-3 border-t border-[var(--vb-border)] pt-3.5">
                        {rubricCriteria.map((c) => {
                          const val = rubricDraft[c.id] ?? 8;
                          return (
                            <div key={c.id} className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[var(--vb-text)]">
                                  {c.label} <span className="font-mono-num text-[var(--vb-muted)]">({c.weight}×)</span>
                                </span>
                                <span className="font-mono-num font-semibold" style={{ color: chameleon.accent }}>
                                  {val.toFixed(1)}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={10}
                                step={0.5}
                                value={val}
                                onChange={(e) =>
                                  setRubricDraft((prev) => ({
                                    ...prev,
                                    [c.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-full accent-[var(--vb-accent)]"
                              />
                            </div>
                          );
                        })}
                        <div className="flex items-center justify-between border-t border-[var(--vb-border)] pt-3">
                          <span className="text-xs text-[var(--vb-muted)]">
                            Weighted:{' '}
                            <strong className="font-mono-num text-[var(--vb-text)]">
                              {computedDraftScore !== null ? formatRating(computedDraftScore, ratingScale) : '—'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveRubricScores}
                            className="bg-[var(--vb-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                            style={{ borderRadius: '6px' }}
                          >
                            Apply weighted score
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                  )}

                  {/* Scrapbook Preview Strip inside Monograph */}
                  {modules.scrapbook && (
                  <section
                    className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--vb-text)]">
                        Scene Scrapbook ({scrapbookMoments.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('scrapbook')}
                        className="text-xs font-medium hover:underline whitespace-nowrap"
                        style={{ color: chameleon.accent }}
                      >
                        {scrapbookMoments.length > 0 ? 'Open gallery wall →' : '+ Add moment'}
                      </button>
                    </div>

                    {scrapbookMoments.length === 0 ? (
                      <p className="text-xs leading-relaxed text-[var(--vb-muted)]">
                        Pin memorable frames, manga panels, favorite quotes, or soundtrack clips inside this world’s vault.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {scrapbookMoments.slice(0, 3).map((m) => {
                          const imgSrc = m.imageDataUrl || (m.kind === 'still' ? m.mediaUrl : undefined);
                          const safeImg = imgSrc && isSafeMediaUrl(imgSrc) ? imgSrc : undefined;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                safeImg
                                  ? setLightboxImage({ src: safeImg, caption: m.content || m.title })
                                  : setTab('scrapbook')
                              }
                              className="flex w-full items-start gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-2.5 text-left transition-colors hover:border-[var(--vb-accent)]"
                              style={{ borderRadius: '8px' }}
                            >
                              {safeImg && (
                                <img
                                  src={safeImg}
                                  alt={m.title || 'Scrapbook still'}
                                  referrerPolicy="no-referrer"
                                  className="h-12 w-16 shrink-0 object-cover"
                                  style={{ borderRadius: '4px' }}
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="font-mono-num text-[10px] text-[var(--vb-muted)]">
                                  {m.kind === 'still'
                                    ? 'Still'
                                    : m.kind === 'quote'
                                      ? 'Quote'
                                      : m.kind === 'audio'
                                        ? 'Soundtrack'
                                        : 'Note'}
                                  {m.timestampLabel ? ` · ${m.timestampLabel}` : ''}
                                </p>
                                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--vb-text)]">
                                  {m.kind === 'quote' ? `“${m.content}”` : m.content}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                  )}

                  {/* Quick Jump Row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      onClick={() => setTab('connections')}
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border)] px-3 py-1.5 text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    >
                      <Link2 className="h-3.5 w-3.5" /> Connected worlds ({directConnections.length})
                    </button>
                    <button
                      onClick={() => setTab('edit')}
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border)] px-3 py-1.5 text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit record
                    </button>
                  </div>
                </div>
              </div>
            )}

            {modules.scrapbook && tab === 'scrapbook' && (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[var(--vb-text)]">
                    Scene Scrapbook & Quote Drawer
                  </h3>
                  <p className="text-xs text-[var(--vb-muted)]">
                    Keep your favorite screenshots, manga panels, book-page photos, unforgettable quotes, or soundtrack links right inside this world’s vault.
                  </p>
                </div>

                {/* Add Moment Form */}
                <form
                  onSubmit={handleAddScrapbookMoment}
                  className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4"
                  style={{ borderRadius: '10px' }}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['still', 'Scene Still / Photo', Camera],
                        ['quote', 'Favorite Quote', Quote],
                        ['audio', 'Soundtrack / Clip', Music2],
                        ['note', 'Scene Reflection', FileText],
                      ] as Array<[ScrapbookKind, string, React.ComponentType<{ className?: string }>]>
                    ).map(([kind, label, Icon]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setMomentKind(kind)}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          momentKind === kind
                            ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                            : 'border-[var(--vb-border)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={momentTitle}
                      onChange={(e) => setMomentTitle(e.target.value)}
                      placeholder={
                        momentKind === 'quote'
                          ? 'Speaker or chapter (optional)…'
                          : momentKind === 'audio'
                            ? 'Track or theme title…'
                            : 'Moment title (optional)…'
                      }
                      className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                    <input
                      value={momentTimestamp}
                      onChange={(e) => setMomentTimestamp(e.target.value)}
                      placeholder="Timestamp / Page (e.g. Ep 12 · 18:42 or p. 214)…"
                      className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 font-mono-num text-xs text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                  </div>

                  {momentKind === 'still' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => scrapbookFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                          style={{ borderRadius: '6px' }}
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Upload screenshot / page photo
                        </button>
                        <input
                          type="url"
                          value={momentMediaUrl}
                          onChange={(e) => setMomentMediaUrl(e.target.value)}
                          placeholder="…or paste image URL (https://…)"
                          className="min-w-[200px] flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
                          style={{ borderRadius: '6px' }}
                        />
                        <input
                          ref={scrapbookFileRef}
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={handleUploadScrapbookStill}
                        />
                      </div>
                      {momentImageDataUrl && (
                        <div className="relative inline-block">
                          <img
                            src={momentImageDataUrl}
                            alt="Uploaded preview"
                            referrerPolicy="no-referrer"
                            className="h-24 w-auto border border-[var(--vb-border)] object-cover"
                            style={{ borderRadius: '6px' }}
                          />
                          <button
                            type="button"
                            onClick={() => setMomentImageDataUrl('')}
                            aria-label="Remove preview image"
                            className="absolute -top-2 -right-2 bg-black/80 p-1 text-white"
                            style={{ borderRadius: '999px' }}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {momentKind === 'audio' && (
                    <input
                      type="url"
                      value={momentMediaUrl}
                      onChange={(e) => setMomentMediaUrl(e.target.value)}
                      placeholder="Paste soundtrack / clip URL (YouTube, Bandcamp, Spotify, or direct .mp3/.ogg)…"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                  )}

                  <textarea
                    rows={2}
                    value={momentContent}
                    onChange={(e) => setMomentContent(e.target.value)}
                    placeholder={
                      momentKind === 'quote'
                        ? 'Paste the exact line you never want to forget…'
                        : momentKind === 'still'
                          ? 'Caption or why this frame stayed with you…'
                          : 'What makes this moment unforgettable?'
                    }
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                    style={{ borderRadius: '6px' }}
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                      style={{ borderRadius: '6px' }}
                    >
                      Pin to Scrapbook
                    </button>
                  </div>
                </form>

                {/* Spacious Gallery Wall */}
                {scrapbookMoments.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--vb-muted)]">
                    Your Scrapbook for {world.title} is empty. Save a favorite frame, quote, or soundtrack link above—it lives permanently in your local vault.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {scrapbookMoments.map((m) => {
                      const imgSrc = m.imageDataUrl || (m.kind === 'still' ? m.mediaUrl : undefined);
                      const safeImg = imgSrc && isSafeMediaUrl(imgSrc) ? imgSrc : undefined;
                      const safeLink = m.mediaUrl && isSafeMediaUrl(m.mediaUrl) ? m.mediaUrl : undefined;
                      const isDirectAudio =
                        m.kind === 'audio' && safeLink && /\.(mp3|ogg|wav|m4a|flac)(\?.*)?$/i.test(safeLink);

                      return (
                        <article
                          key={m.id}
                          className={`flex flex-col justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4 ${
                            m.kind === 'still' && safeImg ? 'sm:col-span-2' : ''
                          }`}
                          style={{ borderRadius: '10px' }}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2 text-[11px] text-[var(--vb-muted)]">
                              <span className="font-mono-num">
                                {m.kind === 'still'
                                  ? 'Scene still'
                                  : m.kind === 'quote'
                                    ? 'Quote'
                                    : m.kind === 'audio'
                                      ? 'Soundtrack'
                                      : 'Note'}
                                {m.timestampLabel ? ` · ${m.timestampLabel}` : ''}
                                {m.title ? ` · ${m.title}` : ''}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.kind === 'quote' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(m.content);
                                      setCopiedQuoteId(m.id);
                                      setTimeout(() => setCopiedQuoteId(null), 1600);
                                    }}
                                    aria-label="Copy quote"
                                    className="text-[var(--vb-muted)] hover:text-[var(--vb-accent)]"
                                  >
                                    {copiedQuoteId === m.id ? (
                                      <Check className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteScrapbookMoment(m.id)}
                                  aria-label="Remove scrapbook moment"
                                  className="text-[var(--vb-muted)] hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {safeImg && (
                              <button
                                type="button"
                                onClick={() => setLightboxImage({ src: safeImg, caption: m.content || m.title })}
                                className="block w-full overflow-hidden border border-[var(--vb-border)] text-left"
                                style={{ borderRadius: '8px' }}
                              >
                                <img
                                  src={safeImg}
                                  alt={m.title || m.content || 'Scene still'}
                                  referrerPolicy="no-referrer"
                                  className="max-h-80 w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
                                />
                              </button>
                            )}

                            {m.kind === 'quote' ? (
                              <blockquote className="font-display text-base italic leading-relaxed text-[var(--vb-text)]">
                                “{m.content}”
                              </blockquote>
                            ) : (
                              <p className="text-xs leading-relaxed text-[var(--vb-text)]/90">{m.content}</p>
                            )}

                            {isDirectAudio && safeLink && (
                              <audio controls src={safeLink} className="h-9 w-full" />
                            )}

                            {m.kind === 'audio' && safeLink && isSafeExternalUrl(safeLink) && !isDirectAudio && (
                              <a
                                href={safeLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vb-accent)] hover:underline"
                              >
                                <Music2 className="h-3.5 w-3.5" /> Open soundtrack / clip <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'connections' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[var(--vb-text)]">Connected Worlds</h3>
                    <p className="text-xs text-[var(--vb-muted)]">
                      Link sequels, prequels, adaptations, or franchise companions explicitly. Reverse links derive automatically.
                    </p>
                  </div>
                  {universeCluster.length > 0 && (
                    <button
                      onClick={() => setShowEntireUniverse((v) => !v)}
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                      style={{ borderRadius: '6px' }}
                    >
                      <Network className="h-3.5 w-3.5" />
                      {showEntireUniverse ? 'Direct links only' : `Entire universe (${universeCluster.length})`}
                    </button>
                  )}
                </div>

                {/* Link Picker Form */}
                <form
                  onSubmit={handleAddLink}
                  className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4 sm:grid-cols-3"
                  style={{ borderRadius: '8px' }}
                >
                  <input
                    type="search"
                    value={linkQuery}
                    onChange={(e) => setLinkQuery(e.target.value)}
                    placeholder="Filter saved titles…"
                    className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                    style={{ borderRadius: '6px' }}
                  />
                  <select
                    value={linkTargetId}
                    onChange={(e) => setLinkTargetId(e.target.value)}
                    className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-xs text-[var(--vb-text)]"
                    style={{ borderRadius: '6px' }}
                  >
                    <option value="">Choose saved title…</option>
                    {linkCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.type})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={linkKind}
                      onChange={(e) => setLinkKind(e.target.value as ConnectionKind)}
                      className="flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    >
                      {(Object.keys(CONNECTION_KINDS) as ConnectionKind[]).map((k) => (
                        <option key={k} value={k}>
                          {CONNECTION_KINDS[k].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!linkTargetId}
                      className="bg-[var(--vb-accent)] px-3 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] disabled:opacity-40 whitespace-nowrap"
                      style={{ borderRadius: '6px' }}
                    >
                      Link
                    </button>
                  </div>
                </form>

                {/* Direct Links */}
                {!showEntireUniverse ? (
                  directConnections.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[var(--vb-muted)]">
                      No explicit connections yet. Link another saved world above to weave your universe together.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {directConnections.map(({ target, label }) => (
                        <div
                          key={target.id}
                          className="flex items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-3.5"
                          style={{ borderRadius: '8px' }}
                        >
                          <button onClick={() => onSelectWorld(target)} className="min-w-0 text-left">
                            <p className="text-[11px] font-medium" style={{ color: chameleon.accent }}>
                              {label}
                            </p>
                            <p className="truncate text-sm font-semibold text-[var(--vb-text)] hover:underline">
                              {target.title}
                            </p>
                            <p className="text-xs text-[var(--vb-muted)]">
                              {target.type} · {target.status}
                            </p>
                          </button>
                          <button
                            onClick={() => onUnlinkWorlds(world.id, target.id)}
                            aria-label={`Unlink ${target.title}`}
                            className="p-2 text-[var(--vb-muted)] hover:text-red-400"
                          >
                            <Unlink className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--vb-muted)]">
                      All worlds reachable across explicit cross-media connections from {world.title}:
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {universeCluster.map((node) => (
                        <button
                          key={node.id}
                          onClick={() => onSelectWorld(node)}
                          className="flex items-center justify-between border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-3.5 text-left hover:border-[var(--vb-accent)]"
                          style={{ borderRadius: '8px' }}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--vb-text)]">{node.title}</p>
                            <p className="text-xs text-[var(--vb-muted)]">
                              {node.type} · {node.status}
                            </p>
                          </div>
                          <span className="text-xs text-[var(--vb-accent)]">Open →</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'chronicle' && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                {/* Sessions Column */}
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                      Session Log (Optional)
                    </h3>
                    <p className="text-xs text-[var(--vb-muted)]">
                      Watched first and updating later? Use a one-tap button below — the live timer is completely optional.
                    </p>
                  </div>

                  {/* One-tap quick log without needing the live timer */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      ...(world.runtimeMinutes ? [{ label: `Runtime (${world.runtimeMinutes}m)`, mins: world.runtimeMinutes }] : []),
                      { label: '+ 30m', mins: 30 },
                      { label: '+ 45m', mins: 45 },
                      { label: '+ 1h', mins: 60 },
                      { label: '+ 2h', mins: 120 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onLogSession(world.id, preset.mins, sessionDate, 'Quick log')}
                        className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] transition-colors"
                        style={{ borderRadius: '6px' }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={handleAddSession}
                    className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4 sm:grid-cols-2"
                    style={{ borderRadius: '8px' }}
                  >
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Date</span>
                      <input
                        type="date"
                        value={sessionDate}
                        onChange={(e) => setSessionDate(e.target.value)}
                        required
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Minutes</span>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={sessionMinutes}
                        onChange={(e) => setSessionMinutes(e.target.value)}
                        required
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 font-mono-num text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Session note (optional)</span>
                      <input
                        type="text"
                        value={sessionNote}
                        onChange={(e) => setSessionNote(e.target.value)}
                        placeholder="Chapter, episode, boss…"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Record session
                      </button>
                    </div>
                  </form>

                  {worldSessions.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[var(--vb-muted)]">
                      Optional: no manual overrides recorded. Overview and Insights automatically calculate time from this title’s runtime or average duration.
                    </p>
                  ) : (
                    <div
                      className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]"
                      style={{ borderRadius: '8px' }}
                    >
                      {worldSessions.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                          <div className="min-w-0">
                            <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                              {dateOnly(s.at)}
                            </span>
                            <span className="mx-2 text-[var(--vb-muted)]">·</span>
                            <span className="font-mono-num" style={{ color: chameleon.accent }}>
                              {formatMinutes(s.minutes || 0)}
                            </span>
                            {s.note && <span className="ml-2 text-[var(--vb-muted)]">— {s.note}</span>}
                          </div>
                          <button
                            onClick={() => onDeleteSession(s.id)}
                            aria-label="Delete session"
                            className="text-[var(--vb-muted)] hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Rewatch / Replay / Reread Runs Column */}
                {modules.revisits && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--vb-text)]">
                      <Repeat className="h-4 w-4" style={{ color: chameleon.accent }} /> Rewatch, Replay & Reread Runs
                    </h3>
                    <p className="text-xs text-[var(--vb-muted)]">
                      Keep every return journey across the years—who you experienced it with and how it felt this time.
                    </p>
                  </div>

                  <form
                    onSubmit={handleAddRevisit}
                    className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)]/70 p-4 sm:grid-cols-2"
                    style={{ borderRadius: '8px' }}
                  >
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Revisit date</span>
                      <input
                        type="date"
                        value={revisitDate}
                        onChange={(e) => setRevisitDate(e.target.value)}
                        required
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Rating this run (0–10)</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={10}
                        value={revisitRating}
                        onChange={(e) => setRevisitRating(e.target.value)}
                        placeholder="Optional"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 font-mono-num text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>With whom (optional)</span>
                      <input
                        type="text"
                        value={revisitWithWho}
                        onChange={(e) => setRevisitWithWho(e.target.value)}
                        placeholder="Solo, Alex, family night…"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                      <span>Memory from this run</span>
                      <input
                        type="text"
                        value={revisitNote}
                        onChange={(e) => setRevisitNote(e.target.value)}
                        placeholder="Hit completely differently this year…"
                        className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-2 text-xs text-[var(--vb-text)]"
                        style={{ borderRadius: '6px' }}
                      />
                    </label>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Log return run
                      </button>
                    </div>
                  </form>

                  {world.revisits && world.revisits.length > 0 && (
                    <div
                      className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]"
                      style={{ borderRadius: '8px' }}
                    >
                      {world.revisits.map((rev, idx) => (
                        <div key={rev.id} className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num font-semibold" style={{ color: chameleon.accent }}>
                                Run #{(world.revisits?.length || 1) - idx + 1}
                              </span>
                              <span className="font-mono-num text-[var(--vb-text)]">{rev.date}</span>
                              {rev.rating !== null && (
                                <span className="font-mono-num text-[var(--vb-muted)]">
                                  · {formatRating(rev.rating, ratingScale)}
                                </span>
                              )}
                              {rev.withWho && <span className="text-[var(--vb-muted)]">· with {rev.withWho}</span>}
                            </div>
                            {rev.note && <p className="text-[var(--vb-text)]/90">“{rev.note}”</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteRevisit(rev.id)}
                            aria-label="Delete revisit entry"
                            className="text-[var(--vb-muted)] hover:text-red-400 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}
              </div>
            )}

            {tab === 'edit' && (
              <form onSubmit={handleSaveEdit} className="mx-auto grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Media format</span>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as MediaType)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    {MEDIA_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MediaStatus)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    {MEDIA_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {getStatusLabel(s, type)}
                      </option>
                    ))}
                  </select>
                </label>

                {status === 'Dropped' && (
                  <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Why did you drop it? (optional)</span>
                    <input
                      value={dropReason}
                      onChange={(e) => setDropReason(e.target.value)}
                      placeholder="e.g. Pacing dragged after episode 4, not my mood…"
                      className="w-full border border-red-500/40 bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                )}

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Format / ownership</span>
                  <select
                    value={watchFormat}
                    onChange={(e) => setWatchFormat(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <option value="">Unspecified</option>
                    {WATCH_FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Version / cut tag</span>
                  <select
                    value={versionTag}
                    onChange={(e) => setVersionTag(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <option value="">Unspecified</option>
                    {VERSION_TAGS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Platform / provider</span>
                  <input
                    list="vb-provider-presets"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    placeholder="Netflix, JioHotstar, Prime Video, Plex…"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                  <datalist id="vb-provider-presets">
                    {(REGIONAL_PROVIDERS[state.settings.region || 'IN'] || REGIONAL_PROVIDERS.Global).map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Availability</span>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as AvailabilityKind)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <option value="">Unspecified</option>
                    {AVAILABILITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Runtime (minutes)</span>
                  <input
                    type="number"
                    min={1}
                    value={runtimeMinutes}
                    onChange={(e) => setRuntimeMinutes(e.target.value)}
                    placeholder="e.g. 42, 128"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Watch context</span>
                  <select
                    value={watchContext}
                    onChange={(e) => setWatchContext(e.target.value as WatchContext)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <option value="">Unspecified</option>
                    {WATCH_CONTEXTS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Creator / Studio / Author</span>
                  <input
                    value={creator}
                    onChange={(e) => setCreator(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Genres (comma-separated)</span>
                  <input
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Rating (0–10)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={10}
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Progress % (0–100)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={progress}
                    onChange={(e) => setProgress(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <div className="sm:col-span-2 grid grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Current unit</span>
                    <input
                      type="number"
                      min={0}
                      value={progressCurrent}
                      onChange={(e) => setProgressCurrent(e.target.value)}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Total units</span>
                    <input
                      type="number"
                      min={1}
                      value={progressTotal}
                      onChange={(e) => setProgressTotal(e.target.value)}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 font-mono-num text-sm text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Unit type</span>
                    <select
                      value={progressUnit}
                      onChange={(e) => setProgressUnit(e.target.value as ProgressUnit)}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    >
                      {PROGRESS_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Shelves (comma-separated)</span>
                  <input
                    value={shelves}
                    onChange={(e) => setShelves(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Release date</span>
                  <input
                    type="date"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Experienced with / Recommended by (optional)</span>
                  <input
                    value={withWho}
                    onChange={(e) => setWithWho(e.target.value)}
                    placeholder="e.g. Watched with Alex, Recommended by Sam…"
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                {modules.eras && (
                  <label className="space-y-1 text-xs text-[var(--vb-muted)]">
                    <span>Life Era / Chapter</span>
                    <select
                      value={eraId}
                      onChange={(e) => setEraId(e.target.value)}
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    >
                      <option value="">Auto-match by date</option>
                      {(state.lifeEras || []).map((era) => (
                        <option key={era.id} value={era.id}>
                          {era.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Personal tags (comma-separated)</span>
                  <input
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <label className="sm:col-span-2 space-y-1 text-xs text-[var(--vb-muted)]">
                  <span>Personal note</span>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                    style={{ borderRadius: '8px' }}
                  />
                </label>

                <div className="sm:col-span-2 flex flex-wrap gap-5 pt-1">
                  <label className="flex items-center gap-2 text-xs text-[var(--vb-text)]">
                    <input
                      type="checkbox"
                      checked={favorite}
                      onChange={(e) => setFavorite(e.target.checked)}
                    />
                    <span>Keep close to heart (favorite)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--vb-text)]">
                    <input
                      type="checkbox"
                      checked={spoilerShield}
                      onChange={(e) => setSpoilerShield(e.target.checked)}
                    />
                    <span>Spoiler guard (hide synopsis until revealed/completed)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--vb-text)]">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                    />
                    <span>Private entry</span>
                  </label>
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--vb-border)] pt-4">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-500 hover:bg-red-500/20"
                      style={{ borderRadius: '8px' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete world
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-medium text-red-500">Remove permanently?</span>
                      <button
                        type="button"
                        onClick={() => onDeleteWorld(world.id)}
                        className="bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
                        style={{ borderRadius: '6px' }}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('overview')}
                      className="border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)]"
                      style={{ borderRadius: '8px' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                      style={{ borderRadius: '8px' }}
                    >
                      Save changes
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Lightbox Preview (accessible from both Monograph preview and Scrapbook tab) */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-6"
            onClick={() => setLightboxImage(null)}
          >
            <div className="relative max-h-[90vh] max-w-4xl space-y-3" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image preview"
                className="absolute -top-10 right-0 p-1 text-white/80 hover:text-white"
              >
                <X className="h-6 w-6" />
              </button>
              <img
                src={lightboxImage.src}
                alt={lightboxImage.caption || 'Scene still'}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-auto object-contain shadow-2xl"
                style={{ borderRadius: '8px' }}
              />
              {lightboxImage.caption && (
                <p className="text-center text-xs text-white/80">{lightboxImage.caption}</p>
              )}
            </div>
          </div>
        )}
        {identifyOpen && (
          <IdentifyModal
            world={world}
            onClose={() => setIdentifyOpen(false)}
            onApplyMatch={(patch) => {
              onSaveWorld({
                id: world.id,
                title: world.title,
                type: world.type,
                ...patch,
              });
            }}
          />
        )}
      </div>
    </div>
  );
};
