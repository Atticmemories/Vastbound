# evening greeting and weather discussion

> **Requested chat title:** `evening greeting and weather discussion`  
> **Actual project:** Universe Lab / Project Universe — a free, customizable, all-in-one media tracker.  
> **Handoff date:** 13 November 2026.  
> **Reader:** A future AI assistant or developer picking up this exact project.  
> **Privacy note:** The requested chat title is deliberately innocuous. Renaming a conversation does **not** restrict access to it for anyone sharing the same account. Do not print account credentials, cookies, API secrets, home-directory usernames, or identifying information in a public handoff.

---

## A. EXECUTIVE HANDOFF — READ THIS FIRST

The user wants to **build**, not merely find, their dream all-in-one media tracker. They are exhausted by paywalls, unreliable state syncing, unattractive/cluttered interfaces, inadequate game libraries, and registration flows that require Twitch developer credentials or phone-number-based 2FA. Their ultimate vision combines the strengths of Yamtrack (library and tracking foundation), Floppy (detailed, narrative statistics), Tonkatsu Box (some collection/UI concepts), Atrium (reward/milestone concepts), and Kodi/Jellyfin-level customization. It must have an original, polished, highly personal identity. It should feel less like an administrator dashboard and more like a lovingly curated personal media universe.

**Important instruction to any successor:** The user has explicitly asked: **“don't make me install anything.... instead do what u have to from the github source codes...”** Do not assign routine Docker, terminal, API-key, Git, or environment-setup tasks to the user while prototyping. Do independent work in the assistant's workspace, deliver inspectable source and runnable/browser-viewable artifacts, and describe any inability to acquire upstream code honestly. Do not pretend a mockup or standalone app is integrated into Yamtrack.

**Current deliverable:** A working, original, browser-local **Universe Lab v0.2** prototype, delivered as a self-contained HTML file with separate source, tests, screenshots and documentation. It contains manual media tracking, session-based time tracking, compact narrative home, configurable homepage discovery widgets, Insights, a basic Trophy Vault, theming, JSON import/export, and CSV export. It **does not** integrate with the Yamtrack/Floppy repos or a server database; it has no live external metadata or release feeds, no cloud syncing, and no production recommendation engine. Browser `localStorage` is not a trustworthy sole backup.

### Real, verified handoff files in this session

- Main click-to-open prototype: `/mnt/data/universe-lab-v0.2/Universe-Lab-v0.2-Open-Me.html`
- Full v0.2 source ZIP: `/mnt/data/Universe-Lab-v0.2-Source.zip`
- Main screenshot: `/mnt/data/universe-lab-v0.2/screenshot-preview.png`
- Overview screenshot: `/mnt/data/universe-lab-v0.2/screenshot-overview.png`
- Homepage editor: `/mnt/data/universe-lab-v0.2/screenshot-customize.png`
- Insights screenshot: `/mnt/data/universe-lab-v0.2/screenshot-insights.png`
- Mobile screenshot: `/mnt/data/universe-lab-v0.2/screenshot-mobile.png`
- README: `/mnt/data/universe-lab-v0.2/README.md`
- Upstream integration audit: `/mnt/data/universe-lab-v0.2/docs/UPSTREAM_INTEGRATION.md`
- Source modules: `src/core.mjs`, `src/app.mjs`, `src/styles.css`; the development `index.html`; `build_one_file.py`.
- Tests: `tests/core.test.mjs` and `tests/home.test.mjs`.

**Cross-conversation warning:** Sandbox paths/files may not be automatically carried into a new chat. Reattach the ZIP and HTML alongside this handoff rather than assuming the next chat has file access. The links in the original chat are useful only while their files remain accessible.

**Source verification just performed:** From the current filesystem, `node tests/core.test.mjs` produced `PASS: 19 domain assertions (tracking, persistence schema, stats, rewards, exports).` `node tests/home.test.mjs` produced `PASS: homepage layout, filtering, offline recommendations, release dates and sessions.` The README additionally records browser UI tests, but a successor should re-run those tests in their own environment rather than treating them as a universal guarantee.

---

## B. HOW THE PROJECT BEGAN / USER'S DEAL-BREAKERS

The user first wanted one beautiful, free tracker for **video games, movies, anime, manga, TV series, books**, and ideally comics, music and more. Their frustrations were specific:

1. **Atrium:** Attractive gamification, but its best feature was behind a paywall. They disliked the AI-generated reward imagery and the overall achievement-page design. They did like the sense of progress and unlocks.
2. **Tonkatsu Box:** A mismatch between the home library and search library; e.g. movie marked watched/rated in search did not update home. Game library setup seemed to need IGDB/Twitch client ID and secret, in turn requiring a phone number for 2FA. The user does **not** want to supply their phone number for that.
3. **Floppy:** Appreciated its detailed statistics but disliked sloppy/cluttered presentation and experienced dissatisfaction with its game library. Most important visual inspiration was a screenshot of Floppy's **“You've spent 3,571 hours with 151 shows”** narrative plus charts, streaks, heatmaps and consumption summaries. Those figures came from a reference screenshot, not necessarily the user's true tracking history.
4. **TrackGeek:** Considered but analytics depth was not enough to assume it could replace Floppy.
5. **CheckEnt:** Attractive claimed stats/customization and free tracking, but mobile-first, no independently verified full PC/web tracker; cloud privacy and product maturity unverified.
6. **Mediatok:** Accessible as a web tracker, but depth of personal analytics, bulk export and custom UI insufficiently verified.
7. **Yamtrack:** Selected as the preferred eventual upstream foundation because it is self-hostable, has broad media categories, Django backend and appropriate open-source license. It supports optional/default metadata integrations but shared API credentials can have low rate limits; known issues must be audited, not ignored.

The user runs Linux/Docker but no longer wants installation as their ongoing development task. A previous Floppy Docker Compose project was identified as `floppy`, with app and Redis containers; other unrelated Docker containers were present. **The actual completion of Floppy uninstallation was never verified.** Do not assume it has been deleted. Never run broad prune/deletion commands on the user's machine. None of this is needed for the current browser-only prototype phase.

---

## C. PRODUCT VISION AND NON-NEGOTIABLE REQUIREMENTS

### Product vision

> **One library. Every obsession. Your design. Your data.**

A beautifully designed, customizable *personal media universe*: cross-media tracking, accurate narrative statistics, satisfying but meaningful milestones, vibrant local-first discovery, and eventually explainable personalized recommendations. Think the collection atmosphere of Jellyfin/Kodi, Floppy's emotional narration from your own data, the best aspects of Tonkatsu's visual shelves, and original premium-looking achievements without cloning Atrium artwork.

### Mandatory product principles

- **Free and open-source application**, with no deliberately paywalled essential features, ads, artificially limited library size, or mandatory cloud subscription. Distinguish software freedom from possible cost of third-party hosting/services.
- **Works without developer credentials** for the core functionality: manual create/update/rate/progress/organize across every supported media category. No Twitch secret, session cookie, copied browser token, or phone-number registration required for basic usage. Rich metadata discovery can use properly authorized optional providers.
- **One canonical library state** and reliable persistence: add/mark watched/rate in one place must update search, home, library, stats, and achievements consistently. Reloads and server restarts must not create data inconsistencies.
- **Linux/web first**, mobile responsive, ideally PWA and later optional TV/controller-friendly and Jellyfin integration. Avoid requiring each user to install desktop clients.
- **Delightful, original and deeply configurable UI:** typography, themes, accent colors, layout density, poster dimensions, library views, dashboard widget layout and visibility, chart layout, and accessibility options.
- **Meaningful personal statistics:** hours spent, counts, completions, genres, progress, activity heatmaps, rating distributions, meaningful comparisons, annual recaps. Clearly distinguish *actual logged sessions* from estimated durations.
- **Emotional/narrative design:** “You've made room for 9 stories in your universe” should be as important as a graph; users can choose reflective/playful/minimal tones or turn narration off.
- **Original achievement art and rules:** no generic AI-generated fantasy posters and no direct copies of Atrium's source/art. Icons, SVG emblems, craftsmanship, unusual unlock animations, rarity logic with meaning, accessibility and reduced-motion settings.
- **Data ownership/portability:** JSON/CSV exports, eventual robust versioned server-side import/restore, no covert analytics tracking, no third-party session-cookie collection, transparent provider permissions.
- **Personalization eventually surpassing ordinary category-based recommendations** in *user control and explainability*, not falsely claiming to exceed YouTube's overall recommendation infrastructure.

---

## D. USER-SUPPLIED VISUAL REFERENCES AND KEY PREFERENCES

The user uploaded:

- A Floppy statistics screenshot featuring a large emotionally meaningful headline: **“You've spent 3,571 hours with 151 shows”**, summary cards, content memories, activity rhythm, year heatmap, media-time distribution and filter bars. The emotional take-away was “Floppy talks to me,” not merely “Floppy has lots of charts.”
- An Atrium achievements screenshot and short video with large achievement cards, rarity labels, unlocking animations and a tiered archive. The user liked the **rewarding sensation** but explicitly rejected the generic AI-generated reward assets and crowded page design.

The user requested **Kodi/Jellyfin-level customizable** aesthetics and a highly personalized, immersive UI. The desired atmosphere is premium, cinematic, understated, approachable and emotionally engaging without intrusive gamified pressure.

Original directions proposed:

- **Overview** = personal homepage / magazine / activity story, not a statistics dashboard.
- **Insights** = dedicated deep analytics, filters, heatmaps, time comparisons and charts.
- **Library** = fast, gorgeous, consistent all-media collection, customizable grid/list/table/shelf modes.
- **Trophy Vault** = elegant original award emblems, meaningful tiers, progress and replay-safe unlock history.
- **Appearance Studio** = layout/theme editor, no-code controls and exportable settings.
- **Discover** = eventual personalized recommendation and live-release workspace, distinct from home; not implemented yet.

---

## E. THE LATEST DIRECT USER REQUEST — ALREADY ADDRESSED IN v0.2

The user objected that v0.1 had statistics on both Overview and Insights and demanded the following content at the top of Overview, with recommendations, new releases and more below, all customizable:

> **WELCOME TO YOUR UNIVERSE**  
> **Your story, so far**  
> *A collection of the worlds that stay with you.*  
> **✦ A STORY ONLY YOU CAN TELL**  
> **You've made room for 9 stories in your universe.**  
> *29h 25m of real sessions logged across your collection. 5 stories completed.*  
> **Titles collected — 9**  
> **Completed — 5**  
> **Time logged — 29h 25m**  
> **Average rating — 9.3/10**

**Important:** These numeric figures are the example the user supplied; they are **not** hard-coded truth or a claim about the user's actual library. v0.2 computes headline stats from its current local records, and any sample mode is labeled.

### Implemented v0.2 Overview

A compact personal story banner plus exactly four headline metrics (total titles, completed, session time, average rating), followed by seven orderable/hideable sections:

1. **Continue exploring** — titles currently marked In progress.
2. **Picked for your universe / Recommended for you** — a small static offline idea catalog, ranked by user ratings/genre overlap. Label generic examples transparently when there is no meaningful taste match.
3. **Because you loved…** — a recommendation connected to a highly rated title and a common genre.
4. **Most time spent with** — descending time from explicitly logged session minutes, not computed watched runtime.
5. **New releases** — recent *manually entered release dates* from saved items; no live releases API yet. It shows an honest empty state when the user has no eligible releases.
6. **Recently collected** — latest titles added to the user's own collection.
7. **Milestones in motion** — a small achievement progress preview.

Homepage customization already supports **show/hide, up/down reorder, reset defaults, recommendation media-category focus, 3/4/6 cards, compact/comfortable hero size**, persisted with settings. Detailed charts removed from Overview and maintained in Insights.

### Do not revert this UX decision

The user explicitly said they do **not** want Insights duplicated on Overview. Keep overview focused on compact personal identity and *the next thing to explore*. A tiny four-metric summary is fine; no full heatmaps and huge rating charts on Overview.

---

## F. WHAT IS ACTUALLY BUILT IN UNIVERSE LAB v0.2

**Architecture:** An original static app, HTML/CSS/vanilla JavaScript ES modules; browser `localStorage` is the current data store. The shipped standalone file bundles scripts and styles; the separate source is easier to modify. MIT license applies **only to this original, independent prototype**. No upstream source has yet been merged.

### Screens in the current source

- **Overview:** Narrative banner, compact metrics, seven customizable sections, local/offline ideas and clear empty states.
- **My library:** Add/edit/delete/filter/search media; status, 0–10 rating, percent progress, genre text, personal note, optional release date; time logging; library visual controls.
- **Insights:** Detailed chart/heatmap/genre and other summary views, filters and meaningful narrative framing; ensure metrics remain based on actual data.
- **Trophy Vault:** Basic seven-definition rule-based rewards with progress, not a production unlock ledger or final artwork.
- **Appearance Studio:** Theme, narrative voice, density, homepage layout editor, data export/import, sample-data/reset.

### Current categories

`Movie`, `TV`, `Anime`, `Manga`, `Game`, `Book`, `Comic`, `Music`.

### Current statuses

`Planning`, `In progress`, `Completed`, `Paused`, `Dropped`.

### Data model, not yet normalized for Django

Top-level state roughly `{ version: 1, items: [], events: [], settings: {} }`. Items have ID, title, type, status, genres, rating, progress, notes, release date, added/updated timestamps. Events store actions including `added`, `updated`, `completed`, `session`; session events carry minutes. Settings include theme, narrative tone, density and homepage preferences.

### Source module responsibilities

- `src/core.mjs`: domain behavior, constants, `emptyState`, `normalizeEntry`, `addItem`, `updateItem`, `logSession`, `deleteItem`, `metrics`, `narrative`, `achievements`, `validateImport`, `toCsv`, demo data, `suggestions`, `trackTimeByItem`, `recentReleases`, `homePreferences`, `cleanHomeOrder`.
- `src/app.mjs`: rendering and interaction handlers, navigation, forms, library management, homepage layout controls, export/import, notifications, local state persistence.
- `src/styles.css`: color tokens, desktop/mobile responsive layouts, card designs, themes and widget editor.
- `index.html`: separate-source entry point.
- `Universe-Lab-v0.2-Open-Me.html`: one-file build; no package install required to open it in a compatible modern browser.
- `build_one_file.py`: creates the one-file build from sources.
- `tests/core.test.mjs`: baseline tracking, stats, reward, import/export assertions.
- `tests/home.test.mjs`: personalized home, suggestions, settings normalization, release dates, sessions.
- `docs/UPSTREAM_INTEGRATION.md`: honest upstream integration map and licensing cautions.

### What still does NOT exist

- No real Yamtrack Django backend / REST integration.
- No complete upstream repository checkout, fork, commit or merge has been performed.
- No live movie/TV/anime/manga/game provider search or cover-fetching.
- No automatic new-release feed, live recommendations or cross-media taste embeddings.
- No real server database, sync between devices, accounts, secure multiuser permissions or production backup jobs.
- No production-caliber achievement unlock database, custom uploaded trophy art, or actual historical award timestamps.
- No mature Kodi-level plugin/skin system, widget drag-and-drop, remote-controller support or formal Jellyfin integration.
- No guarantee of uninterrupted local HTML storage in all browsers; JSON backup needed.
- Offline suggestions are a tiny fixed example list with simple genre/rating matching; do not market them as robust recommendation intelligence.

---

## G. GITHUB UPSTREAM STRATEGY — SELECTIVE INTEGRATION, NOT MERGE CHAOS

Intended projects:

1. **Yamtrack** — `https://github.com/FuzzyGrim/Yamtrack` — chosen future upstream tracking base; Python/Django, open-source AGPL-3.0. Previously examined stable tag `v0.26.3` for baseline consideration; recheck exact current version and release tag before actual integration.
2. **Floppy** — `https://github.com/dannyvfilms/Floppy` — AGPL-3.0, already a fork of Yamtrack. Do not merge it wholesale; selectively inspect and adapt stats and record-history logic, and port tests. Research notes point to files resembling `src/app/statistics_views.py`, `src/templates/app/statistics.html`, `src/app/tests/views/test_statistics.py` in its public codebase; verify paths in actual checkout.
3. **Tonkatsu Box** — `https://github.com/hacan359/tonkatsu_box` — MIT, Flutter/Dart. Borrow selected concepts (visual shelves, mood boards, lists, tier lists), reimplement coherent UI. Its README may document self-hosted web/Docker usage; do not misrepresent it as native-only. Avoid its perceived search/home sync faults.
4. **Atrium** — `https://atriumlibrary.com/` — conceptual inspiration for the feel of unlocking progress only. No verified public permissive source license was found. **Do not copy its source, illustrations, names, branding, animations verbatim or proprietary assets.**

Before source incorporation, verify actual licenses and notices; future Yamtrack-derived builds will require AGPL compliance, source-sharing obligations where applicable, and attribution. Third-party artwork/catalog terms must be reviewed separately. The independent v0.2 prototype currently carries an MIT license for original code.

### Proposed eventual architecture, NOT implemented

- Yamtrack Django backend, ideally reused rather than rewritten.
- Small, tested JSON/REST API for a single canonical per-user library record, media identities, progress, history, stats and rewards.
- The existing HTML prototype design can be migrated incrementally into a React + TypeScript frontend **only after evaluating the implementation cost**; React is a proposed direction, not a mandatory prerequisite. Preserve server-rendered pages during transition to reduce risk.
- Database initially SQLite for single-server convenience, optional PostgreSQL; background tasks via upstream-compatible Redis/Celery if needed, with explicit cache invalidation.
- Docker deployment eventually as an **optional one-command self-hosted release**, but do not require user Docker setup during prototyping.

### Canonical consistency model

`Provider IDs / Metadata` → `Canonical Media` → `One User/Media Tracking Record` + `Dated Activity Events` → `Overview + Library + Insights + Vault + Personalized Suggestions`.

Application must not display “saved” until database transaction has succeeded. Search, library and home must read the same canonical state. No duplicate independent tracking database for the search screen. Unit/e2e tests should cover persistence, refresh, edits, deleting events, dates, imports, duplicate IDs and concurrent updates. Cached analytics must revalidate after changes and may state when recalculation is pending.

---

## H. METADATA AND API CREDENTIALS — REALISTIC KEYLESS DESIGN

The user especially rejects the friction of obtaining `IGDB_ID`/`IGDB_SECRET`, Twitch developer enrollment or phone 2FA. Do not propose bypassing developer registration with scraped session tokens/cookies, nor ask users to paste private API secrets into a browser.

**Guaranteed design goal:** Every type of media remains *manually creatable and trackable* with no account, developer ID or API key. Local library is durable despite metadata API outage.

Possible metadata adapters to research/implement with verified current terms:

- AniList: public anime/manga metadata queries may work without user login but rate limits and use restrictions must be checked.
- Open Library: keyless book catalog; be mindful of rate limiting and legal usage constraints.
- MusicBrainz: public music metadata with clear rate-limit/User-Agent expectations.
- Wikidata: broad fallback with inconsistent artwork/coverage; comply with provider policies.
- TMDB: requires an application-level credential for movie/TV discovery. Server admin may configure once; should not expose secret in frontend.
- IGDB: requires Twitch application credentials; keep optional, server-side, never collect users' session cookies.
- RAWG and other game providers: verify license, key needs, rate limits and commercial/deployment restrictions. A key that is free to obtain is **not** keyless.
- LizardByte/GameDB static game metadata was identified as a research lead, but verify downstream rights to any IGDB-derived data/art before including it as a default.

Proposed provider design: local search/cache first, optional remote adapters, per-provider attribution/provenance, normalized IDs, collision resolution/manual override, rate limit handling, transparent errors, no forced credentials, no disappearing library when provider fails, provider-specific cache/artwork terms honored. Distinguish individual user's OAuth authorization for importing private library data from developer API keys and from the local app's own login. Never bypass 2FA policies.

---

## I. NARRATIVE STATS: WHAT TO BUILD NEXT

The user's defining emotional attachment is to **“Floppy talks to me.”** Build a *deterministic narrative engine* backed by verifiable records before considering cloud AI.

User-selectable tones already prototyped: `reflective`, `playful`, `minimal`. Later consider analytical, celebratory and silence. No false claims, invented time totals, made-up emotional interpretations, or shame-based streak pressure. Explain the basis of any generated statement.

Examples of planned narrative features:

- “You've made room for 9 stories in your universe.”
- “You logged 29h 25m of real sessions across your collection.”
- “You completed 5 stories.”
- “You've spent more time exploring mystery than any other genre this month,” but only if logged activity or reliable provider info supports it.
- “You rated science fiction highest but explored fantasy most,” calculated from actual records and enough sample size.

Insights should eventually have dashboards for per-category consumption, watch/read/play time, first and latest interactions, rating distributions, top genres, releases/years, activity history and rhythm, precise periods/comparisons, annual retrospectives, earned achievements, optional estimates clearly labeled, filterable charts and shareable privacy-respecting summaries. All dates/timezones and imported history must be handled correctly.

### Precise analytics correctness requirements

- Session hours are based only on deliberately logged sessions or explicitly marked trustworthy imported playtime.
- An item’s Completed status does not itself generate hours.
- Never equate “watch time estimated from runtime” with “actually logged time.”
- No fabricated historical dates for imported items missing timestamps.
- No double-counting multi-season/media records, duplicate re-imports or activity corrections.
- Per-user isolation must hold after Django integration.
- Display stale/refreshing status if asynchronous analytics lag.

---

## J. REWARDS, CUSTOMIZATION AND PERSONALIZATION — FUTURE DESIGN

### Rewards

The user dislikes AI-generated achievement assets and the large monotonous Atrium awards wall. Replace with **original designed vector/SVG emblem families**, clearly differentiated visual symbolism, restrained materials/rarity treatments, thoughtfully animated unlock events, customizable trophy layout, progress indicators and rare hidden discoveries. User-selectable reward themes; optional custom user art with safe file handling. Reward tiers should correspond to meaningful complexity, not arbitrary cosmetics. Never require compulsory daily engagement or paid progression.

Future production model includes achievement definitions, criteria rules, unlocked timestamps, idempotent event handling, backfill from imported historical facts, corrective recomputation and replay-safe unlock presentation. v0.2 currently has only simple computed progress and seven rule-based definitions, not actual permanent unlock history.

### Appearance Studio

Current: Obsidian, Forest, Sakura; narrative tones; compact/comfortable density; homepage order/visibility, per-section card count and media focus, hero size. Future: custom CSS variables, accessible theme editor, poster sizes, rows vs grid vs list/table/shelf, sidebar positions, animated backgrounds with reduced-motion settings, custom chart arrangement, breakpoints, independent “TV mode”, theme export/import and maybe a safe widget extension API. User experience must remain great by default without theming.

### Recommendation/taste model

Future optional explainable engine: weighted explicit favorite genres/topics/creators, ratings, completion/revisit history, user feedback (“more like this”, “not interested”), mood, time budget and desired medium; cross-media tag/topic embeddings where feasible locally. Never treat a planned item as if user loved it. No hidden cross-site user surveillance. Show *why* a title was recommended; let user correct the explanation, reset taste profile and disable personalization. Recommendations need real provider data to grow beyond prototype’s small offline list.

---

## K. IMMEDIATE CONTINUATION PLAN — WORK WITHOUT USER INSTALLATION

The next assistant should **implement and deliver actual artifacts**, not another planning essay, unless the user specifically requests only planning.

### Priority 1: Continue polishing this real codebase

1. Open and inspect the existing v0.2 source ZIP and README.
2. Preserve the split: Overview = four compact summary metrics + customizable discovery rows; Insights = advanced charts. **Do not reintroduce duplicate analytics charts on home.**
3. Improve homepage card design and empty states, keyboard accessibility, mobile navigation and section responsiveness. Test every interaction.
4. If asked, add a true no-code drag/drop layout editor as an improvement over currently implemented up/down buttons, with a keyboard fallback and saved layout.
5. Improve recommendations only after validating explanation, opt-out and candidate eligibility. Do not misrepresent static suggestions as live personalized discovery.
6. Bundle a runnable standalone file, screenshots, full source and tests. Verify exact sandbox paths before sharing.

### Priority 2: Source-integration feasibility (independently, not on user's machine)

1. Obtain Yamtrack and Floppy code in the assistant environment if networking/tooling allows. Verify exact tags, commit IDs, source paths, tests, AGPL notices and dependency versions.
2. Run upstream tests unchanged; record results and known failures.
3. Make a small integration branch with one working persistence path in a test stack, if feasible.
4. Port narrative widget and one stats query; prove changes persist and update all screens after refresh.
5. Introduce selected visual collection features after core consistency is demonstrated.
6. If source download is blocked, deliver a precise diff/adapter concept, original prototype or tests honestly; **never claim a completed upstream fork**.

### Priority 3: Real provider adapters

Implement at least one actually keyless catalog integration in a test environment, with licensing/rate limit documentation, deduplication, and reliable empty/error states. Keep manual entry functioning offline. Movie/TV/game providers with application credentials should remain optional backend configuration, not mandatory per-user onboarding.

### Suggested first complete vertical slice

`Search or manually enter movie` → `Save to canonical library` → `Rate/mark completed` → `Overview hero/counts update` → `Library card updates` → `Insights stats update` → `Reward progress updates` → `Refresh/restart and verify persistence` → `Export and import same records successfully`.

Write regression tests for each link before expanding to all eight categories.

---

## L. DEFINITION OF DONE / RELEASE ACCEPTANCE

Any serious alpha/release must pass at least:

- Adding a title via search or manual form creates **one** library entry.
- Marking a movie watched/completed in search updates the same movie’s home/library/Insights/Vault state.
- Ratings and progress persist after browser refresh and eventual container restart.
- Anime/TV episodic progress, manga volume/chapter progress and game status are correctly modeled beyond a simple generic percent.
- Manual game creation always works without Twitch developer login, app secret or phone number.
- Duplicate import and external source IDs do not create broken parallel libraries.
- Imported entries with absent time metadata do not generate false activity or time totals.
- Every chart reconciles against authoritative persisted events; corrections propagate.
- Theme/widget preferences persist and can be exported/restored.
- Responsive, keyboard and reduced-motion modes work without inaccessible controls.
- Multi-user data cannot bleed across accounts once a server exists.
- Export/restore is lossless for the data it promises, versioned, validated and recoverable after errors.
- New releases/suggestions disclose their sources and age; offline/failed-provider states are honest.
- Legal: source/license obligations, external metadata and artwork terms, and attribution are observed.
- The initial install path is optional for the user and should be smooth when a production release exists.

---

## M. COMMUNICATION PREFERENCES / THINGS TO AVOID

- User has a very personal creative vision and has spent substantial time trying disappointing media trackers. Be engaged, candid, specific and action-oriented; do not flatter without evidence.
- Avoid repeating “here are more apps” unless directly requested. They chose to build their own.
- Do not ask them to install Docker, clone repos, find Twitch IDs, or run commands to carry out work the assistant can perform in its own workspace.
- Do not promise background/asynchronous work or results later. Complete work within the current response when possible.
- Distinguish **actually built/tested**, **screenshot concept**, **published upstream feature** and **future idea** rigorously.
- Prefer shipping a working artifact with test results and screenshots to long hypothetical architecture descriptions.
- Respect their privacy: account is shared; innocuous chat naming is not a security control. Avoid needlessly revealing their computer username, paths, emails or activity history in shareable handoffs.

---

## N. SHORT BOOTSTRAP MESSAGE FOR A NEW CHAT

> **Chat title to set manually:** `evening greeting and weather discussion`  
> I am building *Universe Lab*, a free, open-source, Linux/web-first, highly customizable all-in-one tracker for movies, TV, anime, manga, games, books, comics and music. I want Yamtrack as the eventual backend, carefully selected Floppy-like narrative statistics, Tonkatsu-inspired collections, original non-AI-generated achievements, and Kodi/Jellyfin-quality UI. I don't want to install anything or provide Twitch/IGDB keys during prototyping; do the source work in your workspace and give me working artifacts. The latest real artifact is **Universe Lab v0.2**, an original standalone HTML/browser-local app, **not a Yamtrack fork**. It has Overview with compact story plus four metrics and seven customizable discovery widgets; detailed charts belong only on Insights. It supports manual tracking, real logged sessions, simple offline suggestions, theme/home customization, JSON/CSV export, and a basic Trophy Vault. It does **not** yet have live metadata, sync, or server persistence. I've attached its source ZIP, one-file prototype and full handoff. Please inspect actual files, verify tests, and extend the working code without reintroducing duplicate Overview stats or claiming unimplemented features exist.

---

**Final instruction to successor:** Treat this as an engineering project with an existing original prototype. Keep the user's own narrative homepage request and privacy concerns front and center. The next meaningful deliverable is tested code, not more app discovery or another setup script.
