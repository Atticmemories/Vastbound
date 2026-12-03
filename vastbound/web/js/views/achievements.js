// Records — achievements gallery with tiers, progress, custom rules.
import { api } from '../api.js';
import { el, toast, tierColor } from '../ui.js';

const TIER_ICONS = { Common: '◍', Rare: '◆', Epic: '✦', Legendary: '★' };

export async function renderAchievements(root) {
  const [achs, rules] = await Promise.all([api.achievements(), api.rules()]);
  root.innerHTML = '';
  root.append(el('h1', {}, 'Records'));

  const unlocked = achs.filter(a => a.unlocked);
  const byTier = {};
  for (const t of ['Common', 'Rare', 'Epic', 'Legendary'])
    byTier[t] = `${unlocked.filter(a => a.tier === t).length}/${achs.filter(a => a.tier === t).length}`;

  root.append(el('div', { class: 'panel' },
    el('div', { style: 'display:flex;align-items:baseline;gap:14px;flex-wrap:wrap' },
      el('span', { style: 'font-family:var(--font-display);font-size:2.4rem;color:var(--brass)' }, String(unlocked.length)),
      el('span', { class: 'muted' }, `of ${achs.length} earned`),
      el('span', { style: 'flex:1' }),
      ...Object.entries(byTier).map(([t, s]) =>
        el('span', { style: `color:${tierColor(t)};font-size:0.85rem` }, `${TIER_ICONS[t]} ${t} ${s}`)),
    ),
  ));

  root.append(el('h2', {}, 'Catalog'));
  const grid = el('div', { class: 'ach-grid' });
  for (const a of achs) {
    const card = el('div', {
      class: `ach-card ${a.unlocked ? 'unlocked' : 'locked'}`,
      style: `--tier-color:${tierColor(a.tier)}`,
    },
      el('div', { class: 'icon' }, TIER_ICONS[a.tier] || '◍'),
      el('div', { class: 'tier', style: `color:${tierColor(a.tier)}` }, a.tier),
      el('h3', { style: 'margin:2px 0;font-size:1.02rem' }, a.name),
      el('div', { class: 'muted', style: 'font-size:0.85rem' }, a.description),
      a.unlocked
        ? el('div', { class: 'muted', style: 'font-size:0.78rem;margin-top:6px' }, `Unlocked ${a.unlockedAt?.slice(0, 10)}`)
        : progressRow(a),
    );
    grid.append(card);
  }
  root.append(grid);
  root.append(customRulesPanel(rules));
}

function progressRow(a) {
  if (a.progressValue == null || typeof a.rule?.value !== 'number') return el('div');
  const pct = Math.min(100, Math.round((a.progressValue / a.rule.value) * 100));
  return el('div', {},
    el('div', { class: 'ach-progress' }, el('div', { style: `width:${pct}%` })),
    el('div', { class: 'muted', style: 'font-size:0.75rem;margin-top:3px' }, `${a.progressValue} / ${a.rule.value}`),
  );
}

function customRulesPanel(rules) {
  const name = el('input', { placeholder: 'Rule name' });
  const metric = el('input', { placeholder: 'metric, e.g. stats.completed' });
  const op = el('select', {}, ['>=', '>', '==', '%='].map(o => el('option', { value: o }, o)));
  const value = el('input', { type: 'number', placeholder: 'value' });
  const list = el('div', {},
    rules.length ? el('ul', {}, rules.map(r =>
      el('li', {}, `${r.name} — ${r.rule.metric} ${r.rule.op} ${r.rule.value} `,
        el('button', { class: 'danger', onclick: async () => { await api.deleteRule(r.id); location.reload(); } }, 'Remove'))))
      : el('p', { class: 'muted' }, 'No custom rules yet. The same engine that powers the catalog evaluates yours.'));
  return el('div', { class: 'panel' },
    el('h2', {}, 'Your own rules'),
    list,
    el('div', { class: 'toolbar' }, name, metric, op, value,
      el('button', {
        onclick: async () => {
          if (!name.value || !metric.value) { toast('Name and metric are required'); return; }
          await api.addRule({ name: name.value, rule: { metric: metric.value, op: op.value, value: Number(value.value) || 1 } });
          location.reload();
        },
      }, 'Add rule')),
    el('p', { class: 'muted' }, 'Metrics: stats.total, stats.completed, stats.rated, stats.episodesWatched, stats.loggedMinutes, stats.longestStreak, stats.favorites, stats.byType.Game, library.length…'),
  );
}
