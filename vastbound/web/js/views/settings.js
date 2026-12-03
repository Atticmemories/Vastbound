// Vastbound Settings & Taste Profile View
import { api } from '../api.js';
import { el, toast } from '../ui.js';

export async function renderSettings(root) {
  const [taste, settings] = await Promise.all([api.taste(), api.settings()]);
  root.innerHTML = '';

  root.append(
    el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Settings & Taste Profile')),
    tastePanel(taste),
    backupPanel(),
    securityPanel(settings)
  );
}

function tastePanel(taste) {
  const maxGenre = taste.genres.length ? Math.max(...taste.genres.map(x => Math.abs(x.score)), 1) : 1;
  const maxDecade = taste.decades.length ? Math.max(...taste.decades.map(x => Math.abs(x.score)), 1) : 1;

  const content = taste.learning
    ? el('p', { class: 'text-muted' }, `Still learning — ${taste.signals} signals recorded. As you finish, rate, and log titles, your personal taste profile molds itself here and powers your recommendations.`)
    : el('div', {},
        el('p', { class: 'text-muted', style: 'margin-bottom:1.5rem;' }, `Built from ${taste.signals} transparent behavioral signals. Every score decays with recency (90-day half-life).`),
        taste.genres.length ? el('h3', { style: 'font-family:var(--font-serif);font-size:1.25rem;margin-bottom:0.75rem;' }, 'Favorite Genres') : null,
        ...taste.genres.slice(0, 6).map(g => scoreBar(g.name, g.score, maxGenre)),
        taste.decades.length ? el('h3', { style: 'font-family:var(--font-serif);font-size:1.25rem;margin:1.5rem 0 0.75rem 0;' }, 'Preferred Eras') : null,
        ...taste.decades.slice(0, 5).map(d => scoreBar(d.name, d.score, maxDecade))
      );

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Your Evolving Taste Profile'),
    content
  );
}

function scoreBar(name, score, max) {
  const pct = Math.min(100, (Math.abs(score) / max) * 100);
  return el('div', { style: 'display:flex;align-items:center;gap:1rem;margin-bottom:10px;' },
    el('span', { style: 'width:150px;font-weight:500;' }, name),
    el('div', { style: 'flex:1;height:8px;background:var(--bg-app);border-radius:4px;overflow:hidden;' },
      el('div', { style: `width:${pct}%;height:100%;background:${score >= 0 ? 'var(--accent-gold)' : 'var(--accent-red)'};` })
    ),
    el('span', { class: 'text-muted', style: 'width:50px;text-align:right;font-variant-numeric:tabular-nums;' }, score.toFixed(1))
  );
}

function backupPanel() {
  const fileInput = el('input', { type: 'file', accept: '.json,.csv', style: 'display:none' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const r = file.name.endsWith('.json')
        ? await api.importVastbound(JSON.parse(text))
        : await api.importCsv(text);
      toast(`Successfully imported ${r.imported} items from ${file.name}`);
    } catch (e) { toast(`Import error: ${e.message}`); }
  });

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Backup & Portability'),
    el('p', { class: 'text-muted', style: 'margin-bottom:1.5rem;' }, 'Export your entire personal universe (media, entries, sessions, event spine, trophy unlocks) as JSON or CSV, or import backups from other instances.'),
    el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;' },
      el('a', { href: '/api/export/json', download: true, class: 'btn' }, 'Export JSON'),
      el('a', { href: '/api/export/csv', download: true, class: 'btn' }, 'Export CSV'),
      el('button', { class: 'btn btn-primary', onclick: () => fileInput.click() }, 'Import Backup...')
    ),
    fileInput
  );
}

function securityPanel(settings) {
  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Security & Access'),
    el('p', { class: 'text-muted', style: 'margin-bottom:1rem;' }, 'Vastbound runs securely on your private server. If AUTH_TOKEN is set in your environment, API requests require Bearer authentication.'),
    el('div', { style: 'font-family:monospace;background:var(--bg-app);padding:12px;border-radius:var(--radius-sm);border:1px solid var(--border-subtle);color:var(--accent-gold);' },
      `AUTH_TOKEN: ${settings.AUTH_TOKEN || 'Unset (Trusted LAN mode)'}`
    )
  );
}
