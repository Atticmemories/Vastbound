import React, { useMemo, useState } from 'react';
import { FolderPlus, Layers, Plus } from 'lucide-react';
import { splitList } from '../lib/core';
import type { VastboundState, WorldItem } from '../types/vastbound';
import { PosterArt } from './PosterArt';

interface ShelvesPageProps {
  state: VastboundState;
  onOpenWorld: (world: WorldItem) => void;
  onAssignShelf: (worldId: string, shelfName: string) => void;
}

export const ShelvesPage: React.FC<ShelvesPageProps> = ({ state, onOpenWorld, onAssignShelf }) => {
  const [newShelfName, setNewShelfName] = useState('');
  const [selectedWorldForNewShelf, setSelectedWorldForNewShelf] = useState('');
  const [activeShelf, setActiveShelf] = useState<string>('ALL');

  const shelfMap = useMemo(() => {
    const map = new Map<string, WorldItem[]>();
    for (const item of state.items) {
      for (const s of splitList(item.shelves)) {
        const list = map.get(s) || [];
        list.push(item);
        map.set(s, list);
      }
    }
    return map;
  }, [state.items]);

  const shelfEntries = useMemo(
    () => Array.from(shelfMap.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])),
    [shelfMap]
  );

  const unshelved = useMemo(
    () => state.items.filter((i) => splitList(i.shelves).length === 0),
    [state.items]
  );

  const handleCreateShelf = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newShelfName.trim();
    if (!clean || !selectedWorldForNewShelf) return;
    onAssignShelf(selectedWorldForNewShelf, clean);
    setNewShelfName('');
    setActiveShelf(clean);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--vb-text)]">
            {state.settings.conceptLabels?.shelves?.trim() || 'My Shelves'}
          </h1>
          <p className="mt-1 text-sm text-[var(--vb-muted)]">
            {state.settings.conceptTaglines?.shelves?.trim() ||
              'Curate personal collections freely—any world can live across multiple shelves at once.'}
          </p>
        </div>
        <p className="font-mono-num text-xs text-[var(--vb-muted)]">
          {shelfEntries.length} custom {shelfEntries.length === 1 ? 'shelf' : 'shelves'} · {unshelved.length} unshelved
        </p>
      </div>

      {/* Multi-Poster Shelf Collage Overview Cards */}
      {shelfEntries.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shelfEntries.map(([name, worlds]) => {
            const active = activeShelf === name;
            const collage = worlds.slice(0, 4);
            return (
              <button
                key={name}
                onClick={() => setActiveShelf(active ? 'ALL' : name)}
                className={`group flex flex-col overflow-hidden border bg-[var(--vb-surface)] text-left transition-all ${
                  active
                    ? 'border-[var(--vb-accent)]'
                    : 'border-[var(--vb-border)] hover:border-[var(--vb-border-strong)]'
                }`}
                style={{ borderRadius: 'var(--vb-radius)' }}
              >
                <div className="grid h-28 w-full grid-cols-4 gap-0.5 bg-[var(--vb-surface-2)] overflow-hidden">
                  {Array.from({ length: 4 }).map((_, idx) => {
                    const w = collage[idx];
                    return w ? (
                      <PosterArt
                        key={w.id}
                        src={w.poster}
                        title={w.title}
                        type={w.type}
                        year={w.year}
                        className="h-full w-full"
                        compact
                      />
                    ) : (
                      <div key={idx} className="h-full w-full bg-[var(--vb-surface-2)]/70" />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-semibold text-[var(--vb-text)]">{name}</p>
                    <p className="font-mono-num text-xs text-[var(--vb-muted)]">
                      {worlds.length} {worlds.length === 1 ? 'world' : 'worlds'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--vb-accent)]">
                    {active ? 'Showing' : 'Filter'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Create / Assign Shelf Bar */}
      <form
        onSubmit={handleCreateShelf}
        className="flex flex-wrap items-end gap-3 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-4"
        style={{ borderRadius: 'var(--vb-radius)' }}
      >
        <label className="flex-1 min-w-[200px] space-y-1 text-xs text-[var(--vb-muted)]">
          <span>New or existing shelf name</span>
          <input
            type="text"
            value={newShelfName}
            onChange={(e) => setNewShelfName(e.target.value)}
            placeholder="e.g. Rainy Autumn Worlds, Co-op Nights, 10/10 Canon"
            className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)] focus:border-[var(--vb-accent)] focus:outline-none"
            style={{ borderRadius: '8px' }}
          />
        </label>
        <label className="flex-1 min-w-[200px] space-y-1 text-xs text-[var(--vb-muted)]">
          <span>Place world on shelf</span>
          <select
            value={selectedWorldForNewShelf}
            onChange={(e) => setSelectedWorldForNewShelf(e.target.value)}
            className="w-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2 text-sm text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="">Choose a world from your library…</option>
            {state.items.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} ({w.type})
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={!newShelfName.trim() || !selectedWorldForNewShelf}
          className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)] disabled:opacity-40 whitespace-nowrap"
          style={{ borderRadius: '8px' }}
        >
          <FolderPlus className="h-4 w-4" /> Add to shelf
        </button>
      </form>

      {/* Expanded Shelf Contents */}
      {shelfEntries.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-2 border border-dashed border-[var(--vb-border-strong)] py-14 text-center"
          style={{ borderRadius: 'var(--vb-radius)' }}
        >
          <Layers className="h-7 w-7 text-[var(--vb-muted)]" />
          <p className="font-display text-lg text-[var(--vb-text)]">No custom shelves yet</p>
          <p className="text-sm text-[var(--vb-muted)]">
            Create your first collection above or assign shelves inside any world’s Living Dossier.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {shelfEntries
            .filter(([name]) => activeShelf === 'ALL' || activeShelf === name)
            .map(([shelfName, worlds]) => (
              <section key={shelfName} className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-[var(--vb-border)] pb-2">
                  <h2 className="font-display text-xl font-semibold text-[var(--vb-text)]">{shelfName}</h2>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-xs text-[var(--vb-muted)]">
                      {worlds.length} {worlds.length === 1 ? 'world' : 'worlds'}
                    </span>
                    {activeShelf !== 'ALL' && (
                      <button
                        onClick={() => setActiveShelf('ALL')}
                        className="text-xs text-[var(--vb-accent)] hover:underline"
                      >
                        Show all shelves
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
                  {worlds.map((world) => (
                    <button
                      key={world.id}
                      onClick={() => onOpenWorld(world)}
                      className="group flex flex-col text-left"
                    >
                      <div
                        className="aspect-[2/3] w-full overflow-hidden bg-[var(--vb-surface)] transition-transform duration-200 group-hover:-translate-y-1"
                        style={{
                          borderRadius: 'var(--vb-radius)',
                          boxShadow: '0 8px 22px rgba(0,0,0,0.24)',
                        }}
                      >
                        <PosterArt
                          src={world.poster}
                          title={world.title}
                          type={world.type}
                          year={world.year}
                          className="h-full w-full"
                        />
                      </div>
                      <p className="mt-2 truncate text-sm font-semibold text-[var(--vb-text)] group-hover:text-[var(--vb-accent)]">
                        {world.title}
                      </p>
                      <p className="text-xs text-[var(--vb-muted)]">
                        {world.type} · {world.status}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}

      {unshelved.length > 0 && activeShelf === 'ALL' && (
        <section className="space-y-3 pt-2">
          <div className="flex items-baseline justify-between border-b border-[var(--vb-border)] pb-2">
            <h2 className="font-display text-lg font-semibold text-[var(--vb-muted)]">Unshelved worlds</h2>
            <span className="font-mono-num text-xs text-[var(--vb-muted)]">{unshelved.length}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unshelved.map((w) => (
              <button
                key={w.id}
                onClick={() => onOpenWorld(w)}
                className="inline-flex items-center gap-1.5 border border-[var(--vb-border)] bg-[var(--vb-surface)] px-3 py-1.5 text-xs text-[var(--vb-text)] hover:border-[var(--vb-accent)]"
                style={{ borderRadius: '6px' }}
              >
                <Plus className="h-3 w-3 text-[var(--vb-accent)]" /> {w.title}
                <span className="text-[var(--vb-muted)]">· {w.type}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
