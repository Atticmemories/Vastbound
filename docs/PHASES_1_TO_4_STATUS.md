# Vastbound phases 1–4 · acceptance and reality

This checklist prevents impressive screenshots from being mistaken for delivered capabilities. Status represents tested source in **Alpha 0.5**, not a promise of a future background release.

| Phase | Finished in local alpha | Not finished / verification needed |
|---|---|---|
| 1 · Reliability | Canonical model, IndexedDB snapshot repository, 12 restore points, optimistic revision checks, JSON backups, CSV merge, import validation, field-level history preservation, error handling | **Hosted backend, multi-device sync, scheduled off-device backup, real-host IndexedDB tests, simultaneous multiuser authorization** |
| 2 · Ultimate library | Eight categories; unit progress; tags, favorites, shelves; grid/list/table; status/category/shelf/tag search & filters; bulk edit and deletion | **Automatic metadata identification, seasons/chapters relational schema, cover licenses/caching, live media provider connectors, external tracker migrators** |
| 3 · Insights & trophies | Dated session journal/corrections, 365-day activity, recaps, 30-day comparison, medium mix, genre mix, rating distribution, 21 original geometric awards, honest calculations | **Advanced category-specific narrative insights, rich time zone handling, permanent server unlock ledger, huge-data performance, shareable recaps, live data** |
| 4 · UI freedom | 5 atmospheres; custom accents, 16 named presets; layout/order/hide controls for home and Insights; themes/typography/density/geometry/backdrop/sidebar/width options | **Full skin/plugin extension platform, exhaustive accessibility audit, screen-reader/TV/controller compatibility, user-supplied artwork sanitation, design marketplace** |

## Definition of safe public completion

A real public production launch must demonstrate at minimum: persisted canonical library after restart and concurrent change; guaranteed safe import with rollback; trustworthy stats against historical records; third-party licenses and rate limits; restoration from an off-device backup; keyboard and screen-reader coverage; real-device and HTTPS PWA tests; full data isolation under multiuser login; security assessment; documentation of data retention; privacy; domain/trademark clearance. Current alpha is **not** certified against this definition.

## Design commitments

- No mandatory user-provided Twitch/IGDB keys or phone registration for manual tracking.
- No artificially paywalled tracking, achievements or theme options.
- No hiding data behind a separate search-versus-library state.
- No claiming calculated estimated runtimes as real played/watched time.
- No fabricated unlock dates, release feeds, historical completion dates or metadata.
- Original visual identity and programmatic vector emblems; no unlicensed external art.
- Overview is the personal story and discovery; **Insights alone** holds detailed charts.
