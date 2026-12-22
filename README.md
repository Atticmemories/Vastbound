<div align="center">

<img src="docs/banner.jpg" alt="Vastbound — Your personal media universe" width="100%" />

# ✦ Vastbound

**Your entire media life — films, shows, anime, manga, games, books, comics, music, podcasts, and audiobooks — in one living, self-hosted archive.**

*Zero API keys. Zero subscriptions. Zero cloud lock-in. Just your worlds, beautifully connected.*

<p>
  <a href="https://atticmemories.github.io/Vastbound/"><img src="https://img.shields.io/badge/Live%20Showcase-GitHub%20Pages-e2a355?style=for-the-badge&logo=githubpages&logoColor=0b0f17" alt="Live Showcase Site" /></a>
  <a href="https://github.com/Atticmemories/Vastbound/actions/workflows/ci.yml"><img src="https://img.shields.io/badge/CI-Build%20%26%20Verify-22c55e?style=for-the-badge&logo=githubactions&logoColor=white" alt="CI Status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-3b82f6?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0b0f17" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 7" />
  <a href="Dockerfile"><img src="https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Ready" /></a>
</p>

<p>
  <a href="#-watch-the-demo">Demo Video</a> ·
  <a href="https://atticmemories.github.io/Vastbound/">Showcase Site</a> ·
  <a href="#-why-vastbound">Why Vastbound</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-docker--self-hosting">Docker</a> ·
  <a href="#-live-data-sources">Sources</a> ·
  <a href="SECURITY.md">Security</a>
</p>

</div>

---

## 🎬 Watch the Demo

<div align="center">

<a href="https://atticmemories.github.io/Vastbound/">
  <img src="docs/vastbound-demo-preview.gif" alt="Vastbound animated showcase preview — click for full 1080p video with audio" width="100%" />
</a>

**🔊 [Play Full 1080p Video with Audio on Showcase Site](https://atticmemories.github.io/Vastbound/)** · **[Download `docs/vastbound-demo.mp4` (1:22 · 23 MB)](docs/vastbound-demo.mp4)**

*Note: GitHub strips `<video>` tags referencing repo files in Markdown READMEs—the preview above plays inline automatically, and the showcase site hosts the full 1080p video player with sound. (You can also drag-and-drop `docs/vastbound-demo.mp4` straight into GitHub's README editor to get a native inline MP4 player with audio.)*

</div>

---

## 🌐 Live Showcase Site (GitHub Pages)

Like [Tonkatsu Box](https://github.com/hacan359/tonkatsu_box), Vastbound runs an Express backend for keyless API proxying, HLTB lookups, Jellyfin webhooks, and atomic local JSON storage—so the **full app is self-hosted via Docker or Node.js**, while **GitHub Pages** hosts the public showcase site & interactive preview:

- **Showcase URL:** [https://atticmemories.github.io/Vastbound/](https://atticmemories.github.io/Vastbound/)
- **Source:** [`docs/index.html`](docs/index.html) deployed automatically by [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
- **One-time activation on GitHub:** Open **Repository Settings → Pages → Build and deployment → Source** and select **GitHub Actions** (or **Deploy from a branch → `main` / `/docs`**).

---

## ✨ Why Vastbound?

Most trackers split your life across five different apps — one for movies, one for books, one for games, one for anime, one for music — and lock your history behind accounts and paid APIs.

**Vastbound brings all ten formats under one roof**, runs straight on your machine or home server, discovers live metadata **without a single API key**, and stores everything in plain, atomic local JSON files you actually own.

| Capability | Typical Media Servers | Anime-Only Trackers | API-Key Trackers | ✦ Vastbound |
| --- | :---: | :---: | :---: | :---: |
| **10 media formats in one archive** | 1–2 | 1–2 | 2–3 | **✓ All 10** |
| **Zero API keys required** | Partial | ✓ | ✗ (3–4 keys) | **✓ Zero** |
| **Live multi-source discovery** | ✗ | ✓ | ✓ | **✓ Keyless** |
| **HowLongToBeat + auto stats** | ✗ | ✗ | Partial | **✓ Built-in** |
| **Atomic local JSON ownership** | SQLite | Cloud | Postgres | **✓ Plain JSON** |
| **Brandless trailers & universe graph** | ✗ | ✗ | ✗ | **✓ Included** |

> *Finished Elden Ring or watched Dune? Log it in one click. Never ran a timer? Vastbound still knows your time using real **HowLongToBeat** playtimes, runtimes, and smart averages — and lets manual logs override automatically whenever you want.*

---

## 🚀 Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎬 10 Media Formats, One Archive</h3>
      Track <strong>Movies, TV, Anime, Manga, Games, Books, Comics, Music, Podcasts,</strong> and <strong>Audiobooks</strong> with rich posters, metadata, notes, tags, weighted rating rubrics, and rewatches/replays.
    </td>
    <td width="50%" valign="top">
      <h3>🧭 Keyless Discovery & Universal Filters</h3>
      Search across deduplicated multi-source feeds with live server-side <strong>Genre, Studio, Actor/Cast, Language,</strong> and <strong>Rating</strong> filters, abbreviation-aware fuzzy search (e.g. <code>rdr</code> → <em>Red Dead Redemption</em>), and cinema-wide 3-column game banners.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🖼️ Auto-Healing Posters & Smart Caching</h3>
      Every title resolves up to <strong>6 fallback artwork URLs</strong> across providers with automatic retry, backed by a bounded <strong>600-entry LRU server cache</strong> with automatic 5-minute garbage collection and a client cache that never persists failed misses.
    </td>
    <td width="50%" valign="top">
      <h3>🎞️ Brandless Embedded Trailers</h3>
      Click-to-watch trailers inside details views (and smooth corner hover previews) for <strong>Movies, TV, Anime,</strong> and <strong>Games</strong>—using Steam HLS streams with a cropped chromeless fallback and zero exposed branding.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⏱️ Real Playtimes, Zero Nagging</h3>
      Games automatically resolve <strong>HowLongToBeat</strong> main-story hours via Steam AppID lookup. Stats derive from progress, runtimes, and format averages—session timers stay 100% optional.
    </td>
    <td width="50%" valign="top">
      <h3>🏷️ Format-Aware Statuses & Undo Safety</h3>
      Every dropdown, badge, filter, and toast speaks the right language — <em>Watched</em>, <em>Read</em>, <em>Played</em>, and <em>Listened</em>. Accidental deletes include a <strong>6-second Undo toast</strong> and full keyboard/<code>Escape</code> navigation.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🌌 Connected Worlds & Insights</h3>
      Link franchises inside the <strong>Constellation</strong> graph, organize chapters with <strong>Life Eras</strong>, track upcoming drops on <strong>Release Radar</strong>, review your <strong>Annual Chronicle</strong>, and unlock phases inside the <strong>Trophy Vault</strong>.
    </td>
    <td width="50%" valign="top">
      <h3>🎨 Appearance Studio & Local Ownership</h3>
      <strong>6 WCAG-tuned themes</strong>, configurable <strong>Poster / Text / Display Width</strong> sizes, Adaptive Bento / Uniform Grid / List / Table layouts, <strong>⌘K Command Palette</strong>, PWA offline support, and atomic local JSON with multi-vault profiles.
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

Every lookup runs server-side through Express (`server.ts`) with bounded LRU caching and automatic garbage collection — **zero API keys required** (optional `TMDB_API_KEY` / `OMDB_API_KEY` / `GOOGLE_BOOKS_API_KEY` unlock extra sources if you add them to `.env`):

| Format | Keyless Public Sources |
| --- | --- |
| 🎬 **Movies** | Wikidata SPARQL (Actor / Studio / Language) · Apple Top Movies & Genre RSS · IMDb Suggestion Index |
| 📺 **TV** | TVmaze Shows Catalog (300+ pages, genre/language/network) · TVmaze Cast Credits · Airing Schedules |
| 🍜 **Anime & Manga** | AniList GraphQL (native Studio / Genre / Country queries) · Kitsu Public API · MangaDex |
| 🎮 **Games** | CheapShark / Metacritic · Steam Store & HLS Trailers · FreeToGame · **HowLongToBeat** playtimes |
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
git clone https://github.com/Atticmemories/Vastbound.git
cd Vastbound

# 2. Install dependencies
npm install

# 3. Start the dev server (API + Vite frontend on port 3000)
npm run dev
```

Now open **[http://localhost:3000](http://localhost:3000)** and start building your universe.

### Optional Environment Config

Copy `.env.example` to `.env` if you want to customize storage, optional API keys, or secure inbound Jellyfin webhooks:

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
| `GET /api/catalog/search` | Paginated multi-source discovery (`type`, `q`, `mode`, `offset`, `limit`, `coversOnly`, `platform`, `genre`, `studio`, `cast`, `language`, `minScore`). |
| `GET /api/catalog/poster` | Multi-candidate artwork resolver returning up to 6 fallback URLs per title. |
| `GET /api/catalog/trailer` | Brandless trailer lookup (Steam HLS or cropped embed) for Movie, TV, Anime, and Game. |
| `GET /api/catalog/details` | Extended metadata, credits, ratings, and Steam + HowLongToBeat playtime data. |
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
├── .github/workflows/ci.yml     # CI: typecheck, build, /api/health smoke test & Docker check
├── .github/workflows/pages.yml  # GitHub Pages deployment for docs/ showcase site
├── docs/
│   ├── banner.jpg               # README & showcase hero artwork
│   ├── index.html               # GitHub Pages live showcase site
│   └── vastbound-demo.mp4       # 1080p showcase video (1:22)
├── public/                      # Static assets & PWA icons
├── src/
│   ├── components/              # Pages, modals, PosterArt, CinemaTrailerPlayer, charts & dossiers
│   ├── lib/                     # Core metrics, posterResolver, playtime estimates, insights & themes
│   ├── types/                   # Shared models & format-aware status helpers
│   ├── App.tsx                  # Shell, routing, keyboard shortcuts, Undo toast & spring motion
│   └── index.css                # Tailwind CSS v4 tokens, 6 WCAG themes & keyframes
├── server.ts                    # Express backend: catalog engine, Wikidata/AniList/TVmaze filters, LRU GC & vault API
├── Dockerfile                   # Node 22 Alpine container image
├── docker-compose.yml           # Self-hosting stack with volume & healthcheck
├── SELF_HOST_UBUNTU.md          # Ubuntu deployment guide
├── SECURITY.md                  # Security policy & hardening checklist
└── LICENSE                      # MIT License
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

## 🛠️ Continuous Integration & Deployment

- **[Build & Verify](.github/workflows/ci.yml)** — on every push and PR: installs dependencies on Node.js 22, runs `npm run lint`, builds `dist/`, boots the production server with a temporary vault to verify `GET /api/health`, and builds the Docker image end-to-end.
- **[Deploy Showcase Site](.github/workflows/pages.yml)** — automatically publishes `docs/` (showcase landing page, hero banner, and 1080p demo video) to **[atticmemories.github.io/Vastbound](https://atticmemories.github.io/Vastbound/)**.

---

## 🔒 Security & Privacy

Vastbound is local-first and never ships private API keys to the browser. Read **[SECURITY.md](SECURITY.md)** for deployment hardening steps and how to report vulnerabilities privately via [GitHub Issues / Security Advisories](https://github.com/Atticmemories/Vastbound/security).

---

<div align="center">

**Built for people who love stories across every medium.**

Released under the [MIT License](LICENSE) · ⭐ [Star Vastbound on GitHub](https://github.com/Atticmemories/Vastbound) if it feels like home!

</div>
