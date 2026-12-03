# Vastbound Alpha 0.5 · Release verification (13 November 2026)

## Executed successfully in this workspace

- `tests/core.test.mjs` — 19 baseline tracking and persistence-schema assertions.
- `tests/home.test.mjs` — home layout, offline suggestions, manual release dates, sessions.
- `tests/vastbound.test.mjs` — schema, favorites, shelves, import validation and metrics.
- `tests/release_domain.test.mjs` — bulk updates, no invented historic completion, CSV import/export, day/year recap, session corrections, settings round-trip.
- `tests/storage_contract.test.mjs` — legacy migration, atomic revision checks, snapshot restore, mirror, fallback using an in-memory IndexedDB protocol simulator.
- `tests/browser_smoke.py` — Chromium core UI, add/edit, settings and mobile overflow.
- `tests/browser_release.py` — Chromium table/filter/bulk actions, session correction, drag-free Insights moves, custom preset, reload in controlled storage origin, 390px responsive layout.
- `tests/browser_failure.py` — synthetic drag/drop handler, keyboard search, HTML injection rendering as text, invalid rating rejection, failed storage write keeps dialog open and doesn't claim success.
- Tested no uncaught page exceptions in executed browser paths.

## Not verified; do not claim otherwise

- Real browser IndexedDB behavior on a publicly hosted site (`file://` and all URL navigation blocked in this test environment).
- Live cross-tab transaction races in a real browser; simulator only.
- GitHub Pages deployment, service-worker lifecycle, domain, trademark, external metadata rights.
- Exhaustive accessibility, screen reader, controller, network failure, browser matrix, extremely large dataset or zero bugs.
- Secure authenticated multiuser database or multi-device sync.

## For publication of the alpha

- Use alpha labeling and display storage/privacy warnings.
- Verify `site/src/storage.mjs` is in the package and precached by `site/sw.js`.
- On a real HTTPS origin: verify migrations, offline reload, revision conflicts across two tabs, JSON export/import after browser restart, quota errors, private mode behavior, and responsive/keyboard access.
- Publish source and accurate changelog; set up issue reporting before inviting users.
- Do not call it a production data vault until an independent off-device backup and recovery drill is completed.
