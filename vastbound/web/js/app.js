// Vastbound Server — hash router + app shell
import { api } from './api.js';
import { el, toast, showUnlock } from './ui.js';
import { renderLibrary } from './views/library.js';
import { renderAdd } from './views/add.js';
import { renderStats } from './views/stats.js';
import { renderAchievements } from './views/achievements.js';
import { renderIntegrations } from './views/integrations.js';
import { renderSettings } from './views/settings.js';

const routes = {
  library: renderLibrary,
  add: renderAdd,
  stats: renderStats,
  achievements: renderAchievements,
  integrations: renderIntegrations,
  settings: renderSettings,
};

const main = document.getElementById('main');

async function route() {
  const name = (location.hash.replace('#/', '') || 'library').split('?')[0];
  const view = routes[name] || renderLibrary;
  document.querySelectorAll('[data-nav]').forEach(a => {
    a.classList.toggle('active', a.dataset.nav === name);
  });
  main.innerHTML = '';
  main.append(el('div', { class: 'muted' }, 'Loading…'));
  try {
    main.innerHTML = '';
    await view(main);
  } catch (err) {
    main.innerHTML = '';
    main.append(el('div', { class: 'panel error-text' }, `Something went wrong: ${err.message}`));
  }
}

window.addEventListener('hashchange', route);

// Global unlock listener: mutations return {unlocked:[...]}
const origPatch = api.patchEntry.bind(api);
api.patchEntry = async (...args) => {
  const res = await origPatch(...args);
  if (res?.unlocked?.length) showUnlock(res.unlocked);
  return res;
};

route();
