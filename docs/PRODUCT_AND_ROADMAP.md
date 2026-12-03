# Vastbound — Product vocabulary, principles and release path

## Vocabulary that belongs to the product

**Universe** — the complete personal collection, not an externally inferred personality profile.

**World** — an individual title or experience (movie, show, anime, manga, game, book, comic, music).

**Shelves** — arbitrary user-created collections; no rigid taxonomy. The same world may live on multiple shelves.

**Chronicle** — dated, explicit activity history, including user-logged sessions; never estimated viewing or reading time disguised as fact. This term may replace `History` in a later release.

**Insights** — statistical interpretations that disclose sample size, date windows and measurement provenance; advanced charts belong here, not duplicated on Overview.

**Trophy Vault** — idempotent, evidence-based achievements. Rewards must not shame users for inactivity or invent completion dates.

**Appearance Studio** — user control over the interface, from color to layout. Preset themes must be excellent without extensive setup.

**Discover** — a planned, explicit opt-in recommender + metadata catalog; today's offline idea gallery is not yet Discover.

## The default experience

Overview should open with **a small, personal narrative + exactly four headline metrics** (collected, completed, actual logged time, average rating) and flexible discovery/continuation widgets underneath. Do not reintroduce the detailed Insights dashboard onto Overview. The interface should feel like a curated gallery of worlds, not an administrator console.

## Product invariants

1. One item has one canonical record in an owner's library. Home/search/shelves/insights/awards all derive from the same data. No second truth in a search UI.
2. A successful save must survive reload. If a write fails, explain the failure before closing input; never display a successful toast.
3. The default app is usable manually without external credentials or a phone number. Provider APIs are optional and must respect provider policies.
4. Time spent comes from recorded sessions or a verified, explicitly imported source. Status changes do not make time appear.
5. Import/export are validated, versioned, reversible by backup; duplication and timezone boundaries are tested.
6. Accessibility and reduced-motion are product requirements. Personalization should be opt-in and reversible.
7. The software remains free/open-source with transparent licenses and provider rights. Hosting costs, where they exist, must be disclosed.

## Next production milestones — NOT yet implemented

### 0.4 Data integrity and rich content

- IndexedDB durable local persistence with recovery/backup prompts and migration from v0.3 storage.
- Item hierarchy for seasons/episodes, volumes/chapters, editions; replays/rewatches.
- First real, keyless, user-initiated catalog provider (license and rate limit verified); provider IDs and provenance in canonical item models.
- Fine-grained editing of individual sessions, bulk actions, deduplication preview and restore report.
- Keyboard navigation and contrast audits against WCAG targets, accessibility regression tests.

### 0.5 Rich personal systems

- Consistent release metadata adapters and explainable recommendations with feedback and reset.
- Better trophy art in a documented original SVG emblem system and optional safe user-supplied artwork.
- Advanced chart builder, shareable privacy-safe recaps and calendar/timezone correctness.
- Rich theme builder with export/import, component tokens and no-code layout editor with keyboard reordering.

### 1.0 Real self-hostable service

- Evaluate Yamtrack Django architecture and licensing directly in a cloned revision. Integrate **selectively**; Floppy is an AGPL Yamtrack fork; do not claim upstream code is present in v0.3.
- Authenticated REST/JSON persistence, SQLite/Postgres migrations, atomic saves, robust backup/restore, privacy guarantees and tests for user isolation and concurrent edits.
- Proper sync, server-side metadata adapters/cache, rate limits, observability and disaster recovery.
- Deployable Docker stack as an **optional** self-host release, not a prerequisite for someone trying the app.
- Security, performance, legal and accessibility audit, user testing and ongoing issue triage before labeling production ready.

## Definition of a real release

Search + add + track + rate + complete + log session + shelves + Overview + Insights + Vault + refresh + export/restore must always agree. No unverified live release times or metadata. No paid essential controls. No irreversible data loss during an ordinary successful use case. All supported deployment modes must have repeatable test results and honest support documentation.
