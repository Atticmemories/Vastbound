# Vastbound

**Your personal media universe — self-hosted, keyless, and local-first.**

Track **Movies, TV, Anime, Manga, Games, Books, Comics, Music, Podcasts, and Audiobooks** in one cohesive workspace with live multi-source discovery, real HowLongToBeat game playtimes, format-aware statuses, automatic time calculations, connected worlds, analytics, handcrafted achievements, and zero cloud lock-in.

[![Build & Verify](https://img.shields.io/badge/CI-Build%20%26%20Verify-2ea44f?logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)](Dockerfile)

---

## Key Features

- **Ten media formats, one archive** — Movies, TV, Anime, Manga, Games, Books, Comics, Music, Podcasts, and Audiobooks.
- **Format-aware statuses** — Options adapt automatically to what you're tracking:
  - *Watch* (Movies, TV, Anime): `Watchlist` · `Backlog` · `Watching` · `On hold` · `Watched` · `Dropped`
  - *Read* (Books, Manga, Comics): `Reading list` · `To read` · `Reading` · `On hold` · `Read` · `Dropped`
  - *Play* (Games): `Wishlist` · `Backlog` · `Playing` · `On hold` · `Played` · `Dropped`
  - *Listen* (Music, Podcasts, Audiobooks): `Listen list` · `Queue` · `Listening` · `On hold` · `Listened` · `Dropped`
- **Categorized quick-add dropdown** — Add titles from Discover directly into **Queue**, **Active**, or **Finished** groups from grid, list, or table views.
- **Deep keyless multi-source discovery** — Browse and search live feeds across public catalogs with deduplication, horizontal row-by-row grids, wide 3-column game banners, natural aspect-ratio artwork framing (with an optional uniform grid toggle in Settings), and automatic infinite scrolling.
- **Real playtime & automatic time tracking** — Game entries automatically resolve **HowLongToBeat** main-story playtimes via Steam AppID lookup (with edition-name cleanup fallback). Analytics compute time spent from actual progress, runtimes, and realistic per-format averages—manual session logging is strictly optional and overrides automatically whenever recorded.
- **Rich organization & reflection** — Shelves, Life Eras, Constellation relationship graph, Release Radar, Annual Chronicle recap, Goals, Insights charts, and a Trophy Vault with unlockable phases and custom rules.
- **Fluid motion & accessible themes** — Spring-animated navigation pills, page transitions, drawers, modals, and dropdowns powered by Framer Motion (`motion`), automatically respecting your OS `prefers-reduced-motion` setting and in-app Appearance preferences.
- **Local-first multi-vault storage** — All data persists atomically to local JSON files under `.vastbound-data/` (with optional multiple household/mood vaults). No external database or account login required.
- **Jellyfin integration** — Optional inbound webhook (`PlaybackStop` / `ItemMarkedPlayed`) and one-click Jellyfin library pull.

---

## Live Keyless Data Sources

Vastbound queries public catalog endpoints directly from the Express backend (`server.ts`) with bounded in-memory caching—no API keys needed:

| Format | Primary Public Sources |
| --- | --- |
| **Movies** | Apple Top Movies & Rentals RSS, Apple Movies Search, IMDb Suggestion Index |
| **TV** | TVmaze Shows Catalog (`300+` pages), Airing Schedules, Apple TV Search |
| **Anime & Manga** | AniList GraphQL (`pageInfo` pagination), Kitsu Public API |
| **Games** | CheapShark / Metacritic, Steam Store Search & Featured Feeds, FreeToGame, **HowLongToBeat** (Steam AppID playtime lookup) |
| **Books** | Apple Books Charts & Search, Project Gutenberg (Gutendex), Open Library |
| **Comics** | Apple Books Graphic Novels & Comics Search |
| **Music** | Apple Music Most-Played, iTunes Top Albums, Deezer Charts & Search |
| **Podcasts & Audiobooks** | Apple Marketing Tools Charts, iTunes RSS & Search |

---

## Quick Start

### Prerequisites

- **Node.js 22+** (or Node.js 20 LTS) and **npm**
- *(Optional)* **Docker** and **Docker Compose** for containerized self-hosting

### 1. Clone & install

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
npm install
```

### 2. Configure environment (optional)

Copy `.env.example` to `.env` if you want to customize the storage path or protect inbound Jellyfin webhooks:

```bash
cp .env.example .env
```

### 3. Run in development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The Express server serves both the `/api/*` backend routes and the Vite frontend on port `3000`.

### 4. Build & run for production

```bash
npm run lint     # TypeScript check (tsc --noEmit)
npm run build    # Compile production frontend into ./dist
npm start        # Run Express production server on port 3000
```

---

## Docker & Self-Hosting

Run Vastbound cleanly with persistent local storage using the included `Dockerfile` and `docker-compose.yml`:

```bash
docker compose up -d --build
```

- App URL: [http://localhost:3000](http://localhost:3000)
- Persistent vault directory: `./vastbound-data` → `/app/.vastbound-data`
- Healthcheck endpoint: `GET /api/health`
- Set `TZ=Your/Timezone` in `docker-compose.yml` to align calendar dates and heatmaps with your local clock.
- For detailed Ubuntu + reverse-proxy + Jellyfin instructions, see [SELF_HOST_UBUNTU.md](SELF_HOST_UBUNTU.md).

---

## Environment Variables

All environment variables are optional:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port for the Express HTTP server. |
| `VASTBOUND_DATA_DIR` | `./.vastbound-data` | Directory where vault JSON files and webhook configs are stored atomically. |
| `JELLYFIN_WEBHOOK_SECRET` | *(unset)* | Shared secret validated via `crypto.timingSafeEqual` on `POST /api/integrations/jellyfin` (pass via `X-Vastbound-Secret` header or `?secret=` query param). |
| `TZ` | `UTC` | Optional container/process timezone for dates and activity heatmaps. |

---

## Scripts Reference

| Command | Action |
| --- | --- |
| `npm run dev` | Start development server (`tsx server.ts`) with Vite middleware and live API routes. |
| `npm run lint` | Run strict TypeScript type-checking (`tsc --noEmit`). |
| `npm run build` | Build production static bundle into `dist/` (`vite build`). |
| `npm start` | Start production server (`NODE_ENV=production tsx server.ts`). |
| `npm run preview` | Preview built Vite bundle (frontend-only). |
| `npm run clean` | Remove `dist/` and `server.js`. |

---

## API Overview

| Method & Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Service health and vault existence check. |
| `GET /api/vault` · `PUT /api/vault` | Read or atomically save the active vault (`?vaultId=main`). |
| `GET /api/vaults` · `POST /api/vaults` | List or create household/mood vault profiles. |
| `PATCH /api/vaults/:id` · `DELETE /api/vaults/:id` | Rename, restyle, or remove a secondary vault profile. |
| `GET /api/catalog/search` | Paginated multi-source discovery (`type`, `q`, `mode`, `offset`, `limit`, `coversOnly`). |
| `GET /api/catalog/details` | Extended item metadata + Steam/HowLongToBeat playtime & Apple lookup details. |
| `POST /api/catalog/playtimes` | Batch HowLongToBeat main-story playtime resolution for saved games. |
| `GET /api/integrations/status` | Jellyfin webhook URL & vault path status. |
| `POST /api/integrations/jellyfin` | Inbound Jellyfin `PlaybackStop` / `ItemMarkedPlayed` webhook. |
| `POST /api/integrations/jellyfin/pull` | Pull movies and series from your Jellyfin server into a vault. |
| `GET/POST/DELETE /api/webhooks` | Manage outbound lifecycle webhook definitions. |
| `POST /api/webhooks/test` | Send a test payload to a configured webhook URL. |

---

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI: typecheck, build, smoke test & Docker check
├── public/                    # Static assets & PWA icons
├── src/
│   ├── components/            # Pages, modals, PosterArt, AddStatusMenu, charts, dossier views
│   ├── lib/                   # Core metrics, playtime estimation, insights, storage, themes, importers
│   ├── types/                 # Shared TypeScript models & format-aware status label helpers
│   ├── App.tsx                # Application shell, routing, Framer Motion transitions & auto-enrichment
│   └── index.css              # Tailwind CSS tokens, themes & motion keyframes
├── server.ts                  # Express backend: multi-wave catalog engine, HLTB proxy & atomic vault API
├── Dockerfile                 # Multi-arch Node 22 Alpine image
├── docker-compose.yml         # Self-hosting stack with persistent volume & healthcheck
├── SELF_HOST_UBUNTU.md        # Step-by-step Ubuntu deployment guide
├── SECURITY.md                # Security policy & self-hosting hardening guide
└── LICENSE                    # MIT License
```

---

## Continuous Integration

Every push and pull request runs [.github/workflows/ci.yml](.github/workflows/ci.yml), which:

1. Installs dependencies on Node.js 22.
2. Runs TypeScript checking (`npm run lint`).
3. Compiles the production bundle (`npm run build`) and uploads `dist/`.
4. Boots the production server with a temporary vault directory and verifies `GET /api/health` responds `200 OK`.
5. Builds the Docker image to verify container packaging.

---

## Security & Privacy

Vastbound is designed for local ownership and never ships private API keys to the browser. Please review [SECURITY.md](SECURITY.md) for deployment hardening tips and private vulnerability reporting instructions.

---

## License

Released under the [MIT License](LICENSE).
