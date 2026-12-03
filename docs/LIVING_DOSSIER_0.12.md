# Vastbound 0.12 · Living Dossier engineering record

This release is an independently implemented, framework-free overlay feature, not an integrated Yamtrack/Floppy fork. The current application still uses browser-local persistence. Code written in this patch is original; any future direct incorporation of AGPL source needs licensing compliance and provenance.

## What was implemented

- Media dossiers retain the user's library in place. The previous/next sequence is computed from the active Library Lens filter and sort, then restricted to the same media type. Both explicit buttons and left/right keyboard keys use the same sequence. Mobile horizontal gestures work except on form controls, artwork, and horizontally scrollable tabs.
- Private tracking in the dossier has independent *status*, *personal 0–10 rating*, *favorite*, *watchlist*, *wishlist*, *backlog*, and free-form named shelves. Queues are independent of statuses and backed by the same canonical item; no new tracking database was created.
- An expanded metadata record stores source-backed or user-entered studios, countries, writers, production budget, revenue, trailer and up to 24 artwork URLs. Empty provider fields fill absent values only, preserving personal edits and completed units. Currency is deliberately not inferred for manually entered numbers.
- An artwork tab displays known HTTPS images (subject to licensing), with trailers as explicit external links instead of autoplay embeds.
- A deterministic recommendation pane uses only the user's existing collection, shared genre, type, and favorites; it is not a live recommendations engine. Positions: right, left, bottom, pop-out, or off. Users who disable discovery get no recommendations. Position is included in JSON backups.
- The optional TMDB server gateway now requests credits/videos/images and returns strictly limited production fields, trailers and gallery metadata. Its server token is not sent to browsers. Without a configured backend, missing public data stays missing—never generated or guessed.
- The offline worker includes the new module and has a new cache version.

## Code audit of upstreams

- **Floppy** (https://github.com/dannyvfilms/Floppy) is AGPL-3.0 and extends Yamtrack. Its documented details already combine provider facts, per-user activity history, custom lists, episode-level tracking and related media. The implementation is a Django backend, not a drop-in component for this vanilla JS frontend.
- **Yamtrack** (https://github.com/FuzzyGrim/Yamtrack) is AGPL-3.0. Direct reuse would require an explicitly licensed server-side integration and deployment plan. This patch does not copy its code or run its backend.
- **Tonkatsu Box** (https://github.com/hacan359/tonkatsu_box) is MIT licensed, but mostly Flutter/Dart. Its visual collections and artwork navigation validate the design direction; no Dart code is included in this vanilla JS patch.
- The original prototype has an MIT license. Reconsider compatibility and notices if any AGPL implementation is actually incorporated later. Artwork and metadata terms are separate from code licenses.

## Verification and remaining work

Tested: pre-existing domain suites, Living Dossier JS tests, historical v0.2 launcher/migration, Library Lens workflows, desktop and 320px Chromium modal flows, storage compatibility mode, preserved rating/queues, navigation order, metadata validators, gateway credential tests, and offline worker allowlist.

Not certified: live external APIs against a deployed HTTPS backend, independent security audit, full screen-reader usability, broad device matrix, correct licensing for all artworks, real user accounts, multi-device synchronization or import of an upstream production database.

**Never use this build as the sole copy of valuable collection data.** Export a JSON backup before replacing files and test a restore.
