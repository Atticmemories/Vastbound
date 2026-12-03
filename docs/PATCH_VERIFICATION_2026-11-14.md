# Vastbound 0.5.1 (internal development patch) — verification record

**Status:** The overlay is suitable for development testing over the supplied Universe Lab v0.2 folder. It is **not** a completed or approved public product release.

## Grounded upgrade verification

- Confirmed base ZIP `Universe-lab.zip` includes root `Universe-lab/`, with `src/core.mjs`, `src/app.mjs`, `src/styles.css`, and both legacy HTML launch names.
- Generated a **root-relative overlay ZIP**: the archive does not create a nested top-level project directory and overwrites only enumerated source/entrypoint/documentation files.
- Extracted the old ZIP into a fresh temporary directory, applied the actual patch on top, verified the SHA-256 file manifest and rebuilt the self-contained HTML successfully.
- Ensured old shortcuts (`Universe-Lab-Open-Me.html` and `Universe-Lab-v0.2-Open-Me.html`) both launch exactly the same updated bundle as `Vastbound-Open-Me.html` after overlay.
- Chromium additionally opened the patched legacy HTML filename with a seeded v0.2 localStorage key, verified title, note, rating, session totals, and wrote a new canonical record through a favorite change. This is a **controlled compatibility-origin test**, not a real file-origin migration guarantee.
- Generated real v0.2 state with the original v0.2 `core.mjs` (two media, ratings, notes, dated completion and a 95-minute session); validated and migrated through the patched repository's old localStorage key and checked the new integrity-verified JSON backup round-trip. Counts, dates, notes, ratings and minutes were retained.
- Verified ZIP CRC integrity and byte hashes, plus selected tests running against the overlaid v0.2 folder rather than just against the source workspace.

## Suite execution in this development environment

- All **16** JavaScript/domain/storage test files passed individually in the combined suite.
- Seven of the then-eight Chromium test files passed in that combined run; the runner timed out as the last browser smoke script began. The smoke script was then run **separately and passed**, including 390px layout, add/edit/session/favorites/appearance and no reported page errors. The subsequently added v0.2 browser migration test also passed separately (**nine browser test files total**).
- The new IndexedDB abort regression confirms a request error followed by transaction abort does not incorrectly advance the save revision or leak an unhandled rejection.
- 10,000-title/40,000-session domain tests and a Chromium 5,000-title/18,000-event pagination test passed in the development environment.
- Browser tests used a controlled compatibility origin because local/HTTPS URL navigation was blocked in the test environment. **This does not verify real-origin IndexedDB, actual HTTP caching/service worker lifecycle, or quota handling in real browsers.**

## Outstanding blockers — do not claim completion

Actual HTTPS IndexedDB transactions, database cross-tab migration, real quota/failure behavior, secure server sync, independently stored off-device automatic backups, live licensed metadata providers, complete episode/chapter hierarchies, extensive screen-reader/accessibility checks, a full theme/skin plugin system, low-end mobile performance, and security audit. An automated test suite does not prove the absence of all bugs.

**Safe use:** Export an independent v0.2 JSON backup and copy the old folder before overlaying. If migration does not find your library due to browser origin isolation, restore from the backup. Never clear the old browser's data before verifying the new app.
