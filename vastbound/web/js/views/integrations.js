// Sync — Jellyfin webhook + sync, Kodi sync, with clear setup instructions.
import { api } from '../api.js';
import { el, toast } from '../ui.js';

export async function renderIntegrations(root) {
  root.innerHTML = '';
  root.append(el('h1', {}, 'Sync'));

  const jfBase = el('input', { placeholder: 'Jellyfin URL (http://jellyfin:8096)', class: 'full' });
  const jfKey = el('input', { placeholder: 'API key (Dashboard → API Keys)' });
  const jfUser = el('input', { placeholder: 'User ID' });
  const jfOut = el('p', { class: 'muted' });

  const kodiBase = el('input', { placeholder: 'Kodi URL (http://kodi:8080)', class: 'full' });
  const kodiUser = el('input', { placeholder: 'Username (Kodi web interface)' });
  const kodiPass = el('input', { type: 'password', placeholder: 'Password' });
  const kodiOut = el('p', { class: 'muted' });

  root.append(
    el('div', { class: 'panel' },
      el('h2', {}, 'Jellyfin'),
      el('p', { class: 'muted' }, 'Two ways in. Realtime: install the Webhooks plugin, add a Generic destination pointed at the URL below — plays mark themselves instantly. Bulk: run a sync to pull your whole watched history.'),
      el('p', {}, el('code', {}, `${location.origin}/api/webhooks/jellyfin`)),
      el('div', { class: 'form-grid' },
        el('label', { class: 'full' }, 'Server ', jfBase),
        el('label', {}, 'API key ', jfKey),
        el('label', {}, 'User ID ', jfUser),
      ),
      el('div', { class: 'toolbar' },
        el('button', {
          class: 'primary', onclick: async () => {
            jfOut.textContent = 'Syncing…';
            try {
              const r = await api.jellyfinSync({ base_url: jfBase.value, api_key: jfKey.value, user_id: jfUser.value });
              jfOut.textContent = `Imported ${r.imported} new, merged ${r.merged} existing.`;
            } catch (e) { jfOut.textContent = e.message; jfOut.className = 'error-text'; }
          },
        }, 'Sync watched history'),
      ),
      jfOut,
    ),
    el('div', { class: 'panel' },
      el('h2', {}, 'Kodi'),
      el('p', { class: 'muted' }, 'Enable the web interface in Kodi settings (Control → Web interface), then pull watched movies below. Episodes and series follow in a later release.'),
      el('div', { class: 'form-grid' },
        el('label', { class: 'full' }, 'Server ', kodiBase),
        el('label', {}, 'Username ', kodiUser),
        el('label', {}, 'Password ', kodiPass),
      ),
      el('div', { class: 'toolbar' },
        el('button', {
          class: 'primary', onclick: async () => {
            kodiOut.textContent = 'Syncing…';
            try {
              const r = await api.kodiSync({ base_url: kodiBase.value, username: kodiUser.value, password: kodiPass.value });
              kodiOut.textContent = `Imported ${r.imported} of ${r.movies} watched movies.`;
            } catch (e) { kodiOut.textContent = e.message; kodiOut.className = 'error-text'; }
          },
        }, 'Sync watched movies'),
      ),
      kodiOut,
    ),
  );
}
