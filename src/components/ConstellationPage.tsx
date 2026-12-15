import React, { useMemo, useRef, useState } from 'react';
import {
  Link2,
  Maximize2,
  Network,
  Sparkles,
  Unlink,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CONNECTION_KINDS,
  MEDIA_TYPES,
  type ConnectionKind,
  type MediaType,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';
import { getConnectionsFor } from '../lib/core';
import { PosterArt } from './PosterArt';

interface ConstellationPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onLinkWorlds: (fromId: string, toId: string, kind: ConnectionKind) => void;
  onUnlinkWorlds: (aId: string, bId: string) => void;
}

const TYPE_COLOR: Record<MediaType, string> = {
  Movie: '#f5b858',
  TV: '#6bb8f0',
  Anime: '#df8aa5',
  Manga: '#f08a6b',
  Game: '#7cc692',
  Book: '#c8a7ff',
  Comic: '#f2cb63',
  Music: '#6bd9cc',
  Podcast: '#a4b4d4',
  Audiobook: '#d9a480',
};

interface PositionedNode {
  item: WorldItem;
  x: number;
  y: number;
  degree: number;
}

interface EdgeItem {
  id: string;
  from: PositionedNode;
  to: PositionedNode;
  label: string;
}

export const ConstellationPage: React.FC<ConstellationPageProps> = ({
  state,
  onOpenWorld,
  onLinkWorlds,
  onUnlinkWorlds,
}) => {
  const [filterType, setFilterType] = useState<MediaType | 'All'>('All');
  const [connectedOnly, setConnectedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [linkKind, setLinkKind] = useState<ConnectionKind>('companion');

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const { nodes, edges, totalLinkCount } = useMemo(() => {
    const degreeMap = new Map<string, number>();
    for (const item of state.items) {
      degreeMap.set(item.id, getConnectionsFor(state, item.id).length);
    }

    const filtered = state.items.filter((item) => {
      if (filterType !== 'All' && item.type !== filterType) return false;
      if (connectedOnly && (degreeMap.get(item.id) || 0) === 0) return false;
      return true;
    });

    // Deterministic orbital layout: connected hubs closer to zenith center, grouped subtly by medium angle
    const cx = 480;
    const cy = 290;
    const byType = new Map<MediaType, WorldItem[]>();
    for (const it of filtered) {
      if (!byType.has(it.type)) byType.set(it.type, []);
      byType.get(it.type)!.push(it);
    }

    const positioned: PositionedNode[] = [];
    const activeTypes = [...byType.keys()];
    const sectorStep = activeTypes.length > 0 ? (Math.PI * 2) / activeTypes.length : Math.PI * 2;

    activeTypes.forEach((t, tIdx) => {
      const group = byType.get(t)!;
      const baseAngle = tIdx * sectorStep - Math.PI / 2;
      group.forEach((item, i) => {
        const degree = degreeMap.get(item.id) || 0;
        const spread = group.length > 1 ? ((i / (group.length - 1)) - 0.5) * Math.min(0.95, sectorStep * 0.72) : 0;
        const angle = baseAngle + spread;
        const ring = degree > 0 ? 115 + (i % 2) * 58 : 195 + (i % 3) * 44;
        const x = Math.round(cx + Math.cos(angle) * ring * 1.32);
        const y = Math.round(cy + Math.sin(angle) * ring * 0.88);
        positioned.push({ item, x, y, degree });
      });
    });

    const nodeById = new Map(positioned.map((n) => [n.item.id, n]));
    const builtEdges: EdgeItem[] = [];
    const seenPairs = new Set<string>();

    for (const item of filtered) {
      for (const conn of item.connections) {
        const pairKey = [item.id, conn.targetId].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        const from = nodeById.get(item.id);
        const to = nodeById.get(conn.targetId);
        if (!from || !to) continue;
        seenPairs.add(pairKey);
        builtEdges.push({
          id: pairKey,
          from,
          to,
          label: CONNECTION_KINDS[conn.kind]?.label || conn.kind,
        });
      }
    }

    return { nodes: positioned, edges: builtEdges, totalLinkCount: builtEdges.length };
  }, [state, filterType, connectedOnly]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.item.id === selectedId) || null,
    [nodes, selectedId]
  );

  const selectedConnections = useMemo(
    () => (selectedNode ? getConnectionsFor(state, selectedNode.item.id) : []),
    [state, selectedNode]
  );

  const highlightedIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode.item.id);
    for (const c of selectedConnections) set.add(c.target.id);
    return set;
  }, [selectedNode, selectedConnections]);

  const handleNodeClick = (node: PositionedNode) => {
    if (linkingFromId) {
      if (linkingFromId !== node.item.id) {
        onLinkWorlds(linkingFromId, node.item.id, linkKind);
      }
      setLinkingFromId(null);
      setSelectedId(node.item.id);
      return;
    }
    setSelectedId(node.item.id);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.ox + (e.clientX - dragRef.current.sx),
      y: dragRef.current.oy + (e.clientY - dragRef.current.sy),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            Universe Constellation
          </h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            Interactive star-map of your worlds and explicit links across movies, games, anime, books, and more.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter constellation by format"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as MediaType | 'All')}
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="All">All formats ({state.items.length})</option>
            {MEDIA_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            onClick={() => setConnectedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              connectedOnly
                ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '8px' }}
          >
            <Network className="h-3.5 w-3.5" />
            Connected only
          </button>

          <div
            className="flex items-center gap-1 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-1"
            style={{ borderRadius: '8px' }}
          >
            <button
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num px-1.5 text-[11px] text-[var(--vb-muted)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(1.9, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset view"
              className="p-1.5 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {linkingFromId && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] px-4 py-3 text-xs"
          style={{ borderRadius: '8px' }}
        >
          <span className="font-medium text-[var(--vb-text)]">
            Linking from <strong>{state.items.find((i) => i.id === linkingFromId)?.title}</strong> — click any target
            star on the map to connect them.
          </span>
          <div className="flex items-center gap-2">
            <select
              value={linkKind}
              onChange={(e) => setLinkKind(e.target.value as ConnectionKind)}
              className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-2.5 py-1 text-xs text-[var(--vb-text)]"
              style={{ borderRadius: '6px' }}
            >
              {(Object.keys(CONNECTION_KINDS) as ConnectionKind[]).map((k) => (
                <option key={k} value={k}>
                  {CONNECTION_KINDS[k].label}
                </option>
              ))}
            </select>
            <button
              onClick={() => setLinkingFromId(null)}
              className="text-xs font-medium text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        {/* Interactive Pan & Zoom Star-Map Stage */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="relative h-[540px] w-full cursor-grab overflow-hidden border border-[var(--vb-border)] bg-[#090c12] active:cursor-grabbing select-none"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {/* Ambient orbital backdrop guides */}
          <svg
            viewBox="0 0 960 580"
            className="h-full w-full"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: dragRef.current.active ? 'none' : 'transform 180ms ease-out',
            }}
          >
            <defs>
              <radialGradient id="constellation-zenith" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="rgba(217,164,65,0.12)" />
                <stop offset="100%" stopColor="rgba(9,12,18,0)" />
              </radialGradient>
            </defs>

            <rect width="960" height="580" fill="url(#constellation-zenith)" />

            {/* Subtle astrolabe orbit rings */}
            <ellipse cx="480" cy="290" rx="152" ry="102" fill="none" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 8" />
            <ellipse cx="480" cy="290" rx="260" ry="175" fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="2 10" />
            <ellipse cx="480" cy="290" rx="370" ry="245" fill="none" stroke="rgba(255,255,255,0.04)" />

            {/* Connection Arcs */}
            {edges.map((edge) => {
              const isHighlighted =
                selectedNode &&
                (edge.from.item.id === selectedNode.item.id || edge.to.item.id === selectedNode.item.id);
              const mx = (edge.from.x + edge.to.x) / 2;
              const my = (edge.from.y + edge.to.y) / 2 - 22;
              return (
                <g key={edge.id}>
                  <path
                    d={`M ${edge.from.x} ${edge.from.y} Q ${mx} ${my} ${edge.to.x} ${edge.to.y}`}
                    fill="none"
                    stroke={isHighlighted ? 'var(--vb-accent)' : 'rgba(255,255,255,0.28)'}
                    strokeWidth={isHighlighted ? 2.2 : 1.15}
                    strokeDasharray={isHighlighted ? undefined : '5 5'}
                  />
                  <text
                    x={mx}
                    y={my + 6}
                    textAnchor="middle"
                    fill={isHighlighted ? '#f5d487' : 'rgba(255,255,255,0.45)'}
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}

            {/* Star Nodes */}
            {nodes.map((node) => {
              const color = TYPE_COLOR[node.item.type] || '#d9a441';
              const isSelected = selectedNode?.item.id === node.item.id;
              const isRelated = highlightedIds.has(node.item.id);
              const dimmed = selectedNode && !isRelated;
              const r = isSelected ? 15 : node.degree > 0 ? 11.5 : 8.5;

              return (
                <g
                  key={node.item.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  opacity={dimmed ? 0.28 : 1}
                  className="cursor-pointer"
                  onClick={() => handleNodeClick(node)}
                >
                  {(isSelected || node.degree > 0) && (
                    <circle r={r + 8} fill={color} opacity={isSelected ? 0.25 : 0.12} />
                  )}
                  <circle
                    r={r}
                    fill="#111622"
                    stroke={color}
                    strokeWidth={isSelected ? 2.8 : 1.8}
                  />
                  <circle r={isSelected ? 4.5 : 3.2} fill={color} />
                  <text
                    y={r + 15}
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#d2d7e2'}
                    fontSize={isSelected ? '12' : '10.5'}
                    fontWeight={isSelected ? '600' : '500'}
                  >
                    {node.item.title.length > 22 ? `${node.item.title.slice(0, 21)}…` : node.item.title}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Bottom-left Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 bg-black/55 px-3 py-1.5 font-mono-num text-[10px] text-white/70 backdrop-blur-xs" style={{ borderRadius: '6px' }}>
            <span>{nodes.length} stars</span>
            <span>·</span>
            <span>{totalLinkCount} links</span>
            <span>·</span>
            <span>Drag to pan · Click any star to inspect</span>
          </div>
        </div>

        {/* Right Inspector Sidebar */}
        <aside
          className="flex flex-col justify-between gap-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-5"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          {selectedNode ? (
            <div className="space-y-4">
              <div className="flex gap-3.5">
                <PosterArt
                  src={selectedNode.item.poster}
                  title={selectedNode.item.title}
                  type={selectedNode.item.type}
                  year={selectedNode.item.year}
                  className="h-24 w-16 shrink-0 overflow-hidden"
                  compact
                />
                <div className="min-w-0 space-y-1">
                  <p
                    className="font-mono-num text-[10px] font-semibold tracking-[0.16em] uppercase"
                    style={{ color: TYPE_COLOR[selectedNode.item.type] }}
                  >
                    {selectedNode.item.type} · {selectedNode.item.status}
                  </p>
                  <h2 className="font-display text-xl font-semibold text-[var(--vb-text)] leading-tight">
                    {selectedNode.item.title}
                  </h2>
                  <p className="text-xs text-[var(--vb-muted)]">
                    {selectedNode.item.creator || selectedNode.item.genre || 'In your archive'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onOpenWorld(selectedNode.item)}
                  className="flex-1 bg-[var(--vb-accent)] px-3 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] whitespace-nowrap"
                  style={{ borderRadius: '8px' }}
                >
                  Open Living Dossier
                </button>
                <button
                  onClick={() => setLinkingFromId(selectedNode.item.id)}
                  className="inline-flex items-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs font-medium text-[var(--vb-text)] hover:border-[var(--vb-accent)] whitespace-nowrap"
                  style={{ borderRadius: '8px' }}
                >
                  <Link2 className="h-3.5 w-3.5" /> Link star
                </button>
              </div>

              <div className="space-y-2 border-t border-[var(--vb-border)] pt-3">
                <p className="font-mono-num text-[10px] tracking-[0.14em] text-[var(--vb-muted)] uppercase">
                  Connected Worlds ({selectedConnections.length})
                </p>
                {selectedConnections.length === 0 ? (
                  <p className="text-xs text-[var(--vb-muted)]">
                    No direct links yet. Click <strong>Link star</strong> above and pick another world on the map to
                    connect franchises, adaptations, or thematic companions.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedConnections.map((c) => (
                      <div
                        key={c.target.id}
                        className="flex items-center justify-between gap-2 border border-[var(--vb-border)] bg-[var(--vb-surface-2)] px-3 py-2 text-xs"
                        style={{ borderRadius: '6px' }}
                      >
                        <button
                          onClick={() => setSelectedId(c.target.id)}
                          className="min-w-0 text-left"
                        >
                          <p className="truncate font-semibold text-[var(--vb-text)] hover:text-[var(--vb-accent)]">
                            {c.target.title}
                          </p>
                          <p className="text-[11px] text-[var(--vb-muted)]">
                            {c.label} · {c.target.type}
                          </p>
                        </button>
                        <button
                          onClick={() => onUnlinkWorlds(selectedNode.item.id, c.target.id)}
                          aria-label={`Unlink ${c.target.title}`}
                          className="p-1 text-[var(--vb-muted)] hover:text-red-400"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 py-6 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-[var(--vb-accent)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--vb-text)]">
                Explore your cross-media web
              </h2>
              <p className="text-xs leading-relaxed text-[var(--vb-muted)]">
                Select any star on the map to trace sequels, adaptations, and companions—or click{' '}
                <strong>Link star</strong> to weave new connections visually.
              </p>
            </div>
          )}

          {/* Color Key */}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-[var(--vb-border)] pt-3 text-[11px] text-[var(--vb-muted)]">
            {MEDIA_TYPES.slice(0, 8).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: TYPE_COLOR[t] }} />
                {t}
              </span>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
