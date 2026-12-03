# Vastbound 0.11: media dossiers — implementation and limits

## Scope shipped in this development build

* Saved media cards, saved library list and table now open an actual title dossier rather than requiring the Edit form.
* Saved library artwork recognizes Open Library, TVmaze, Gutenberg, Apple, RAWG, Google Books, TMDB, Kitsu and other validated provider hosts. Broken poster URLs fall back to the media glyph. External image loading depends on connectivity, provider rights, and their image servers.
* Media dossier sections: **The story**, **Episodes & progress**, **My history**, and **Details & artwork**. The dossier provides a poster/backdrop-led masthead, release/source/genre/creator facts, personal rating/status, shelves, explicit logged time, synopsis, credits, custom image URLs, title history, and progress controls.
* Dossier fields are embedded in the single authoritative item as `dossier`, not a parallel database. Supported metadata: synopsis, creators, cast, original title, language, platforms, runtime minutes, cover and backdrop URL, and per-unit title/notes/air date/completion marks.
* Unit entries are keyed by season and index and persisted through JSON export/import. Unit pagination displays at most 48 at once. Changing a unit saves through the existing `updateItem` transaction and refreshes the library/Insights. It **does not** invent the episode identities behind a previous aggregate progress count; changing from previously recorded generic progress requires confirmation.
* **Opt-in metadata refresh**, currently supported for TVmaze (show synopsis, cast, runtime, art, episodes/airdates) and Open Library (work description and covers). Existing user-edited values, notes, ratings, session history and episode completion remain authoritative; only empty fields are filled. For TMDB films and TV, an optional same-origin server detail adapter returns synopsis, cast, director/creator, language, art and runtime; requires a server-managed TMDB access token.
* User-entered HTTPS image URLs are allowed but are never fetched by the server or added to the app shell cache. They are requested by the user's browser; the UI discloses the privacy implications. The default public-image cache is limited to allowlisted hosts and never caches private data.
* App shell offline allowlist includes `src/media_details.mjs`; legacy one-file HTML launch names remain supported.

## What this does not claim

* Not yet an IMDb-/TMDB-sized offline film catalog; metadata providers may not carry every title or every property.
* Not a provider-independent full season/episode metadata pipeline across every media type, nor chapter-image, music-track or podcast-episode downloads.
* Not a legally verified license to redistribute provider art. Review terms before public hosting.
* No complete hosted sync, production accounts/permissions, or off-device automatic backups.
* Real live provider refresh and hosted IndexedDB/service-worker still require deployment testing. Test fixtures prove parsing/preservation behavior, not production availability.

## Verified locally

* Domain regression suite, source schema, old backups, opt-in data merging, image URL restrictions, 0.11 metadata gateway input and secret handling.
* Chromium saved-title dossier workflow: poster markup, tabs, manual synopsis/cast/backdrop, per-unit editing, repeat open and persistence, 320px no horizontal overflow.
* Historical migration and original v0.2 overlay packaging are checked separately in release verification logs.
