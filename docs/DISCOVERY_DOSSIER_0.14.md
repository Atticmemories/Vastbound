# Vastbound 0.14: Discovery Dossier implementation and limitations

## User experience (implemented)

1. Search **Find Media** or **Explore Atlas**, then choose **Details** without saving first.
2. Open a fixed-size dossier with title artwork, public synopsis, provider and release year. Navigate to another loaded result of the **same category** using arrows.
3. View **Story**, **Credits & production**, **Artwork & trailers**, and **My tracking** without scrolling the overall overlay. Long text and artwork are paged.
4. For supported providers, choose **Get full details** to fetch extra information. For TMDB movies/TV, this is available **only if the optional server gateway is deployed and configured**; no credentials are present in the browser. TVmaze and Open Library offer selected public details without user API keys. Other providers explicitly say "Summary-only source".
5. In **Artwork**, choose from source-provided images for the personal poster and backdrop. External trailer links open separately. No missing image is invented. The selection is saved as an HTTPS URL; images themselves remain subject to the existing limited, temporary cache and provider terms.
6. In **My tracking**, choose status, a private 0–10 rating, favorites, independent watchlist/wishlist/backlog flags, and a named shelf before clicking **Save to my library**. The destination is the same canonical saved record used by the existing fixed Living Dossier, Insights and exports. Your rating, notes, or tracking state are never sent in metadata requests.
7. Once saved, the existing Living Dossier opens. Reopening the title, importing backups, and editing tracking use the same item identity.

## Boundaries

- The public metadata page is only as complete as a legitimately accessible provider. Budgets, cast, trailers and extra images may be missing; a search result does **not** imply TMDB detail entitlement. There is no app-wide full catalog crawl or guaranteed coverage.
- The optional TMDB gateway (`server/detail_gateway.py`) supports public details with a server-managed token; it is not automatically deployed in standalone HTML mode. The gateway has not been production-audited for abuse protection, account access, licensing, or availability.
- Gallery URLs are trusted only from supported sources; the artwork is **not embedded in the backup** and may become unavailable.
- Standalone HTML storage is local to the browser origin/file path. There is no cross-device sync or certified public hosting. Export a verified JSON backup.
- Source licenses and artwork rights apply independently. TVmaze requires source credit/CC BY-SA terms, and TMDB requires attribution/use compliance.

## Verification gates

- `node tests/discovery_dossier.test.mjs` tests source identity, approved artwork, metadata merge, private ratings/lists, import/restore, and provider requests excluding private data.
- `python tests/browser_discovery_dossier.py` tests UI enrichment, title metadata, poster choice, tracking entry, tab-state retention, canonical save, same-record reopening, and fixed-size layout at 1280×850, 900×600, 390×844, and 320×568 using mocked network responses.
- Existing catalog, original Living Dossier, migration and service-worker tests must pass with this new module included in the shipped website.
- Real HTTPS/IndexedDB and live third-party connectivity remain separate release gates.
