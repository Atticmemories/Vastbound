# Upstream audit & integration map (13 November 2026)

## Evidence and scope

Official public GitHub repository pages and READMEs were reviewed. The complete upstream source archives could **not** be transferred into the current workspace because external source downloads were blocked. **No GitHub fork, upstream checkout, merge or commit has been performed.** The original Universe Lab prototype, now branded Vastbound, is separately authored code; the Alpha 0.3.1 release adds original features without importing upstream source. Do not claim it is upstream-compatible without completing the code review and integration tests below.

Upstream sources:

- Yamtrack: https://github.com/FuzzyGrim/Yamtrack — AGPL-3.0, Python/Django, media tracking, import/export, manual entries, supported SQLite/PostgreSQL and Docker; main basis for eventual project. Target baseline considered `v0.26.3`, subject to checking the pinned release commit upon integration.
- Floppy: https://github.com/dannyvfilms/Floppy — AGPL-3.0, fork of Yamtrack. Its statistics includes date filters, comparisons, timelines and per-medium analytics. At the time of review its `UPSTREAM_PORTS.md` explicitly refers to `src/app/statistics_views.py`, `src/templates/app/statistics.html` and tests at `src/app/tests/views/test_statistics.py`.
- Tonkatsu Box: https://github.com/hacan359/tonkatsu_box — MIT, Flutter/Dart app, visual boards, tier lists, mood grids, native and Docker web build; port *ideas and tested behavior*, not its Flutter UI wholesale.
- Atrium: https://atriumlibrary.com/ — inspiration for rewarding interactions only. There is no verified public source license permitting reuse of its proprietary implementation, names or art.

## Architecture alignment

| Prototype capability | Future Yamtrack integration | Risks to inspect |
| --- | --- | --- |
| Local `items` | Map onto canonical Yamtrack Media + per-user tracking models | Multiple seasons/episodes, repeats, variant IDs, custom entries |
| Local `events` | Map to Yamtrack's tracking history or dedicated extension | Duplicate imports, historical dates, corrections, timezones |
| UI screen | React/HTMX integration decision after source review | Upstream templates, CSRF, accessibility, routes |
| `metrics()` | Server-side statistics service; selectively port Floppy calculations | Query efficiency, cache invalidation, missing dates |
| `achievements()` | Separate definitions + earned/unlocked table | Replay-safe idempotence, historical import, backdating |
| Appearance settings | Per-user preferences and responsive frontend | CSS tokens, server templates, mobile layout |
| JSON import | Versioned, validated server-side transaction | Atomic rollback, permissions, duplicate prevention |

## Priority 0 integration proof

1. Obtain upstream code and verify release tag and licensing files in a real repository checkout.
2. Run upstream unit tests before editing; record results.
3. Inspect actual Media/Tracking/History models, migration conventions, authentication and existing endpoints.
4. Implement **one** server-backed movie add/update/rate/complete path, with a single canonical record and a test asserting correct state across views.
5. Port the prototype's CSS design tokens, narrative headline logic and rewards as an opt-in page without removing upstream pages.
6. Compare selected Floppy statistics calculations against real tracking records, especially imported historical events.
7. Design public-library keyless metadata sources and *optional* administrator-controlled credentials. Never require Twitch session cookies or expose API secrets in browser code.
8. Integrate Tonkatsu-inspired collection board behaviors only after core persistence and import/export are stable.

## Licensing boundary

This current prototype is MIT-licensed original code; it does **not** include AGPL source from Yamtrack/Floppy nor assets from Atrium. When integrating into Yamtrack, comply with upstream AGPL-3.0, preserve copyright/attribution notices, respect third-party component licenses and make corresponding source available where required by the license. User-provided artwork and external metadata may involve additional usage restrictions.

## Critical new finding

Tonkatsu Box's current README documents an official **self-hosted web/Docker build** and states it can run locally without an account; its app has some built-in API keys and some providers requiring an administrator key. That differs from a description of it as exclusively a native desktop/mobile application. This doesn't resolve the library consistency issue the user experienced, but it is relevant to source evaluation.
