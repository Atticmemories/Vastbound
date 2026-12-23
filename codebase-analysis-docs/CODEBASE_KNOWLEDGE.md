# Vastbound — Master Codebase Knowledge Document

> **Self-Contained Architectural & Engineering Brain Dump**  
> Purpose: Enables an engineer or LLM with no prior session context to safely implement features, fix bugs, and refactor across the entire Vastbound codebase.  
> All file paths are **relative to the repository root**. Line counts and `HASH8` values reflect the verified Pass 0 snapshot (with `server.ts` and `.env.example` updated post-source-expansion).

---

## Table of Contents

1. [High-Level Overview (Phase 1)](#1-high-level-overview-phase-1)
   - [1.1 Application Purpose, Domain & Target Users](#11-application-purpose-domain--target-users)
   - [1.2 Tech Stack & Runtime Modes](#12-tech-stack--runtime-modes)
   - [1.3 Directory Structure](#13-directory-structure)
   - [1.4 Feature Catalog & Business Purposes](#14-feature-catalog--business-purposes)
   - [1.5 High-Level Feature Interaction Map](#15-high-level-feature-interaction-map)
2. [System Architecture Deep Dive (Phase 2)](#2-system-architecture-deep-dive-phase-2)
   - [2.1 Overall System Architecture](#21-overall-system-architecture)
   - [2.2 End-to-End Data Flows](#22-end-to-end-data-flows)
   - [2.3 Persistence & Multi-Vault Storage Layer](#23-persistence--multi-vault-storage-layer)
   - [2.4 Third-Party Integrations & Source Expansion](#24-third-party-integrations--source-expansion)
   - [2.5 Cross-Cutting Concerns](#25-cross-cutting-concerns)
3. [Feature-by-Feature Analysis (Phase 3)](#3-feature-by-feature-analysis-phase-3)
   - [3.1 Overview & Home Dashboard](#31-overview--home-dashboard)
   - [3.2 Library, Hover Preview & Smart Search](#32-library-hover-preview--smart-search)
   - [3.3 Discover Catalog, Trailers & Universal Poster Resolver](#33-discover-catalog-trailers--universal-poster-resolver)
   - [3.4 Living Dossier, Media-Type Progress & Physical Cases](#34-living-dossier-media-type-progress--physical-cases)
   - [3.5 Shelves, Life Eras & Constellation Map](#35-shelves-life-eras--constellation-map)
   - [3.6 Release Radar](#36-release-radar)
   - [3.7 Insights, Personal Atlas & Annual Chronicle](#37-insights-personal-atlas--annual-chronicle)
   - [3.8 Trophy Vault, Custom Rules & Unlock Ceremony](#38-trophy-vault-custom-rules--unlock-ceremony)
   - [3.9 Studio: Appearance, Adaptive Modules, Extensions & Backups](#39-studio-appearance-adaptive-modules-extensions--backups)
   - [3.10 Smart Importers & Self-Import Engine](#310-smart-importers--self-import-engine)
   - [3.11 Multi-Vaults, Session Timer, Command Palette & Couch Mode](#311-multi-vaults-session-timer-command-palette--couch-mode)
   - [3.12 Self-Host Integrations: Jellyfin Sync, Scrobble & Webhooks](#312-self-host-integrations-jellyfin-sync-scrobble--webhooks)
   - [3.13 Static Demo Showcase Mode (GitHub Pages)](#313-static-demo-showcase-mode-github-pages)
4. [Nuances, Subtleties & Gotchas (Phase 4)](#4-nuances-subtleties--gotchas-phase-4)
5. [Technical Reference & Glossary (Phase 5)](#5-technical-reference--glossary-phase-5)
   - [5.1 Domain Glossary](#51-domain-glossary)
   - [5.2 Pass 0 File Index (Key Files)](#52-pass-0-file-index-key-files)
   - [5.3 Core Modules & Exported Functions](#53-core-modules--exported-functions)
   - [5.4 Data Model & Entity-Relationship Diagram](#54-data-model--entity-relationship-diagram)
   - [5.5 Backend REST API Reference](#55-backend-rest-api-reference)
   - [5.6 Complete Discovery Sources Matrix](#56-complete-discovery-sources-matrix)
   - [5.7 Assumptions & Confidence Ledger](#57-assumptions--confidence-ledger)
6. [Final State Block](#6-final-state-block)

---

## 1. High-Level Overview (Phase 1)

### 1.1 Application Purpose, Domain & Target Users

**Vastbound** is a local-first, self-hostable, all-in-one personal media archive ("universe") covering **10 media formats**:

`Movie`, `TV`, `Anime`, `Manga`, `Game`, `Book`, `Comic`, `Music`, `Podcast`, and `Audiobook` (`MEDIA_TYPES` in `src/types/vastbound.ts`).

Instead of scattering watchlists, reading logs, game backlogs, vinyl shelves, and podcast queues across Letterboxd, AniList, Goodreads, Steam, Backloggd, and spreadsheets, Vastbound unifies them inside a single privacy-respecting archive with:
- **Zero required API keys or accounts** — 18 keyless public discovery sources work out of the box.
- **Optional server-side enrichment** — 17 optional environment variable slots (12 active in `server.ts`, 5 reserved) upgrade coverage silently when supplied.
- **Full data ownership** — atomic local JSON vault files on disk (`.vastbound-data/`), mirrored into browser IndexedDB (with rolling snapshots) and `localStorage`, plus SHA-256-verified JSON backups and CSV exports.
- **Editorial, collector-first aesthetics** — 6 curated themes, tactile physical media spines/cases, weighted rating rubrics, memory scrapbooks, achievement trophies, and adaptive module presets.

**Target Users**
1. **Multi-format collectors & enthusiasts** tracking books, games, films, anime, music, and podcasts in one place.
2. **Self-hosters** running Docker Compose on Ubuntu/homelabs alongside Jellyfin/Plex/Kodi.
3. **Privacy-minded migrators** consolidating exports from IMDb, Letterboxd, Trakt, MAL, AniList, Goodreads, Steam, and Notion.
4. **Prospective evaluators** trying the browser-only interactive demo hosted at GitHub Pages (`docs/app/`) before self-hosting.

### 1.2 Tech Stack & Runtime Modes

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| UI Framework | React | `^19.0.1` |
| Language | TypeScript | `^7.0.2` (`tsc --noEmit` via `npm run lint`) |
| Bundler | Vite | `^8.3.0` (`@vitejs/plugin-react`, `@tailwindcss/vite`) |
| Styling | Tailwind CSS v4 + CSS custom properties | `--vb-*` design tokens managed in `src/lib/themes.ts` |
| Icons & Motion | `lucide-react` (`^0.546.0`), `motion` (`^12.23.24`) | Reduced-motion aware (`data-reduced-motion`) |
| Video Playback | `hls.js` (`^1.7.5`) | Trailer playback in `CinemaTrailerPlayer.tsx` |
| Offline / PWA | `vite-plugin-pwa` (`^2.0.0`) | Disabled when `VITE_DEMO_MODE=true` |
| Backend Server | Express | `^4.21.2` executed via `tsx server.ts` |
| Runtime | Node.js 22 Alpine (Docker) | Port `3000`, `VOLUME ["/app/.vastbound-data"]` |
| AI SDK (optional dep) | `@google/genai` (`^2.4.0`) | Present in `package.json`; not required by core tracking |

**Three Execution Modes**
1. **Development (`npm run dev`)**: `tsx server.ts` starts Express on port `3000` and mounts Vite dev middleware. HMR is disabled when `DISABLE_HMR=true`.
2. **Production / Docker (`npm start`)**: `npm run build` outputs `dist/`; `NODE_ENV=production tsx server.ts` serves `dist/` statically and exposes all `/api/*` routes.
3. **Interactive Static Demo (`VITE_DEMO_MODE=true npx vite build --base=./ --outDir=docs/app`)**: Activates `src/lib/demoShim.ts` to intercept `fetch('/api/*')` in the browser, queries AniList & TVmaze directly from client CORS endpoints (falling back to curated demo items), disables PWA service worker generation, and persists changes exclusively in browser storage.

### 1.3 Directory Structure

```text
.
├── server.ts                       # Single-file Express backend: vaults, 18 keyless + 12 active optional catalog providers, poster/trailer/identify resolvers, Jellyfin/scrobble/webhooks
├── package.json                    # Scripts (dev, start, build, preview, lint) & dependencies
├── tsconfig.json                   # TypeScript config
├── vite.config.ts                  # Vite + Tailwind v4 + conditional VitePWA + copy-unbundled-src-assets plugin
├── index.html                      # HTML entry point
├── metadata.json                   # App metadata
├── Dockerfile                      # node:22-alpine build + healthcheck
├── docker-compose.yml              # Self-host service definition w/ host.docker.internal for Jellyfin
├── .env.example                    # Documented optional env vars (zero required)
├── .github/workflows/
│   ├── ci.yml                      # CI validation workflow
│   └── pages.yml                   # GitHub Pages showcase deployment
├── docs/                           # Showcase site (index.html, banner, demo video/gif, built docs/app/)
├── codebase-analysis-docs/         # This knowledge base & supplemental assets/
│   ├── CODEBASE_KNOWLEDGE.md
│   └── assets/sources-matrix.md
└── src/
    ├── main.tsx                    # React mount + optional demoShim activation
    ├── App.tsx                     # Root state controller, routing shell, keyboard/couch nav, modals, timer dock
    ├── types/vastbound.ts          # Canonical schema: MEDIA_TYPES, WorldItem, VastboundState, AppearanceSettings, CatalogResult
    ├── lib/
    │   ├── core.ts                 # State CRUD, demo seed, matching index, rubric scoring, trophies, verified backups, CSV I/O
    │   ├── storage.ts              # Hybrid persistence (Server API + IndexedDB + snapshots + localStorage) & vault profiles
    │   ├── importers.ts            # Multi-format CSV/JSON smart importer (IMDb, Letterboxd, MAL, Goodreads, Steam, Vastbound self-import, etc.)
    │   ├── posterResolver.ts       # Persistent client poster queue with exponential backoff retries & pub/sub
    │   ├── smartSearch.ts          # Abbreviation/acronym/alias + bounded Levenshtein fuzzy search
    │   ├── insights.ts             # Personal Atlas analytics engine, time windows, CSV export
    │   ├── themes.ts               # 6 themes, typography, density, safe CSS token override engine, skin presets
    │   ├── modules.ts              # 14 toggleable adaptive modules + 4 presets (minimalist, balanced, collector, selfhost)
    │   ├── extensions.ts           # Declarative extension manifests (tokens, custom fields, shelf templates)
    │   ├── colorAtmosphere.ts      # Cover-art dominant hue sampling for ambient atmosphere
    │   ├── demoShim.ts             # Browser-only /api/* interceptor for static GitHub Pages preview
    │   ├── sound.ts                # Optional UI sound effects
    │   ├── imageUtils.ts           # Client image utilities
    │   ├── useCouchNavigation.ts   # Big-screen keyboard/TV focus navigation hook
    │   └── usePWAInstall.ts        # Install prompt hook
    └── components/                 # 10 primary pages + 12 modals + 12 specialized widgets
```

### 1.4 Feature Catalog & Business Purposes

| Feature | Business Purpose | Primary Files |
| --- | --- | --- |
| **Overview Dashboard** | Gives immediate momentum & delight: continue-active queue, mood/context picks, narrative summary, and quick vault preview so users return daily. | `src/components/OverviewPage.tsx`, `TonightPickPanel.tsx`, `GoalsPanel.tsx` |
| **Library & Shelves** | Core system of record: fast filtering, sorting, multi-view browsing (`grid`, `physical`, `list`, `table`, `shelf`), bulk actions, and curated custom shelves. | `src/components/LibraryPage.tsx`, `ShelvesPage.tsx`, `HoverPreviewCard.tsx`, `smartSearch.ts` |
| **Discover Catalog** | Eliminates manual data entry across 10 formats via endless wave-based aggregation from 18 keyless + 12 active optional API providers, with live ownership sync. | `src/components/ExploreCatalogPage.tsx`, `DiscoveryDossierModal.tsx`, `server.ts` |
| **Universal Poster Resolver** | Guarantees crisp, title+year-accurate artwork everywhere (Library, Shelves, Hover Preview, Dossier) even when upstream CDNs throttle or fail transiently. | `src/lib/posterResolver.ts`, `src/components/PosterArt.tsx`, `server.ts` (`/api/catalog/poster`) |
| **Living Dossier** | Deep archival journal per title: media-type-accurate progress tracking, episode/chapter checklists (only where appropriate), game hours, weighted rubrics, revisit runs, scrapbook moments, connections, spoiler shield, and physical case rendering. | `src/components/LivingDossierModal.tsx`, `PhysicalMediaObject.tsx`, `RubricRadarChart.tsx`, `IdentifyModal.tsx` |
| **Life Eras & Constellation** | Turns flat lists into autobiographical storytelling: group worlds by life chapter and visualize franchise/adaptation graphs interactively. | `src/components/LifeErasPage.tsx`, `ConstellationPage.tsx` |
| **Release Radar** | Surfaces upcoming and recently released entries from the user's archive so nothing anticipated slips by. | `src/components/ReleaseRadarPage.tsx` |
| **Insights & Annual Chronicle** | Quantifies habits (hours, heatmaps, taste distribution, top worlds) and turns them into shareable year-in-review narratives & CSV reports. | `src/components/InsightsPage.tsx`, `AnnualChronicleModal.tsx`, `src/lib/insights.ts` |
| **Trophy Vault** | Gamifies archive depth across rarity tiers (`Common` → `Mythic`) with custom user rules, celebratory unlock ceremonies, and bespoke trophy media. | `src/components/VaultPage.tsx`, `UnlockCeremonyModal.tsx`, `TrophyCardArt.tsx`, `TrophyEmblem.tsx` |
| **Studio & Extensions** | Makes the app feel personal without code forks: themes, layout modes, typography, adaptive module presets, declarative extensions, verified backups, and smart importers. | `src/components/StudioPage.tsx`, `LayeredCustomizationPanel.tsx`, `themes.ts`, `modules.ts`, `extensions.ts` |
| **Multi-Vault & Automation** | Supports separate archives (personal, family, test) plus automated tracking via Jellyfin webhooks/LAN pull, generic scrobbling, and outbound webhook testing. | `VaultSwitcherModal.tsx`, `storage.ts`, `server.ts` |
| **Command Palette, Timer & Couch Mode** | Power-user ergonomics: instant `Cmd/Ctrl+K` navigation, live stopwatch logging into `SessionEvent`, and big-screen TV/keyboard control. | `CommandPaletteModal.tsx`, `SessionTimerDock.tsx`, `SessionModal.tsx`, `useCouchNavigation.ts` |

### 1.5 High-Level Feature Interaction Map

```mermaid
flowchart LR
  Discover[Discover Catalog] -->|Add w/ externalIds & metadata| Core[VastboundState]
  Importers[Smart Importers & Self-Import] -->|normalizeImportedState + matchIndex| Core
  SelfHost[Jellyfin Sync & Scrobble] -->|Match & progress update| Core
  Timer[Live Session Timer] -->|logSession minutes| Core
  Core --> Library[Library & Hover Preview]
  Core --> Shelves[Custom Shelves]
  Core --> Dossier[Living Dossier]
  Core --> Eras[Life Eras & Constellation]
  Core --> Radar[Release Radar]
  Core --> Insights[Insights & Chronicle]
  Core --> Vault[Trophy Vault & Ceremonies]
  Core -->|buildOwnedMatchIndex| Discover
  Poster[Poster Resolver Queue] -.->|Persistent retry + cache| Library
  Poster -.-> Shelves
  Poster -.-> Dossier
  Poster -.-> Discover
  Studio[Studio: Themes/Modules/Extensions] -->|CSS vars & enabledModules| Core
```

---

## 2. System Architecture Deep Dive (Phase 2)

### 2.1 Overall System Architecture

Vastbound uses a **thick-client SPA + lightweight aggregation/persistence proxy** architecture. All canonical domain logic (rubrics, trophy evaluation, smart search, matching, importers, analytics) runs in pure TypeScript under `src/lib/` so it works identically online, offline, in Docker, and in static GitHub Pages demo builds. `server.ts` handles what browsers cannot do reliably: filesystem persistence, CORS-free multi-provider fan-out, server-side secret injection, poster/trailer scraping, and inbound LAN webhooks.

```mermaid
flowchart TB
  subgraph Browser["Browser (React 19 SPA)"]
    App["App.tsx (State Orchestrator)"]
    Libs["src/lib/* (core, importers, insights, smartSearch, themes, modules)"]
    PR["posterResolver.ts (Max 6 concurrent, exp backoff)"]
    IDB["IndexedDB (primary + 12 snapshots) & localStorage"]
    SW["Workbox Service Worker (prod only)"]
  end

  subgraph Server["Express Backend (server.ts :3000)"]
    API["22 /api/* REST Routes"]
    Cache["In-Memory LRU/TTL Caches (max 600, 15m TTL / 45s empty)"]
    FS[".vastbound-data/ (vaults JSON, webhooks, jellyfin state)"]
    FanOut["Wave-Based Provider Aggregator"]
  end

  subgraph External["Upstream Services"]
    Keyless["18 Keyless Public Sources (Apple, IMDb, TVmaze, AniList, Kitsu, MangaDex, Steam, GOG, FreeToGame, CheapShark, Wikidata, IA, OpenLibrary, Gutendex, MusicBrainz, Deezer, LibriVox)"]
    Opt["12 Active Optional APIs (TMDB, OMDb, Trakt, RAWG, MobyGames, Google Books, Hardcover, NYT Books, Comic Vine, Discogs, Last.fm, Podcast Index)"]
    LAN["Local Jellyfin Server / Webhook Targets"]
  end

  App <--> Libs
  App <--> IDB
  App <--> PR
  App -->|fetch /api/*| API
  PR -->|GET /api/catalog/poster| API
  API <--> Cache
  API <--> FS
  API --> FanOut
  FanOut --> Keyless
  FanOut -.->|skipped silently if env blank| Opt
  API <--> LAN
```

### 2.2 End-to-End Data Flows

#### A. Initial State Hydration & Persistence (`src/lib/storage.ts`)
1. On startup, `loadInitialState(vaultId)` races three reads in parallel: `GET /api/vault`, IndexedDB `primary` store, and `localStorage` fallback key (`vastbound:state:v2` or `vastbound:state:v2:<vaultId>`).
2. Each non-null payload is passed through `normalizeImportedState()` in `src/lib/core.ts` to guarantee schema completeness and preserve metadata fields.
3. Candidates are sorted descending by `updatedAt` ISO string; the newest wins.
4. If no store has data: `'main'` seeds `createDemoState()`; secondary vaults seed `createEmptyState()`.
5. Every mutation calls `persistState(state, takeSnapshot, vaultId)` which writes **IndexedDB** (pruning `snapshots` to `MAX_SNAPSHOTS = 12`), writes **`localStorage`**, and sends `PUT /api/vault`. Failure returns `{ ok: false, error }` only if all three fail.

#### B. Discover Search + Ownership Sync
```mermaid
sequenceDiagram
  participant U as User
  participant E as ExploreCatalogPage.tsx
  participant S as server.ts (/api/catalog/search)
  participant P as Upstream Providers
  participant C as core.ts (buildOwnedMatchIndex)

  U->>E: Search "witcher" (Game, wave=0)
  E->>S: GET /api/catalog/search?type=Game&q=witcher&mode=search
  S->>P: Promise.all([Steam, GOG, FreeToGame, CheapShark, iOS, optional RAWG/MobyGames])
  P-->>S: ProviderBatch[]
  S->>S: interleaveAndDedupe + cache (15m TTL)
  S-->>E: { results, sources, hasMore }
  E->>C: isCatalogResultOwned(result, ownedIndex)
  C-->>E: true/false (matches externalIds, exact normalized title+year, no-article title)
  E-->>U: Render cards with accurate Owned / Add state
```

#### C. Persistent Universal Poster Resolution
```mermaid
sequenceDiagram
  participant UI as PosterArt.tsx (anywhere)
  participant Q as posterResolver.ts
  participant API as server.ts (/api/catalog/poster)

  UI->>Q: subscribePosterCandidates(type, title, year, listener)
  Q-->>UI: Immediate cache hit (if vb-poster-cache-v4 has entry)
  Q->>API: Queued fetch (MAX_CONCURRENT = 6)
  API->>API: Strict yearDiff <= 1 (Movie/TV/Anime/Game) OR edition drift allowed (Book/Comic/Audio/Music)
  API-->>Q: { poster, banner, candidates[] }
  alt Valid candidates returned
    Q->>Q: Persist to localStorage (vb-poster-cache-v4) & notify subscribers
    Q-->>UI: Update image candidates
  else Empty or network error
    Q->>Q: Progressive backoff retry (2s -> 60s) + window 'online' listener
  end
```

### 2.3 Persistence & Multi-Vault Storage Layer

- **Server directory**: `VASTBOUND_DATA_DIR` env var, defaulting to `./.vastbound-data` (`server.ts:14`).
- **Multi-vault storage**: `vaults/` subdirectory (`server.ts:18`), with registry metadata (`id`, `name`, `subtitle`, `accentColor`, `createdAt`, `updatedAt`, `itemCount`). Vault IDs are validated against `/^[a-z0-9][a-z0-9_-]{0,39}$/` (`src/lib/storage.ts:31`) to prevent path traversal.
- **Browser storage**:
  - IndexedDB DB `vastbound-universe-db` v1 with object stores `primary` and `snapshots` (max 12 rolling snapshots).
  - `localStorage` fallback keys: `vastbound:state:v2`, `vastbound:active-vault:v1`, `vastbound:vault-registry:v1`.
  - Poster cache key: `vb-poster-cache-v4` (purges legacy `v1`–`v3` entries automatically).

### 2.4 Third-Party Integrations & Source Expansion

`server.ts` provides a unified `ProviderBatch` abstraction (`{ source, results, hasMore }`) feeding format-specific wave functions:
- `fetchMoviesWave`, `fetchTVWave`, `fetchGamesWave`, `fetchBooksWave`, `fetchComicsWave`, `fetchMusicWave`, `fetchPodcastsWave`, `fetchAudiobooksWave` (plus Anime & Manga waves via AniList/Kitsu/MangaDex).
- **18 keyless source entries** reported by `GET /api/integrations/sources` run with zero `.env` configuration.
- **12 active optional API keys** are checked at runtime via `process.env.*` and silently return empty batches when blank (zero UI fields for API keys).
- **5 reserved optional keys** (`TVDB_API_KEY`, `IGDB_CLIENT_ID`, `SPOTIFY_CLIENT_ID`, `FANART_API_KEY`, `SIMKL_CLIENT_ID`) are detected as configured/unconfigured in `/api/integrations/sources` for future opt-in expansion.

*(See [Section 5.6](#56-complete-discovery-sources-matrix) and `codebase-analysis-docs/assets/sources-matrix.md` for the full matrix.)*

### 2.5 Cross-Cutting Concerns

| Concern | Implementation |
| --- | --- |
| **Security & URL Safety** | `isSafeMediaUrl` & `isSafeExternalUrl` (`src/lib/core.ts:250-262`) sanitize links; `safeHttps()` in `server.ts` upgrades/validates upstream image URLs; `applyAppearanceToDocument()` in `src/lib/themes.ts:243-256` restricts custom CSS overrides to a strict `SAFE_TOKEN_KEYS` allowlist and rejects `[{};<>\\]`. Optional `JELLYFIN_WEBHOOK_SECRET` guards inbound Jellyfin webhooks. No API key values are ever returned by `/api/integrations/sources`. |
| **Caching & Resilience** | Server in-memory cache (`CACHE_TTL_MS = 15m`, `EMPTY_CACHE_TTL_MS = 45s`, `MAX_CACHE_ENTRIES = 600`, `server.ts:58-60`) allows fast recovery from transient empty hits/rate limits. Client `posterResolver.ts` runs up to 6 concurrent lookups with exponential backoff and `online` event recovery. |
| **Theming & Design Tokens** | 6 themes (`obsidian`, `forest`, `midnight`, `sakura`, `paper`, `parchment`), 3 font pairings, 3 density levels, 4 text scales, 3 display scales, custom radius (`0–24px`), backdrop opacity (`0–60%`), surface textures (`clean`, `film-grain`, `paper-grain`). Applied directly as `--vb-*` CSS variables and `data-*` attributes on `document.documentElement`. |
| **Offline & PWA** | `vite-plugin-pwa` caches static assets + Google Fonts (`CacheFirst`, 365d) while excluding `/api/` from navigation fallback (`navigateFallbackDenylist: [/^\/api\//]` in `vite.config.ts:54`). Automatically disabled in `VITE_DEMO_MODE=true` builds. |
| **Accessibility & Motion** | `reducedMotion` sets `data-reduced-motion="true"`. `couchMode` enables enlarged focus rings and keyboard-first navigation via `useCouchNavigation.ts`. |
| **Backup Integrity** | `createVerifiedBackup` / `parseAndVerifyBackup` (`src/lib/core.ts:2810-2823`) wrap exports with cryptographic checksum verification while `importers.ts` gracefully handles unverified/raw backups too. |

---

## 3. Feature-by-Feature Analysis (Phase 3)

### 3.1 Overview & Home Dashboard
- **Entry points**: `src/components/OverviewPage.tsx`, `TonightPickPanel.tsx`, `GoalsPanel.tsx`.
- **Business purpose**: Immediate orientation, emotional narrative framing (`getOverviewNarrative` tuned to `reflective | playful | minimal | off`), and low-friction resumption of active media.
- **Technical mechanics**: Renders user-ordered, toggleable `HomeWidgetId` blocks (`continue`, `for-you`, `because`, `most-time`, `new-releases`, `recent`, `vault-preview`). Hero backdrop uses `onError` hide fallback so broken images never display empty frames. Respects media-type-appropriate progress phrasing (Movies show `Watched` / `%` rather than `0/1 episodes`).
- **Interactions**: Clicking cards opens `LivingDossierModal`; `TonightPickPanel` filters backlog/planning by mood/time budget; `GoalsPanel` evaluates `AnnualGoal[]` live against `VastboundState`.

### 3.2 Library, Hover Preview & Smart Search
- **Entry points**: `src/components/LibraryPage.tsx`, `HoverPreviewCard.tsx`, `src/lib/smartSearch.ts`.
- **Business purpose**: High-density browsing, curation, and instant retrieval across thousands of entries.
- **Technical mechanics**: Supports 5 view modes (`grid`, `physical`, `list`, `table`, `shelf`). `scoreSmartMatch()` in `src/lib/smartSearch.ts:253` executes a 7-stage scoring pipeline:
  1. Exact / prefix title match (`1000` / `850`).
  2. Alias expansion (`SEARCH_ALIASES` covering ~120 game, film, TV, anime, book acronyms like `rdr2`, `tlou`, `atla`, `aot`, `eeaa`, `phm`) (`980`–`820`).
  3. Dynamic initialism/acronym extraction (`extractInitialisms` converting Roman numerals `ii`→`2`) (`790` / `640`).
  4. Word-boundary prefix & substring match (`580+` / `440`).
  5. Bounded Levenshtein typo tolerance (distance ≤ 1–2) (`320` / `350`).
  6. Ordered first-letter subsequence match (`290`).
  7. Secondary metadata haystack (`creator`, `studio`, `cast`, `genre`, `language`, `tags`, `shelves`, `note`, `withWho`, `platform`, `trackingSource`, `watchFormat`, `description`) (`220` / `160`).
  - Short mid-word substring hits (like `rdr` inside `murder`) are demoted to score `90`.
- **Gotcha fixed**: `HoverPreviewCard.tsx` uses `<PosterArt>` instead of raw `<img>` so preview panes inherit persistent poster resolution and never show blank artwork.

### 3.3 Discover Catalog, Trailers & Universal Poster Resolver
- **Entry points**: `src/components/ExploreCatalogPage.tsx`, `DiscoveryDossierModal.tsx`, `CinemaTrailerPlayer.tsx`, `PosterArt.tsx`, `src/lib/posterResolver.ts`, `server.ts` (`/api/catalog/{search,details,playtimes,poster,trailer,identify}`).
- **Business purpose**: Zero-friction catalog discovery across 10 formats with accurate ownership badges and rich previews.
- **Technical mechanics**:
  - Wave-based pagination (`wave=0, 1, 2...`) interleaves batches across providers and deduplicates (`interleaveAndDedupe`).
  - Ownership checks call `buildOwnedMatchIndex(state.items)` and `isCatalogResultOwned(result, index)` (`src/lib/core.ts:2692-2722`), keeping Discover synchronized with imported JSON/CSV items.
  - `CinemaTrailerPlayer.tsx` uses `hls.js` when needed for streaming trailers returned by `/api/catalog/trailer`.
  - `PosterArt.tsx` subscribes via `subscribePosterCandidates()` to the global queue in `posterResolver.ts`, advancing through fallback candidate URLs on `<img>` error and retrying failed lookups with progressive backoff (`2s` → `60s`).

### 3.4 Living Dossier, Media-Type Progress & Physical Cases
- **Entry points**: `src/components/LivingDossierModal.tsx`, `PhysicalMediaObject.tsx`, `RubricRadarChart.tsx`, `IdentifyModal.tsx`.
- **Business purpose**: Turns each entry from a row into a rich collectible artifact.
- **Technical mechanics**:
  - **Media-type accurate controls**:
    - `supportsUnitGrid`: restricted to `['TV', 'Anime', 'Manga', 'Comic', 'Podcast', 'Music']` when `progressTotal === null || progressTotal > 1`. Movies never show `0/1 episodes`, `Fill 1–N`, or `Check all`.
    - `Live Tracking & Platform` season/episode tracker: restricted to `['TV', 'Anime', 'Podcast']`.
    - `Game`: displays minimal `Xh played` tracker (`+1h` / `+5h`) without TV streaming chrome.
  - **Weighted Rubrics**: `DEFAULT_RUBRICS` per `MediaType` scored `0–10` and rendered via `RubricRadarChart.tsx`.
  - **Physical Cases**: `PhysicalMediaObject.tsx` renders tactile book spines, vinyl sleeves, and steelbooks when `physicalShelf` module is enabled.
  - **Scrapbook & Revisits**: Inline scene stills, quotes, audio notes, timestamps, and rewatch/replay run history.
  - **Identify Modal**: Re-matches an existing entry against `/api/catalog/identify` to repair posters/IDs/metadata without losing personal notes or ratings.
  - **Connections**: Bidirectional graph links (`CONNECTION_KINDS`: `sequel`/`prequel`, `adaptation`/`source`, `spinoff`/`parent`, `remake`/`original`, `season`/`previousSeason`, `companion`, `edition`).

### 3.5 Shelves, Life Eras & Constellation Map
- **Shelves** (`ShelvesPage.tsx`): Groups items via comma-separated `item.shelves` string (`splitList()`), inherits `<PosterArt>` for consistent covers, supports custom shelf templates from extensions.
- **Life Eras** (`LifeErasPage.tsx`): Named autobiographical periods (`startDate`, optional `endDate`, `accentColor`, `reflection`). Items bind explicitly via `eraId` or fall back via date heuristics in `findEraForWorld()` (`src/lib/core.ts:230`).
- **Constellation Map** (`ConstellationPage.tsx`): Interactive graph visualization traversing `WorldItem.connections` via `getConnectionsFor()` and `getConnectedUniverse()`.

### 3.6 Release Radar
- **Entry point**: `src/components/ReleaseRadarPage.tsx`.
- **Business purpose**: Highlights upcoming and newly released entries from the user's archive using `releaseDate` (`YYYY-MM-DD`).
- **Cross-feature link**: Gated by `enabledModules.radar` (on by default in `balanced`, `collector`, and `selfhost` presets).

### 3.7 Insights, Personal Atlas & Annual Chronicle
- **Entry points**: `src/components/InsightsPage.tsx`, `AnnualChronicleModal.tsx`, `src/lib/insights.ts`.
- **Business purpose**: Reflects longitudinal media habits and generates exportable summaries.
- **Technical mechanics**: `computePersonalAtlas()` aggregates session events + `estimateItemMinutes()` (using `AVERAGE_MEDIA_MINUTES` per format when explicit minutes aren't logged) across configurable `INSIGHT_WINDOWS`. Exports CSV via `exportAtlasCsv()`. Panels are reorderable/hideable via `insightOrder` / `insightHidden`.

### 3.8 Trophy Vault, Custom Rules & Unlock Ceremony
- **Entry points**: `src/components/VaultPage.tsx`, `UnlockCeremonyModal.tsx`, `TrophyCardArt.tsx`, `TrophyEmblem.tsx`.
- **Business purpose**: Rewards curation breadth, streaks, milestones, and completions.
- **Technical mechanics**: `evaluateAchievements(state)` (`src/lib/core.ts:1601`) runs built-in phased achievements (`TROPHY_PHASES`) plus user-defined `CustomAchievementRule[]` (`total_collected`, `total_completed`, `logged_hours`, `media_types`, `favorites`, `completed_by_type`). Custom local image/GIF/clip overrides store in `settings.trophyMedia[achievementId]`. Newly unlocked trophies trigger `UnlockCeremonyModal.tsx` with optional audio from `src/lib/sound.ts`.

### 3.9 Studio: Appearance, Adaptive Modules, Extensions & Backups
- **Entry points**: `src/components/StudioPage.tsx`, `LayeredCustomizationPanel.tsx`, `src/lib/themes.ts`, `src/lib/modules.ts`, `src/lib/extensions.ts`.
- **Adaptive Modules (`src/lib/modules.ts`)**: 14 feature flags grouped under `Navigation`, `World Details`, `Header & Tools`, and `Advanced`. Four presets (`minimalist`, `balanced`, `collector`, `selfhost`) plus automatic `'custom'` detection via `detectPreset()`.
- **Extensions (`src/lib/extensions.ts`)**: Declarative JSON manifests (`kind: 'vastbound-extension'`) supporting 4 safe capabilities (`tokens`, `fields`, `shelves`, `webhook-template`) with zero arbitrary JS execution. Includes built-in toggleable `Criterion Collector Pack` (`vastbound.criterion-pack`).
- **Skin Presets**: Export/import visual appearance independently via `createSkinPresetJson()` / `parseSkinPresetJson()` (`kind: 'vastbound-skin-preset'`).

### 3.10 Smart Importers & Self-Import Engine
- **Entry point**: `src/lib/importers.ts` (`previewSmartImport`, `commitSmartImport`).
- **Business purpose**: Lossless migration into Vastbound from external services AND round-trip re-import of Vastbound's own exports.
- **Key behaviors**:
  - **Two-phase flow**: `previewSmartImport()` parses and classifies matches/updates/new items before `commitSmartImport()` mutates state.
  - **Vastbound Self-Import**: Supports `kind: 'vastbound-full-backup'`, `{ state }`, `{ vault }`, or raw `WorldItem[]`, preserving `externalIds`, `studio`, `cast`, `language`, ratings, and playback fields through `normalizeImportedState()`.
  - **External format quirks handled**: Properly distinguishes `"Reading"` (`In progress`) vs `"Reading list"` (`Planning`), maps Letterboxd Watchlist CSV rows to `Planning` (not `Completed`), and preserves IMDb `Const` IDs and Steam `appid` values into `externalIds` so Discover immediately marks imported entries as owned.

### 3.11 Multi-Vaults, Session Timer, Command Palette & Couch Mode
- **Multi-Vaults** (`VaultSwitcherModal.tsx`, `storage.ts`): Create/rename/delete isolated vaults (cannot delete `'main'`). Works offline via local vault registry fallback.
- **Live Session Timer** (`SessionTimerDock.tsx`, `SessionModal.tsx`): Floating stopwatch that logs real elapsed minutes directly into `SessionEvent[]` via `logSession()`.
- **Command Palette** (`CommandPaletteModal.tsx`): Global fuzzy launcher across pages, actions, and owned items.
- **Couch Mode** (`src/lib/useCouchNavigation.ts`): Keyboard/D-pad spatial navigation and enlarged focus treatments for TV/projector setups.

### 3.12 Self-Host Integrations: Jellyfin Sync, Scrobble & Webhooks
- **Server routes**: `/api/integrations/sources`, `/api/integrations/status`, `/api/integrations/jellyfin`, `/api/integrations/jellyfin/pull`, `/api/tracking/scrobble`, `/api/webhooks*`.
- **Docker host reachability**: `docker-compose.yml` configures `extra_hosts: ["host.docker.internal:host-gateway"]` so containerized Vastbound can pull libraries from Jellyfin on the Ubuntu host.
- **Webhook security**: Inbound Jellyfin webhooks honor optional `JELLYFIN_WEBHOOK_SECRET`. Outbound webhook CRUD & test trigger run server-side (`/api/webhooks/test`).

### 3.13 Static Demo Showcase Mode (GitHub Pages)
- **Files**: `src/lib/demoShim.ts`, `vite.config.ts`, `.github/workflows/pages.yml`, `docs/`.
- **Build command**: `VITE_DEMO_MODE=true npx vite build --base=./ --outDir=docs/app`.
- **Behavior**: Intercepts all `/api/*` calls in `window.fetch`, queries live CORS-friendly AniList & TVmaze for Anime/Manga/TV, falls back cleanly to `DEMO_FALLBACK_ITEMS` for other formats and offline states, disables Workbox SW registration, and avoids touching any server.

---

## 4. Nuances, Subtleties & Gotchas (Phase 4)

**"Things You Must Know Before Changing Code"**

1. **Poster Matching Year-Lock vs Edition Drift (`server.ts` `/api/catalog/poster`)**:
   - Strict `yearDiff <= 1` MUST remain enforced for **`Movie`, `TV`, `Anime`, and `Game`** so unrelated remakes/sequels never steal posters (e.g., *Spider-Man* 2001/2002 vs *Brand New Day* 2026; *Dune* 1984 vs 2021).
   - Print/audio formats (`Book`, `Comic`, `Audiobook`, `Podcast`, `Music`) allow edition/reprint year drift, and Podcasts support creator-prefixed matching. Do NOT apply strict visual year locks uniformly to books/comics or classic titles will return zero candidates.
2. **Persistent Poster Retry Cache Versioning (`src/lib/posterResolver.ts`)**:
   - Cache key is `vb-poster-cache-v4` and actively purges legacy `v1`–`v3` entries. Any breaking change to server poster matching logic should bump this version suffix so clients drop stale wrong posters immediately.
3. **Always Use `<PosterArt>` — Never Raw `<img>` for Posters**:
   - Hover previews, shelves, and cards previously went blank when using raw `<img>` tags. `<PosterArt>` integrates retry queues, candidate cycling, and cache updates. Keep `onError` hide handlers on decorative hero/dossier backdrops.
4. **Canonical Ownership Matching (`src/lib/core.ts`)**:
   - Discover badges and importers MUST use `normalizeMatchTitle`, `normalizeMatchTitleNoArticle`, `buildOwnedMatchIndex`, `isCatalogResultOwned`, and `findMatchingWorldItem`. Writing ad-hoc `.toLowerCase()` comparisons will reintroduce Discover/import desync bugs.
5. **Preserving Metadata During Import (`normalizeImportedState`)**:
   - Adding a new field to `WorldItem` requires updating `normalizeImportedState()` in `src/lib/core.ts:2868` AND checking `src/lib/importers.ts`; otherwise imports and IndexedDB reloads will silently drop the new field.
6. **Media-Type-Specific Progress Chrome**:
   - Never render `0/1 episodes`, `Fill 1–N`, or `Live Tracking & Platform` unconditionally. Keep `supportsUnitGrid` limited to `['TV', 'Anime', 'Manga', 'Comic', 'Podcast', 'Music']` with `progressTotal === null || progressTotal > 1`, and keep live season/episode tracking limited to `['TV', 'Anime', 'Podcast']`.
7. **Zero-Key Optional API Contract**:
   - Every provider reading `process.env.*` in `server.ts` MUST return an empty `ProviderBatch` silently when the key is blank or a request fails. Never add UI inputs for API keys, and never return secret values from `/api/integrations/sources` (only boolean `configured`).
8. **Upstream Rate Limits & Excluded Sources**:
   - **Jikan (`api.jikan.moe/v4`)** was intentionally **excluded** after timing out in this environment so Anime/Manga waves never stall (AniList, Kitsu, and MangaDex remain fast and keyless).
   - **MusicBrainz** enforces strict rate limits and can return `503` transiently during bursts; `fetchMusicBrainzAlbums` catches errors cleanly so Deezer & Apple Catalog keep Music search instantaneous.
   - **Internet Archive Comics** (`archive.org/advancedsearch.php`) works (`200 OK`, 1,100+ hits for `batman`), though Apple Comics often fills top `wave=0` slots first via round-robin deduplication.
9. **`vite.config.ts` Demo Mode & Asset Copy**:
   - `VitePWA` is conditionally omitted when `process.env.VITE_DEMO_MODE === 'true'` to prevent service worker scope conflicts on GitHub Pages subpaths (`./`).
   - Do not remove the `copy-unbundled-src-assets` plugin in `vite.config.ts:90-104`.
10. **Multi-Vault Storage Consistency**:
    - Always validate vault IDs against `/^[a-z0-9][a-z0-9_-]{0,39}$/` before composing file paths or storage keys. Never allow deletion of `'main'`.
11. **Safe CSS Override Allowlist**:
    - Extensions and user token overrides pass through `SAFE_TOKEN_KEYS` and `isSafeCssValue()` (`src/lib/themes.ts:243-256`). Extending themeability requires adding keys to both `OVERRIDABLE_DESIGN_TOKENS` (`src/lib/extensions.ts`) and `SAFE_TOKEN_KEYS`.
12. **Do Not Modify Snapshot-Only Files Unnecessarily**:
    - `docs/app/` is a compiled static bundle; rebuild only when client code changes (`VITE_DEMO_MODE=true npx vite build --base=./ --outDir=docs/app`). `.env.example` documents keys without secrets; `.vastbound-data/` holds live runtime state.

---

## 5. Technical Reference & Glossary (Phase 5)

### 5.1 Domain Glossary

| Term | Definition |
| --- | --- |
| **World / WorldItem** | A single tracked media entry of any of the 10 `MediaType` values (`src/types/vastbound.ts:339`). |
| **Vault** | An isolated archive profile (`VaultProfile`) with its own items, events, goals, eras, and settings. Default vault ID is `'main'`. |
| **Living Dossier** | The full-detail modal (`LivingDossierModal.tsx`) for inspecting and editing a `WorldItem`. |
| **Life Era** | A named autobiographical period (`LifeEra`) grouping worlds across dates. |
| **Constellation** | The interactive relationship graph built from bidirectional `WorldConnection` links. |
| **Scrapbook Moment** | A saved still, quote, audio snippet, or timestamped note embedded inside a `WorldItem`. |
| **Revisit Entry** | A logged rewatch, replay, or reread run with its own date, rating, note, and `withWho`. |
| **Weighted Rubric** | Per-format rating criteria (`RubricCriterion[]`, weights 1–5) producing a composite `0–10` score. |
| **Adaptive Preset** | Bundled toggle configuration (`minimalist`, `balanced`, `collector`, `selfhost`, `custom`) over the 14 `EnabledModules`. |
| **Extension Manifest** | Declarative JSON add-on (`kind: 'vastbound-extension'`) providing safe design tokens, custom fields, shelf templates, or webhook templates. |
| **ProviderBatch** | Internal `server.ts` envelope `{ source: string, results: CatalogResult[], hasMore?: boolean }` returned by every catalog fetcher. |
| **Wave Pagination** | Multi-provider pagination parameter (`wave=0, 1, 2...`) used by `server.ts` to interleave diverse sources seamlessly. |
| **Edition Year Drift** | Poster-matching relaxation allowing print/audio formats (`Book`, `Comic`, `Audiobook`, `Podcast`, `Music`) to match reprint/reissue years while keeping strict `±1` year lock on visual/game formats. |
| **Demo Shim** | `src/lib/demoShim.ts` fetch interceptor active only in `VITE_DEMO_MODE=true` static builds. |

### 5.2 Pass 0 File Index (Key Files)

| PRIORITY | PATH | TYPE | LINES | HASH8 | NOTES |
| --- | --- | --- | --- | --- | --- |
| P0 | `server.ts` | Backend | 5701 | `33cd582e` | Updated with 18 keyless + 12 active optional sources |
| P0 | `.env.example` | Config | 40 | `3d1ca6a5` | All optional keys documented; zero required |
| P0 | `package.json` | Config | 40 | `0ead2e5d` | Scripts & dependencies |
| P0 | `vite.config.ts` | Config | 120 | `ff28f1f0` | Tailwind v4, conditional PWA, asset copy |
| P0 | `src/types/vastbound.ts` | Types | 709 | `5084df85` | Canonical domain schema |
| P0 | `src/lib/core.ts` | Core Lib | 3300 | `ac90ec03` | State, matching index, trophies, backups, CSV |
| P0 | `src/lib/storage.ts` | Storage | 413 | `27f75ef4` | Hybrid Server/IDB/LS persistence + multi-vault |
| P0 | `src/lib/importers.ts` | Import | 1053 | `16ef3484` | External CSV/JSON + lossless self-import |
| P0 | `src/lib/posterResolver.ts` | Lib | 295 | `6ddcbf46` | Persistent backoff retry queue (`v4`) |
| P0 | `src/App.tsx` | UI Shell | 1541 | `410994e5` | App orchestrator, routing, modals |
| P1 | `src/lib/smartSearch.ts` | Lib | 358 | `6ad00e1d` | Acronym/alias + fuzzy search ranking |
| P1 | `src/lib/insights.ts` | Lib | 497 | `e3958ef7` | Personal Atlas analytics |
| P1 | `src/lib/themes.ts` | Lib | 342 | `21778242` | 6 themes + safe token override engine |
| P1 | `src/lib/modules.ts` | Lib | 260 | `3ce6f850` | 14 adaptive modules + 4 presets |
| P1 | `src/lib/extensions.ts` | Lib | 126 | `215dd448` | Declarative extension manifests |
| P1 | `src/lib/demoShim.ts` | Lib | 220 | `7afbd0f1` | Static GitHub Pages `/api/*` shim |
| P1 | `Dockerfile` | Infra | 24 | `77ab6825` | `node:22-alpine` + healthcheck |
| P1 | `docker-compose.yml` | Infra | 26 | `8ea9c900` | Volume mount + `host.docker.internal` |
| P2 | `src/components/OverviewPage.tsx` | Page | 1767 | `cf9ec58e` | Home dashboard & widgets |
| P2 | `src/components/LibraryPage.tsx` | Page | 1223 | `8b40e73c` | 5-view library browser |
| P2 | `src/components/ExploreCatalogPage.tsx` | Page | 1494 | `1cc3c121` | Discover catalog & filters |
| P2 | `src/components/StudioPage.tsx` | Page | 2301 | `f2ea0755` | Themes, modules, extensions, imports, backups |
| P2 | `src/components/LivingDossierModal.tsx` | Modal | 2884 | `ba7213fd` | Full item dossier & media-type controls |
| P2 | `src/components/HoverPreviewCard.tsx` | Widget | 373 | `7a969554` | Uses `<PosterArt>` for consistent previews |
| P2 | `src/components/PosterArt.tsx` | Widget | 271 | `5449e95d` | Subscribed universal poster renderer |
| P2 | `src/components/ShelvesPage.tsx` | Page | 252 | `f73aa66a` | Custom shelves |
| P2 | `src/components/LifeErasPage.tsx` | Page | 518 | `7e2bf557` | Life chapters timeline |
| P2 | `src/components/ConstellationPage.tsx` | Page | 528 | `6ee952a7` | Interactive universe graph |
| P2 | `src/components/ReleaseRadarPage.tsx` | Page | 269 | `9aeea9b1` | Upcoming/recent releases |
| P2 | `src/components/InsightsPage.tsx` | Page | 795 | `0be6da6a` | Heatmaps, stats, Atlas |
| P2 | `src/components/VaultPage.tsx` | Page | 787 | `58bea6ad` | Trophy Vault |
| P3 | `README.md` | Docs | 403 | `612eb835` | Setup, Docker install & update guide |
| P3 | `SELF_HOST_UBUNTU.md` | Docs | 60 | `9b934823` | Ubuntu deployment notes |
| P3 | `SECURITY.md` | Docs | 63 | `8d49de0a` | Security policy |
| P3 | `docs/index.html` | Showcase | 296 | `28354803` | GitHub Pages landing page |

*(83 total source/doc files in Pass 0 inventory excluding `node_modules`, `dist`, `.git`, and compiled `docs/app/`.)*

### 5.3 Core Modules & Exported Functions

| Module | Key Exports | Responsibility |
| --- | --- | --- |
| `src/lib/core.ts` | `createDemoState`, `createEmptyState`, `upsertWorld`, `deleteWorlds`, `logSession`, `linkWorlds`, `unlinkWorlds`, `getConnectedUniverse`, `computeWeightedRubricScore`, `findEraForWorld`, `estimateItemMinutes`, `computeLibraryTimeMap`, `computeHeadlineMetrics`, `evaluateAchievements`, `normalizeMatchTitle`, `buildOwnedMatchIndex`, `isCatalogResultOwned`, `findMatchingWorldItem`, `createVerifiedBackup`, `parseAndVerifyBackup`, `normalizeImportedState`, `exportLibraryCsv`, `importLibraryCsv`, `isSafeMediaUrl`, `isSafeExternalUrl` | Single source of truth for state transitions, matching, trophies, backups, and CSV I/O. |
| `src/lib/storage.ts` | `getActiveVaultId`, `setActiveVaultId`, `listVaultProfiles`, `createVaultProfile`, `updateVaultProfile`, `deleteVaultProfile`, `listSnapshots`, `restoreSnapshotById`, `loadInitialState`, `persistState` | Multi-vault orchestration across Express JSON, IndexedDB (with 12 snapshots), and `localStorage`. |
| `src/lib/importers.ts` | `previewSmartImport`, `commitSmartImport` | Parses external CSV/JSON exports and Vastbound self-backups with preview diffing. |
| `src/lib/posterResolver.ts` | `subscribePosterCandidates`, `getCachedPosterCandidates`, `resolvePosterCandidatesUniversal` | Persistent queue (`MAX_CONCURRENT = 6`), exponential backoff retries (`2s`→`60s`), `vb-poster-cache-v4`. |
| `src/lib/smartSearch.ts` | `SEARCH_ALIASES`, `normalizeSearchText`, `extractInitialisms`, `expandSearchQuery`, `scoreSmartMatch` | Acronym/initialism, alias, and typo-tolerant fuzzy scoring. |
| `src/lib/insights.ts` | `INSIGHT_WINDOWS`, `computePersonalAtlas`, `atlasHeadline`, `exportAtlasCsv` | Time-windowed consumption analytics & CSV export. |
| `src/lib/themes.ts` | `THEME_LIST`, `ACCENT_SWATCHES`, `getThemeSpec`, `applyAppearanceToDocument`, `createSkinPresetJson`, `parseSkinPresetJson` | Theme CSS variables + safe token override application. |
| `src/lib/modules.ts` | `MODULE_GROUPS`, `MODULE_META`, `PRESET_MODULES`, `PRESET_META`, `getEnabledModules`, `countEnabledModules`, `detectPreset`, `sanitizeEnabledModules` | Adaptive module feature-flag system. |
| `src/lib/extensions.ts` | `OVERRIDABLE_DESIGN_TOKENS`, `BUILTIN_STARTER_EXTENSION`, `createExtensionTemplateJson`, `parseExtensionManifestJson` | Declarative extension manifest validation & templates. |

### 5.4 Data Model & Entity-Relationship Diagram

```mermaid
erDiagram
  VastboundState ||--o{ WorldItem : items
  VastboundState ||--o{ SessionEvent : events
  VastboundState ||--o{ CustomAchievementRule : customRules
  VastboundState ||--o{ AnnualGoal : goals
  VastboundState ||--o{ LifeEra : lifeEras
  VastboundState ||--|| AppearanceSettings : settings

  WorldItem ||--o{ WorldConnection : connections
  WorldItem ||--o{ RevisitEntry : revisits
  WorldItem ||--o{ ScrapbookMoment : scrapbook
  WorldItem }o--o| LifeEra : eraId
  WorldItem ||--o{ SessionEvent : itemId

  AppearanceSettings ||--o{ ExtensionManifest : extensions
  AppearanceSettings ||--o{ SmartFilterPreset : smartPresets
  AppearanceSettings ||--o{ CustomFieldDefinition : customFields
  AppearanceSettings ||--|| EnabledModules : enabledModules
```

**Notable `WorldItem` sub-fields**:
- `externalIds`: `{ imdb?, tmdb?, tvdb?, anilist?, kitsu?, steam?, openlibrary? }` — primary deduplication key across Discover and importers.
- `completedUnits?: number[]` — 1-indexed checklist for episodic/chaptered formats.
- `playbackState`, `currentSeason`, `currentEpisode`, `episodeProgressPct`, `seasonsWatched`, `hoursPlayed`, `lastSyncedAt` — live tracking & webhook state.
- `imdbRating`, `rottenTomatoes`, `tmdbRating` — external critic ratings distinct from personal `rating` and `rubricScores`.

### 5.5 Backend REST API Reference

All routes are defined in `server.ts` (lines noted below):

| Method | Path | Line | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | 3862 | Docker/uptime healthcheck (`{ status: 'ok', ... }`) |
| `GET` | `/api/vaults` | 3867 | List all vault profiles (`{ vaults }`) |
| `POST` | `/api/vaults` | 3879 | Create a new vault profile with optional `initialState` |
| `PATCH` | `/api/vaults/:id` | 3928 | Update vault `name`, `subtitle`, or `accentColor` |
| `DELETE` | `/api/vaults/:id` | 3954 | Delete a non-`main` vault |
| `GET` | `/api/vault` | 3979 | Load vault JSON state (`?vaultId=<id>`) |
| `PUT` | `/api/vault` | 3993 | Persist vault JSON state atomically (`?vaultId=<id>`) |
| `GET` | `/api/integrations/sources` | 4013 | List 18 keyless sources + 17 optional env keys (`configured` booleans only, never secret values) |
| `GET` | `/api/integrations/status` | 4058 | Integration status snapshot |
| `POST` | `/api/integrations/jellyfin` | 4070 | Inbound Jellyfin webhook receiver (optional `JELLYFIN_WEBHOOK_SECRET`) |
| `POST` | `/api/integrations/jellyfin/pull` | 4216 | Pull media items from a LAN Jellyfin instance |
| `GET` | `/api/catalog/search` | 4359 | Wave-based multi-provider search (`type`, `q`, `mode`, `wave`, `limit`, filters) |
| `GET` | `/api/catalog/details` | 4398 | Enriched item metadata fetch |
| `POST` | `/api/catalog/playtimes` | 4644 | Game playtime estimates batch lookup |
| `GET` | `/api/catalog/poster` | 4670 | Strict title+year poster candidate resolver (`type`, `title`, `year`, `creator`) |
| `GET` | `/api/catalog/trailer` | 4938 | Trailer lookup for `CinemaTrailerPlayer` |
| `POST` | `/api/catalog/identify` | 5149 | Re-match existing `WorldItem` against upstream providers |
| `POST` | `/api/tracking/scrobble` | 5444 | Generic playback/progress scrobble endpoint |
| `GET` | `/api/webhooks` | 5612 | List configured outbound webhooks |
| `POST` | `/api/webhooks` | 5616 | Register outbound webhook |
| `DELETE` | `/api/webhooks/:id` | 5640 | Remove outbound webhook |
| `POST` | `/api/webhooks/test` | 5647 | Fire a test webhook payload |
| `GET` | `*` | 5690 | SPA catch-all serving `dist/index.html` in production |

**Example — `GET /api/catalog/search?type=Game&q=witcher&mode=search&limit=12`**
```json
{
  "results": [
    {
      "id": "1207664643",
      "provider": "gog",
      "providerLabel": "GOG",
      "type": "Game",
      "title": "The Witcher 3: Wild Hunt",
      "creator": "CD PROJEKT RED",
      "year": 2015,
      "genre": "Role-playing, Action",
      "poster": "https://...",
      "progressUnit": "hours"
    }
  ],
  "sources": ["Steam Store", "GOG", "FreeToGame", "Metacritic / Steam", "App Store (iOS)"],
  "hasMore": true
}
```

**Example — `GET /api/integrations/sources` (abbreviated)**
```json
{
  "keylessSources": ["Apple Top Movies & Rentals", "IMDb Suggest", "TVmaze", "AniList", "Kitsu", "MangaDex", "Steam Store & CheapShark", "GOG Catalog", "FreeToGame", "Apple App Store", "Wikidata SPARQL", "Internet Archive", "Apple Books & Open Library", "Project Gutenberg (Gutendex)", "MusicBrainz & Cover Art Archive", "Apple Music & Deezer", "Apple Podcasts", "Apple Audiobooks & LibriVox"],
  "optionalEnvKeys": [
    { "envVar": "TMDB_API_KEY", "label": "TMDB", "formats": "Movies & TV shows", "active": true, "configured": false }
  ]
}
```

### 5.6 Complete Discovery Sources Matrix

#### A. 18 Keyless Sources (Active Out of the Box — Zero Env Vars)
1. Apple Top Movies & Rentals
2. IMDb Suggest (Movies & TV)
3. TVmaze
4. AniList (GraphQL)
5. Kitsu
6. MangaDex
7. Steam Store & CheapShark
8. GOG Catalog (`catalog.gog.com/v1/catalog`)
9. FreeToGame
10. Apple App Store (iOS Games)
11. Wikidata SPARQL
12. Internet Archive (Movies, Comics, Audiobooks)
13. Apple Books & Open Library
14. Project Gutenberg (Gutendex)
15. MusicBrainz & Cover Art Archive
16. Apple Music & Deezer
17. Apple Podcasts
18. Apple Audiobooks & LibriVox

#### B. 17 Optional Server-Side API Keys (`.env.example` / `server.ts`)
- **Active (12 keys wired in `server.ts`, skip silently when blank)**: `TMDB_API_KEY`, `OMDB_API_KEY`, `TRAKT_CLIENT_ID`, `RAWG_API_KEY`, `MOBYGAMES_API_KEY`, `GOOGLE_BOOKS_API_KEY`, `HARDCOVER_API_KEY`, `NYT_BOOKS_API_KEY`, `COMIC_VINE_API_KEY`, `DISCOGS_TOKEN`, `LASTFM_API_KEY`, `PODCASTINDEX_KEY` (paired with `PODCASTINDEX_SECRET` for SHA-1 auth header).
- **Reserved (5 keys detected for future opt-in)**: `TVDB_API_KEY`, `IGDB_CLIENT_ID` (+ `IGDB_CLIENT_SECRET`), `SPOTIFY_CLIENT_ID` (+ `SPOTIFY_CLIENT_SECRET`), `FANART_API_KEY`, `SIMKL_CLIENT_ID`.

*(Full per-format breakdown lives in `codebase-analysis-docs/assets/sources-matrix.md`.)*

### 5.7 Assumptions & Confidence Ledger

| Assumption | Confidence | Evidence / Verification |
| --- | --- | --- |
| All 12 active optional API providers fail silently when env vars are blank | High | Verified live: all 8 format smoke tests returned `200 OK` with empty `warnings[]` and zero keys configured. |
| Zero secrets are leaked by `/api/integrations/sources` | High | Verified live response returns only `envVar`, `label`, `formats`, `active`, `configured` booleans. |
| `docs/app/` works independently of `server.ts` source additions | High | `src/lib/demoShim.ts` intercepts `/api/*` before network calls. |
| `MusicBrainz` rate-limits burst calls (`503`) gracefully without breaking Music search | High | Verified live: direct MB probe returned `503`, while `/api/catalog/search?type=Music` still returned 12–40 results via Deezer & Apple Catalog in ~3s. |
| `@google/genai` in `package.json` is not required for core tracking/discovery | Medium | Listed in `package.json:15`; no client UI requires an AI API key. |

---

## 6. Final State Block

```text
INDEX_VERSION: v2.0-pass0-verified
FILE_MAP_SUMMARY: 83 tracked files scanned (excluding node_modules, dist, .git, docs/app).
  Core entry points: server.ts (5701L, 33cd582e), src/App.tsx (1541L, 410994e5),
  src/types/vastbound.ts (709L, 5084df85), src/lib/core.ts (3300L, ac90ec03),
  src/lib/storage.ts (413L, 27f75ef4), src/lib/importers.ts (1053L, 16ef3484),
  src/lib/posterResolver.ts (295L, 6ddcbf46), src/lib/smartSearch.ts (358L, 6ad00e1d),
  src/lib/insights.ts (497L, e3958ef7), src/lib/themes.ts (342L, 21778242),
  src/lib/modules.ts (260L, 3ce6f850), src/lib/extensions.ts (126L, 215dd448),
  src/lib/demoShim.ts (220L, 7afbd0f1), vite.config.ts (120L, ff28f1f0),
  .env.example (40L, 3d1ca6a5), Dockerfile (24L, 77ab6825), docker-compose.yml (26L, 8ea9c900).
OPEN_QUESTIONS:
  - Optional future activation of the 5 reserved keys (TVDB, IGDB, Spotify, Fanart.tv, Simkl).
  - Whether to add per-host 1 req/sec throttling/queueing for MusicBrainz to reduce transient 503s.
KNOWN_RISKS:
  - server.ts is a 5,701-line single file; splitting provider fetchers into server/providers/* would improve maintainability if expanded further.
  - External keyless APIs (IMDb Suggest, Apple RSS, Archive.org, GOG, MusicBrainz) can change schemas or rate limits without notice; caching and silent fallbacks mitigate outages.
  - Jikan API timed out in sandbox testing and remains intentionally excluded.
  - In-memory server cache resets on process restart (acceptable because canonical data persists in .vastbound-data/ and IndexedDB).
GLOSSARY_DELTA: Added Edition Year Drift, Wave Pagination, ProviderBatch, Adaptive Preset, Extension Manifest, Demo Shim, Living Dossier, Life Era, Constellation, Scrapbook Moment, Revisit Entry.
```
