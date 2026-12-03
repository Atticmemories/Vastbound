# Catalog integration — internal engineering notes (not production certification)

Search deliberately requires an explicit user action. A request sends only the entered title and chosen category to a third party, not the person's saved collection. The external catalog can be unavailable at any time and never becomes the source of truth for tracking. Catalog `provider` + `id` is normalized and persisted to prevent duplicate records; exact-title matching recognizes pre-existing manual entries. The owner can edit and rename the local record, which retains its provider ID; moving it to another media category detaches the ID with confirmation. Import rejects duplicate external identities.

- AniList: **not used for live queries**. Current API terms restrict competing tracking services; a suitable authorized provider or permission is required. https://anilist.gitbook.io/anilist-apiv2-docs/overview/terms-of-use
- Open Library: `GET https://openlibrary.org/search.json` with narrow `fields`, bounded, paginated result sets; source link per work. Treat as a metadata lookup rather than a bulk backend. https://openlibrary.org/dev/docs/api/search and https://openlibrary.org/developers/api
- TVmaze: `GET https://api.tvmaze.com/search/shows?q=...`; per-result source links and provider attribution. TVmaze describes API data as CC BY-SA. https://www.tvmaze.com/api
- Wikidata: `GET https://www.wikidata.org/w/api.php?action=wbsearchentities&origin=*`; conservative English descriptions for film, video game or albums/songs. This is a limited fallback, not a complete category catalog. Wikidata data is CC0. https://www.wikidata.org/wiki/Wikidata:Data_access and https://www.wikidata.org/wiki/Wikidata:Licensing

The app contains no API secrets. Request failures and rate limits produce visible error states. There is no background metadata scraping, autocomplete traffic, persistent external metadata cache or automatic enrichment of existing items. Search-origin data is treated as untrusted and HTML escaped. The service worker caches an allowlisted local shell only and never intercepts external provider requests.

## Remaining checks before shipping

1. Real network browser tests on a public HTTPS origin for provider CORS, rate limits, provider changes and attribution.
2. Broader structured identity/edition-season models with disambiguation, provider-specific metadata terms and artwork permissions.
3. User-configurable provider enable/disable controls and more expressive accessibility audits.
4. Secure hosted persistence/sync and backup recovery verification, independent of this catalog work.
5. Large catalog result and error-state audits across current browsers, screen readers and low-powered devices.

## 0.7 Explore Atlas additions

- Query-based movies use Apple Search and Wikidata, deduplicated by source ID; Apple search is a bounded set and Wikidata may have a continuation. A `Jailer` fixture returns `Jailer 2` but that is *not* proof every unseen sequel will be returned by real providers.
- Podcast/audiobook/music query results may use Apple's public Search API, with promotional images linked to the appropriate Apple store and **not** included in persistent poster caching.
- Public-domain classics use Gutendex for **cumulative** download popularity, not instantaneous trending. Gutendex is a hosted test deployment; sustained traffic would require permission or self-hosting.
- Public poster URLs are sanitized against an allowlist. The static site's service worker stores only allowed image GET responses temporarily, with seven-day TTL and a maximum item count; metadata has a separate 45-minute bounded cache. No artwork is stored in JSON backups.
- Categories like anime films/series, manga, animation, documentary and games are *facets*, not guaranteed standalone live indexes. When an authorized filtered provider is unavailable, the UI must say so and retain manual tracking.


## Optional games gateway (development 0.8)

RAWG [official API](https://rawg.io/apidocs) supplies extensive games, covers, platforms, genres and paginated search. Its provider key is required on every upstream request and never belongs in the browser. A narrowly scoped WSGI proxy in `server/rawg_gateway.py` accepts only `/api/catalog/games`, hides upstream `next` URLs containing the credential, and returns allowlisted metadata. The host must add `<html data-game-gateway="/api/catalog/games">` and mount the endpoint under the same HTTPS origin. There is no installed backend or credential in this static distribution; the app continues to use keyless Wikidata search and manual creation by default.

RAWG attribution with clickable source links is mandatory, and the free plan / commercial eligibility wording differs between the currently published pricing page and TOS. Resolve rights before launch. RAWG artwork is not automatically cached in the offline service worker. Apple artwork can be displayed when returned but its promotional content is not cached offline.

Regression tests: `node tests/rawg_gateway.test.mjs`, `python tests/test_rawg_gateway.py`, and `python tests/browser_game_gateway.py`.
