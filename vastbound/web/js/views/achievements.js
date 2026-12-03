// Vastbound Records View — Atrium Trophy Showroom + Custom Rules
import { api } from '../api.js';
import { el, toast, tierColor } from '../ui.js';

export async function renderAchievements(root) {
  const [achs, rules] = await Promise.all([api.achievements(), api.rules()]);
  root.innerHTML = '';

  const unlocked = achs.filter(a => a.unlocked);

  root.append(
    el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Trophy Room & Records')),
    overviewPanel(unlocked, achs),
    trophyGrid(achs),
    customRulesPanel(rules)
  );
}

function overviewPanel(unlocked, achs) {
  const byTier = { Common: 0, Rare: 0, Epic: 0, Legendary: 0 };
  const totalTier = { Common: 0, Rare: 0, Epic: 0, Legendary: 0 };
  for (const a of achs) {
    totalTier[a.tier || 'Common']++;
    if (a.unlocked) byTier[a.tier || 'Common']++;
  }

  return el('div', { class: 'panel', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:2rem;' },
    el('div', {},
      el('div', { class: 'stat-num', style: 'font-size:4rem;' }, String(unlocked.length)),
      el('div', { class: 'stat-label' }, `of ${achs.length} Trophies Earned`)
    ),
    el('div', { style: 'display:flex;gap:1.5rem;' },
      ...Object.entries(byTier).map(([t, count]) =>
        el('div', { style: 'text-align:center;' },
          el('div', { style: `font-family:var(--font-serif);font-size:1.5rem;color:${tierColor(t)};` }, `${count}/${totalTier[t]}`),
          el('div', { class: 'text-muted', style: 'font-size:0.75rem;text-transform:uppercase;' }, t)
        )
      )
    )
  );
}

function trophyGrid(achs) {
  const grid = el('div', { class: 'trophy-grid' });
  for (const a of achs) {
    const card = el('div', {
      class: `trophy-card ${a.unlocked ? 'unlocked' : 'locked'}`,
      style: `--tier-color:${tierColor(a.tier)}`
    },
      el('div', { class: 'trophy-seal' }, a.unlocked ? '🏆' : '🔒'),
      el('div', {},
        el('div', { class: 'badge', style: `background:rgba(255,255,255,0.05);color:${tierColor(a.tier)};margin-bottom:4px;` }, a.tier || 'Common'),
        el('h3', { style: 'font-family:var(--font-serif);font-size:1.2rem;margin:0 0 2px 0;' }, a.name),
        el('p', { class: 'text-muted', style: 'margin:0;font-size:0.85rem;' }, a.description),
        a.unlocked
          ? el('div', { style: 'font-size:0.75rem;color:var(--accent-gold);margin-top:6px;' }, `Unlocked ${a.unlockedAt?.slice(0, 10)}`)
          : progressEl(a)
      )
    );
    grid.append(card);
  }
  return el('div', {}, el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-bottom:1rem;' }, 'Achievement Catalog'), grid);
}

function progressEl(a) {
  if (a.progressValue == null || typeof a.rule?.value !== 'number') return null;
  const pct = Math.min(100, Math.round((a.progressValue / a.rule.value) * 100));
  return el('div', { style: 'margin-top:8px;' },
    el('div', { style: 'height:4px;background:var(--border-subtle);border-radius:2px;overflow:hidden;' },
      el('div', { style: `width:${pct}%;height:100%;background:var(--accent-gold);` })
    ),
    el('div', { class: 'text-muted', style: 'font-size:0.75rem;margin-top:3px;' }, `${a.progressValue} / ${a.rule.value}`)
  );
}

function customRulesPanel(rules) {
  const nameInput = el('input', { class: 'search-input', placeholder: 'Rule Name (e.g. Sci-Fi Addict)' });
  const metricInput = el('input', { class: 'search-input', placeholder: 'Metric (e.g. stats.byGenre.Science fiction.count)' });
  const opSelect = el('select', { class: 'select-box' }, ['>=', '>', '=='].map(o => el('option', { value: o }, o)));
  const valInput = el('input', { type: 'number', class: 'search-input', placeholder: 'Value' });

  const list = el('div', { style: 'margin-bottom:1rem;' },
    rules.length ? el('ul', { style: 'padding-left:1.25rem;' }, rules.map(r =>
      el('li', { style: 'margin-bottom:6px;' }, `${r.name} — (${r.rule.metric} ${r.rule.op} ${r.rule.value}) `,
        el('button', { class: 'btn', style: 'padding:2px 8px;font-size:0.75rem;border-color:var(--accent-red);color:var(--accent-red);', onclick: async () => { await api.deleteRule(r.id); renderAchievements(document.getElementById('main')); } }, 'Delete')
      )
    )) : el('p', { class: 'text-muted' }, 'No custom rules yet. Define your own metrics and unlock criteria!')
  );

  return el('div', { class: 'panel', style: 'margin-top:2rem;' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Custom Achievement Rules'),
    list,
    el('div', { class: 'toolbar', style: 'margin-bottom:0;' }, nameInput, metricInput, opSelect, valInput,
      el('button', {
        class: 'btn btn-primary', onclick: async () => {
          if (!nameInput.value || !metricInput.value) { toast('Name and metric required'); return; }
          await api.addRule({
            name: nameInput.value.trim(),
            rule: { metric: metricInput.value.trim(), op: opSelect.value, value: Number(valInput.value) || 1 }
          });
          toast('Custom rule added!');
          renderAchievements(document.getElementById('main'));
        }
      }, 'Add Rule')
    )
  );
}
