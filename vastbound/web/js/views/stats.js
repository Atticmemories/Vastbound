// Vastbound Statistics View — Floppy-grade stats, charts & time analysis
import { api } from '../api.js';
import { el, fmtHours } from '../ui.js';

export async function renderStats(root) {
  const st = await api.stats('?days=0');
  root.innerHTML = '';

  root.append(
    el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Statistics & Analytics')),
    statsGrid(st),
    chartsSection(st)
  );
}

function statsGrid(st) {
  return el('div', { class: 'stats-grid' },
    statTile(fmtHours(st.totalMinutes), 'Total Logged Time'),
    statTile(String(st.total), 'Tracked Titles'),
    statTile(String(st.completed), 'Completed'),
    statTile(st.avgRating != null ? String(st.avgRating) : '—', 'Average Rating'),
    statTile(String(st.activeDays), 'Active Days'),
    statTile(String(st.currentStreak), 'Day Streak'),
    statTile(String(st.episodesWatched), 'Episodes Watched'),
    statTile(String(st.favorites), 'Favorites')
  );
}

function statTile(num, label) {
  return el('div', { class: 'stat-card' },
    el('div', { class: 'stat-num' }, num),
    el('div', { class: 'stat-label' }, label)
  );
}

function chartsSection(st) {
  const typeRows = Object.entries(st.byType || {}).sort((a, b) => b[1] - a[1]);
  const genreRows = Object.entries(st.byGenre || {}).slice(0, 10);
  const hours = st.hourHistogram || {};
  const maxHour = Math.max(...Object.values(hours), 1);

  return el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;' },
    el('div', { class: 'panel', style: 'margin-bottom:0;' },
      el('h2', { style: 'font-family:var(--font-serif);font-size:1.5rem;margin-top:0;' }, 'Media Breakdown'),
      el('table', { style: 'width:100%;border-collapse:collapse;' },
        el('tbody', {}, typeRows.map(([t, n]) =>
          el('tr', { style: 'border-bottom:1px solid var(--border-subtle);' },
            el('td', { style: 'padding:10px 0;' }, el('span', { class: `badge badge-${t.toLowerCase()}` }, t)),
            el('td', { style: 'padding:10px 0;text-align:right;font-weight:600;' }, String(n))
          )
        ))
      )
    ),
    el('div', { class: 'panel', style: 'margin-bottom:0;' },
      el('h2', { style: 'font-family:var(--font-serif);font-size:1.5rem;margin-top:0;' }, 'Top Genres'),
      el('table', { style: 'width:100%;border-collapse:collapse;' },
        el('tbody', {}, genreRows.map(([g, v]) =>
          el('tr', { style: 'border-bottom:1px solid var(--border-subtle);' },
            el('td', { style: 'padding:10px 0;' }, g),
            el('td', { style: 'padding:10px 0;text-align:right;font-weight:600;' }, String(v.count)),
            el('td', { style: 'padding:10px 0;text-align:right;color:var(--accent-gold);' }, v.avgRating != null ? `★ ${v.avgRating}` : '')
          )
        ))
      )
    ),
    el('div', { class: 'panel', style: 'grid-column:1/-1;margin-bottom:0;' },
      el('h2', { style: 'font-family:var(--font-serif);font-size:1.5rem;margin-top:0;' }, 'Viewing Hours (24h Histogram)'),
      el('div', { style: 'display:flex;gap:4px;align-items:flex-end;height:120px;padding-top:1rem;' },
        Array.from({ length: 24 }, (_, h) => {
          const val = hours[h] || 0;
          const hPct = Math.round((val / maxHour) * 100);
          return el('div', {
            title: `${h}:00 — ${val} events`,
            style: `flex:1;background:var(--accent-gold);border-radius:2px 2px 0 0;height:${Math.max(4, hPct)}%;opacity:${val ? 1 : 0.2};`
          });
        })
      ),
      el('div', { class: 'text-muted', style: 'display:flex;justify-content:space-between;margin-top:8px;font-size:0.8rem;' },
        el('span', {}, '00:00'), el('span', {}, '06:00'), el('span', {}, '12:00'), el('span', {}, '18:00'), el('span', {}, '23:59')
      )
    )
  );
}
