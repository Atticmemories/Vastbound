// Settings — import/export, taste profile ("how the app knows you"), danger zone.
import { api } from '../api.js';
import { el, toast } from '../ui.js';

export async function renderSettings(root) {
  const [taste, settings] = await Promise.all([api.taste(), api.settings()]);
  root.innerHTML = '';
  root.append(el('h1', {}, 'Settings'));

  // Taste profile — transparent, the core of "molds to you"
  const tastePanel = el('div', { class: 'panel' },
    el('h2', {}, 'Your taste profile'),
    taste.learning
      ? el('p', { class: 'muted' }, `Still learning — ${taste.signals} signals so far. Finish, rate and log more titles and this page, your home rows and achievement suggestions all start adapting.`)
      : el('p', { class: 'muted' }, `Built from ${taste.signals} of your actions. Every score here is explainable: completions, ratings, rewatches, abandons, recency.`),
    taste.genres.length ? el('h3', {}, 'Genres you keep returning to') : null,
    ...taste.genres.slice(0, 8).map(g => bar(g.name, g.score, maxOf(taste.genres))),
    taste.decades.length ? el('h3', {}, 'Your era') : null,
    ...taste.decades.slice(0, 5).map(d => bar(d.name, d.score, maxOf(taste.decades))),
    taste.people.length ? el('h3', {}, 'People you follow') : null,
    ...taste.people.slice(0, 6).map(p => bar(p.name, p.score, maxOf(taste.people))),
  );

  const fileInput = el('input', { type: 'file', accept: '.json,.csv', style: 'display:none' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const r = file.name.endsWith('.json')
        ? await api.importVastbound(JSON.parse(text))
        : await api.importCsv(text);
      toast(`Imported ${r.imported} titles from ${file.name}`);
    } catch (e) { toast(`Import failed: ${e.message}`); }
  });

  root.append(
    tastePanel,
    el('div', { class: 'panel' },
      el('h2', {}, 'Backup & import'),
      el('p', { class: 'muted' }, 'Export everything — titles, progress, sessions, events, unlocked records. Import a Vastbound JSON export or a Yamtrack/Floppy-style CSV.'),
      el('div', { class: 'toolbar' },
        el('a', { class: 'btn', href: '/api/export/json', download: true }, 'Export JSON'),
        el('a', { class: 'btn', href: '/api/export/csv', download: true }, 'Export CSV'),
        el('button', { onclick: () => fileInput.click() }, 'Import file…'),
      ),
      fileInput,
    ),
    el('div', { class: 'panel' },
      el('h2', {}, 'Appearance'),
      el('p', { class: 'muted' }, 'The interface follows your system light/dark preference. Themes, density and layout customization arrive with the personalization release.'),
    ),
  );
}

function maxOf(list) { return Math.max(...list.map(x => Math.abs(x.score)), 1); }

function bar(name, score, max) {
  const pct = Math.abs(score) / max * 100;
  return el('div', { style: 'display:flex;align-items:center;gap:10px;margin:4px 0' },
    el('span', { style: 'width:140px;flex-shrink:0' }, name),
    el('div', { style: 'flex:1;height:8px;background:var(--ink-800);border-radius:4px' },
      el('div', { style: `width:${pct}%;height:100%;border-radius:4px;background:${score >= 0 ? 'var(--brass)' : 'var(--oxblood)'};` })),
    el('span', { class: 'muted', style: 'width:50px;text-align:right;font-variant-numeric:tabular-nums' }, score.toFixed(1)),
  );
}
