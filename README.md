<div align="center">

<img src="docs/banner.jpg" alt="Vastbound — Your personal media universe" width="100%" />

# ✦ Vastbound

**Your entire media life — films, shows, anime, manga, games, books, comics, music, podcasts, and audiobooks — in one living, self-hosted archive.**

*Zero API keys. Zero subscriptions. Zero cloud lock-in. Just your worlds, beautifully connected.*

<p>
  <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/badge/CI-Build%20%26%20Verify-22c55e?style=for-the-badge&logo=githubactions&logoColor=white" alt="CI Status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-3b82f6?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0b0f17" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 7" />
  <a href="Dockerfile"><img src="https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Ready" /></a>
</p>

<p>
  <a href="#-why-vastbound">Why Vastbound</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-docker--self-hosting">Docker</a> ·
  <a href="#-live-data-sources">Sources</a> ·
  <a href="SECURITY.md">Security</a>
</p>

</div>

---

## ✨ Why Vastbound?

Most trackers split your life across five different apps — one for movies, one for books, one for games, one for anime, one for music — and lock your history behind accounts and paid APIs.

**Vastbound brings all ten formats under one roof**, runs straight on your machine or home server, discovers live metadata **without a single API key**, and stores everything in plain, atomic local JSON files you actually own.

> *Finished Elden Ring or watched Dune? Log it in one click. Never ran a timer? Vastbound still knows your time using real **HowLongToBeat** playtimes, runtimes, and smart averages — and lets manual logs override automatically whenever you want.*

---

## 🚀 Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎬 10 Media Formats, One Archive</h3>
      Track <strong>Movies, TV, Anime, Manga, Games, Books, Comics, Music, Podcasts,</strong> and <strong>Audiobooks</strong> with rich posters, metadata, notes, tags, ratings, and rewatches/replays.
    </td>
    <td width="50%" valign="top">
      <h3>🧭 Endless Keyless Discovery</h3>
      Search and scroll continuously across deduplicated multi-source feeds with horizontal row-by-row grids, natural aspect-ratio artwork, and cinema-wide 3-column game banners.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⏱️ Real Playtimes, Zero Nagging</h3>
      Games automatically resolve <strong>HowLongToBeat</strong> main-story hours via Steam AppID lookup. Stats derive from progress, runtimes, and format averages — session timers stay 100% optional.
    </td>
    <td width="50%" valign="top">
      <h3>🏷️ Format-Aware Statuses</h3>
      Every dropdown, badge, filter, and toast speaks the right language — <em>Watched</em> for movies, <em>Read</em> for books, <em>Played</em> for games, and <em>Listened</em> for music & podcasts.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🌌 Connected Worlds & Insights</h3>
      Link franchises inside the <strong>Constellation</strong> graph, organize chapters with <strong>Life Eras</strong>, track upcoming drops on <strong>Release Radar</strong>, and unlock phases inside the <strong>Trophy Vault</strong>.
    </td>
    <td width="50%" valign="top">
      <h3>🪶 Fluid Motion & Local Ownership</h3>
      Spring-animated nav pills, drawers, dropdowns, and page transitions powered by <code>motion</code> (respects <code>prefers-reduced-motion</code>). Persists atomically to local JSON with multi-vault profiles.
    </td>
  </tr>
</table>

### 🎯 Format-Aware Status Matrix

| Group | Formats | Queue | Active | Finished |
| --- | --- | --- | --- | --- |
| **Watch** | Movie · TV · Anime | `Watchlist` · `Backlog` | `Watching` · `On hold` | `Watched` · `Dropped` |
| **Read** | Book · Manga · Comic | `Reading list` · `To read` | `Reading` · `On hold` | `Read` · `Dropped` |
| **Play** | Game | `Wishlist` · `Backlog` | `Playing` · `On hold` | `Played` · `Dropped` |
| **Listen** | Music · Podcast · Audiobook | `Listen list` · `Queue` | `Listening` · `On hold` | `Listened` · `Dropped` |

---

## 🌐 Live Data Sources

Every lookup runs server-side through Express (`server.ts`) with bounded in-memory caching — **zero API keys required**:

| Format | Keyless Public Sources |
| --- | --- |
| 🎬 **Movies** | Apple Top Movies & Rentals RSS · Apple Movies Search · IMDb Suggestion Index |
| 📺 **TV** | TVmaze Shows Catalog (300+ pages) · Airing Schedules · Apple TV Search |
| 🍜 **Anime & Manga** | AniList GraphQL (full pagination) · Kitsu Public API |
| 🎮 **Games** | CheapShark / Metacritic · Steam Store · FreeToGame · **HowLongToBeat** playtimes |
| 📚 **Books** | Apple Books Charts & Search · Project Gutenberg (Gutendex) · Open Library |
| 💥 **Comics** | Apple Books Graphic Novels & Comics Search |
| 🎵 **Music** | Apple Music Most-Played · iTunes Top Albums · Deezer Charts & Search |
| 🎙️ **Podcasts & Audio** | Apple Marketing Tools Charts · iTunes RSS & Search |

---

## ⚡ Quick Start

### Prerequisites

- **Node.js 22+** (Node 20 LTS also works) & **npm**
- *(Optional)* **Docker** & **Docker Compose**

### Run Locally in 30 Seconds

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# 2. Install dependencies
npm install

# 3. Start the dev server (API + Vite frontend on port 3000)
npm run dev
```

Now open **[http://localhost:3000](http://localhost:3000)** and start building your universe.

### Optional Environment Config

Copy `.env.example` to `.env` if you want to customize storage or secure inbound Jellyfin webhooks:

```bash
cp .env.example .env
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port for the Express server. |
| `VASTBOUND_DATA_DIR` | `./.vastbound-data` | Folder for atomic JSON vault storage. |
| `JELLYFIN_WEBHOOK_SECRET` | *(unset)* | Shared secret (`X-Vastbound-Secret` / `?secret=`) verified via `crypto.timingSafeEqual`. |
| `TZ` | `UTC` | Optional timezone for heatmaps & daily activity dates. |

### Production Build

```bash
npm run lint    # Strict TypeScript check (tsc --noEmit)
npm run build   # Compile optimized Vite bundle into ./dist
npm start       # Launch Express production server on port 3000
```

---

## 🐳 Docker & Self-Hosting

Spin up Vastbound with persistent local storage and automatic health checks in one command:

```bash
docker compose up -d --build
```

- **App:** [http://localhost:3000](http://localhost:3000)
- **Vault data:** `./vastbound-data` → `/app/.vastbound-data`
- **Healthcheck:** `GET /api/health`
- **Jellyfin sync:** Built-in inbound webhook (`PlaybackStop` / `ItemMarkedPlayed`) + one-click library pull. Check **[SELF_HOST_UBUNTU.md](SELF_HOST_UBUNTU.md)** for full Ubuntu + reverse-proxy setup.

---

<details>
<summary><b>📡 API Reference (click to expand)</b></summary>

<br />

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/health` | Health status & vault existence check. |
| `GET /api/vault` · `PUT /api/vault` | Read or atomically save the active vault (`?vaultId=main`). |
| `GET /api/vaults` · `POST /api/vaults` | List or create household/mood vault profiles. |
| `PATCH /api/vaults/:id` · `DELETE /api/vaults/:id` | Update or delete a secondary vault profile. |
| `GET /api/catalog/search` | Paginated multi-source catalog discovery (`type`, `q`, `mode`, `offset`, `limit`, `coversOnly`). |
| `GET /api/catalog/details` | Extended metadata, Apple lookup, and Steam + HowLongToBeat playtime data. |
| `POST /api/catalog/playtimes` | Batch HowLongToBeat main-story playtime resolution for saved games. |
| `GET /api/integrations/status` | Jellyfin webhook URL & vault path status. |
| `POST /api/integrations/jellyfin` | Inbound Jellyfin webhook handler. |
| `POST /api/integrations/jellyfin/pull` | Pull Movies & Series from a Jellyfin server into your vault. |
| `GET/POST/DELETE /api/webhooks` | Manage outbound event webhooks. |
| `POST /api/webhooks/test` | Send a test payload to a webhook endpoint. |

</details>

<details>
<summary><b>🗂️ Project Structure & Scripts (click to expand)</b></summary>

<br />

```text
.
├── .github/workflows/ci.yml   # CI: typecheck, build, /api/health smoke test & Docker check
├── docs/banner.jpg            # README hero artwork
├── public/                    # Static assets & PWA icons
├── src/
│   ├── components/            # Pages, modals, PosterArt, AddStatusMenu, charts & dossiers
│   ├── lib/                   # Core metrics, playtime estimates, insights, storage & themes
│   ├── types/                 # Shared models & format-aware status helpers
│   ├── App.tsx                # Shell, routing, spring motion & background HLTB enrichment
│   └── index.css              # Tailwind CSS v4 tokens, themes & keyframes
├── server.ts                  # Express backend: catalog engine, HLTB proxy & atomic vault API
├── Dockerfile                 # Node 22 Alpine container image
├── docker-compose.yml         # Self-hosting stack with volume & healthcheck
├── SELF_HOST_UBUNTU.md        # Ubuntu deployment guide
├── SECURITY.md                # Security policy & hardening checklist
└── LICENSE                    # MIT License
```

| Script | Action |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port `3000`. |
| `npm run lint` | Run TypeScript type-check (`tsc --noEmit`). |
| `npm run build` | Build production frontend into `dist/`. |
| `npm start` | Run production Express server. |
| `npm run preview` | Preview built frontend bundle. |
| `npm run clean` | Remove `dist/` and `server.js`. |

</details>

---

## 🛠️ Continuous Integration

Every push and pull request triggers **[Build & Verify](.github/workflows/ci.yml)**:

1. Installs dependencies cleanly on **Node.js 22**.
2. Runs **TypeScript checking** (`npm run lint`).
3. Builds the production bundle (`npm run build`) and uploads `dist/`.
4. Boots the production server with a temporary vault and verifies `GET /api/health` returns `200 OK`.
5. Builds the **Docker image** end-to-end to confirm container packaging.

---

## 🔒 Security & Privacy

Vastbound is local-first and never ships private API keys to the browser. Read **[SECURITY.md](SECURITY.md)** for deployment hardening steps and how to report vulnerabilities privately.

---

<div align="center">

**Built for people who love stories across every medium.**

Released under the [MIT License](LICENSE) · Don't forget to ⭐ the repo if Vastbound feels like home!

</div>
