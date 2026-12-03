"""Vastbound Server — Jellyfin webhook + API sync, Kodi JSON-RPC poll.

Webhook: Jellyfin Webhooks plugin posts generic JSON to /api/webhooks/jellyfin.
Sync (poll): Jellyfin REST /Users/{u}/Items with filters; provider ids (Tmdb/Imdb)
are used for dedup so a Jellyfin item merges into an existing tracked title.
"""
import json
import time
import urllib.request
from typing import Optional

from . import library


def _utcnow() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def _jellyfin_provider_ids(item: dict) -> tuple[Optional[str], Optional[str]]:
    ids = item.get("ProviderIds") or {}
    tmdb = ids.get("Tmdb") or ids.get("tmdb")
    imdb = ids.get("Imdb") or ids.get("imdb")
    if tmdb:
        return "tmdb", str(tmdb)
    if imdb:
        return "imdb", str(imdb)
    return None, None


JELLYFIN_TYPE_MAP = {"Movie": "Movie", "Series": "TV", "Episode": "TV", "Book": "Book"}


def handle_jellyfin_webhook(conn, payload: dict, minutes_default: int = 45) -> dict:
    """Process one webhook event. Returns {media_id, action_taken}."""
    event = payload.get("Event") or payload.get("event", "")
    item = payload.get("Item") or payload.get("item") or {}
    jf_type = item.get("Type", "")
    media_type = JELLYFIN_TYPE_MAP.get(jf_type, "Movie")
    # Episodes belong to their series: track the series, not a phantom per-episode title.
    if jf_type == "Episode":
        title = item.get("SeriesName") or ""
    else:
        title = item.get("Name") or ""
    if not title:
        return {"handled": False, "reason": "no title in payload"}

    provider, source_id = _jellyfin_provider_ids(item)
    year = None
    if item.get("ProductionYear"):
        year = int(item["ProductionYear"])

    row = library.find_media(conn, provider, source_id, media_type, title, year)
    if row is None:
        media_id = library.add_media(conn, {
            "type": media_type, "title": title, "year": year,
            "source_provider": provider, "source_id": source_id,
        }, action="added", source="jellyfin")
    else:
        media_id = row["id"]

    played = any(k.lower() in event.lower() for k in ("play", "watch"))
    stopped = "stop" in event.lower()
    mark_watched = item.get("PlayedToCompletion") or "markwatched" in event.lower()

    if mark_watched or played or stopped:
        if media_type == "TV" and item.get("ParentIndexNumber") is not None:
            library.mark_episode(conn, media_id, int(item["ParentIndexNumber"]),
                                 int(item.get("IndexNumber", 1)))
        else:
            library.update_entry(conn, media_id, {"status": "Completed"}, source="jellyfin")
        runtime = item.get("RunTimeTicks")
        minutes = int(runtime / 600_000_000) if runtime else minutes_default
        if minutes > 0:
            library.log_session(conn, media_id, min(1440, max(1, minutes)), source="jellyfin")
    return {"handled": True, "media_id": media_id, "event": event}


def jellyfin_sync(conn, base_url: str, api_key: str, user_id: str) -> dict:
    """Pull watched items from Jellyfin; reconcile statuses. Returns summary."""
    url = (f"{base_url.rstrip('/')}/Users/{user_id}/Items"
           "?IncludeItemTypes=Movie,Series&Recursive=true"
           "&Fields=ProviderIds,ProductionYear,RunTime&Filters=IsPlayed&Limit=5000")
    req = urllib.request.Request(url, headers={"X-Emby-Token": api_key})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode())
    imported = merged = 0
    for item in data.get("Items", []):
        provider, source_id = _jellyfin_provider_ids(item)
        media_type = JELLYFIN_TYPE_MAP.get(item.get("Type", ""), "Movie")
        year = item.get("ProductionYear")
        row = library.find_media(conn, provider, source_id, media_type,
                                 item.get("Name", ""), year)
        if row is None:
            library.add_media(conn, {
                "type": media_type, "title": item.get("Name", ""), "year": year,
                "source_provider": provider, "source_id": source_id,
                "entry": {"status": "Completed"},
            }, action="imported", source="jellyfin")
            imported += 1
        else:
            library.update_entry(conn, row["id"], {"status": "Completed"}, source="jellyfin")
            merged += 1
    return {"imported": imported, "merged": merged}


def kodi_sync(conn, base_url: str, username: str, password: str) -> dict:
    """Pull recently watched movies/episodes from Kodi JSON-RPC."""
    import base64
    auth = base64.b64encode(f"{username}:{password}".encode()).decode()
    headers = {"Content-Type": "application/json", "Authorization": f"Basic {auth}"}

    def rpc(method: str, params: dict) -> dict:
        body = json.dumps({"jsonrpc": "2.0", "method": method, "params": params, "id": 1}).encode()
        req = urllib.request.Request(f"{base_url.rstrip('/')}/jsonrpc", data=body, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())

    result = rpc("VideoLibrary.GetMovies", {"properties": ["title", "year", "playcount", "lastplayed", "imdbnumber"], "filter": {"field": "playcount", "operator": "greaterthan", "value": "0"}})
    imported = 0
    for item in result.get("result", {}).get("movies", []):
        provider = "imdb" if item.get("imdbnumber", "").startswith("tt") else None
        row = library.find_media(conn, provider, item.get("imdbnumber") or None, "Movie", item["title"], item.get("year"))
        if row is None:
            library.add_media(conn, {
                "type": "Movie", "title": item["title"], "year": item.get("year"),
                "source_provider": provider, "source_id": item.get("imdbnumber") or None,
                "entry": {"status": "Completed"},
            }, action="imported", source="kodi")
            imported += 1
        else:
            library.update_entry(conn, row["id"], {"status": "Completed"}, source="kodi")
    return {"imported": imported, "movies": len(result.get("result", {}).get("movies", []))}
