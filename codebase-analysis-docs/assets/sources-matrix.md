# Vastbound Discovery Sources Matrix

Quick-reference breakdown of every catalog source supported by `server.ts` and `.env.example`.

**Zero API keys are required.** All optional keys are server-side environment variables only; leaving any blank silently skips that provider with zero errors.

## Keyless Sources (18 — Work Out of the Box)

| Source Label | Formats | Access |
| --- | --- | --- |
| Apple Top Movies & Rentals | Movie | Public RSS / Search |
| IMDb Suggest | Movie, TV | Public Suggest JSON |
| TVmaze | TV | Public REST API |
| AniList | Anime, Manga | Public GraphQL API |
| Kitsu | Anime, Manga | Public JSON:API |
| MangaDex | Manga | Public REST API |
| Steam Store & CheapShark | Game | Public Store / Deals API |
| GOG Catalog | Game | Public Catalog API |
| FreeToGame | Game | Public REST API |
| Apple App Store | Game (iOS) | Public iTunes Search |
| Wikidata SPARQL | Multi-format enrichment | Public SPARQL Endpoint |
| Internet Archive | Movie, Comic, Audiobook | Public Advanced Search API |
| Apple Books & Open Library | Book, Comic | Public REST / Search |
| Project Gutenberg (Gutendex) | Book | Public REST API |
| MusicBrainz & Cover Art Archive | Music | Public WS/2 API *(best-effort; subject to upstream rate limits)* |
| Apple Music & Deezer | Music | Public RSS / REST API |
| Apple Podcasts | Podcast | Public RSS / iTunes Search |
| Apple Audiobooks & LibriVox | Audiobook | Public RSS / REST API |

> **Intentionally Excluded**: Jikan (`api.jikan.moe/v4`) timed out during environment verification and is omitted so Anime/Manga searches never stall.

## Optional API Keys (17 Env Slots in `.env.example`)

| Env Var | Provider | Formats | Status |
| --- | --- | --- | --- |
| `TMDB_API_KEY` | TMDB | Movies & TV | Active |
| `OMDB_API_KEY` | OMDb | Movies & TV (IMDb/RT ratings) | Active |
| `TRAKT_CLIENT_ID` | Trakt | Movies & TV | Active |
| `RAWG_API_KEY` | RAWG.io | Games (PC, consoles, mobile) | Active |
| `MOBYGAMES_API_KEY` | MobyGames | Games (retro & modern) | Active |
| `GOOGLE_BOOKS_API_KEY` | Google Books | Books & ISBN search | Active |
| `HARDCOVER_API_KEY` | Hardcover | Books (GraphQL) | Active |
| `NYT_BOOKS_API_KEY` | NYT Books | Book bestseller charts | Active |
| `COMIC_VINE_API_KEY` | Comic Vine | Comics & graphic novels | Active |
| `DISCOGS_TOKEN` | Discogs | Music releases, vinyl & pressings | Active |
| `LASTFM_API_KEY` | Last.fm | Music album search | Active |
| `PODCASTINDEX_KEY` (+ `PODCASTINDEX_SECRET`) | Podcast Index | Podcasts (SHA-1 auth header) | Active |
| `TVDB_API_KEY` | TheTVDB | TV shows | Reserved |
| `IGDB_CLIENT_ID` (+ `IGDB_CLIENT_SECRET`) | IGDB (Twitch) | Games | Reserved |
| `SPOTIFY_CLIENT_ID` (+ `SPOTIFY_CLIENT_SECRET`) | Spotify | Music & Podcasts | Reserved |
| `FANART_API_KEY` | Fanart.tv | Extra HD artwork | Reserved |
| `SIMKL_CLIENT_ID` | Simkl | Anime, TV & Movies | Reserved |
