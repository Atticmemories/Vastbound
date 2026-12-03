// Vastbound Library View — Poster Grid & Table Mode, IMDb-fast filters
import { api } from '../api.js';
import { el, toast } from '../ui.js';

const TYPES = ['All', 'Movie', 'TV', 'Anime', 'Manga', 'Comic', 'Book', 'Game', 'Music', 'Custom'];
const STATUSES = ['All', 'In progress', 'Planning', 'Completed', 'On hold', 'Dropped', 'Wishlist'];

let lib = [];
let filters = { q: '', type: 'All', status: 'All', genre: '', sort: 'title' };
let viewMode = 'grid'; // grid or table

export async function renderLibrary(root) {
  lib = await api.library();
  root.innerHTML = '';

  const header = el('div', { class: 'page-header' },
    el('h1', { class: 'page-title' }, 'Your Universe'),
    el('div', { style: 'display:flex;gap:10px;' },
      el('button', { class: `btn ${viewMode==='grid'?'btn-primary':''}`, onclick: () => { viewMode='grid'; renderLibrary(root); } }, 'Grid'),
      el('button', { class: `btn ${viewMode==='table'?'btn-primary':''}`, onclick: () => { viewMode='table'; renderLibrary(root); } }, 'Table'),
      el('a', { href: '#/add', class: 'btn btn-primary' }, '+ Add Title'),
    )
  );

  root.append(header, toolbar(), contentArea());
}

function toolbar() {
  const searchInput = el('input', {
    type: 'search', class: 'search-input', placeholder: 'Search 9 media categories...',
    value: filters.q,
    oninput: (e) => { filters.q = e.target.value; updateContent(); }
  });

  const typeSelect = el('select', { class: 'select-box', onchange: (e) => { filters.type = e.target.value; updateContent(); } },
    TYPES.map(t => el('option', { value: t, selected: t === filters.type }, t)));

  const statusSelect = el('select', { class: 'select-box', onchange: (e) => { filters.status = e.target.value; updateContent(); } },
    STATUSES.map(s => el('option', { value: s, selected: s === filters.status }, s)));

  const sortSelect = el('select', { class: 'select-box', onchange: (e) => { filters.sort = e.target.value; updateContent(); } },
    ['title', 'rating', 'year', 'updated'].map(s => el('option', { value: s, selected: s === filters.sort }, `Sort: ${s}`)));

  return el('div', { class: 'toolbar' }, searchInput, typeSelect, statusSelect, sortSelect);
}

function getFiltered() {
  const q = filters.q.trim().toLowerCase();
  let rows = lib.filter(item => {
    if (filters.type !== 'All' && item.type !== filters.type) return false;
    if (filters.status !== 'All' && item.status !== filters.status) return false;
    if (q && !item.title.toLowerCase().includes(q)) return false;
    return true;
  });

  return rows.sort((a, b) => {
    if (filters.sort === 'rating') return (b.rating || 0) - (a.rating || 0);
    if (filters.sort === 'year') return (b.year || 0) - (a.year || 0);
    if (filters.sort === 'updated') return (b.updated_at || '').localeCompare(a.updated_at || '');
    return a.sort_title.localeCompare(b.sort_title);
  });
}

function contentArea() {
  const container = el('div', { id: 'library-content' });
  renderItemsInto(container);
  return container;
}

function updateContent() {
  const container = document.getElementById('library-content');
  if (container) {
    container.innerHTML = '';
    renderItemsInto(container);
  }
}

function renderItemsInto(container) {
  const rows = getFiltered();
  if (!rows.length) {
    container.append(el('div', { class: 'panel', style: 'text-align:center;padding:4rem;' },
      el('h3', { style: 'font-family:var(--font-serif);font-size:1.5rem;' }, 'No titles found'),
      el('p', { class: 'text-muted' }, 'Try adjusting filters or add a new title to your library.')
    ));
    return;
  }

  if (viewMode === 'grid') {
    const grid = el('div', { class: 'media-grid' });
    for (const item of rows) {
      const poster = item.poster || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" fill="%2318202c"><rect width="200" height="300"/><text x="50%" y="50%" fill="%239ca3af" font-family="sans-serif" font-size="14" dominant-baseline="middle" text-anchor="middle">No Poster</text></svg>';
      const card = el('div', { class: 'media-card', onclick: () => openDetailModal(item) },
        el('img', { class: 'media-poster', src: poster, alt: item.title, loading: 'lazy' }),
        el('div', { class: 'media-info' },
          el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' },
            el('span', { class: `badge badge-${item.type.toLowerCase()}` }, item.type),
            item.rating != null ? el('span', { style: 'color:var(--accent-gold);font-weight:600;' }, `★ ${item.rating}`) : ''
          ),
          el('div', { class: 'media-title' }, item.title),
          el('div', { class: 'media-meta' },
            el('span', {}, item.year || ''),
            el('span', {}, item.status || '')
          )
        )
      );
      grid.append(card);
    }
    container.append(grid);
  } else {
    const table = el('table', { style: 'width:100%;border-collapse:collapse;' },
      el('thead', {}, el('tr', { style: 'border-bottom:1px solid var(--border-subtle);text-align:left;' },
        el('th', { style: 'padding:12px;' }, 'Title'),
        el('th', { style: 'padding:12px;' }, 'Type'),
        el('th', { style: 'padding:12px;' }, 'Status'),
        el('th', { style: 'padding:12px;' }, 'Rating'),
        el('th', { style: 'padding:12px;' }, 'Year')
      ))
    );
    const tbody = el('tbody');
    for (const item of rows) {
      tbody.append(el('tr', { style: 'border-bottom:1px solid var(--border-subtle);cursor:pointer;', onclick: () => openDetailModal(item) },
        el('td', { style: 'padding:12px;font-weight:600;' }, item.title),
        el('td', { style: 'padding:12px;' }, el('span', { class: `badge badge-${item.type.toLowerCase()}` }, item.type)),
        el('td', { style: 'padding:12px;color:var(--text-muted);' }, item.status || '—'),
        el('td', { style: 'padding:12px;color:var(--accent-gold);' }, item.rating != null ? item.rating : '—'),
        el('td', { style: 'padding:12px;color:var(--text-muted);' }, item.year || '—')
      ));
    }
    table.append(tbody);
    container.append(el('div', { class: 'panel', style: 'padding:0;overflow-x:auto;' }, table));
  }
}

function openDetailModal(item) {
  const modal = el('div', { class: 'unlock-modal' });
  const statusSel = el('select', { class: 'select-box', style: 'width:100%;margin-bottom:1rem;' },
    STATUSES.slice(1).map(s => el('option', { value: s, selected: s === item.status }, s)));
  const ratingInput = el('input', { type: 'number', min: 0, max: 10, step: 0.5, class: 'search-input', style: 'width:100%;margin-bottom:1rem;', value: item.rating ?? '' });
  const minsInput = el('input', { type: 'number', class: 'search-input', style: 'width:100%;margin-bottom:1.5rem;', placeholder: 'Minutes watched in session' });

  const box = el('div', { class: 'unlock-box', style: 'text-align:left;max-width:480px;' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:2rem;margin-top:0;' }, item.title),
    el('p', { class: 'text-muted', style: 'margin-bottom:1.5rem;' }, `${item.type} · ${item.year || 'Unknown year'}`),
    el('label', { style: 'display:block;font-size:0.85rem;margin-bottom:4px;color:var(--text-muted);' }, 'Status'),
    statusSel,
    el('label', { style: 'display:block;font-size:0.85rem;margin-bottom:4px;color:var(--text-muted);' }, 'Rating (0–10)'),
    ratingInput,
    el('label', { style: 'display:block;font-size:0.85rem;margin-bottom:4px;color:var(--text-muted);' }, 'Log Time Session (minutes)'),
    minsInput,
    el('div', { style: 'display:flex;gap:10px;margin-top:1.5rem;' },
      el('button', {
        class: 'btn btn-primary', style: 'flex:1;', onclick: async () => {
          await api.patchEntry(item.id, {
            status: statusSel.value,
            rating: ratingInput.value === '' ? null : Number(ratingInput.value)
          });
          if (minsInput.value) await api.logSession(item.id, Number(minsInput.value));
          modal.remove();
          toast(`Updated "${item.title}"`);
          renderLibrary(document.getElementById('main'));
        }
      }, 'Save Changes'),
      el('button', {
        class: 'btn', style: 'border-color:var(--accent-red);color:var(--accent-red);', onclick: async () => {
          if (!confirm(`Delete "${item.title}"?`)) return;
          await api.deleteMedia(item.id);
          modal.remove();
          toast(`Deleted "${item.title}"`);
          renderLibrary(document.getElementById('main'));
        }
      }, 'Delete'),
      el('button', { class: 'btn', onclick: () => modal.remove() }, 'Close')
    )
  );

  modal.append(box);
  document.body.append(modal);
}
