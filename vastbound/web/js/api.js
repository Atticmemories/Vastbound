// Vastbound Server — API client
async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail || detail; } catch {}
    throw new Error(detail);
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('json') ? res.json() : res.text();
}

export const api = {
  library: () => request('/library'),
  addMedia: (data) => request('/media', { method: 'POST', body: JSON.stringify(data) }),
  patchEntry: (id, patch) => request(`/media/${id}/entry`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteMedia: (id) => request(`/media/${id}`, { method: 'DELETE' }),
  logSession: (id, minutes) => request(`/media/${id}/session`, { method: 'POST', body: JSON.stringify({ minutes }) }),
  markEpisode: (id, season, episode, watched = true) =>
    request(`/media/${id}/episodes`, { method: 'POST', body: JSON.stringify({ season, episode, watched }) }),
  episodes: (id) => request(`/media/${id}/episodes`),
  stats: (params = '') => request(`/stats${params}`),
  taste: () => request('/taste'),
  achievements: () => request('/achievements'),
  addRule: (rule) => request('/achievements/rules', { method: 'POST', body: JSON.stringify(rule) }),
  rules: () => request('/achievements/rules'),
  deleteRule: (id) => request(`/achievements/rules/${id}`, { method: 'DELETE' }),
  jellyfinWebhookInfo: () => request('/settings'),
  jellyfinSync: (body) => request('/integrations/jellyfin/sync', { method: 'POST', body: JSON.stringify(body) }),
  kodiSync: (body) => request('/integrations/kodi/sync', { method: 'POST', body: JSON.stringify(body) }),
  importVastbound: (data) => request('/import/vastbound', { method: 'POST', body: JSON.stringify(data) }),
  importCsv: (text) => request('/import/csv', { method: 'POST', body: text, headers: { 'Content-Type': 'text/csv' } }),
  settings: () => request('/settings'),
  putSetting: (key, value) => request(`/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify(value) }),
};
