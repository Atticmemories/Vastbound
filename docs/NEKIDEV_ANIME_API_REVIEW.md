# Nekidev/anime-api review · 14 November 2026

**User-recommended source:** https://github.com/Nekidev/anime-api

**Decision:** Keep as research/reference only; do not install or copy code into Vastbound's browser catalog.

The repository is an MIT-licensed **Python wrapper collection** for third-party anime-related APIs. It is **not itself a complete hosted catalog** for titles, release dates, posters, and season/episode identifiers. Its table marks AniList, Kitsu, Jikan/MyAnimeList, MangaDex and several other metadata options as not implemented. Supported APIs are mainly anime facts, quotes, random imagery, and screenshot recognition. The PyPI latest version checked on 14 November 2026 was 1.0.2 released December 30, 2023; GitHub activity and package releases are different measures of maintenance.

**Interesting opt-in feature for later:** trace.moe screenshot identification. Implementing it would require an explicit screenshot selection, clear third-party upload notice and user consent, validated image upload limits, meaningful error handling, source attribution and a privacy review. Do not automatically upload private screenshots.

**Why not integrate immediately?** Current Vastbound is a browser-first static app and a Python wrapper cannot run inside it. Adding a backend purely for this wrapper would not address the missing licensed title catalog. Each underlying API also has independent terms, availability, and artwork rights; an MIT wrapper license does not grant the rights to the underlying data or images.

References: https://github.com/Nekidev/anime-api ; https://pypi.org/project/anime-api/
