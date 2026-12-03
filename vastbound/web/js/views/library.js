// Library — list-first, IMDb-fast: full library in memory, filters apply client-side.
import { api } from '../api.js';
import { el, fmtDate } from '../ui.js';

const TYPES = ['All', 'Movie', 'TV', 'Anime', 'Manga', 'Comic', 'Book', 'Game', 'Music', 'Custom'];
const STATUSES = ['All', 'In progress', 'Planning', 'Completed', 'On hold', 'Dropped', 'Wishlist'];
const SORTS = {
  title: (a, b) => a.sort_title.localeCompare(b.sort_title),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
  updated: (a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''),
  year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
};

let lib = [];
let filters = { q: '', type: 'All', status: 'All', genre: '', yearFrom: '', yearTo: '', sort: 'title' };
let genresCache = null;

export async function renderLibrary(root) {
  lib = await api.library();
  genresCache = null;
  root.innerHTML = '';
  root.append(
    el('h1', {}, 'Library'),
    toolbar(),
    tableEl(),
  );
}

function allGenres() {
  if (genresCache) return genresCache;
  const set = new Set();
  for (const item of lib) for (const g of item.genres || []) set.add(g);
  genresCache = [...set].sort();
  return genresCache;
}

function toolbar() {
  const q = el('input', {
    type: 'search', placeholder: 'Search titles…', value: filters.q,
    oninput: (e) => { filters.q = e.target.value; refresh(); },
  });
  const typeSel = el('select', { onchange: (e) => { filters.type = e.target.value; refresh(); } },
    TYPES.map(t => el('option', { value: t, selected: t === filters.type }, t)));
  const statusSel = el('select', { onchange: (e) => { filters.status = e.target.value; refresh(); } },
    STATUSES.map(s => el('option', { value: s, selected: s === filters.status }, s)));
  const genreSel = el('select', { onchange: (e) => { filters.genre = e.target.value; refresh(); } },
    el('option', { value: '' }, 'Genre'),
    allGenres().map(g => el('option', { value: g, selected: g === filters.genre }, g)));
  const yearFrom = el('input', { type: 'number', placeholder: 'Year from', style: 'width:100px', value: filters.yearFrom,
    oninput: (e) => { filters.yearFrom = e.target.value; refresh(); } });
  const yearTo = el('input', { type: 'number', placeholder: 'Year to', style: 'width:100px', value: filters.yearTo,
    oninput: (e) => { filters.yearTo = e.target.value; refresh(); } });
  const sortSel = el('select', { onchange: (e) => { filters.sort = e.target.value; refresh(); } },
    Object.keys(SORTS).map(s => el('option', { value: s, selected: s === filters.sort }, `Sort: ${s}`)));
  return el('div', { class: 'toolbar' }, q, typeSel, statusSel, genreSel, yearFrom, yearTo, sortSel);
}

function filtered() {
  const q = filters.q.trim().toLowerCase();
  const yf = parseInt(filters.yearFrom, 10) || null;
  const yt = parseInt(filters.yearTo, 10) || null;
  let rows = lib.filter(item => {
    if (filters.type !== 'All' && item.type !== filters.type) return false;
    if (filters.status !== 'All' && item.status !== filters.status) return false;
    if (filters.genre && !(item.genres || []).includes(filters.genre)) return false;
    if (yf && (!item.year || item.year < yf)) return false;
    if (yt && (!item.year || item.year > yt)) return false;
    if (q && !(`${item.title}`.toLowerCase().includes(q))) return false;
    return true;
  });
  return rows.sort(SORTS[filters.sort] || SORTS.title);
}

function refresh() {
  const table = document.querySelector('.lib-table');
  const note = document.querySelector('.count-note');
  if (!table) return;
  const rows = filtered();
  note.textContent = `${rows.length} of ${lib.length}`;
  rebuildRows(table, rows);
}

function tableEl() {
  const rows = filtered();
  const table = el('table', { class: 'lib-table' },
    el('thead', {}, el('tr', {},
      el('th', {}, 'Title'), el('th', {}, 'Type'), el('th', {}, 'Status'),
      el('th', {}, 'Rating'), el('th', {}, 'Year'), el('th', {}, 'Progress'),
    )),
  );
  rebuildRows(table, rows);
  const note = el('span', { class: 'count-note' }, `${rows.length} of ${lib.length}`);
  return el('div', {}, note, table);
}

function rebuildRows(table, rows) {
  table.querySelector('tbody')?.remove();
  const tbody = el('tbody');
  if (!rows.length) {
    tbody.append(el('tr', {}, el('td', { colspan: 6, class: 'muted' },
      'Nothing matches. Add titles from the Add page, or import from Settings.')));
  }
  for (const item of rows) {
    const progress = item.progress_total
      ? `${item.progress_current}/${item.progress_total} ${item.progress_unit || ''}`.trim()
      : item.type === 'TV' && item.episodes_watched
        ? `${item.episodes_watched} ep`
        : '';
    tbody.append(el('tr', {},
      el('td', { class: 'lib-title' },
        el('a', { href: `#/library?item=${item.id}`, onclick: (e) => { e.preventDefault(); openDetail(item); } }, item.title),
        item.favorite ? el('span', { title: 'Favorite', style: 'color:var(--brass)' }, ' ★') : '',
      ),
      el('td', {}, el('span', { class: 'type-chip' }, item.type)),
      el('td', {}, el('span', {}, el('span', { class: `status-dot status-${(item.status || '').replace(' ', '.')}` }), item.status || '—')),
      el('td', { class: 'rating-cell' }, item.rating != null ? String(item.rating) : ''),
      el('td', {}, item.year ? String(item.year) : ''),
      el('td', { class: 'muted' }, progress),
    ));
  }
  table.append(tbody);
}

async function openDetail(item) {
  // Lightweight inline detail: rating, status, progress, session logging.
  const dlg = el('div', { class: 'panel', style: 'position:fixed;inset:auto 16px 16px auto;width:320px;z-index:80;max-height:80vh;overflow:auto;' });
  const close = () => dlg.remove();
  const rating = el('input', { type: 'number', min: 0, max: 10, step: 0.5, value: item.rating ?? '', style: 'width:90px' });
  const status = el('select', {}, STATUSES.slice(1).map(s => el('option', { value: s, selected: s === item.status }, s)));
  const cur = el('input', { type: 'number', value: item.progress_current ?? 0, style: 'width:80px' });
  const tot = el('input', { type: 'number', value: item.progress_total ?? '', style: 'width:80px' });
  const unit = el('input', { value: item.progress_unit || '', placeholder: 'unit', style: 'width:70px' });
  const mins = el('input', { type: 'number', placeholder: 'minutes', style: 'width:90px' });
  dlg.append(
    el('h3', {}, item.title),
    el('div', { class: 'form-grid' },
      el('label', {}, 'Status', status),
      el('label', {}, 'Rating', rating),
      el('label', {}, 'Progress', cur, ' / ', tot, ' ', unit),
      el('label', {}, 'Log session (min)', mins),
    ),
    el('div', { class: 'toolbar', style: 'margin-top:12px' },
      el('button', {
        class: 'primary', onclick: async () => {
          await api.patchEntry(item.id, {
            status: status.value,
            rating: rating.value === '' ? null : Number(rating.value),
            progress_current: Number(cur.value) || 0,
            progress_total: tot.value === '' ? null : Number(tot.value),
            progress_unit: unit.value,
          });
          if (mins.value) await api.logSession(item.id, Number(mins.value));
          close();
          location.reload();
        },
      }, 'Save'),
      el('button', { class: 'danger', onclick: async () => {
        if (!confirm(`Remove "${item.title}" from your library?`)) return;
        await api.deleteMedia(item.id);
        close(); location.reload();
      } }, 'Delete'),
      el('button', { onclick: close }, 'Close'),
    ),
    el('p', { class: 'muted' }, `Added ${fmtDate(item.created_at)} · updated ${fmtDate(item.updated_at)}`),
  );
  document.body.append(dlg);
}
