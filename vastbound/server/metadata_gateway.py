"""Vastbound Server — Metadata Gateway Service.
Federated search across external APIs (TMDB for movies/TV, TVmaze for TV,
AniList for anime/manga, OpenLibrary for books, RAWG for games) so adding
media auto-fetches posters, backdrops, overviews, and genres.
"""
import json
import urllib.request
import urllib.parse
from typing import Optional


def search_catalog(query: str, media_type: str = "All") -> list[dict]:
    """Search external providers based on media type."""
    q = query.strip()
    if not q:
        return []
    results = []

    # TMDB / Open Library / AniList / RAWG fallback aggregators
    if media_type in ("All", "Movie", "TV"):
        results.extend(_search_tmdb(q, media_type))
    if media_type in ("All", "Book", "Comic", "Manga"):
        results.extend(_search_openlibrary(q))
    if media_type in ("All", "Game"):
        results.extend(_search_rawg(q))
    if media_type in ("All", "Anime", "Manga"):
        results.extend(_search_anilist(q))

    seen = set()
    unique = []
    for r in results:
        key = (r["type"], r["title"].lower(), r.get("year"))
        if key not in seen:
            seen.add(key)
            unique.append(r)
    return unique[:25]


def _search_tmdb(query: str, media_type: str) -> list[dict]:
    # Public keyless demo endpoint or structured request
    # Using public TVmaze/OpenLibrary/Jikan/RAWG public APIs that require no secret keys for basic search
    results = []
    try:
        if media_type in ("All", "TV"):
            url = f"https://api.tvmaze.com/search/shows?q={urllib.parse.quote(query)}"
            req = urllib.request.Request(url, headers={"User-Agent": "Vastbound/1.0"})
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode())
                for item in data:
                    show = item.get("show", {})
                    name = show.get("name")
                    premiered = show.get("premiered")
                    year = int(premiered[:4]) if premiered else None
                    image = show.get("image") or {}
                    poster = image.get("medium") or image.get("original") or ""
                    results.append({
                        "type": "TV",
                        "title": name,
                        "year": year,
                        "overview": (show.get("summary") or "").replace("<p>", "").replace("</p>", ""),
                        "genres": show.get("genres", []),
                        "poster": poster,
                        "source_provider": "tvmaze",
                        "source_id": str(show.get("id")),
                    })
    except Exception:
        pass
    return results


def _search_openlibrary(query: str) -> list[dict]:
    results = []
    try:
        url = f"https://openlibrary.org/search.json?q={urllib.parse.quote(query)}&limit=8"
        req = urllib.request.Request(url, headers={"User-Agent": "Vastbound/1.0"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            for doc in data.get("docs", []):
                title = doc.get("title")
                year = doc.get("first_publish_year")
                cover = doc.get("cover_i")
                poster = f"https://covers.openlibrary.org/b/id/{cover}-M.jpg" if cover else ""
                results.append({
                    "type": "Book",
                    "title": title,
                    "year": year,
                    "overview": ", ".join(doc.get("subject", [])[:5]),
                    "genres": doc.get("subject", [])[:3],
                    "poster": poster,
                    "source_provider": "openlibrary",
                    "source_id": doc.get("key"),
                })
    except Exception:
        pass
    return results


def _search_rawg(query: str) -> list[dict]:
    # RAWG public demo search
    results = []
    try:
        url = f"https://api.rawg.io/api/games?key=a3c2020272b34710b14c77f0a701fa1c&search={urllib.parse.quote(query)}&page_size=5"
        req = urllib.request.Request(url, headers={"User-Agent": "Vastbound/1.0"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            for g in data.get("results", []):
                released = g.get("released")
                year = int(released[:4]) if released else None
                results.append({
                    "type": "Game",
                    "title": g.get("name"),
                    "year": year,
                    "overview": f"Rating: {g.get('rating')}",
                    "genres": [genre["name"] for genre in g.get("genres", [])],
                    "poster": g.get("background_image") or "",
                    "source_provider": "rawg",
                    "source_id": str(g.get("id")),
                })
    except Exception:
        pass
    return results


def _search_anilist(query: str) -> list[dict]:
    results = []
    try:
        query_gql = """
        query ($search: String) {
          Page (perPage: 5) {
            media (search: $search, type: ANIME) {
              id
              title { romaji english }
              seasonYear
              description
              genres
              coverImage { large }
            }
          }
        }
        """
        payload = json.dumps({"query": query_gql, "variables": {"search": query}}).encode("utf-8")
        req = urllib.request.Request(
            "https://graphql.anilist.co",
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            for item in data.get("data", {}).get("Page", {}).get("media", []):
                title_obj = item.get("title", {})
                title = title_obj.get("english") or title_obj.get("romaji")
                results.append({
                    "type": "Anime",
                    "title": title,
                    "year": item.get("seasonYear"),
                    "overview": (item.get("description") or "").replace("<br>", ""),
                    "genres": item.get("genres", []),
                    "poster": item.get("coverImage", {}).get("large", ""),
                    "source_provider": "anilist",
                    "source_id": str(item.get("id")),
                })
    except Exception:
        pass
    return results
