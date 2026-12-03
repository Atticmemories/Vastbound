# Vastbound · multi-source catalog strategy (development)

The title search queries every **eligible and enabled** source for a selected medium, combines responses, preserves distinct provider IDs, sorts exact titles first, and provides a per-source result count/status. `Load more` continues each independent provider cursor, retries failures on user action, and never asserts a complete world catalog. A 9.5-second per-source deadline prevents a hung network request from blocking unrelated results.

| Media | Keyless, explicit browser-search sources | Optional configured SAME-ORIGIN backend |
|---|---|---|
| Movies | Apple Search, Wikidata | TMDB (server token) |
| TV | TVmaze, Wikidata | TMDB (server token) |
| Anime | Kitsu (experimental), Wikidata | None approved yet |
| Manga | Kitsu (experimental), Open Library, Google Books, Wikidata | None approved yet |
| Games | Wikidata | RAWG (server key) |
| Books | Open Library, Google Books, Gutendex/Gutenberg (public domain only) | None |
| Comics | Open Library, Google Books, Wikidata | None |
| Music | Apple Search, Wikidata | MusicBrainz (noncommercial policy and rate-limit) |
| Podcasts | Apple Search | None approved yet |
| Audiobooks | Apple Search | None approved yet |

**Important accuracy:** Kitsu and the generic book/Wikidata sources may return results outside the requested format; they are not professionally curated category guarantees. Some APIs have ambiguous CORS or terms for commercial tracking products. Kitsu is explicitly **experimental**, not production-licensed yet. Browser failures appear as degraded source pills and do not erase local results or existing collections.

The optional server gateways are not deployed by this patch. To opt in on your own HTTPS deployment:

- `data-game-gateway="/api/catalog/games"` on the root `<html>` element with `server/rawg_gateway.py` mounted behind that path, and `RAWG_API_KEY` provided only in the server environment.
- `data-metadata-gateway="/api/catalog/metadata"` on `<html>` with `server/metadata_gateway.py` mounted behind that path, then set `TMDB_READ_ACCESS_TOKEN` (TMDB) and/or `VASTBOUND_CONTACT_URL` (valid HTTPS contact for MusicBrainz). Never embed secrets in HTML, JavaScript, query strings, browser storage or backups.

These Python WSGI modules are **sample adapters**, not complete secure production services. Admin must additionally handle shared/global rate limits across processes, structured monitoring, HTTPS/CORS, abuse protection and provider licensing before enabling on a public host.

## Provenance and source policy

- Open Library supplies book work IDs and book covers; its public API is rate-limited: https://openlibrary.org/developers/api
- Google Books public-volume search is documented as accessible without OAuth, but subject to Google Books API terms and artwork display requirements: https://developers.google.com/books/docs/v1/reference/volumes/list and https://developers.google.com/books/terms
- Gutendex's public instance is documented as a **test service**. Do not treat it as unlimited production infrastructure: https://gutendex.com/
- TVmaze public metadata is CC BY-SA and requires source attribution and ShareAlike compliance: https://www.tvmaze.com/api
- Kitsu API public reads use JSON:API; legal reuse/CORS in production has **not** been fully verified: https://kitsu.docs.apiary.io/
- TMDB uses server-managed tokens; commercial projects need suitable licensing: https://developer.themoviedb.org/docs/authentication-application
- MusicBrainz search is keyless for noncommercial access, but requires identifying User-Agent and <=1 request/sec: https://musicbrainz.org/doc/MusicBrainz_API
- RAWG requires an app key and its applicable conditions: https://rawg.io/apidocs
- AniList is deliberately not enabled because its terms restrict competing media tracking services; Jikan has reliability/availability concerns.

## Testing already covered

Unit: 3-source books, 2-source anime, optional 3-source movies, result ID provenance, exact/sequel preservation, external source failures and retry, independent pagination, safe TMDB and MusicBrainz normalization. Browser: source pills, 429 degradation, UI result list, existing library linking, cross-view consistency, mobile widths. Gateway: request allowlists, no raw pagination secret, server-side token, MusicBrainz identification and throttling.

## Outstanding release criteria

Do not call this production certified: direct HTTPS provider connectivity, Kitsu redistribution rights, commercial data terms, CORS behavior, actual service-worker lifecycle, end-to-end backend deployment, independent accessibility review and real storage restore remain to be verified. No metadata provider promises all results in existence.
