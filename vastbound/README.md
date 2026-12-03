# Vastbound Server

Your private media universe — one self-hosted tracker for movies, TV, anime, manga, comics, books, games and music. Machine logs, you earn: every play Jellyfin reports feeds statistics, a taste profile that molds to you, and Records (achievements with handcrafted unlock animations — no AI-generated art).

**Status: development alpha.** Data model and API are stabilizing; back up `/data` before upgrading.

## Why

- **One library, no sync gaps** — Jellyfin plays and manual tracking land in the same rows (deduped by provider id and normalized title), the failure mode that plagues import-based trackers.
- **Stats with depth** — totals, streaks, hour-of-day histogram, per-genre averages, decades, most time spent, CSV export.
- **Records** — a fixed achievement catalog (Common → Legendary) plus your own rules, all evaluated by the same engine over your event history.
- **Molds to you** — a transparent taste profile (no ML, every score explainable) that powers adaptive rows with visible reasons.

## Run

```bash
cd vastbound
docker compose up -d
# → http://localhost:8337
```

Or without Docker:

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
VASTBOUND_DATA=./data .venv/bin/uvicorn server.app:app --port 8337
```

## Connect Jellyfin

1. **Realtime** — install Jellyfin's *Webhooks* plugin, add a *Generic* destination pointing to `http://<vastbound>:8337/api/webhooks/jellyfin`, send all events. Plays and completions appear instantly.
2. **Bulk** — open the **Sync** page, enter your Jellyfin URL, API key and User ID, and pull your entire watched history once.

Kodi: enable its web interface, then sync watched movies from the same page.

## Import

Settings → Import: a Vastbound JSON export, or a Yamtrack/Floppy-style CSV (`title,type,status,rating,year`).

## Configuration

| Env | Meaning |
|-----|---------|
| `VASTBOUND_DATA` | Data directory (default `/data` in Docker). Holds SQLite DB + WAL. |
| `AUTH_TOKEN` | Set to require `Authorization: Bearer <token>` on all API calls. Leave unset on a trusted LAN. |
| `JELLYFIN_URL` / `JELLYFIN_TOKEN` / `JELLYFIN_USER_ID` | Optional defaults for bulk sync. |

## Development

```bash
python -m pytest vastbound/tests -q
```

Layout: `server/` (FastAPI app, engines, migrations), `web/` (static ES-module frontend, no build step), `tests/`.

License: AGPL-3.0.
