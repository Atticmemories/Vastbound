import React, { useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import { findMatchingWorldItem } from '../lib/core';
import type { ImportPreviewReport, ParsedImportCandidate } from '../lib/importers';
import { HelpTip } from './HelpTip';
import type { VastboundState } from '../types/vastbound';

interface ProfileImportCardProps {
  state: VastboundState;
  onPreviewReady: (report: ImportPreviewReport) => void;
  onNotify: (ok: boolean, text: string) => void;
}

type ProfileSource = 'auto' | 'anilist' | 'kitsu' | 'mal' | 'letterboxd' | 'goodreads';

const SOURCE_OPTIONS: Array<{
  id: ProfileSource;
  label: string;
  placeholder: string;
  hint: string;
  supportsKinds?: boolean;
}> = [
  {
    id: 'auto',
    label: 'Auto-detect URL',
    placeholder: 'Paste a profile link (AniList, Kitsu, MAL, Letterboxd, or Goodreads)…',
    hint: 'Paste your public profile URL and we automatically detect the tracker.',
    supportsKinds: true,
  },
  {
    id: 'anilist',
    label: 'AniList',
    placeholder: 'Username or https://anilist.co/user/yourname',
    hint: 'Pulls your public AniList Anime & Manga lists with scores, progress, and posters.',
    supportsKinds: true,
  },
  {
    id: 'kitsu',
    label: 'Kitsu',
    placeholder: 'Username or https://kitsu.io/users/yourname',
    hint: 'Pulls your public Kitsu Anime & Manga libraries (no password needed).',
    supportsKinds: true,
  },
  {
    id: 'mal',
    label: 'MyAnimeList',
    placeholder: 'Username or https://myanimelist.net/profile/yourname',
    hint: 'Pulls public MAL Anime & Manga lists via MAL public JSON / Jikan fallback.',
    supportsKinds: true,
  },
  {
    id: 'letterboxd',
    label: 'Letterboxd RSS',
    placeholder: 'Username or https://letterboxd.com/yourname',
    hint: 'Imports your recent watched films and ratings from your public Letterboxd RSS feed.',
  },
  {
    id: 'goodreads',
    label: 'Goodreads RSS',
    placeholder: 'https://www.goodreads.com/user/show/123456-name or numeric ID',
    hint: 'Imports up to 100 recent books from your public Goodreads shelves RSS feed.',
  },
];

export const ProfileImportCard: React.FC<ProfileImportCardProps> = ({
  state,
  onPreviewReady,
  onNotify,
}) => {
  const [source, setSource] = useState<ProfileSource>('auto');
  const [input, setInput] = useState('');
  const [kinds, setKinds] = useState<'both' | 'anime' | 'manga'>('both');
  const [loading, setLoading] = useState(false);

  const activeMeta = SOURCE_OPTIONS.find((s) => s.id === source) || SOURCE_OPTIONS[0];

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await fetch('/api/import/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, input: trimmed, kinds }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(false, json?.error || 'Could not fetch public profile.');
        return;
      }
      const candidates: ParsedImportCandidate[] = Array.isArray(json?.candidates) ? json.candidates : [];
      if (candidates.length === 0) {
        onNotify(false, `Connected to ${json?.sourceLabel || 'profile'}, but found 0 public titles.`);
        return;
      }
      let mergeCount = 0;
      for (const c of candidates) {
        if (findMatchingWorldItem(state.items, c)) mergeCount += 1;
      }
      const report: ImportPreviewReport = {
        sourceLabel: String(json?.sourceLabel || 'Public Profile Import'),
        candidates,
        newCount: candidates.length - mergeCount,
        mergeCount,
      };
      onPreviewReady(report);
      onNotify(
        true,
        `Found ${candidates.length} titles from ${report.sourceLabel} (${report.newCount} new · ${report.mergeCount} already in library). Review the preview and click Merge into archive.`
      );
    } catch (err: any) {
      onNotify(false, err?.message || 'Network error while fetching profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className="space-y-4 border border-[var(--vb-border)] bg-[var(--vb-surface)] p-6"
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      <div className="space-y-1">
        <h2 className="font-display flex items-center gap-2 text-xl font-semibold text-[var(--vb-text)]">
          <Globe className="h-5 w-5 text-[var(--vb-accent)]" />
          Import from Public Profile Link or Username
          <HelpTip text="No passwords, no API keys. Enter a public username or profile link from AniList, Kitsu, MyAnimeList, Letterboxd, or Goodreads to preview and merge titles directly without duplicates." />
        </h2>
        <p className="text-xs leading-relaxed text-[var(--vb-muted)]">
          Works for public lists with <strong>zero passwords</strong>. For <strong>Anime-Planet</strong> (which has no
          public list API), grab your JSON file from{' '}
          <a
            href="https://www.anime-planet.com/users/export_list.php"
            target="_blank"
            rel="noreferrer"
            className="text-[var(--vb-accent)] underline underline-offset-2"
          >
            anime-planet.com/users/export_list.php
          </a>{' '}
          and drop it into the Smart Importer above.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SOURCE_OPTIONS.map((opt) => {
          const active = source === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSource(opt.id)}
              title={opt.hint}
              className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--vb-accent)] bg-[var(--vb-accent-soft)] text-[var(--vb-accent)]'
                  : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleFetch} className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={activeMeta.placeholder}
          aria-label="Tracker username or profile URL"
          className="min-w-[240px] flex-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3.5 py-2.5 text-sm text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)] focus:outline-none"
          style={{ borderRadius: '8px' }}
        />

        {activeMeta.supportsKinds && (
          <select
            value={kinds}
            onChange={(e) => setKinds(e.target.value as 'both' | 'anime' | 'manga')}
            aria-label="List types to fetch"
            className="border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] px-3 py-2.5 text-xs font-medium text-[var(--vb-text)]"
            style={{ borderRadius: '8px' }}
          >
            <option value="both">Anime & Manga</option>
            <option value="anime">Anime only</option>
            <option value="manga">Manga only</option>
          </select>
        )}

        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-2 bg-[var(--vb-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--vb-accent-fg)] hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
          style={{ borderRadius: '8px' }}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
          {loading ? 'Fetching…' : 'Fetch preview'}
        </button>
      </form>

      <p className="flex items-center gap-1.5 text-[11px] text-[var(--vb-muted)]">
        <span>{activeMeta.hint}</span>
        <HelpTip text="Fetched titles appear in the preview box above so you can verify what is new vs already in your library before clicking Merge into archive." />
      </p>
    </section>
  );
};
