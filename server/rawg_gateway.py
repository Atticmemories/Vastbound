"""Optional Vastbound RAWG WSGI gateway (Python stdlib).

Mount as /api/catalog/games behind a real HTTPS host and configure RAWG_API_KEY
in the *server environment*. Never serve this module or the key to browsers.
This is a minimal adapter, NOT a production server: the host remains responsible
for auth configuration, rate limiting, monitoring and deployment. All response
fields are strictly allowlisted to avoid exposing RAWG pagination URLs with keys.
"""
from __future__ import annotations

import json
import os
from urllib.parse import parse_qs, urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

ALLOWED_ORDERING = {"-added", "-rating", "-released"}
UPSTREAM = "https://api.rawg.io/api/games"
MAX_RESPONSE_BYTES = 1_200_000


def _error(start_response, code, message):
    data = json.dumps({"error": message}).encode("utf8")
    start_response(code, [("Content-Type", "application/json; charset=utf-8"),
                          ("Cache-Control", "no-store"), ("Content-Length", str(len(data)))])
    return [data]


def _request_parameters(environ):
    params = parse_qs(environ.get("QUERY_STRING", ""), keep_blank_values=True)
    if any(k not in {"page", "page_size", "search", "search_precise", "ordering"} for k in params):
        raise ValueError("Unsupported game query parameter")
    try:
        page = int(params.get("page", ["1"])[0]); page_size = int(params.get("page_size", ["30"])[0])
    except ValueError:
        raise ValueError("Invalid page") from None
    if not 1 <= page <= 100000 or not 1 <= page_size <= 30:
        raise ValueError("Page out of bounds")
    term = params.get("search", [""])[0].strip()
    if len(term) > 100 or any(ord(c) < 32 for c in term):
        raise ValueError("Search term is too long or contains controls")
    ordering = params.get("ordering", ["-added"])[0]
    if ordering not in ALLOWED_ORDERING:
        raise ValueError("Unsupported ordering")
    result = {"page": page, "page_size": page_size}
    if term:
        result.update({"search": term, "search_precise": "true"})
    else:
        result["ordering"] = ordering
    return result


def _sanitize(raw):
    """Never copy provider next/previous URLs or raw data with a credential."""
    games = []
    for entry in raw.get("results", [])[:30]:
        if not isinstance(entry, dict):
            continue
        platforms = [{"platform": {"name": str(p.get("platform", {}).get("name", ""))[:80]}}
                     for p in entry.get("platforms", [])[:8] if isinstance(p, dict) and isinstance(p.get("platform"), dict)]
        genres = [{"name": str(g.get("name", ""))[:80]}
                  for g in entry.get("genres", [])[:6] if isinstance(g, dict)]
        games.append({"id": entry.get("id"), "slug": str(entry.get("slug", ""))[:100],
                      "name": str(entry.get("name", ""))[:180], "released": str(entry.get("released") or "")[:10],
                      "background_image": str(entry.get("background_image") or "")[:400],
                      "platforms": platforms, "genres": genres})
    return {"count": max(0, int(raw.get("count") or 0)), "next": bool(raw.get("next")), "results": games}


def application(environ, start_response):
    """WSGI entry point for a backend mounted at /api/catalog/games."""
    if environ.get("REQUEST_METHOD") != "GET":
        return _error(start_response, "405 Method Not Allowed", "GET only")
    if environ.get("PATH_INFO") != "/api/catalog/games":
        return _error(start_response, "404 Not Found", "Unknown route")
    key = os.environ.get("RAWG_API_KEY", "").strip()
    if not key:
        return _error(start_response, "503 Service Unavailable", "Optional games catalog is not configured")
    try:
        params = _request_parameters(environ)
    except ValueError as exc:
        return _error(start_response, "400 Bad Request", str(exc))
    url = UPSTREAM + "?" + urlencode({**params, "key": key})
    try:
        request = Request(url, headers={"Accept": "application/json", "User-Agent": "Vastbound/0.8 (metadata gateway)"})
        with urlopen(request, timeout=9) as response:
            raw_bytes = response.read(MAX_RESPONSE_BYTES + 1)
        if len(raw_bytes) > MAX_RESPONSE_BYTES:
            return _error(start_response, "502 Bad Gateway", "Catalog response too large")
        raw = json.loads(raw_bytes)
        if not isinstance(raw, dict):
            raise ValueError("Invalid upstream response")
        payload = json.dumps(_sanitize(raw), ensure_ascii=False).encode("utf8")
    except HTTPError as exc:
        status = "429 Too Many Requests" if exc.code == 429 else "502 Bad Gateway"
        return _error(start_response, status, "Game catalog temporarily unavailable")
    except (URLError, TimeoutError, ValueError, TypeError, OverflowError, json.JSONDecodeError):
        return _error(start_response, "502 Bad Gateway", "Game catalog temporarily unavailable")
    start_response("200 OK", [("Content-Type", "application/json; charset=utf-8"),
                                ("Cache-Control", "no-store"), ("Content-Length", str(len(payload)))])
    return [payload]
