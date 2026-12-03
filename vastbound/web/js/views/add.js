// Vastbound Add View — Federated Search & Auto-Fill with Manual Fallback
import { api } from '../api.js';
import { el, toast, showUnlock } from '../ui.js';

const TYPES = ['Movie', 'TV', 'Anime', 'Manga', 'Comic', 'Book', 'Game', 'Music', 'Custom'];
const STATUSES = ['Wishlist', 'Planning', 'In progress', 'Completed', 'On hold', 'Dropped'];

export async function renderAdd(root) {
  root.innerHTML = '';
  root.append(
    el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Add & Discover')),
    searchPanel(),
    manualFormPanel()
  );
}

function searchPanel() {
  const input = el('input', { type: 'search', class: 'search-input', placeholder: 'Search TMDB, TVmaze, AniList, OpenLibrary, RAWG...' });
  const resultsContainer = el('div', { style: 'margin-top:1.5rem;' });

  const doSearch = async () => {
    const q = input.value.trim();
    if (!q) { resultsContainer.innerHTML = ''; return; }
    resultsContainer.innerHTML = '<p class="text-muted">Searching federated catalog...</p>';
    try {
      const res = await fetch(`/api/catalog/search?q=${encodeURIComponent(q)}`);
      const items = await res.json();
      resultsContainer.innerHTML = '';
      if (!items.length) {
        resultsContainer.append(el('p', { class: 'text-muted' }, 'No external matches found. Use manual form below.'));
        return;
      }
      const grid = el('div', { class: 'media-grid' });
      for (const item of items) {
        const poster = item.poster || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" fill="%2318202c"><rect width="200" height="300"/><text x="50%" y="50%" fill="%239ca3af" font-family="sans-serif" font-size="14" dominant-baseline="middle" text-anchor="middle">No Poster</text></svg>';
        const card = el('div', {
          class: 'media-card', onclick: async () => {
            const res = await api.addMedia({
              type: item.type,
              title: item.title,
              year: item.year,
              poster: item.poster,
              overview: item.overview,
              genres: item.genres,
              source_provider: item.source_provider,
              source_id: item.source_id,
              entry: { status: 'Planning' }
            });
            toast(`Added "${item.title}" from ${item.source_provider}!`);
            showUnlock(res.unlocked);
            input.value = '';
            resultsContainer.innerHTML = '';
          }
        },
          el('img', { class: 'media-poster', src: poster, alt: item.title, loading: 'lazy' }),
          el('div', { class: 'media-info' },
            el('span', { class: `badge badge-${item.type.toLowerCase()}` }, item.type),
            el('div', { class: 'media-title' }, item.title),
            el('div', { class: 'media-meta' }, el('span', {}, item.year || ''), el('span', { style: 'color:var(--accent-gold)' }, '+ Click to Add'))
          )
        );
        grid.append(card);
      }
      resultsContainer.append(grid);
    } catch (e) {
      resultsContainer.innerHTML = `<p style="color:var(--accent-red)">Search error: ${e.message}</p>`;
    }
  };

  const btn = el('button', { class: 'btn btn-primary', onclick: doSearch }, 'Search');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.5rem;margin-top:0;' }, 'Instant Catalog Search'),
    el('p', { class: 'text-muted', style: 'margin-bottom:1rem;' }, 'Type any title to instantly fetch cover art, release year, and genres from public metadata sources.'),
    el('div', { class: 'toolbar', style: 'margin-bottom:0;' }, input, btn),
    resultsContainer
  );
}

function manualFormPanel() {
  const title = el('input', { class: 'search-input', placeholder: 'Title' });
  const type = el('select', { class: 'select-box' }, TYPES.map(t => el('option', { value: t }, t)));
  const year = el('input', { type: 'number', class: 'search-input', placeholder: 'Year' });
  const status = el('select', { class: 'select-box' }, STATUSES.map(s => el('option', { value: s }, s)));
  const rating = el('input', { type: 'number', min: 0, max: 10, step: 0.5, class: 'search-input', placeholder: 'Rating 0–10' });
  const genres = el('input', { class: 'search-input', placeholder: 'Genres (comma separated)' });
  const err = el('p', { style: 'color:var(--accent-red);margin:0;' });

  const submit = el('button', {
    class: 'btn btn-primary', onclick: async () => {
      err.textContent = '';
      try {
        if (!title.value.trim()) throw new Error('Title required');
        const res = await api.addMedia({
          title: title.value.trim(),
          type: type.value,
          year: year.value ? Number(year.value) : null,
          genres: genres.value.split(',').map(g => g.trim()).filter(Boolean),
          entry: {
            status: status.value,
            rating: rating.value === '' ? null : Number(rating.value)
          }
        });
        toast(`Added "${title.value.trim()}"`);
        showUnlock(res.unlocked);
        title.value = ''; year.value = ''; genres.value = ''; rating.value = '';
      } catch (e) { err.textContent = e.message; }
    }
  }, 'Add Manual Entry');

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.5rem;margin-top:0;' }, 'Manual Entry'),
    el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem;' },
      el('div', { style: 'grid-column:1/-1;' }, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Title'), title),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Type'), type),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Year'), year),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Status'), status),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Rating'), rating),
      el('div', { style: 'grid-column:1/-1;' }, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Genres'), genres),
    ),
    err,
    el('div', { style: 'margin-top:1rem;display:flex;justify-content:flex-end;' }, submit)
  );
}
