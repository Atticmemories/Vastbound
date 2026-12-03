// Vastbound Server — shared UI helpers
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(child));
  }
  return node;
}

export function toast(message) {
  const box = document.getElementById('toasts');
  const t = el('div', { class: 'toast' }, message);
  box.append(t);
  setTimeout(() => t.remove(), 4200);
}

const TIER_COLORS = { Common: 'var(--tier-common)', Rare: 'var(--tier-rare)', Epic: 'var(--tier-epic)', Legendary: 'var(--tier-legendary)' };
const TIER_ICONS = { Common: '◍', Rare: '◆', Epic: '✦', Legendary: '★' };

export function showUnlock(achievements) {
  if (!achievements?.length) return;
  const overlay = document.getElementById('unlock-overlay');
  const card = document.getElementById('unlock-card');
  let i = 0;
  const show = () => {
    if (i >= achievements.length) { overlay.hidden = true; return; }
    const a = achievements[i++];
    const tier = a.tier || 'Common';
    card.innerHTML = '';
    card.append(
      el('div', { class: 'seal' }, TIER_ICONS[tier] || '◆'),
      el('div', { class: 'u-tier' }, `${tier} unlocked`),
      el('div', { class: 'u-name' }, a.name),
      el('div', { class: 'muted' }, a.description || ''),
    );
    card.style.borderColor = TIER_COLORS[tier] || 'var(--brass)';
    overlay.hidden = false;
    const advance = () => { overlay.removeEventListener('click', advance); show(); };
    overlay.addEventListener('click', advance);
    setTimeout(() => { if (!overlay.hidden && card.contains(document.activeElement || document.body)) {} }, 0);
    // Auto-advance chain after 2.6s unless clicked
    setTimeout(() => { if (!overlay.hidden && i <= achievements.length) advance(); }, 2600);
  };
  show();
}

export function tierColor(tier) { return TIER_COLORS[tier] || 'var(--tier-common)'; }

export function fmtHours(minutes) {
  if (!minutes) return '0h';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export function fmtDate(iso) {
  return iso ? iso.slice(0, 10) : '';
}
