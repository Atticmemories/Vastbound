<div align="center">

# 🌌 Vastbound

### Your private media universe — track, earn, discover.
**The self-hosted all-in-one tracker for Movies, TV, Anime, Manga, Comics, Books, Games, and Music.**

[![Docker](https://img.shields.io/badge/docker-ready-blue?logo=docker&logoColor=white)](docker-compose.yml)
[![Python](https://img.shields.io/badge/python-3.12+-yellow?logo=python&logoColor=white)](server/)
[![FastAPI](https://img.shields.io/badge/fastapi-0.110+-005571?logo=fastapi&logoColor=white)](server/app.py)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-green.svg)](LICENSE)

</div>

---

## What is Vastbound?

Vastbound is the self-hosted media tracker designed to fix the gaps in existing tools:
- **No sync gaps** (unlike Tontatsu) — Jellyfin webhooks and manual tracking share a single deduplicated library.
- **Self-hosted & open** (unlike Atrium) — zero paywalls, zero telemetry, your data lives in a local SQLite file.
- **Deep statistics** (unlike Yamtrack) — Floppy-grade analytics with streaks, hourly heatmaps, and genre drift.
- **True gamification** — Atrium-style achievements with handcrafted CSS/JS unlock seals (no AI-generated art).

---

## ✨ Features

- 📚 **Unified Library** — 9 media types with watch states, progress counters, ratings, rewatch tracking, and episode-level logs.
- ⚡ **IMDb-Fast UI** — List-first browser interface with instantaneous client-side faceted filtering and sorting.
- 🏆 **Records (Achievements)** — 21 built-in achievements across 4 rarity tiers (Common to Legendary) **plus a custom rule engine** allowing you to author your own rules.
- 📊 **Statistics Dashboard** — Total time logged, active streaks, decadal breakdown, top titles, and time-of-day viewing habits.
- 🧠 **Taste Profile** — Transparent decayed scoring over your event history that molds the app to your habits (with a visible "still learning" state).
- 🔗 **Jellyfin & Kodi Sync** — Realtime inbound webhooks for instant play tracking, plus bulk history sync.
- 📦 **Backup & Portability** — Full JSON round-trip export/import and Yamtrack/Floppy-compatible CSV import.

---

## 🚀 Quick Start (Docker)

```bash
git clone https://github.com/CBMayur/Vastbound.git
cd Vastbound/vastbound
docker compose up -d
```
Open **`http://localhost:8337`**.

---

## 🔌 Jellyfin Setup

1. **Realtime Playback** — In Jellyfin, install the **Webhooks** plugin. Add a *Generic* destination pointing to:
   `http://your-vastbound-server:8337/api/webhooks/jellyfin`
2. **Bulk History Sync** — Open the **Sync** tab in Vastbound, enter your Jellyfin URL, API key, and User ID to pull your watched catalog.

---

## 🛠️ Development & Tests

```bash
python -m venv .venv
# Windows: .venv\Scripts\pip install -r vastbound/requirements.txt
# Linux/Mac: .venv/bin/pip install -r vastbound/requirements.txt

# Run test suite (23 backend tests)
python -m pytest vastbound/tests -q
```

---

## 📄 License

Distributed under the **AGPL-3.0** License. See `LICENSE` for more information.
