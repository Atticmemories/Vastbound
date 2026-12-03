// Vastbound Sync & Integrations View
import { api } from '../api.js';
import { el, toast } from '../ui.js';

export async function renderIntegrations(root) {
  root.innerHTML = '';
  root.append(
    el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Sync & Integrations')),
    jellyfinPanel(),
    kodiPanel()
  );
}

function jellyfinPanel() {
  const base = el('input', { class: 'search-input', placeholder: 'http://jellyfin.local:8096' });
  const key = el('input', { class: 'search-input', placeholder: 'Jellyfin API Key' });
  const user = el('input', { class: 'search-input', placeholder: 'Jellyfin User ID' });
  const out = el('p', { style: 'margin-top:1rem;' });

  const webhookUrl = `${location.origin}/api/webhooks/jellyfin`;

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Jellyfin Live Sync & Webhooks'),
    el('p', { class: 'text-muted', style: 'margin-bottom:1rem;' }, 'Two ways to integrate with your Jellyfin server:'),
    el('ol', { style: 'padding-left:1.25rem;margin-bottom:1.5rem;color:var(--text-muted);' },
      el('li', {}, 'Realtime Webhook: Install the Jellyfin Webhooks plugin, create a Generic destination pointing to the webhook URL below, and select all playback events.'),
      el('li', {}, 'Bulk History Sync: Enter your server credentials below and pull your entire watched history instantly.')
    ),
    el('div', { style: 'margin-bottom:1.5rem;' },
      el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Webhook Endpoint URL'),
      el('div', { style: 'font-family:monospace;background:var(--bg-app);padding:10px;border-radius:var(--radius-sm);border:1px solid var(--border-subtle);color:var(--accent-gold);user-select:all;' }, webhookUrl)
    ),
    el('div', { style: 'display:grid;grid-template-columns:1fr;gap:1rem;margin-bottom:1rem;' },
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Jellyfin Server URL'), base),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'API Key'), key),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'User ID'), user),
    ),
    el('div', { style: 'display:flex;justify-content:flex-end;' },
      el('button', {
        class: 'btn btn-primary', onclick: async () => {
          out.textContent = 'Syncing with Jellyfin...';
          out.style.color = 'var(--text-muted)';
          try {
            const res = await api.jellyfinSync({ base_url: base.value, api_key: key.value, user_id: user.value });
            out.textContent = `Success! Imported ${res.imported} new items, merged ${res.merged} existing.`;
            out.style.color = 'var(--accent-green)';
            toast('Jellyfin sync completed!');
          } catch (e) {
            out.textContent = `Sync failed: ${e.message}`;
            out.style.color = 'var(--accent-red)';
          }
        }
      }, 'Run Full Jellyfin History Sync')
    ),
    out
  );
}

function kodiPanel() {
  const base = el('input', { class: 'search-input', placeholder: 'http://kodi.local:8080' });
  const user = el('input', { class: 'search-input', placeholder: 'Username' });
  const pass = el('input', { type: 'password', class: 'search-input', placeholder: 'Password' });
  const out = el('p', { style: 'margin-top:1rem;' });

  return el('div', { class: 'panel' },
    el('h2', { style: 'font-family:var(--font-serif);font-size:1.75rem;margin-top:0;' }, 'Kodi JSON-RPC Sync'),
    el('p', { class: 'text-muted', style: 'margin-bottom:1.5rem;' }, 'Enable the web interface in Kodi settings (Services → Control) to sync your watched movie database.'),
    el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem;' },
      el('div', { style: 'grid-column:1/-1;' }, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Kodi URL'), base),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Username'), user),
      el('div', {}, el('label', { class: 'text-muted', style: 'display:block;font-size:0.85rem;margin-bottom:4px;' }, 'Password'), pass),
    ),
    el('div', { style: 'display:flex;justify-content:flex-end;' },
      el('button', {
        class: 'btn btn-primary', onclick: async () => {
          out.textContent = 'Syncing with Kodi...';
          try {
            const res = await api.kodiSync({ base_url: base.value, username: user.value, password: pass.value });
            out.textContent = `Success! Imported ${res.imported} watched movies.`;
            out.style.color = 'var(--accent-green)';
            toast('Kodi sync completed!');
          } catch (e) {
            out.textContent = `Sync failed: ${e.message}`;
            out.style.color = 'var(--accent-red)';
          }
        }
      }, 'Run Kodi Movie Sync')
    ),
    out
  );
}
