// Add — search across configured providers is server-side later; v1 manual entry
// plus Vastbound JSON import shortcut. Manual add covers all media types.
import { api } from '../api.js';
import { el, toast, showUnlock } from '../ui.js';

const TYPES = ['Movie', 'TV', 'Anime', 'Manga', 'Comic', 'Book', 'Game', 'Music', 'Custom'];
const STATUSES = ['Wishlist', 'Planning', 'In progress', 'Completed', 'On hold', 'Dropped'];

export async function renderAdd(root) {
  root.innerHTML = '';
  const title = el('input', { placeholder: 'Title', class: 'full' });
  const type = el('select', {}, TYPES.map(t => el('option', { value: t }, t)));
  const year = el('input', { type: 'number', placeholder: 'Year' });
  const status = el('select', {}, STATUSES.map(s => el('option', { value: s }, s)));
  const rating = el('input', { type: 'number', min: 0, max: 10, step: 0.5, placeholder: 'Rating 0–10' });
  const genres = el('input', { placeholder: 'Genres, comma-separated', class: 'full' });
  const progressTotal = el('input', { type: 'number', placeholder: 'Progress total' });
  const progressUnit = el('input', { placeholder: 'Unit (pages, eps…)' });
  const err = el('p', { class: 'error-text' });

  const form = el('div', { class: 'panel' },
    el('h2', {}, 'Add a title'),
    el('div', { class: 'form-grid' },
      el('label', { class: 'full' }, 'Title ', title),
      el('label', {}, 'Type ', type),
      el('label', {}, 'Year ', year),
      el('label', {}, 'Status ', status),
      el('label', {}, 'Rating ', rating),
      el('label', {}, 'Progress total ', progressTotal),
      el('label', {}, 'Unit ', progressUnit),
      el('label', { class: 'full' }, 'Genres ', genres),
    ),
    err,
    el('div', { class: 'toolbar' },
      el('button', {
        class: 'primary', onclick: async () => {
          err.textContent = '';
          try {
            const res = await api.addMedia({
              title: title.value.trim(),
              type: type.value,
              year: year.value ? Number(year.value) : null,
              genres: genres.value.split(',').map(g => g.trim()).filter(Boolean),
              entry: {
                status: status.value,
                rating: rating.value === '' ? null : Number(rating.value),
                progress_total: progressTotal.value ? Number(progressTotal.value) : null,
                progress_unit: progressUnit.value,
              },
            });
            toast(`Added "${title.value.trim()}"`);
            showUnlock(res.unlocked);
            title.value = ''; year.value = ''; genres.value = ''; rating.value = '';
          } catch (e) { err.textContent = e.message; }
        },
      }, 'Add to library'),
    ),
  );
  root.append(el('h1', {}, 'Add'), form);
}
