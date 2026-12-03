// Statistics — Floppy-grade aggregates rendered from /api/stats.
import { api } from '../api.js';
import { el, fmtHours } from '../ui.js';

export async function renderStats(root) {
  const st = await api.stats('?days=0');
  root.innerHTML = '';
  root.append(el('h1', {}, 'Statistics'));

  root.append(el('div', { class: 'stat-grid' },
    tile(fmtHours(st.totalMinutes), 'total time'),
    tile(String(st.total), 'titles'),
    tile(String(st.completed), 'completed'),
    tile(st.avgRating != null ? String(st.avgRating) : '—', 'avg rating'),
    tile(String(st.activeDays), 'active days'),
    tile(String(st.currentStreak), 'day streak'),
    tile(String(st.episodesWatched), 'episodes'),
    tile(String(st.favorites), 'favorites'),
  ));

  // By type
  const typeRows = Object.entries(st.byType).sort((a, b) => b[1] - a[1]);
  root.append(el('div', { class: 'panel' },
    el('h2', {}, 'By medium'),
    el('table', {}, el('tbody', {}, typeRows.map(([t, n]) =>
      el('tr', {}, el('td', {}, el('span', { class: 'type-chip' }, t)), el('td', {}, String(n)))))),
  ));

  // By genre (top 12)
  const genreRows = Object.entries(st.byGenre).slice(0, 12);
  if (genreRows.length) root.append(el('div', { class: 'panel' },
    el('h2', {}, 'Top genres'),
    el('table', {}, el('tbody', {}, genreRows.map(([g, v]) =>
      el('tr', {},
        el('td', {}, g),
        el('td', {}, String(v.count)),
        el('td', { class: 'rating-cell' }, v.avgRating != null ? `ø ${v.avgRating}` : ''))))),
  ));

  // By decade
  const decades = Object.entries(st.byDecade);
  if (decades.length) root.append(el('div', { class: 'panel' },
    el('h2', {}, 'By decade'),
    el('table', {}, el('tbody', {}, decades.map(([d, n]) =>
      el('tr', {}, el('td', {}, d), el('td', {}, String(n)))))),
  ));

  // Top titles by time
  if (st.topTitles?.length) root.append(el('div', { class: 'panel' },
    el('h2', {}, 'Most time spent'),
    el('table', {}, el('tbody', {}, st.topTitles.slice(0, 10).map(t =>
      el('tr', {}, el('td', {}, t.title), el('td', { class: 'muted' }, t.type), el('td', {}, fmtHours(t.minutes)))))),
  ));

  // Hour-of-day histogram
  const hours = st.hourHistogram || {};
  if (Object.keys(hours).length) {
    const max = Math.max(...Object.values(hours));
    root.append(el('div', { class: 'panel' },
      el('h2', {}, 'When you watch'),
      el('div', { style: 'display:flex;gap:3px;align-items:flex-end;height:90px;' },
        Array.from({ length: 24 }, (_, h) => {
          const v = hours[h] || 0;
          return el('div', {
            title: `${h}:00 — ${v}`,
            style: `flex:1;background:var(--slate-blue);border-radius:2px 2px 0 0;height:${max ? Math.round((v / max) * 84) + 4 : 4}px;`,
          });
        })),
      el('div', { class: 'muted', style: 'display:flex;justify-content:space-between' }, el('span', {}, '00h'), el('span', {}, '12h'), el('span', {}, '23h')),
    ));
  }
}

function tile(num, lbl) {
  return el('div', { class: 'stat-tile' }, el('div', { class: 'num' }, num), el('div', { class: 'lbl' }, lbl));
}
