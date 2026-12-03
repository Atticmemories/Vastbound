"""Vastbound Server — stats engine (Floppy-grade aggregates).

All reads; no mutation. Works on the events/sessions/entries spine.
"""
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone


def _parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _load(text, default):
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return default


def stats(conn, media_type="All", days=0, year=None) -> dict:
    now = datetime.now(timezone.utc)
    after = None
    if days > 0:
        after = now - timedelta(days=days)
    if year:
        after = datetime(year, 1, 1, tzinfo=timezone.utc)
        before = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        before = None

    def in_window(ts: str) -> bool:
        d = _parse(ts)
        if after and d < after:
            return False
        if before and d >= before:
            return False
        return True

    lib = conn.execute(
        """SELECT m.id, m.type, m.title, m.year, m.genres, m.runtime, m.created_at, e.status, e.rating,
           e.rewatch_count, e.favorite, e.started_at, e.completed_at
           FROM media m LEFT JOIN entries e ON e.media_id=m.id"""
    ).fetchall()
    items = [dict(r) for r in lib]
    if media_type != "All":
        items = [i for i in items if i["type"] == media_type]
    if after or before:
        # Windowed view counts titles added in the window, not the whole snapshot.
        items = [i for i in items if after and _parse(i["created_at"]) >= after
                 and (not before or _parse(i["created_at"]) < before)]
    ids = {i["id"] for i in items}

    sessions = [dict(r) for r in conn.execute("SELECT media_id, minutes, at FROM sessions")]
    sessions = [s for s in sessions if s["media_id"] in ids and in_window(s["at"])]
    episodes = [dict(r) for r in conn.execute(
        "SELECT media_id, season, episode, watched_at FROM episodes WHERE watched_at IS NOT NULL")]
    episodes = [e for e in episodes if e["media_id"] in ids and in_window(e["watched_at"])]
    events = [dict(r) for r in conn.execute("SELECT media_id, action, at, payload FROM events")]
    events = [e for e in events if e["media_id"] in ids and in_window(e["at"])]

    total_minutes = sum(s["minutes"] for s in sessions)
    # Estimated minutes where no session was logged: episodes ~ runtime, completions ~ runtime.
    runtime_by_id = {i["id"]: (i["runtime"] or 0) for i in items}
    est_minutes = sum(runtime_by_id.get(e["media_id"], 45) for e in episodes)
    est_minutes += sum(runtime_by_id.get(e["media_id"], 100) for e in events
                       if e["action"] == "completed" and runtime_by_id.get(e["media_id"], 0) == 0)

    by_day = defaultdict(int)
    for s in sessions:
        by_day[s["at"][:10]] += s["minutes"]
    for e in episodes:
        by_day[e["watched_at"][:10]] += runtime_by_id.get(e["media_id"], 45)
    for e in events:
        if e["action"] == "completed" and runtime_by_id.get(e["media_id"], 0) == 0:
            by_day[e["at"][:10]] += 100

    hour_hist = defaultdict(int)
    for s in sessions:
        hour_hist[_parse(s["at"]).hour] += 1
    for e in episodes:
        hour_hist[_parse(e["watched_at"]).hour] += 1

    by_type = defaultdict(int)
    for i in items:
        by_type[i["type"]] += 1

    by_genre = defaultdict(lambda: {"count": 0, "rated": 0, "sum": 0.0})
    for i in items:
        for g in _load(i["genres"], []):
            by_genre[g]["count"] += 1
            if i["rating"] is not None:
                by_genre[g]["rated"] += 1
                by_genre[g]["sum"] += i["rating"]

    rated = [i["rating"] for i in items if i["rating"] is not None]
    completed = [i for i in items if i["status"] == "Completed"]

    # Streak of consecutive days with activity.
    active_days = sorted(by_day.keys())
    longest = current = 0
    prev = None
    for day in active_days:
        d = datetime.strptime(day, "%Y-%m-%d")
        current = current + 1 if prev and (d - prev).days == 1 else 1
        longest = max(longest, current)
        prev = d

    decade_counts = defaultdict(int)
    for i in items:
        if i["year"]:
            decade_counts[f"{(i['year'] // 10) * 10}s"] += 1

    top_titles = sorted(
        (
            {"title": i["title"], "type": i["type"], "minutes":
             sum(s["minutes"] for s in sessions if s["media_id"] == i["id"])
             + sum(runtime_by_id.get(i["id"], 45) for e in episodes if e["media_id"] == i["id"])}
            for i in items
        ),
        key=lambda x: -x["minutes"],
    )[:15]

    return {
        "total": len(items),
        "byStatus": dict(defaultdict(int, {
            s: sum(1 for i in items if i["status"] == s)
            for s in ("Wishlist", "Planning", "In progress", "Completed", "On hold", "Dropped")
        })),
        "completed": len(completed),
        "rated": len(rated),
        "avgRating": round(sum(rated) / len(rated), 1) if rated else None,
        "totalMinutes": total_minutes + est_minutes,
        "loggedMinutes": total_minutes,
        "estimatedMinutes": est_minutes,
        "episodesWatched": len(episodes),
        "activeDays": len(active_days),
        "longestStreak": longest,
        "currentStreak": current,
        "byType": dict(by_type),
        "byGenre": {g: {"count": v["count"],
                        "avgRating": round(v["sum"] / v["rated"], 1) if v["rated"] else None}
                    for g, v in sorted(by_genre.items(), key=lambda kv: -kv[1]["count"])},
        "byDecade": dict(sorted(decade_counts.items(), reverse=True)),
        "hourHistogram": {h: hour_hist[h] for h in sorted(hour_hist)},
        "byDay": dict(sorted(by_day.items())),
        "topTitles": top_titles,
        "favorites": sum(1 for i in items if i["favorite"]),
        "rewatches": sum(1 for i in items if (i["rewatch_count"] or 0) > 0),
    }
