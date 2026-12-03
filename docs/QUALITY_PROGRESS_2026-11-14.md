# Vastbound — ongoing unreleased engineering (14 Nov 2026)

**Decision: HOLD RELEASE.** This work continues from the earlier internal quality branch. The user explicitly requested no new deliverable until the application is polished, tested, debugged, customizable, automatable and personalizable. The work is source-only and not a public deployment.

## Implemented in this development session

1. **Versioned, integrity-checked JSON backup:** Added `src/backup.mjs` with a dependency-free SHA-256 implementation, tested against Node's independent `crypto` SHA-256 output. A backup includes the full validated state, creation timestamp, record-count manifest and content digest. This detects corruption/alteration, but is **not a signature, authenticity guarantee or encryption**. Older plain-state Universe Lab/Vastbound exports remain importable with a clear unverified warning.
2. **Safe backup verification + restore UI:** Appearance Studio now has a file-check workflow that does not mutate storage and a verified restore workflow that requests explicit replacement confirmation. Tested in Chromium by exporting a file, checking it, tampering with data, rejecting the tampered copy, wiping test data and restoring the saved file.
3. **No silent loss in new backup envelopes:** Rejects versioned backup data that would be normalized/truncated on restore (unexpected fields or out-of-range data). Legacy files retain earlier compatibility normalization and are labeled unverified.
4. **Hosted-origin storage failure is fail-closed:** An IndexedDB open failure on a real origin no longer silently falls back to a potentially stale localStorage mirror. Compatibility fallback is used when the IDB API is absent or origin is isolated (`file:` / opaque controlled-test). Does not solve verified hosted persistence.
5. **Automation history and conservative undo:** Generated automatic edits now carry rule IDs, the touched field names, and the exact before/after values. Appearance Studio shows recent automatic activity and enables Undo only if the affected fields still match what automation wrote. Reversal is separately logged; repeat undo is blocked. Later manual edits are never overwritten by Undo.
6. **Historical import honesty:** JSON imports without item IDs, creation/update timestamps, or with vague/non-ISO event timestamps are rejected instead of assigning invented history. App-created earlier exports contain these fields and still load. CSV imports continue creating a *current import action*, not a claimed historic activity event.
7. **Stress tests:** 10k items + 40k dated sessions passed deterministic validation, analytics, checksummed backup export and restore. Chromium rendered paginated grid and table for 5k items + 18k session events without uncaught errors. These are not low-end device or production performance certifications.
8. **Local snapshot budget:** IndexedDB recovery history is now capped to 12 previous revisions, 24 MB total, and 12 MB per revision. Oversized histories are pruned newest-first; for large revisions the primary save proceeds without creating another full-sized recovery snapshot, and the user is warned to export/check an independent JSON backup. A protocol-simulator test now verifies count pruning, oversized-record deletion, and persistence of a 22,500-item large prior state when snapshotting must be skipped. This does **not** prove real-browser quota handling.
9. **Offline bundle synchronization:** `build_one_file.py`, `build_site.py`, and the service worker were updated for `backup.mjs` and the new cache revision. The single-file browser app and source website are rebuilt together.

## Verification (must remain precise)

- SHA-256 was compared with `node:crypto` for empty text, ASCII, Unicode, embedded NUL and long inputs.
- Tests include corrupt data, tampered counts, unsupported backup versions, old JSON, rule provenance, duplicate undo prevention, manual edit conflicts, invalid historical timestamps, state round-trips, and the Chromium export/check/wipe/restore workflow.
- The `tests/run_quality_suite.sh` script runs all current test files, source parsing and offline bundle presence checks.
- **Unverified:** real deployed HTTPS IndexedDB transactions, actual service worker update/rollback lifecycle, independently stored off-device backups, browser/device matrix, low-memory devices, accessibility assistive technologies, authenticated sync, licensed live metadata, full provider catalog, long-term security, and all features required for final release.

## Next release-blocking engineering gates

- Set up or obtain a testable **real HTTPS origin** and run IndexedDB/transaction/quota/cross-tab and service-worker lifecycle tests. The current Chromium environment blocks direct URL navigation (`ERR_BLOCKED_BY_ADMINISTRATOR`); simulator tests are not a substitute.
- Complete a recovery drill against a separately stored backup from another device/environment (not just a downloaded test file within the same browser workspace).
- Decide on the authoritative server/database architecture for multi-device functionality, including authentication, migration, isolation, conflict resolution and off-device backup retention.
- Build metadata adapters with provenance, identity matching and legal/provider checks; improve nested episode/chapter tracking.
- Conduct serious accessibility, reduced-motion, contrast, keyboard, screen-reader, fuzzing, XSS/CSP, and mobile performance audits.

**Release gate:** no critical/high severity defects and no claims of production readiness until the above behavior is independently exercised, not merely unit-tested in a simulated protocol.

## Catalog development pass

- Implemented keyless explicit catalog search for eight media categories (AniList, Open Library, TVmaze, Wikidata). Wikidata results are conservatively filtered and are incomplete by design.
- Catalog results link to one canonical saved entry; manual-entry matches may receive a provider identity without overwriting tracking. Provider identifiers persist through edits and verified JSON restores.
- Added malformed identity, duplicate source, media type mismatch, XSS escaping, provider error/rate limiting, cross-view reload, 320px overflow and privacy-focused request tests.
- Full JS suites and a cross-section of Chromium browser tests pass, including 5,000-item pagination.
- Blocked test boundary: browser navigation to loopback HTTP is blocked by environment policy; real hosted IndexedDB, HTTPS service worker and real live CORS must be validated independently before release.
