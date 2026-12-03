## 0.13-dev — Fixed-viewport dossier and detached recommendations

- Replaced scrollable media details with a fixed-size stage; only recommendations drawer scrolls.
- Created paged story, full personal-note, credits, artwork, history and metadata editing sections, with direct section-jump controls.
- Moved private status/rating/queues to a compact My tracking tab; source record unchanged.
- Added real overlay recommendations with right/left/bottom/floating positions, outside-click dismiss, focus management and accessible close.
- Kept selected media sequence and keyboard/touch previous/next navigation.
- Fixed 320px footer compression and improved desktop synopsis/credits layout.
- Added Chromium no-scroll and drawer-isolation tests for four viewport sizes.
- Kept original filename launchers and versioned offline shell cache.

# 0.12 — Living Dossier (development)

- Canonical private tracking controls inside each dossier (status, personal rating, lists, queues, favorite).
- Same-type previous/next within active Library Lens filters, keyboard arrows, gesture controls.
- Rich public and personal metadata, gallery/trailer tabs and optional TMDB gateway expansion.
- Configurable offline related-title pane; saved preference survives backup/migration.
- Fixed missing queued-item persistence, 320px overflow, metadata merge of zero values, offline shell module cache.
- Added domain and browser regression tests. Production HTTPS and backend remain unverified.

# 0.11 — The personal media dossier (development)

- Rich title detail experience launched from grid, list and table; synopsis, cast/crew, artwork, personal notes, provenance, history, units and source details.
- Fixed saved-cover allowlist mismatch across discovery and the personal library; broken images reveal branded fallbacks.
- Preserved detailed metadata and user-specified artwork in the same canonical title, with validated old JSON migration and backup round-trips.
- Optional non-destructive TVmaze, Open Library, and server-protected TMDB metadata enrichment.
- Manual per-episode/track/chapter checked status and labels, separate from inferred aggregate progress; requires confirmation when replacing earlier aggregate totals.
- Updated offline shell allowlist and bundled legacy HTML launchers.
- Fixed catalog type matching for supported provider/category combinations and musicbrainz URL routing.
- Added isolated unit/browser/server tests for details, security, and mobile layout.

# Vastbound development change log

## 0.9 — Library Lens (14 November 2026)
- Replaced simple substring library filtering with deterministic structured queries, quoted text, exclusions, numeric activity/rating/progress filters and accent folding.
- Introduced editable living collections (saved queries and layout settings), carried through JSON backup/import.
- Added result facets and sort by true logged-session time / latest session; kept existing paginated layouts and a single canonical library state.
- Added review-only probable duplicate detection with sequel-number protection and explicit all-filtered bulk selection.
- Fixed invalid-operator fail-open behavior to protect against unintended bulk changes.
- Added dedicated browser and domain tests; updated standalone bundle, offline service worker allowlist and patch notes.

## Development 0.8 — game discovery architecture and library trust

- Added an optional, same-origin RAWG gateway contract, Python WSGI reference adapter, and normalized game art/genre/platform/release metadata. API secrets stay on the server; the default app requires none.
- Corrected saved Apple artwork and source-link retention, invalid cross-provider same-name identity matching, and Find Media continuation handling.
- Added game-platform filters for loaded Explore/Find results and the user-selected crest identity study in Appearance Studio.
- Added sanitization tests for RAWG pagination URLs and credential-bearing data, and expanded game source/backup tests.
- No hosted service, complete game catalog, real RAWG account, API key, provider agreement, or production sync is claimed.

## Vastbound development patch 0.7 — Explore Atlas and catalog search (14 November 2026)

- Added a dedicated Explore Atlas with horizontally scrolling media categories, categorized lists, progressively loaded pages when source-supported, and honest unsupported-provider states.
- Redesigned Find Media and Explore as an editorial, typographic dark-green archive with poster grid, detailed list, and table modes plus year/title/genre filters of loaded results.
- Added Apple Search results for query-based film and podcast/audio browsing; Gutendex classic-book catalogs and Open Library/TVmaze sources. No unlimited claims when providers impose limits.
- Added strict HTTPS poster host filtering, bounded public metadata cache, TTL and count-limited service-worker poster caching for allowed sources, and clear-public-cache action. Private tracking records remain separate.
- Fixed unhelpful generic anime failure to a precise unlicensed-provider message. Declined to bundle Nekidev/anime-api: it is a Python API wrapper collection and not a complete title catalog.
- Updated obsolete browser test navigation for the Discover button; verified filter selection stores the correct original record.
- Tests: domain tests and controlled Chromium browser suites; real HTTPS provider and service-worker tests remain outstanding. This is **not a production certification**.

## Internal development patch 0.5.1 (14 November 2026) — NO PUBLIC RELEASE

- Added corruption-detecting SHA-256 full-library backups with a non-destructive verification workflow and legacy backup compatibility.
- Added optional local automation audit with conservative undo and deep personalization preferences.
- Strengthened storage failure handling, bounded local snapshot history, safe import timestamps and mobile/large-library behavior.
- Fixed the IndexedDB request/transaction abort race that could previously cause an unhandled asynchronous rejection.
- Added a regression test for request failure followed by transaction abort, and v0.2 folder-overlay packaging and migration checks.
- Kept the legacy v0.2 HTML launch filenames mapped to the updated application after an overlay update.
- Actual HTTPS IndexedDB, full-service worker lifecycle, off-device backups and secure multi-device sync remain unverified/unimplemented.

# Changelog

## Vastbound Alpha 0.5 · 2026-11-13

New in this release:
- IndexedDB primary local repository, transaction revision checks, rolling 12-snapshot history, explicit save failure and safe legacy migration. Compatibility fallback to localStorage when IDB is unavailable.
- Table view, recent edit sorting, status and tag filters, bulk edits and deletions; faster CSV import merge with no fabricated historical activity.
- Session date recording and correction/deletion, 30-day comparison, annual recaps and user-orderable Insights modules.
- Expanded from thirteen to **twenty-one deterministic achievements**, still with original CSS/vector symbolic emblems.
- Drag-and-drop homepage and Insights section order, with keyboard-operable arrows as an alternative.
- Five base themes, named custom presets, accent colors, typography, card geometry, motion/ambience preferences, background styles, optional compact desktop nav, page widths and card sizes.
- Fixed misleading timestamp behavior when importing already-completed items. Strict rating/progress/date validation, preservation of event changed-field metadata, storage-write error feedback and CSV formula protections.
- Improved offline service worker precache coverage for the new database module.
- Four additional domain/storage and browser test suites; real hosted IndexedDB verification still outstanding.

Earlier versions: Universe Lab v0.2 and Vastbound Alpha 0.3.1 are kept conceptually compatible through the JSON schema version, with newer settings normalized from defaults.

## Development update 0.10 — Multi-source coverage and failover
- Federated query fanout for every eligible provider and per-provider independent continuation/error reporting. New keyless Google Books, Gutenberg book search, Kitsu anime/manga search (experimental), and additional Wikidata typed searches (TV/anime/manga/comics).
- Optional same-origin TMDB film/TV gateway and MusicBrainz music gateway; server-only token handling, parameter allowlisting, sanitized responses, contact-identification and conservative rate throttling.
- Registered provider catalog identities and permitted poster URLs, 9.5s per-source deadline, poster cache whitelist expansion, new provider tests and browser fallback coverage.
- Unverified: real hosted provider access and all required provider terms, HTTPS database / PWA deployments. Not a production-certified release.

## v0.14 — Discovery Dossier (development)
- New fixed-size, pre-save title overlay with paged public story, credits/production, artwork/trailers and private tracking views.
- Opt-in full detail fetch for TVmaze/Open Library and optional server-managed TMDB gateway (other providers are clearly summary-only).
- Source-restricted selectable poster/backdrop choices retained in canonical library records and validated exports.
- Private rating, status, favorites, custom shelf, watchlist, wishlist and backlog can be chosen before saving, without sending user data to providers.
- Same-medium previous/next navigation among currently loaded result records, escape/close handling, 320px–1280px viewport tests.
- Fixed inherited two-column modal layout and tightened short-screen form sizing; added offline worker allowlist for the new module.
- No production/real-HTTPS certification or live provider availability claim.

## 0.15 development — Connected Worlds (14 November 2026)

- Added a native **Connections** tab to the fixed Living Dossier. Users can link two independently tracked saved titles as sequel, prequel, franchise companion, adaptation, edition, season, spin-off or remake.
- Reverse relationships are derived automatically without storing a second, potentially divergent edge. The full explicitly linked network is available via **Entire universe**, including cross-media trails.
- Connection cards preserve the one-screen, non-scrolling dossier, provide same-library navigation, and expose unlink controls. The title picker searches saved items without sending private data to catalog providers.
- Added typed relation validation, dangling-reference rejection on import, reverse-duplicate rejection, deletion cleanup, and persistence through JSON backup/restore and the v0.2 overlay.
- Hardened relationship kinds against inherited JavaScript property values. No relationship is inferred merely because two titles share a name, year or franchise word.
- Added domain and Chromium regression tests (1280/900/390/320 widths). The connected-work UI is a local library capability; external catalog franchise discovery is not yet automatically implemented.

## 0.16 development — Personal Atlas / Statistics Observatory (14 November 2026)

- Added a **dedicated deterministic personal analytics engine** (`src/insights_engine.mjs`), using canonical session events rather than estimates or provider runtimes.
- Editorial Personal Atlas story, session-duration summaries, activity sequence, daily and weekday distributions, true time by media, and time-ranked saved titles that open dossiers.
- Taste Observatory: private rating distributions, collection genres, and rated genre averages with a minimum two-title sample.
- Category filters across the 10 supported media types, 7/30/90/365-day and all-time windows, and honest previous equal-window comparisons.
- Independent aggregates-only CSV report with optional title names; no notes or personal tokens exported. Formula-like titles protected against spreadsheet execution.
- Preserves customizable panel order/visibility. Existing legacy classic charts remain available but are hidden by default for the stock layout to avoid repetition.
- Updated compact 320px layout, UTC date documentation, engine/module bundling, and offline shell allowlist/cache revision.
- JavaScript tests cover 40,000 sessions, incomplete activity history, future dates, category filters, altered/delete sessions, ratings, UTC grouping, CSV protection and snapshots; browser tests cover 4 viewport sizes, filters, export, zero-data and panel editor.
- **Not production certification:** real hosted database and provider networking, cross-device sync, and independent accessibility/security verification remain out of scope.
