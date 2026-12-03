# Vastbound — internal quality audit (14 November 2026)

**Decision: NOT READY FOR RELEASE.** This document is engineering evidence for an in-progress local-first codebase. It is not proof of zero defects, full phases 1–4 completion, or production availability. The user explicitly asked not to receive unfinished downloads.

## Baseline and actual changes

Source: `Vastbound-Alpha-0.5-Complete-Source.zip` supplied in this conversation. Existing five domain tests and three Chromium tests passed before development. This work preserved Overview as four compact metrics + discovery widgets, with detailed charts restricted to Insights.

Changes implemented in this internal QA branch:

1. Added transparent discovery preferences: off / balanced / familiar / explore; explicit favorite and avoided genres; hide/reset specific offline suggestions; explainable recommendation reasons. **Catalog remains limited and static.**
2. Added a configurable, opt-in local automation rule engine, with add/completion/high-rating triggers, media scopes, optional rating thresholds and favorite/tag/shelf actions. Rules are disabled when created, run only for deliberate in-app edits, and are idempotent on repeated evaluations. No remote data, permissions, surveillance, task scheduler, or background sync.
3. Added backup reminders, triggered only while the app is in use; export timestamps record *download requests*, not proof a file was saved.
4. Added independent appearance profile export/import. Profiles include appearance and layout only, not the user's titles, ratings, personal notes, sessions, automation rules or taste preferences. Imported values are validated.
5. Fixed stale-tab overwrite in localStorage fallback using a read-before-commit fingerprint, while noting this is not fully atomic cross-tab coordination.
6. Serialized rapid setting changes so dropdown edits do not collide with an earlier asynchronous save.
7. Added client-side pagination (48 items in grid/list; 100 in table) to bound library DOM size, with per-page selection and filtering/sorting.
8. Fixed narrow-device overflow in Appearance Studio at 320px, tested at 320px and 390px.
9. Restricted service-worker caching to allowlisted app-shell files, excluding arbitrary same-origin API paths and tokenized URLs. This reduces future risks of caching private responses.
10. Corrected selection clearing on bulk deletion to occur after a successful write, not before.

## Verification performed

- JavaScript/domain: `core.test.mjs`, `home.test.mjs`, `vastbound.test.mjs`, `release_domain.test.mjs`, `storage_contract.test.mjs`, `storage_fallback.test.mjs`, `personalization.test.mjs`, `appearance_portability.test.mjs`, `service_worker_policy.test.mjs`.
- Chromium UI: `browser_smoke.py`, `browser_release.py`, `browser_failure.py`, `browser_personalization.py`, `browser_large_library.py`.
- UI covers add/edit, status changes, browsing, shelves, bulk selection, session correction, basic import/export, custom themes, personalization opt-out, automation creation/activation, backup reminders, 135-item pagination, responsive widths 320/390px, escaping/validation and a synthetic failed save.
- Static website source files were assembled and checked for missing app modules. Source scripts parse and the standalone HTML bundle builds.
- **Significant environmental limitation:** Chromium blocks direct navigation to localhost, file URLs and HTTPS in this workspace (`ERR_BLOCKED_BY_ADMINISTRATOR`). The browser tests execute the self-contained HTML in a controlled storage origin; simulated IndexedDB tests are not a substitute for a live-origin browser transaction test.

## Release blockers — unresolved

| Priority | Acceptance gate | Current status |
|---|---|---|
| P0 | Actual IndexedDB save/restore, migration, revision conflict and quota failure on supported HTTPS browsers | **Not verified**; only protocol simulator and compatibility-origin UI exercised |
| P0 | Proven recovery from corrupted or cleared browser storage with independently stored backup and documented restore drill | **Not verified**; recovery snapshots share browser storage |
| P0 for multi-device product | Secure authentication, access controls, server persistence and sync conflict policy | **Not implemented** |
| P1 | Mature metadata discovery, identity resolution, legally licensed artwork, rate-limit and offline behavior | **Not implemented**; tiny labeled example suggestions only |
| P1 | Proper nested season/episode/chapter records, rereads/replays, imports from other apps | **Not implemented** |
| P1 | Real automation scheduling, user-approved external integrations, off-device backup destinations and retry semantics | **Not implemented**; only synchronous local event rules and reminders |
| P1 | Large-scale performance benchmark (thousands of records plus events, memory, low-end phones) | **Incomplete**; pagination tested with 135 records |
| P1 | End-to-end accessibility audit (keyboard-only, NVDA/VoiceOver, contrast, reduced motion, dialogs and form errors) | **Incomplete** |
| P1 | Complete security/privacy audit, CSP, dependency review, import fuzzing, comprehensive cross-tab failure testing | **Incomplete** |
| P1 | Service worker offline lifecycle and update/migration handling on real HTTPS | **Not verified**; allowlist policy only tested in an isolated runtime |
| P1 | Trademark/domain clearance and publication rights for Vastbound | **Not verified** |
| P2 | Full skin/plugin system, TV/controller UX, editable trophy graphics and permanent unlock ledger | **Not implemented** |

## Engineering decisions to preserve

- Never claim completion or real sessions from merely imported statuses.
- Never secretly send personal notes, sessions or rating history to external services.
- Never force platform keys or phone number enrollment for manual tracking.
- Keep automation opt-in, explainable, and reversible where practical; no silent cloud synchronization.
- Keep Overview compact and story-led; detailed analytic plots belong exclusively on Insights.
- Keep source and deployment licensing separate from any proprietary upstream artwork/catalog and honor third-party terms.
- Continue using regression gates for every new feature. Any failure in P0 gates blocks public-release claims.

## Continuation — integrity, automation accountability and scale checks

Additional internal work documented in `QUALITY_PROGRESS_2026-11-14.md`: checksum-verifiable full JSON backups (plus legacy compatibility), file-check and tested wipe/restore UI, strict no-loss backup schema, fail-closed hosted-IDB startup on open errors, traceable/reversible automation changes that defer to later manual edits, import-date validation, and 5k/10k-item stress checks. The static worker now allowlists `src/backup.mjs`. The original P0/P1 release blockers remain; these changes do not certify real hosted IndexedDB or an independent off-device backup system.

Further storage protection: bounded IndexedDB history by count and approximately 24 MB total, with visible warning when a large prior state cannot be snapshotted. Tested with the in-memory IndexedDB simulator; needs real HTTPS quota/transaction verification.
