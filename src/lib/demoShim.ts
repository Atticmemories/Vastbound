// Browser-only demo shim activated ONLY when built with VITE_DEMO_MODE=true (e.g. GitHub Pages interactive preview).
// Tree-shaken out of normal self-hosted Node/Docker builds.

interface DemoItem {
  id: string;
  provider: string;
  providerLabel: string;
  type: string;
  title: string;
  creator: string;
  year: number | null;
  genre: string;
  description: string;
  poster: string;
  banner: string;
  totalUnits: number | null;
  progressUnit: string;
  releaseDate: string;
  externalUrl: string;
  score: number | null;
  studio?: string;
  cast?: string;
  language?: string;
}

const DEMO_FALLBACK_ITEMS: DemoItem[] = [
  { id: 'd-movie-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Dune: Part Two', creator: 'Denis Villeneuve', studio: 'Warner Bros.', cast: 'Timothée Chalamet, Zendaya', language: 'English', year: 2024, genre: 'Sci-Fi, Adventure', description: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.', poster: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2024-03-01', externalUrl: 'https://www.imdb.com/title/tt15239678/', score: 8.5 },
  { id: 'd-movie-2', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Arrival', creator: 'Denis Villeneuve', studio: 'Paramount', cast: 'Amy Adams, Jeremy Renner', language: 'English', year: 2016, genre: 'Sci-Fi, Drama', description: 'A linguist works with the military to communicate with alien lifeforms after mysterious spacecraft appear worldwide.', poster: 'https://m.media-amazon.com/images/M/MV5BMTExMzU0ODcxNDheQTJeQWpwZ15BbWU4MDE1OTI4MzAy._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2016-11-11', externalUrl: 'https://www.imdb.com/title/tt2543164/', score: 7.9 },
  { id: 'd-movie-3', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Parasite', creator: 'Bong Joon Ho', studio: 'NEON', cast: 'Song Kang-ho', language: 'Korean', year: 2019, genre: 'Thriller, Drama', description: 'Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.', poster: 'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2019-05-30', externalUrl: 'https://www.imdb.com/title/tt6751668/', score: 8.5 },
  { id: 'd-movie-4', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Spirited Away', creator: 'Hayao Miyazaki', studio: 'Studio Ghibli', language: 'Japanese', year: 2001, genre: 'Animation, Fantasy', description: 'During her family’s move to the suburbs, a sullen 10-year-old girl wanders into a world ruled by spirits and monsters.', poster: 'https://m.media-amazon.com/images/M/MV5BNTEyNmEwOWUtYzkyOC00ZTQ4LTllZmUtMjk0Y2ExOGUzYjRiXkEyXkFqcGc@._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2001-07-20', externalUrl: 'https://www.imdb.com/title/tt0245429/', score: 8.6 },
  { id: 'd-movie-5', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Blade Runner 2049', creator: 'Denis Villeneuve', studio: 'Warner Bros.', cast: 'Ryan Gosling, Harrison Ford', language: 'English', year: 2017, genre: 'Sci-Fi, Noir', description: 'A young Blade Runner’s discovery of a long-buried secret leads him to track down former Blade Runner Rick Deckard.', poster: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2017-10-06', externalUrl: 'https://www.imdb.com/title/tt1856101/', score: 8.0 },
  { id: 'd-movie-6', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Movie', title: 'Everything Everywhere All at Once', creator: 'Daniels', studio: 'A24', cast: 'Michelle Yeoh, Ke Huy Quan', language: 'English', year: 2022, genre: 'Sci-Fi, Action, Comedy', description: 'A middle-aged Chinese immigrant is swept up into an insane adventure across parallel universes.', poster: 'https://m.media-amazon.com/images/M/MV5BOWNmMzAzZmQtNDQ1NC00Nzk5LTkyMmUtNGI2N2NkOWM4MzEyXkEyXkFqcGc@._V1_SX600.jpg', banner: '', totalUnits: 1, progressUnit: 'custom', releaseDate: '2022-03-25', externalUrl: 'https://www.imdb.com/title/tt6710474/', score: 7.8 },
  { id: 'd-game-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Game', title: 'Elden Ring', creator: 'FromSoftware', studio: 'FromSoftware', language: 'English', year: 2022, genre: 'Action RPG', description: 'Rise, Tarnished, and be guided by grace to brandish the power of the Elden Ring and become an Elden Lord in the Lands Between.', poster: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg', banner: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg', totalUnits: 59, progressUnit: 'hours', releaseDate: '2022-02-25', externalUrl: 'https://store.steampowered.com/app/1245620/', score: 9.6 },
  { id: 'd-game-2', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Game', title: 'Disco Elysium - The Final Cut', creator: 'ZA/UM', studio: 'ZA/UM', language: 'English', year: 2019, genre: 'RPG, Mystery', description: 'A groundbreaking role-playing game with extraordinary freedom of choice in a haunting coastal city.', poster: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/632470/header.jpg', banner: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/632470/header.jpg', totalUnits: 23, progressUnit: 'hours', releaseDate: '2019-10-15', externalUrl: 'https://store.steampowered.com/app/632470/', score: 9.7 },
  { id: 'd-game-3', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Game', title: 'Outer Wilds', creator: 'Mobius Digital', studio: 'Mobius Digital', language: 'English', year: 2019, genre: 'Exploration, Mystery', description: 'An open world mystery about a solar system trapped in an endless 22-minute time loop.', poster: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/753640/header.jpg', banner: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/753640/header.jpg', totalUnits: 16, progressUnit: 'hours', releaseDate: '2019-05-30', externalUrl: 'https://store.steampowered.com/app/753640/', score: 9.4 },
  { id: 'd-game-4', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Game', title: 'Hollow Knight', creator: 'Team Cherry', studio: 'Team Cherry', language: 'English', year: 2017, genre: 'Metroidvania, Indie', description: 'Forge your own path in Hallownest, a vast ruined kingdom of insects and heroes.', poster: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg', banner: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg', totalUnits: 27, progressUnit: 'hours', releaseDate: '2017-02-24', externalUrl: 'https://store.steampowered.com/app/367520/', score: 9.5 },
  { id: 'd-book-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Book', title: 'Piranesi', creator: 'Susanna Clarke', language: 'English', year: 2020, genre: 'Fantasy, Mystery', description: 'Piranesi lives in the House—an infinite labyrinth of halls filled with statues and an imprisoned ocean.', poster: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg', banner: '', totalUnits: 272, progressUnit: 'pages', releaseDate: '2020-09-15', externalUrl: 'https://openlibrary.org/', score: 8.6 },
  { id: 'd-book-2', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Book', title: 'Dune', creator: 'Frank Herbert', language: 'English', year: 1965, genre: 'Sci-Fi, Classic', description: 'Set on the desert planet Arrakis, Dune tells the story of young Paul Atreides amid politics, religion, and ecology.', poster: 'https://covers.openlibrary.org/b/isbn/9780441172719-L.jpg', banner: '', totalUnits: 688, progressUnit: 'pages', releaseDate: '1965-08-01', externalUrl: 'https://openlibrary.org/', score: 9.1 },
  { id: 'd-comic-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Comic', title: 'The Sandman', creator: 'Neil Gaiman', studio: 'Vertigo', language: 'English', year: 1989, genre: 'Dark Fantasy, Horror', description: 'The Lord of Dreams escapes seventy years of captivity to reclaim his artifacts and rebuild his realm.', poster: 'https://covers.openlibrary.org/b/isbn/9781401225759-L.jpg', banner: '', totalUnits: 75, progressUnit: 'issues', releaseDate: '1989-01-01', externalUrl: 'https://openlibrary.org/', score: 9.2 },
  { id: 'd-comic-2', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Comic', title: 'Watchmen', creator: 'Alan Moore', studio: 'DC Comics', language: 'English', year: 1986, genre: 'Superhero, Noir', description: 'In an alternate 1985, costumed vigilantes confront conspiracy at the brink of nuclear war.', poster: 'https://covers.openlibrary.org/b/isbn/9781779501127-L.jpg', banner: '', totalUnits: 12, progressUnit: 'issues', releaseDate: '1986-09-01', externalUrl: 'https://openlibrary.org/', score: 9.4 },
  { id: 'd-music-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Music', title: 'Random Access Memories', creator: 'Daft Punk', language: 'English', year: 2013, genre: 'Electronic, Disco', description: 'A tribute to late-1970s and early-1980s American music, recorded with live studio musicians.', poster: 'https://covers.openlibrary.org/b/isbn/9780571300808-L.jpg', banner: '', totalUnits: 13, progressUnit: 'tracks', releaseDate: '2013-05-17', externalUrl: 'https://en.wikipedia.org/wiki/Random_Access_Memories', score: 9.0 },
  { id: 'd-pod-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Podcast', title: '99% Invisible', creator: 'Roman Mars', language: 'English', year: 2010, genre: 'Design, Architecture', description: 'Tiny stories about the unnoticed architecture and design that shape our world.', poster: '', banner: '', totalUnits: 580, progressUnit: 'episodes', releaseDate: '2010-09-03', externalUrl: 'https://99percentinvisible.org/', score: 9.1 },
  { id: 'd-audio-1', provider: 'demo', providerLabel: 'Demo Catalog', type: 'Audiobook', title: 'Project Hail Mary', creator: 'Andy Weir', language: 'English', year: 2021, genre: 'Sci-Fi, Adventure', description: 'A lone astronaut wakes up with amnesia and must save Earth from an extinction-level threat.', poster: 'https://covers.openlibrary.org/b/isbn/9780593135204-L.jpg', banner: '', totalUnits: 16, progressUnit: 'hours', releaseDate: '2021-05-04', externalUrl: 'https://openlibrary.org/', score: 9.2 },
];

function jsonResp(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function liveAniList(rawFetch: typeof fetch, type: 'ANIME' | 'MANGA', q: string, genre: string, studio: string, page: number) {
  const gql = `query ($page: Int, $perPage: Int, $type: MediaType, $search: String, $genre: String, $sort: [MediaSort]) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: $type, search: $search, genre: $genre, sort: $sort, isAdult: false) {
        id title { english romaji } coverImage { large } bannerImage genres episodes chapters averageScore description(asHtml: false) startDate { year } studios(isMain: true) { nodes { name } } siteUrl
      }
    }
  }`;
  const vars: Record<string, unknown> = { page, perPage: 20, type, sort: [q ? 'SEARCH_MATCH' : 'POPULARITY_DESC'] };
  if (q || studio) vars.search = q || studio;
  if (genre) vars.genre = genre;
  const r = await rawFetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: gql, variables: vars }),
  });
  const j = await r.json();
  const rows: any[] = j?.data?.Page?.media || [];
  const label = type === 'ANIME' ? 'Anime' : 'Manga';
  return {
    results: rows.map((m) => ({
      id: String(m.id),
      provider: 'anilist',
      providerLabel: 'AniList (Live)',
      type: label,
      title: String(m.title?.english || m.title?.romaji || 'Untitled'),
      creator: String(m.studios?.nodes?.[0]?.name || ''),
      studio: String(m.studios?.nodes?.[0]?.name || ''),
      language: 'Japanese',
      year: m.startDate?.year || null,
      genre: Array.isArray(m.genres) ? m.genres.slice(0, 3).join(', ') : '',
      description: String(m.description || '').replace(/<[^>]+>/g, '').slice(0, 280),
      poster: m.coverImage?.large || '',
      banner: m.bannerImage || '',
      totalUnits: type === 'ANIME' ? m.episodes || null : m.chapters || null,
      progressUnit: type === 'ANIME' ? 'episodes' : 'chapters',
      releaseDate: m.startDate?.year ? `${m.startDate.year}-01-01` : '',
      externalUrl: m.siteUrl || '',
      score: typeof m.averageScore === 'number' ? Number((m.averageScore / 10).toFixed(1)) : null,
    })),
    hasMore: Boolean(j?.data?.Page?.pageInfo?.hasNextPage),
    sources: ['AniList (Live)'],
  };
}

async function liveTvMaze(rawFetch: typeof fetch, q: string) {
  const url = q
    ? `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`
    : 'https://api.tvmaze.com/shows?page=0';
  const r = await rawFetch(url);
  const data = await r.json();
  const list: any[] = q ? (data || []).map((x: any) => x?.show).filter(Boolean) : (data || []).slice(0, 36);
  return {
    results: list.filter((s) => s?.id && s?.name).map((s) => ({
      id: String(s.id),
      provider: 'tvmaze',
      providerLabel: 'TVmaze (Live)',
      type: 'TV',
      title: String(s.name),
      creator: String(s.network?.name || s.webChannel?.name || ''),
      studio: String(s.network?.name || s.webChannel?.name || ''),
      language: String(s.language || ''),
      year: s.premiered ? Number(String(s.premiered).slice(0, 4)) || null : null,
      genre: Array.isArray(s.genres) ? s.genres.slice(0, 3).join(', ') : '',
      description: String(s.summary || '').replace(/<[^>]+>/g, '').slice(0, 280),
      poster: String(s.image?.medium || '').replace(/^http:/, 'https:'),
      banner: String(s.image?.original || '').replace(/^http:/, 'https:'),
      totalUnits: null,
      progressUnit: 'episodes',
      releaseDate: s.premiered || '',
      externalUrl: s.url || '',
      score: typeof s.rating?.average === 'number' ? s.rating.average : null,
    })),
    hasMore: false,
    sources: ['TVmaze (Live)'],
  };
}

export function installDemoShim() {
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return;
  const rawFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!urlStr.startsWith('/api/')) return rawFetch(input, init);

    const parsed = new URL(urlStr, window.location.origin);
    const p = parsed.pathname;

    if (p === '/api/health') return jsonResp({ status: 'ok', demo: true, storage: 'browser' });
    if (p === '/api/vault') return jsonResp(init?.method === 'PUT' ? { ok: true, demo: true } : { exists: false, state: null });
    if (p === '/api/vaults') return jsonResp({ vaults: [] });
    if (p.startsWith('/api/vaults/')) return jsonResp({ ok: true, demo: true });
    if (p.startsWith('/api/integrations/')) return jsonResp({ ok: true, demo: true, configured: false, items: [] });
    if (p.startsWith('/api/webhooks')) return jsonResp({ ok: true, webhooks: [] });
    if (p === '/api/catalog/health') return jsonResp({ ok: true, demo: true, sources: [] });
    if (p === '/api/catalog/playtimes') return jsonResp({ playtimes: {} });
    if (p === '/api/catalog/trailer') return jsonResp({ found: false, demo: true });
    if (p === '/api/catalog/details') return jsonResp({ demo: true });

    if (p === '/api/catalog/poster') {
      const title = (parsed.searchParams.get('title') || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const year = Number(parsed.searchParams.get('year')) || null;
      const match = DEMO_FALLBACK_ITEMS.find((x) => {
        const xNorm = x.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (xNorm !== title) return false;
        if (year && x.year && Math.abs(x.year - year) >= 2) return false;
        return true;
      });
      return jsonResp({ poster: match?.poster || '', banner: match?.banner || '', candidates: match?.poster ? [match.poster] : [] });
    }

    if (p === '/api/catalog/search') {
      const type = parsed.searchParams.get('type') || 'Movie';
      const q = (parsed.searchParams.get('q') || '').trim();
      const genre = (parsed.searchParams.get('genre') || '').trim();
      const studio = (parsed.searchParams.get('studio') || '').trim();
      const cast = (parsed.searchParams.get('cast') || '').trim();
      const language = (parsed.searchParams.get('language') || '').trim();
      const offset = Number(parsed.searchParams.get('offset') || 0);
      const page = Math.floor(offset / 20) + 1;

      try {
        if (type === 'Anime' || type === 'Manga') {
          const data = await liveAniList(rawFetch, type === 'Anime' ? 'ANIME' : 'MANGA', q, genre, studio, page);
          return jsonResp({ ...data, provider: 'AniList (Live Preview)', total: data.results.length, loadedTotal: data.results.length, offset, nextOffset: offset + data.results.length });
        }
        if (type === 'TV') {
          const data = await liveTvMaze(rawFetch, q || studio || cast);
          const filtered = data.results.filter((item) => {
            if (genre && !item.genre.toLowerCase().includes(genre.toLowerCase())) return false;
            if (language && !item.language.toLowerCase().includes(language.toLowerCase())) return false;
            if (studio && !item.studio.toLowerCase().includes(studio.toLowerCase())) return false;
            return true;
          });
          return jsonResp({ results: filtered, sources: ['TVmaze (Live)'], provider: 'TVmaze (Live Preview)', total: filtered.length, loadedTotal: filtered.length, offset: 0, nextOffset: filtered.length, hasMore: false });
        }
      } catch {
        // fall through to curated offline preview catalog
      }

      const pool = DEMO_FALLBACK_ITEMS.filter((item) => item.type === type);
      const hayFilter = (item: DemoItem) => {
        if (q && !`${item.title} ${item.creator} ${item.genre}`.toLowerCase().includes(q.toLowerCase())) return false;
        if (genre && !item.genre.toLowerCase().includes(genre.toLowerCase())) return false;
        if (studio && !`${item.studio || ''} ${item.creator}`.toLowerCase().includes(studio.toLowerCase())) return false;
        if (cast && !(item.cast || '').toLowerCase().includes(cast.toLowerCase())) return false;
        if (language && !(item.language || '').toLowerCase().includes(language.toLowerCase())) return false;
        return true;
      };
      const matched = pool.filter(hayFilter);
      const use = matched.length > 0 ? matched : pool;
      return jsonResp({
        results: use,
        sources: ['Interactive Demo Preview'],
        provider: 'Interactive Demo (self-host for full live catalog)',
        total: use.length,
        loadedTotal: use.length,
        offset: 0,
        nextOffset: use.length,
        hasMore: false,
      });
    }

    return jsonResp({ ok: true, demo: true });
  };
}
