# Vastbound Server — Unified self-hosted media tracker (design)

Date: 2026-12-02 · Status: approved-by-opt-out (user: "get to work and finish it, I will test")

## Intent & why
One app replacing Tontatsu (manual, sync gaps), Atrium (trophy system, paywalled, AI art), Floppy (deep stats), Backlogged. Machine logs automatically (Jellyfin/Kodi), human earns: achievements, records, year-wraps. App starts raw and molds to the user: visual, data-driven, structural personalization. Single user now; ship-ready Docker release on GitHub later. Home: Ubuntu server beside Jellyfin.

## Goals
- Track Movie, TV, Anime, Manga, Comic, Book, Game, Music (+ custom) with full watch states, progress, ratings, rewatch, episode-level for TV/anime
- Federated metadata search (reuse Vastbound 12-provider catalog)
- List-first library, IMDb-fast, many filters (type/status/genre/year/rating/tags/queue/shelf), instant client-side filtering
- Floppy-grade stats: totals, streaks, by-genre/type/decade, hour-of-day heatmap, year-over-year, compare windows, CSV export
- Atrium-style achievements: fixed catalog + rule engine over event log; Common/Rare/Epic/Legendary; handcrafted CSS/JS unlock animation; user-authored rules (v1: engine + catalog; editing UI fast-follow)
- Jellyfin: inbound webhook (realtime) + API poll (reconcile). Kodi: JSON-RPC poll
- Import: Vastbound JSON, Yamtrack/Floppy CSV, Tonkatsu backup. Export: full JSON + CSV round-trip
- Taste profile: transparent scored aggregates (genre/decade/people affinity) from own events; "still learning" state; powers learned rows + recommendations with explanation strings
- Year-wrap from event history; shareable card
- Personalization: stable shell + additive learned rows, labeled reasons, pin/hide/reset; themes/custom fields/saved views (Vastbound heritage)

## Non-goals (v1)
- Multi-user accounts (schema keeps door open via single implicit user; optional bearer-token auth like Tonkatsu)
- Cloud sync, mobile native apps, ML/embeddings, AI-generated imagery (banned), streaming-provider Play integration
- GOG/Steam automatic playtime import (v1 import via CSV; GOG session-key friction explicitly avoided)

## Approaches considered
1. **Evolve browser app + Docker sidecar** — two sources of truth, the exact Tontatsu pain. Rejected.
2. **Fork Floppy/Yamtrack, add achievements** — stats/integrations free, but achievements+personalization as bolt-on in a big Django codebase; AGPL obligations; we lose Vastbound's engines and identity. Rejected.
3. **Fresh server app reusing Vastbound pure engines** (chosen) — Python server + SQLite + vanilla ES-module frontend (no build step, repo ethos), port core.mjs/insights_engine.mjs/multi_search.mjs patterns. Achievements/taste/event-spine built in from the start. Cost: integrations written by us (webhook, poll, imports).

## Constraints
- Windows dev machine, no git repo yet (init at build start), no package.json/no-node-build tradition
- Repo has Python server precedent (server/*.py WSGI) and 28 node test files
- No AI-generated art; handcrafted CSS/JS/SVG only
- Data honesty: event log from day one; never lose user data (atomic writes, exports, migrations)

## Architecture (decided)
- **Backend**: Python 3.11+, FastAPI + Uvicorn (single container), SQLite (WAL) via stdlib sqlite3, metadata cache tables, background poller thread. REST under /api. Optional AUTH_TOKEN env; webhooks accept token.
- **Frontend**: static ES modules + CSS, no framework, no build step. Port Vastbound pure engines (state reducers, metrics, atlas, catalog providers) as modules. IndexedDB cache for instant library render, server SQLite as truth.
- **DB core tables**: media, entries (status/rating/progress/rewatch/notes/tags/shelves/queues), episodes(season,episode,watched_at), events(action, at, payload — append-only), sessions(minutes, at), metadata_cache, achievement_unlocks, custom_rules, settings, saved_views. Migrations = numbered SQL files run at boot, journal table.
- **Dedup key**: (source_provider, source_id) else normalized (type, sort_title, year). Manual + Jellyfin-sourced same title merge, never duplicate (Tontatsu pain #1).
- **Fast library**: server returns page of rows with indexed SQL (type/status/genre faceted counts); client caches full library list in memory; filters apply client-side <50ms for ≤10k items; server search for catalog.
- **Achievements**: rule engine = predicates over (events, entries, episodes, aggregates). Catalog ~60 defined in Python data file with tier + handcrafted SVG/CSS icon + unlock animation spec. Evaluated after every mutation + webhook; unlocks recorded with timestamp, toast + animation.
- **Taste profile**: derived table recomputed on write: genre/decade/people/type affinity scores from events (completion +1, rating weighted, dropped −0.5, recency decay). Learned rows read it; every row renders its reason string.
- **Jellyfin webhook**: POST /api/webhooks/jellyfin (Play/Stop/MarkWatched) → find-or-create media by provider ids (Jellyfin provides TMDb/IMDb ids) → event + session minutes. **Poll** /api/integrations/jellyfin/sync via scheduled thread + manual button.
- **Kodi**: JSON-RPC over HTTP poll (VideoLibrary.GetRecentlyWatched...) — v1 minimal.
- **Docker**: single Dockerfile, docker-compose.yml with volume for /data (SQLite + image cache), env: AUTH_TOKEN, JELLYFIN_URL, JELLYFIN_TOKEN, TZ.

## Left to builder (my calls recorded as I make them)
- License: AGPL-3.0 (genre standard) — final call at repo init
- Achievement catalog list, exact animation, theme tokens
- Import adapters priority: Vastbound JSON → Yamtrack CSV → Tonkatsu JSON
