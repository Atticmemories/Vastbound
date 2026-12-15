import React, { useMemo, useRef, useState } from 'react';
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
  Quote,
  Repeat,
  Scale,
  Timer,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import {
  CONNECTION_KINDS,
  MEDIA_STATUSES,
  MEDIA_TYPES,
  PROGRESS_UNITS,
  type ConnectionKind,
  type MediaStatus,
  type MediaType,
  type ProgressUnit,
  type RevisitEntry,
  type ScrapbookKind,
  type ScrapbookMoment,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';
import {
  computeWeightedRubricScore,
  dateOnly,
  findEraForWorld,
  formatMinutes,
  formatRating,
  getConnectedUniverse,
  getConnectionsFor,
  getRubricForType,
  isSafeMediaUrl,
  splitList,
  uid,
} from '../lib/core';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import { PosterArt } from './PosterArt';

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

  // Custom poster override state
  const [editingPoster, setEditingPoster] = useState(false);
  const [posterUrlDraft, setPosterUrlDraft] = useState(world.poster || '');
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
  const [releaseDate, setReleaseDate] = useState(world.releaseDate);
  const [note, setNote] = useState(world.note);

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
    world.progressTotal !== null ||
    ['TV', 'Anime', 'Manga', 'Comic', 'Podcast', 'Book', 'Music', 'Audiobook'].includes(world.type);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${world.title} dossier`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[var(--vb-border-strong)] bg-[var(--vb-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dossier Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--vb-border)] px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--vb-muted)]">
              Living Dossier · {world.type}
              {world.year ? ` · ${world.year}` : ''}
              {world.creator ? ` · ${world.creator}` : ''}
            </p>
            <h2 className="font-display truncate text-2xl font-semibold text-[var(--vb-text)]">{world.title}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className={`p-2 border transition-colors ${
                world.hallOfFame
                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'border-[var(--vb-border)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <Crown className="h-4 w-4" />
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
                  : 'border-[var(--vb-border)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '8px' }}
            >
              <Heart className="h-4 w-4" fill={world.favorite ? 'currentColor' : 'none'} />
            </button>
            <button
              onClick={onClose}
              aria-label="Close dossier"
              className="p-2 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--vb-border)] px-6 py-2">
          {(
            [
              ['overview', 'Overview'],
              ['scrapbook', `Scrapbook (${scrapbookMoments.length})`],
              ['connections', `Connected (${directConnections.length})`],
              ['chronicle', `Chronicle (${worldSessions.length})`],
              ['edit', 'Edit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-[var(--vb-accent)] text-[var(--vb-accent-fg)]'
                  : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Dossier Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[200px_1fr]">
              <div className="space-y-4">
                <PosterArt
                  src={world.poster}
                  title={world.title}
                  type={world.type}
                  year={world.year}
                  className="aspect-[2/3] w-full overflow-hidden border border-[var(--vb-border)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPosterUrlDraft(world.poster || '');
                    setEditingPoster((v) => !v);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] py-1.5 text-xs font-medium text-[var(--vb-muted)] hover:border-[var(--vb-accent)] hover:text-[var(--vb-text)]"
                  style={{ borderRadius: '8px' }}
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Custom cover art
                </button>
                {editingPoster && (
                  <div
                    className="space-y-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] p-2.5"
                    style={{ borderRadius: '8px' }}
                  >
                    <input
                      type="url"
                      value={posterUrlDraft}
                      onChange={(e) => setPosterUrlDraft(e.target.value)}
                      placeholder="Paste poster URL…"
                      className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2 py-1.5 text-[11px] text-[var(--vb-text)]"
                      style={{ borderRadius: '6px' }}
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveWorld({
                            id: world.id,
                            title: world.title,
                            type: world.type,
                            poster: posterUrlDraft.trim(),
                          });
                          setEditingPoster(false);
                        }}
                        className="flex-1 bg-[var(--vb-accent)] py-1 text-[11px] font-semibold text-[var(--vb-accent-fg)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Apply URL
                      </button>
                      <button
                        type="button"
                        onClick={() => posterFileRef.current?.click()}
                        className="flex-1 border border-[var(--vb-border-strong)] py-1 text-[11px] text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                        style={{ borderRadius: '6px' }}
                      >
                        Upload file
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
                {world.externalUrl && (
                  <a
                    href={world.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 border border-[var(--vb-border-strong)] py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    Source reference <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3" style={{ borderRadius: '8px' }}>
                    <p className="text-[11px] text-[var(--vb-muted)]">Status</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--vb-text)]">{world.status}</p>
                  </div>
                  <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3" style={{ borderRadius: '8px' }}>
                    <p className="text-[11px] text-[var(--vb-muted)]">Rating</p>
                    <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--vb-text)]">
                      {formatRating(world.rating, ratingScale)}
                    </p>
                  </div>
                  <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3" style={{ borderRadius: '8px' }}>
                    <p className="text-[11px] text-[var(--vb-muted)]">Progress</p>
                    <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--vb-text)]">
                      {world.progressCurrent !== null && world.progressTotal
                        ? `${world.progressCurrent}/${world.progressTotal} ${world.progressUnit}`
                        : `${world.progress}%`}
                    </p>
                  </div>
                  <div className="border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3" style={{ borderRadius: '8px' }}>
                    <p className="text-[11px] text-[var(--vb-muted)]">Logged time</p>
                    <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--vb-text)]">
                      {formatMinutes(totalLoggedMinutes)}
                    </p>
                  </div>
                </div>

                {world.description && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[var(--vb-muted)]">Synopsis</p>
                    <p className="text-sm leading-relaxed text-[var(--vb-text)]/90">{world.description}</p>
                  </div>
                )}

                {world.note && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[var(--vb-accent)]">Personal reflection</p>
                    <p className="text-sm leading-relaxed text-[var(--vb-text)]">“{world.note}”</p>
                  </div>
                )}

                {world.memorableQuote && (
                  <div className="space-y-1 border-t border-[var(--vb-border)] pt-3">
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vb-accent)]">
                      <Quote className="h-3.5 w-3.5" /> Stamped memory
                    </p>
                    <p className="font-display text-sm italic leading-relaxed text-[var(--vb-text)]">
                      “{world.memorableQuote}”
                    </p>
                  </div>
                )}

                <div className="space-y-1.5 border-t border-[var(--vb-border)] pt-4 text-xs text-[var(--vb-muted)]">
                  {world.genre && <p>Genres: <span className="text-[var(--vb-text)]">{world.genre}</span></p>}
                  {world.moods && world.moods.length > 0 && (
                    <p>Stamped moods: <span className="text-[var(--vb-accent)]">{world.moods.join(' · ')}</span></p>
                  )}
                  {splitList(world.shelves).length > 0 && (
                    <p>Shelves: <span className="text-[var(--vb-text)]">{splitList(world.shelves).join(' · ')}</span></p>
                  )}
                  {splitList(world.tags).length > 0 && (
                    <p>Personal tags: <span className="text-[var(--vb-text)]">{splitList(world.tags).join(' · ')}</span></p>
                  )}
                  {world.withWho && (
                    <p className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
                      <span>Companion / Recommended by: <span className="text-[var(--vb-text)]">{world.withWho}</span></span>
                    </p>
                  )}
                  {world.revisits && world.revisits.length > 0 && (
                    <p>
                      Revisits logged:{' '}
                      <span className="font-mono-num text-[var(--vb-accent)]">
                        {world.revisits.length} {world.revisits.length === 1 ? 'return run' : 'return runs'}
                      </span>
                    </p>
                  )}
                  {matchedEra && (
                    <p className="inline-flex items-center gap-1.5">
                      <BookMarked className="h-3.5 w-3.5" style={{ color: matchedEra.accentColor }} />
                      <span>
                        Life Era: <span className="font-medium text-[var(--vb-text)]">{matchedEra.title}</span>
                      </span>
                    </p>
                  )}
                  {world.releaseDate && (
                    <p>Release date: <span className="font-mono-num text-[var(--vb-text)]">{world.releaseDate}</span></p>
                  )}
                </div>

                {/* Weighted Rating Rubric Breakdown & Scorer */}
                <div
                  className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4"
                  style={{ borderRadius: '10px' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-[var(--vb-accent)]" />
                      <p className="text-xs font-semibold text-[var(--vb-text)]">
                        {world.type} Rating Rubric
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingRubric((v) => !v)}
                      className="text-xs font-medium text-[var(--vb-accent)] hover:underline whitespace-nowrap"
                    >
                      {editingRubric ? 'Close rubric' : world.rubricScores ? 'Adjust rubric' : 'Score with rubric'}
                    </button>
                  </div>

                  {!editingRubric ? (
                    world.rubricScores && Object.keys(world.rubricScores).length > 0 ? (
                      <div className="space-y-2">
                        {rubricCriteria.map((c) => {
                          const val = world.rubricScores?.[c.id];
                          if (typeof val !== 'number') return null;
                          return (
                            <div key={c.id} className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[var(--vb-muted)]">
                                  {c.label} <span className="font-mono-num opacity-70">({c.weight}×)</span>
                                </span>
                                <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                                  {val.toFixed(1)}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden bg-[var(--vb-border)]" style={{ borderRadius: '3px' }}>
                                <div
                                  className="h-full bg-[var(--vb-accent)]"
                                  style={{ width: `${Math.max(4, Math.min(100, val * 10))}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--vb-muted)]">
                        Break your rating down by {rubricCriteria.map((c) => c.label).slice(0, 3).join(', ')}—automatically weighted to compute your final score.
                      </p>
                    )
                  ) : (
                    <div className="space-y-3 pt-1">
                      {rubricCriteria.map((c) => {
                        const val = rubricDraft[c.id] ?? 8;
                        return (
                          <div key={c.id} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-[var(--vb-text)]">
                                {c.label} <span className="font-mono-num text-[var(--vb-muted)]">({c.weight}×)</span>
                              </span>
                              <span className="font-mono-num font-semibold text-[var(--vb-accent)]">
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
                      <div className="flex items-center justify-between border-t border-[var(--vb-border)] pt-2.5">
                        <span className="text-xs text-[var(--vb-muted)]">
                          Weighted result:{' '}
                          <strong className="font-mono-num text-[var(--vb-accent)]">
                            {computedDraftScore !== null ? formatRating(computedDraftScore, ratingScale) : '—'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleSaveRubricScores}
                          className="bg-[var(--vb-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--vb-accent-fg)]"
                          style={{ borderRadius: '6px' }}
                        >
                          Apply weighted score
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Episode / Chapter / Issue Tile Grid */}
                {supportsUnitGrid && (
                  <div
                    className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Grid3x3 className="h-4 w-4 text-[var(--vb-accent)]" />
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
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    onClick={() => setTab('chronicle')}
                    className="inline-flex items-center gap-1.5 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Clock className="h-3.5 w-3.5" /> Log session
                  </button>
                  {onStartTimer && (
                    <button
                      onClick={() => {
                        onStartTimer(world);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                      style={{ borderRadius: '8px' }}
                    >
                      <Timer className="h-3.5 w-3.5 text-[var(--vb-accent)]" /> Live timer
                    </button>
                  )}
                  <button
                    onClick={() => setTab('connections')}
                    className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Link2 className="h-3.5 w-3.5" /> Connected worlds ({directConnections.length})
                  </button>
                  <button
                    onClick={() => setTab('edit')}
                    className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] px-4 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                    style={{ borderRadius: '8px' }}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit details
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'scrapbook' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-semibold text-[var(--vb-text)]">Scene Scrapbook & Quote Drawer</h3>
                <p className="text-xs text-[var(--vb-muted)]">
                  Keep your favorite screenshots, manga panels, book-page photos, unforgettable quotes, or soundtrack links right inside this world’s vault.
                </p>
              </div>

              {/* Add Moment Form */}
              <form
                onSubmit={handleAddScrapbookMoment}
                className="space-y-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4"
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

              {/* Saved Moments Gallery */}
              {scrapbookMoments.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--vb-muted)]">
                  Your Scrapbook for {world.title} is empty. Save a favorite frame, quote, or soundtrack link above—it lives permanently in your local vault.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {scrapbookMoments.map((m) => {
                    const imgSrc = m.imageDataUrl || (m.kind === 'still' ? m.mediaUrl : undefined);
                    const safeImg = imgSrc && isSafeMediaUrl(imgSrc) ? imgSrc : undefined;
                    const safeLink = m.mediaUrl && isSafeMediaUrl(m.mediaUrl) ? m.mediaUrl : undefined;
                    const isDirectAudio =
                      m.kind === 'audio' && safeLink && /\.(mp3|ogg|wav|m4a|flac)(\?.*)?$/i.test(safeLink);

                    return (
                      <article
                        key={m.id}
                        className={`flex flex-col justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4 ${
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
                                className="max-h-72 w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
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

                          {m.kind === 'audio' && safeLink && !isDirectAudio && (
                            <a
                              href={safeLink}
                              target="_blank"
                              rel="noreferrer"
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

              {/* Lightbox Preview */}
              {lightboxImage && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6 backdrop-blur-sm"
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
            </div>
          )}

          {tab === 'connections' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--vb-text)]">Connected Worlds</h3>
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
                className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4 sm:grid-cols-3"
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
                  <p className="py-6 text-center text-sm text-[var(--vb-muted)]">
                    No explicit connections yet. Link another saved world above to weave your universe together.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {directConnections.map(({ target, label }) => (
                      <div
                        key={target.id}
                        className="flex items-center justify-between gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3.5"
                        style={{ borderRadius: '8px' }}
                      >
                        <button onClick={() => onSelectWorld(target)} className="min-w-0 text-left">
                          <p className="text-[11px] font-medium text-[var(--vb-accent)]">{label}</p>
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
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {universeCluster.map((node) => (
                      <button
                        key={node.id}
                        onClick={() => onSelectWorld(node)}
                        className="flex items-center justify-between border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-3.5 text-left hover:border-[var(--vb-accent)]"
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
            <div className="space-y-6">
              <form
                onSubmit={handleAddSession}
                className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4 sm:grid-cols-4"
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
                <label className="space-y-1 text-xs text-[var(--vb-muted)]">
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
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full bg-[var(--vb-accent)] py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                    style={{ borderRadius: '6px' }}
                  >
                    Record session
                  </button>
                </div>
              </form>

              {worldSessions.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--vb-muted)]">
                  No recorded sessions for this world yet. Logged time appears in Insights and Overview.
                </p>
              ) : (
                <div className="divide-y divide-[var(--vb-border)] border border-[var(--vb-border)]" style={{ borderRadius: '8px' }}>
                  {worldSessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono-num font-semibold text-[var(--vb-text)]">
                          {dateOnly(s.at)}
                        </span>
                        <span className="mx-2 text-[var(--vb-muted)]">·</span>
                        <span className="font-mono-num text-[var(--vb-accent)]">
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
              {/* Rewatch / Replay / Reread Runs */}
              <div className="space-y-4 border-t border-[var(--vb-border)] pt-6">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--vb-text)]">
                    <Repeat className="h-4 w-4 text-[var(--vb-accent)]" /> Rewatch, Replay & Reread Runs
                  </h3>
                  <p className="text-xs text-[var(--vb-muted)]">
                    Keep every return journey across the years—who you experienced it with and how it felt this time.
                  </p>
                </div>

                <form
                  onSubmit={handleAddRevisit}
                  className="grid grid-cols-1 gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] p-4 sm:grid-cols-2"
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
                            <span className="font-mono-num font-semibold text-[var(--vb-accent)]">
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
            </div>
          )}

          {tab === 'edit' && (
            <form onSubmit={handleSaveEdit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                      {s}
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
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
                  style={{ borderRadius: '8px' }}
                />
              </label>

              <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[var(--vb-text)]">
                <input
                  type="checkbox"
                  checked={favorite}
                  onChange={(e) => setFavorite(e.target.checked)}
                />
                <span>Keep close to heart (favorite)</span>
              </label>

              <div className="sm:col-span-2 flex items-center justify-between gap-3 border-t border-[var(--vb-border)] pt-4">
                <button
                  type="button"
                  onClick={() => onDeleteWorld(world.id)}
                  className="inline-flex items-center gap-1.5 border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
                  style={{ borderRadius: '8px' }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete world
                </button>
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
    </div>
  );
};
