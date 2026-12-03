"""Vastbound Server — media & entry operations.

Every mutation appends to the events table (the activity spine) and
re-evaluates achievements. Dedup: (source_provider, source_id) unique,
else (type, sort_title, year) for manual entries.
"""
import json
import time
from typing import Any, Optional

from .db import load_json

MEDIA_TYPES = ("Movie", "TV", "Anime", "Manga", "Comic", "Book", "Game", "Music", "Custom")
STATUSES = ("Wishlist", "Planning", "In progress", "Completed", "On hold", "Dropped")


def _utcnow() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def _sort_title(title: str) -> str:
    t = title.strip().lower()
    for article in ("the ", "a ", "an "):
        if t.startswith(article):
            return t[len(article):]
    return t


def find_media(conn, provider: Optional[str], source_id: Optional[str],
               media_type: Optional[str] = None, title: Optional[str] = None,
               year: Optional[int] = None):
    """Find-or-match dedup: provider id first, then normalized title (type+title,
    year only compared when both sides know it — imports often lack years)."""
    if provider and source_id:
        row = conn.execute(
            "SELECT * FROM media WHERE source_provider=? AND source_id=?", (provider, source_id)
        ).fetchone()
        if row:
            return row
    if media_type and title:
        if year is not None:
            row = conn.execute(
                "SELECT * FROM media WHERE type=? AND sort_title=? AND year=?",
                (media_type, _sort_title(title), year),
            ).fetchone()
            if row:
                return row
        # Year unknown (imports): match on title alone; several rows may exist,
        # first hit wins — caller links by provider id when precision matters.
        row = conn.execute(
            "SELECT * FROM media WHERE type=? AND sort_title=? ORDER BY id LIMIT 1",
            (media_type, _sort_title(title)),
        ).fetchone()
        if row:
            return row
    return None


def add_media(conn, data: dict, action: str = "added", source: str = "manual") -> int:
    now = _utcnow()
    media_type = data["type"]
    if media_type not in MEDIA_TYPES:
        raise ValueError(f"Unknown media type: {media_type}")
    title = str(data["title"]).strip()[:300]
    if not title:
        raise ValueError("Title required")
    cur = conn.execute(
        """INSERT INTO media (type, title, sort_title, year, poster, backdrop, overview,
           genres, people, source_provider, source_id, release_date, runtime, meta, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            media_type, title, _sort_title(title), data.get("year"),
            data.get("poster", ""), data.get("backdrop", ""), str(data.get("overview", ""))[:4000],
            json.dumps(list(data.get("genres") or [])[:24]),
            json.dumps(list(data.get("people") or [])[:24]),
            data.get("source_provider"), data.get("source_id"),
            data.get("release_date"), data.get("runtime"),
            json.dumps(data.get("meta") or {}), now, now,
        ),
    )
    media_id = cur.lastrowid
    entry = data.get("entry") or {}
    status = entry.get("status", "Planning")
    if status not in STATUSES:
        status = "Planning"
    conn.execute(
        """INSERT INTO entries (media_id, status, rating, progress_current, progress_total,
           progress_unit, favorite, note, tags, shelves, queued, started_at, completed_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            media_id, status, entry.get("rating"), entry.get("progress_current", 0),
            entry.get("progress_total"), entry.get("progress_unit", ""),
            1 if entry.get("favorite") else 0, str(entry.get("note", ""))[:8000],
            json.dumps(list(entry.get("tags") or [])[:32]),
            json.dumps(list(entry.get("shelves") or [])[:32]),
            1 if entry.get("queued") else 0, entry.get("started_at"),
            entry.get("completed_at"), now,
        ),
    )
    conn.execute(
        "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
        (media_id, action, now, json.dumps({"source": source})),
    )
    if status == "Completed":
        conn.execute(
            "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
            (media_id, "completed", now, json.dumps({"source": source})),
        )
    elif status == "Dropped":
        conn.execute(
            "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
            (media_id, "dropped", now, json.dumps({"source": source})),
        )
    elif entry.get("rating") is not None:
        conn.execute(
            "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
            (media_id, "rated", now, json.dumps({"rating": entry.get("rating"), "source": source})),
        )
    conn.commit()
    return media_id


def update_entry(conn, media_id: int, patch: dict, source: str = "manual") -> bool:
    """Patch an entry; appends events for meaningful transitions (completed, rated, dropped)."""
    row = conn.execute("SELECT * FROM entries WHERE media_id=?", (media_id,)).fetchone()
    if not row:
        raise ValueError("Entry not found")
    now = _utcnow()
    allowed = {
        "status": row["status"], "rating": row["rating"],
        "progress_current": row["progress_current"], "progress_total": row["progress_total"],
        "progress_unit": row["progress_unit"], "favorite": row["favorite"],
        "note": row["note"], "tags": load_json(row["tags"]), "shelves": load_json(row["shelves"]),
        "queued": row["queued"], "rewatch_count": row["rewatch_count"],
        "started_at": row["started_at"], "completed_at": row["completed_at"],
    }
    for key in allowed:
        if key in patch and patch[key] is not None:
            allowed[key] = patch[key]
    if allowed["status"] not in STATUSES:
        raise ValueError(f"Unknown status: {allowed['status']}")
    rating = allowed["rating"]
    if rating is not None and not (0 <= float(rating) <= 10):
        raise ValueError("Rating must be 0–10")
    conn.execute(
        """UPDATE entries SET status=?, rating=?, progress_current=?, progress_total=?,
           progress_unit=?, favorite=?, note=?, tags=?, shelves=?, queued=?, rewatch_count=?,
           started_at=?, completed_at=?, updated_at=? WHERE media_id=?""",
        (
            allowed["status"], rating, allowed["progress_current"], allowed["progress_total"],
            allowed["progress_unit"], 1 if allowed["favorite"] else 0, allowed["note"],
            json.dumps(allowed["tags"][:32]), json.dumps(allowed["shelves"][:32]),
            1 if allowed["queued"] else 0, allowed["rewatch_count"],
            allowed["started_at"], allowed["completed_at"], now, media_id,
        ),
    )
    events = []
    prev_status = row["status"]
    if allowed["status"] != prev_status:
        if allowed["status"] == "Completed":
            events.append(("completed", {}))
        elif allowed["status"] == "Dropped":
            events.append(("dropped", {}))
    if patch.get("rating") is not None and patch["rating"] != row["rating"]:
        events.append(("rated", {"rating": rating}))
    if patch.get("rewatch_count") is not None and patch["rewatch_count"] > row["rewatch_count"]:
        events.append(("rewatched", {"count": allowed["rewatch_count"]}))
    for action, payload in events:
        conn.execute(
            "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
            (media_id, action, now, json.dumps({**payload, "source": source})),
        )
    conn.execute("UPDATE media SET updated_at=? WHERE id=?", (now, media_id))
    conn.commit()
    return bool(events)


def log_session(conn, media_id: int, minutes: int, at: Optional[str] = None,
                source: str = "manual") -> None:
    minutes = int(minutes)
    if not (1 <= minutes <= 1440):
        raise ValueError("Minutes must be 1–1440")
    at = at or _utcnow()
    if not conn.execute("SELECT 1 FROM media WHERE id=?", (media_id,)).fetchone():
        raise ValueError("Media not found")
    conn.execute(
        "INSERT INTO sessions (media_id, minutes, at, source) VALUES (?,?,?,?)",
        (media_id, minutes, at, source),
    )
    conn.execute(
        "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
        (media_id, "session", at, json.dumps({"minutes": minutes, "source": source})),
    )
    conn.commit()


def mark_episode(conn, media_id: int, season: int, episode: int,
                 watched_at: Optional[str] = None, watched: bool = True) -> None:
    if watched:
        conn.execute(
            """INSERT INTO episodes (media_id, season, episode, watched_at) VALUES (?,?,?,?)
               ON CONFLICT(media_id, season, episode) DO UPDATE SET watched_at=excluded.watched_at""",
            (media_id, season, episode, watched_at or _utcnow()),
        )
        conn.execute(
            "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
            (media_id, "watched_episode", watched_at or _utcnow(),
             json.dumps({"season": season, "episode": episode})),
        )
    else:
        conn.execute(
            "DELETE FROM episodes WHERE media_id=? AND season=? AND episode=?",
            (media_id, season, episode),
        )
    conn.commit()


def get_full_library(conn) -> list[dict]:
    """Library rows with entries joined; list page renders from this (client caches)."""
    rows = conn.execute(
        """SELECT m.*, e.status, e.rating, e.progress_current, e.progress_total, e.progress_unit,
           e.rewatch_count, e.favorite, e.note, e.tags, e.shelves, e.queued, e.started_at, e.completed_at,
           (SELECT COUNT(*) FROM episodes ep WHERE ep.media_id=m.id AND ep.watched_at IS NOT NULL) AS episodes_watched
           FROM media m LEFT JOIN entries e ON e.media_id = m.id ORDER BY m.sort_title"""
    ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["genres"] = load_json(d.get("genres"))
        d["people"] = load_json(d.get("people"))
        d["tags"] = load_json(d.get("tags"))
        d["shelves"] = load_json(d.get("shelves"))
        d["favorite"] = bool(d.get("favorite"))
        d["queued"] = bool(d.get("queued"))
        out.append(d)
    return out


def delete_media(conn, media_id: int) -> None:
    conn.execute("DELETE FROM events WHERE media_id=?", (media_id,))
    conn.execute("DELETE FROM sessions WHERE media_id=?", (media_id,))
    conn.execute("DELETE FROM media WHERE id=?", (media_id,))  # entries/episodes cascade
    conn.commit()


def record_event(conn, media_id: Optional[int], action: str, payload: dict) -> None:
    conn.execute(
        "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
        (media_id, action, _utcnow(), json.dumps(payload)),
    )
    conn.commit()
