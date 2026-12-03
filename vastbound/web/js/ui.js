// Vastbound UI Helpers & Toast System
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
  const container = document.getElementById('toast-container');
  if (!container) return;
  const t = el('div', { class: 'toast' }, message);
  container.append(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateX(50px)';
    t.style.transition = 'all 0.3s ease';
    setTimeout(() => t.remove(), 300);
  }, 3500);
}

export function showUnlock(achievements) {
  if (!achievements || !achievements.length) return;
  const modal = document.getElementById('unlock-modal');
  const box = document.getElementById('unlock-box');
  if (!modal || !box) return;

  let index = 0;
  const renderNext = () => {
    if (index >= achievements.length) {
      modal.hidden = true;
      return;
    }
    const ach = achievements[index++];
    box.innerHTML = '';
    box.append(
      el('div', { class: 'trophy-seal', style: 'margin: 0 auto 1rem;' }, '🏆'),
      el('div', { class: 'badge', style: 'background:rgba(226,183,20,0.15);color:var(--accent-gold);margin-bottom:0.5rem;' }, `${ach.tier || 'Common'} Trophy Unlocked`),
      el('h2', { style: 'font-family:var(--font-serif);font-size:2rem;margin:0.25rem 0;' }, ach.name),
      el('p', { class: 'text-muted', style: 'margin:0 0 1.5rem;' }, ach.description || ''),
      el('button', { class: 'btn btn-primary', style: 'width:100%;justify-content:center;', onclick: renderNext }, 'Awesome')
    );
    modal.hidden = false;
  };
  renderNext();
}

export function fmtHours(minutes) {
  if (!minutes) return '0h';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
