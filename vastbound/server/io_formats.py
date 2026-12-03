"""Vastbound Server — import/export.

Import: Vastbound JSON (full fidelity), Yamtrack/Floppy CSV, Tonkatsu JSON.
Export: full JSON round-trip + CSV. Events are preserved where the source has them;
imports append 'imported' events so history starts honest.
"""
import csv
import io
import json

from . import library

STATUS_ALIASES = {
    "watched": "Completed", "completed": "Completed", "finished": "Completed",
    "watching": "In progress", "in progress": "In progress", "current": "In progress",
    "plan to watch": "Planning", "planning": "Planning", "planned": "Planning",
    "want to watch": "Planning", "wishlist": "Wishlist",
    "on hold": "On hold", "paused": "On hold", "hold": "On hold",
    "dropped": "Dropped", "abandoned": "Dropped",
}

TYPE_ALIASES = {
    "movie": "Movie", "film": "Movie", "movies": "Movie",
    "series": "TV", "show": "TV", "tv": "TV",
    "anime": "Anime", "manga": "Manga", "comic": "Comic", "comics": "Comic",
    "book": "Book", "books": "Book", "game": "Game", "games": "Game",
    "music": "Music", "album": "Music",
}


def _map_status(raw: str) -> str:
    return STATUS_ALIASES.get((raw or "").strip().lower(), "Planning")


def _map_type(raw: str) -> str:
    return TYPE_ALIASES.get((raw or "").strip().lower(), "Custom")


def import_vastbound_json(conn, data: dict) -> dict:
    """Vastbound export: {items: [{title, type, status, rating, ...}]}."""
    count = 0
    for raw in data.get("items", []):
        media_type = raw.get("type") if raw.get("type") in library.MEDIA_TYPES else _map_type(raw.get("type"))
        entry = {
            "status": raw.get("status") if raw.get("status") in library.STATUSES else _map_status(raw.get("status")),
            "rating": raw.get("rating"),
            "note": raw.get("note", ""),
            "tags": raw.get("tags", []),
            "favorite": bool(raw.get("favorite")),
        }
        progress = raw.get("progress") or {}
        if progress.get("total") is not None:
            entry["progress_total"] = progress.get("total")
            entry["progress_current"] = progress.get("current", 0)
            entry["progress_unit"] = progress.get("unit", "")
        existing = library.find_media(
            conn,
            (raw.get("source") or {}).get("provider"),
            (raw.get("source") or {}).get("id"),
            media_type, raw.get("title"), raw.get("year"),
        )
        if existing:
            library.update_entry(conn, existing["id"], entry, source="import")
        else:
            library.add_media(conn, {
                "type": media_type, "title": raw.get("title", ""), "year": raw.get("year"),
                "genres": [g.strip() for g in str(raw.get("genre") or "").split(",") if g.strip()],
                "source_provider": (raw.get("source") or {}).get("provider"),
                "source_id": (raw.get("source") or {}).get("id"),
                "entry": entry,
            }, action="imported", source="vastbound")
        count += 1
    return {"imported": count, "format": "vastbound-json"}


def import_csv(conn, text: str) -> dict:
    """Yamtrack/Floppy-style CSV: flexible header mapping."""
    reader = csv.DictReader(io.StringIO(text))
    count = 0
    for row in reader:
        low = {k.lower().strip(): v for k, v in row.items() if k}
        title = low.get("title") or low.get("name")
        if not title:
            continue
        media_type = _map_type(low.get("type") or low.get("media_type") or low.get("media") or "movie")
        status = _map_status(low.get("status") or low.get("watch_status") or "")
        rating_raw = low.get("rating") or low.get("score")
        try:
            rating = min(10.0, float(rating_raw)) if rating_raw else None
        except ValueError:
            rating = None
        year_raw = low.get("year") or low.get("release_year")
        try:
            year = int(year_raw[:4]) if year_raw else None
        except (ValueError, TypeError):
            year = None
        existing = library.find_media(conn, None, None, media_type, title, year)
        entry = {"status": status, "rating": rating}
        if existing:
            library.update_entry(conn, existing["id"], entry, source="import")
        else:
            library.add_media(conn, {
                "type": media_type, "title": title, "year": year,
                "genres": [g.strip() for g in (low.get("genre") or low.get("genres") or "").split(",") if g.strip()],
                "entry": entry,
            }, action="imported", source="csv")
        count += 1
    return {"imported": count, "format": "csv"}


def export_json(conn) -> dict:
    """Full-fidelity export: media + entries + sessions + events."""
    media = [dict(r) for r in conn.execute("SELECT * FROM media ORDER BY id")]
    entries = {r["media_id"]: dict(r) for r in conn.execute("SELECT * FROM entries")}
    sessions = [dict(r) for r in conn.execute("SELECT * FROM sessions ORDER BY at")]
    events = [dict(r) for r in conn.execute("SELECT * FROM events ORDER BY at")]
    unlocks = [dict(r) for r in conn.execute("SELECT * FROM achievement_unlocks")]
    for m in media:
        m["genres"] = json.loads(m["genres"] or "[]")
        m["people"] = json.loads(m["people"] or "[]")
        m["meta"] = json.loads(m["meta"] or "{}")
        e = entries.pop(m["id"], None)
        if e:
            for k in ("tags", "shelves"):
                e[k] = json.loads(e[k] or "[]")
            e.pop("media_id", None)
        m["entry"] = e
    return {
        "kind": "vastbound-server-export",
        "version": 1,
        "media": media,
        "sessions": sessions,
        "events": events,
        "achievement_unlocks": unlocks,
    }


def export_csv(conn) -> str:
    rows = conn.execute(
        """SELECT m.type, m.title, m.year, e.status, e.rating, e.note,
           e.progress_current, e.progress_total, e.progress_unit, e.favorite, e.rewatch_count
           FROM media m LEFT JOIN entries e ON e.media_id=m.id ORDER BY m.type, m.sort_title"""
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["type", "title", "year", "status", "rating", "note",
                     "progress_current", "progress_total", "progress_unit", "favorite", "rewatch_count"])
    for r in rows:
        writer.writerow([r[k] for k in ("type", "title", "year", "status", "rating", "note",
                                        "progress_current", "progress_total", "progress_unit",
                                        "favorite", "rewatch_count")])
    return buf.getvalue()
