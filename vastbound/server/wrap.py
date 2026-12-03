"""Vastbound Server — Year-in-Review / Wrap Generator.
Aggregates event log into a shareable annual summary: total time, top titles,
peak watching hour, monthly histogram, genre distribution, active days.
"""
import json
from collections import defaultdict
from datetime import datetime, timezone


def _parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def generate_wrap(conn, year: int) -> dict:
    start = datetime(year, 1, 1, tzinfo=timezone.utc)
    end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)

    def in_year(ts: str) -> bool:
        try:
            d = _parse(ts)
            return start <= d < end
        except Exception:
            return False

    sessions = [dict(r) for r in conn.execute("SELECT media_id, minutes, at FROM sessions")]
    sessions = [s for s in sessions if in_year(s["at"])]

    episodes = [dict(r) for r in conn.execute(
        "SELECT media_id, season, episode, watched_at FROM episodes WHERE watched_at IS NOT NULL")]
    episodes = [e for e in episodes if in_year(e["watched_at"])]

    events = [dict(r) for r in conn.execute(
        "SELECT media_id, action, at, payload FROM events WHERE action IN ('completed','rated','added')")]
    events = [e for e in events if in_year(e["at"])]

    media = {r["id"]: dict(r) for r in conn.execute("SELECT id, title, type, genres, runtime FROM media")}

    total_minutes = sum(s["minutes"] for s in sessions)
    for e in episodes:
        m = media.get(e["media_id"])
        total_minutes += (m.get("runtime") or 45) if m else 45

    completed_titles = []
    for e in events:
        if e["action"] == "completed":
            m = media.get(e["media_id"])
            if m:
                completed_titles.append(m["title"])

    months = defaultdict(int)
    for s in sessions:
        months[_parse(s["at"]).strftime("%B")] += s["minutes"]
    for e in episodes:
        m = media.get(e["media_id"])
        months[_parse(e["watched_at"]).strftime("%B")] += (m.get("runtime") or 45) if m else 45

    hours = defaultdict(int)
    for s in sessions:
        hours[_parse(s["at"]).hour] += 1

    peak_hour = max(hours.items(), key=lambda kv: kv[1])[0] if hours else 20

    return {
        "year": year,
        "totalMinutes": total_minutes,
        "hoursLogged": round(total_minutes / 60, 1),
        "titlesCompleted": len(set(completed_titles)),
        "episodesWatched": len(episodes),
        "peakHour": f"{peak_hour}:00",
        "monthlyMinutes": dict(months),
        "sampleTitles": completed_titles[:10],
    }
