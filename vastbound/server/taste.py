"""Vastbound Server — taste profile.

Transparent scored aggregates over the user's own events. No ML: every
score is explainable, and every learned row must render its reason.
Scores decay toward zero with recency (half-life 90 days) so the profile
"molds" to recent behavior without hiding older taste.
"""
import json
import math
import time
from collections import defaultdict
from datetime import datetime, timezone

HALF_LIFE_DAYS = 90
# Minimum signals before personalization activates; below this the UI shows "still learning".
LEARNING_FLOOR = 10

# Signal weights: completion is the strongest positive, abandonment the negative.
W_COMPLETED = 1.0
W_RATED = 0.8        # multiplied by (rating-5)/5 so 1★ is negative, 10★ max
W_REWATCHED = 1.2
W_SESSION = 0.02     # per minute
W_FAVORITE = 1.5
W_DROPPED = -0.8
W_WATCHED_EPISODE = 0.15


def _parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _decay(ts: str, now: datetime) -> float:
    age_days = max(0.0, (now - _parse(ts)).total_seconds() / 86400)
    return math.pow(0.5, age_days / HALF_LIFE_DAYS)


def build_profile(conn) -> dict:
    now = datetime.now(timezone.utc)
    genre_scores = defaultdict(float)
    decade_scores = defaultdict(float)
    people_scores = defaultdict(float)
    type_scores = defaultdict(float)
    signals = 0

    media = {}
    for r in conn.execute(
        "SELECT id, type, year, genres, people FROM media"
    ):
        media[r["id"]] = dict(r)

    def credit(media_id: float, weight: float, ts: str):
        m = media.get(int(media_id))
        if not m:
            return 0
        d = _decay(ts, now)
        for g in json.loads(m["genres"] or "[]"):
            genre_scores[g] += weight * d
        if m["year"]:
            decade_scores[f"{(m['year'] // 10) * 10}s"] += weight * d
        for p in json.loads(m["people"] or "[]"):
            people_scores[p] += weight * d
        type_scores[m["type"]] += weight * d
        return 1

    for r in conn.execute(
        """SELECT e.action, e.at, e.payload, e.media_id FROM events e
           WHERE e.action IN ('completed','rated','rewatched','session','favorite','dropped','watched_episode')"""
    ):
        try:
            payload = json.loads(r["payload"] or "{}")
        except ValueError:
            payload = {}
        action, ts, mid = r["action"], r["at"], r["media_id"]
        if action == "completed":
            signals += credit(mid, W_COMPLETED, ts)
        elif action == "rated":
            rating = payload.get("rating")
            if rating is not None:
                signals += credit(mid, W_RATED * (float(rating) - 5) / 5, ts)
        elif action == "rewatched":
            signals += credit(mid, W_REWATCHED, ts)
        elif action == "session":
            signals += credit(mid, W_SESSION * min(600, int(payload.get("minutes", 0))), ts)
        elif action == "dropped":
            signals += credit(mid, W_DROPPED, ts)
        elif action == "watched_episode":
            signals += credit(mid, W_WATCHED_EPISODE, ts)

    for r in conn.execute("SELECT media_id FROM entries WHERE favorite=1 AND media_id IS NOT NULL"):
        row = conn.execute("SELECT at FROM events WHERE media_id=? ORDER BY at DESC LIMIT 1", (r["media_id"],)).fetchone()
        signals += credit(r["media_id"], W_FAVORITE, row["at"] if row else _utcnow())

    def top(scores, n=12):
        return [{"name": k, "score": round(v, 2)}
                for k, v in sorted(scores.items(), key=lambda kv: -kv[1])[:n] if abs(v) > 0.05]

    return {
        "learning": signals < LEARNING_FLOOR,
        "signals": signals,
        "genres": top(genre_scores),
        "decades": top(decade_scores, 8),
        "people": top(people_scores, 12),
        "types": top(type_scores, 9),
    }


def _utcnow() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def reason_string(row_kind: str, name: str) -> str:
    """Every learned row renders its reason. Never show an unexplained row."""
    return {
        "genre": f"Because you keep finishing {name}",
        "decade": f"Because {name} is your era",
        "person": f"Because you follow {name}",
        "type": f"Because you log the most {name.lower()}",
    }.get(row_kind, f"Because of your {name} activity")
