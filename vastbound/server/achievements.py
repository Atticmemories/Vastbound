"""Vastbound Server — achievement rule engine + fixed catalog.

Rules are predicates over a context dict: {library, events, sessions, episodes, stats, profile}.
Each achievement: key, name, tier, description, rule (operator DSL), icon spec, animation hint.
The same engine evaluates user-authored custom rules (custom_rules table) — the fixed
catalog is just seed data for the engine, so user rules are a first-class path.

DSL: {"metric": <path.into.ctx>, "op": ">=", "value": n} — conjunctive list = AND.
Escalating metric paths are dotted (e.g. "stats.completed", "profile.genres.0.score").
"""
import json
import time
from pathlib import Path

CATALOG_PATH = Path(__file__).parent / "achievement_data.json"

TIERS = ("Common", "Rare", "Epic", "Legendary")

OPS = {
    ">=": lambda a, b: a is not None and a >= b,
    ">": lambda a, b: a is not None and a > b,
    "==": lambda a, b: a == b,
    "%=": lambda a, b: a is not None and b != 0 and a % b == 0,
}


def _get_path(obj, path: str):
    cur = obj
    for part in path.split("."):
        if isinstance(cur, dict):
            cur = cur.get(part)
        elif isinstance(cur, list):
            if part == "length":
                cur = len(cur)
            else:
                try:
                    cur = cur[int(part)]
                except (ValueError, IndexError):
                    return None
        elif cur is None:
            return None
        else:
            try:
                cur = getattr(cur, part)
            except AttributeError:
                return None
    return cur


def rule_matches(rule: dict, ctx: dict) -> bool:
    if isinstance(rule, list):  # AND of conditions
        return all(rule_matches(r, ctx) for r in rule)
    metric = _get_path(ctx, rule["metric"])
    op = OPS.get(rule["op"])
    if not op:
        return False
    return op(metric, rule["value"])


def _c(key, name, tier, description, rule, icon, anim="glow"):
    return {"key": key, "name": name, "tier": tier, "description": description,
            "rule": rule, "icon": icon, "animation": anim}


def load_catalog() -> list[dict]:
    if CATALOG_PATH.exists():
        return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    return CATALOG


def evaluate(conn, ctx: dict) -> list[dict]:
    """Unlock any catalog/custom achievements whose rule now matches and that
    are not already recorded. Returns newly unlocked achievements."""
    from .db import load_json  # local import avoids cycle in tests
    already = {r["key"] for r in conn.execute("SELECT key FROM achievement_unlocks")}
    unlocked = []
    for ach in load_catalog():
        if ach["key"] in already:
            continue
        if rule_matches(ach["rule"], ctx):
            _record(conn, ach)
            unlocked.append(ach)
    for r in conn.execute("SELECT name, rule_json FROM custom_rules"):
        try:
            rule = json.loads(r["rule_json"])
        except ValueError:
            continue
        key = f"custom:{r['name']}"
        if key in already:
            continue
        if rule_matches(rule, ctx):
            _record(conn, {**rule, "key": key, "name": r["name"], "tier": rule.get("tier", "Common")})
            unlocked.append({**rule, "key": key, "name": r["name"], "tier": rule.get("tier", "Common")})
    conn.commit()
    return unlocked


def _record(conn, ach: dict) -> None:
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    conn.execute(
        """INSERT INTO achievement_unlocks (key, tier, unlocked_at) VALUES (?,?,?)
           ON CONFLICT(key) DO NOTHING""",
        (ach["key"], ach.get("tier", "Common"), now),
    )
    conn.execute(
        "INSERT INTO events (media_id, action, at, payload) VALUES (?,?,?,?)",
        (None, "unlocked", now, json.dumps({"key": ach["key"], "tier": ach.get("tier")})),
    )


def catalog_with_progress(conn, ctx: dict) -> list[dict]:
    """All achievements with unlocked flag + current metric value for progress bars."""
    already = {r["key"]: r["unlocked_at"] for r in conn.execute("SELECT key, unlocked_at FROM achievement_unlocks")}
    out = []
    for ach in load_catalog():
        value = _get_path(ctx, ach["rule"]["metric"]) if not isinstance(ach["rule"], list) else None
        out.append({**ach, "unlocked": ach["key"] in already,
                    "unlockedAt": already.get(ach["key"]),
                    "progressValue": value})
    return out


# Seed catalog: metric paths resolve against the evaluate() context.
CATALOG = [
    # First steps
    _c("first-entry", "Opening Night", "Common", "Add your first title",
       {"metric": "library.length", "op": ">=", "value": 1}, "ticket"),
    _c("ten-entries", "Shelf Starter", "Common", "Track 10 titles",
       {"metric": "stats.total", "op": ">=", "value": 10}, "books"),
    _c("fifty-entries", "The Collector", "Rare", "Track 50 titles",
       {"metric": "stats.total", "op": ">=", "value": 50}, "cabinet"),
    _c("hundred-entries", "Private Archive", "Epic", "Track 100 titles",
       {"metric": "stats.total", "op": ">=", "value": 100}, "vault"),
    _c("two-fifty", "Universe Builder", "Legendary", "Track 250 titles",
       {"metric": "stats.total", "op": ">=", "value": 250}, "galaxy"),
    # Completion
    _c("first-finish", "Credits Roll", "Common", "Complete your first title",
       {"metric": "stats.completed", "op": ">=", "value": 1}, "film"),
    _c("ten-finish", "Serial Finisher", "Common", "Complete 10 titles",
       {"metric": "stats.completed", "op": ">=", "value": 10}, "checkmark"),
    _c("fifty-finish", "Closer", "Rare", "Complete 50 titles",
       {"metric": "stats.completed", "op": ">=", "value": 50}, "stamp"),
    # Ratings
    _c("first-rating", "The Critic", "Common", "Rate your first title",
       {"metric": "stats.rated", "op": ">=", "value": 1}, "star"),
    _c("fifty-ratings", "Jury of One", "Rare", "Rate 50 titles",
       {"metric": "stats.rated", "op": ">=", "value": 50}, "scales"),
    # Time & sessions
    _c("time-600", "Six-Hour Mark", "Common", "Log 10 tracked hours",
       {"metric": "stats.loggedMinutes", "op": ">=", "value": 600}, "clock"),
    _c("time-5000", "Marathon Legs", "Rare", "Log 5,000 tracked minutes",
       {"metric": "stats.loggedMinutes", "op": ">=", "value": 5000}, "hourglass"),
    _c("streak-7", "Seven-Day Run", "Rare", "7 days in a row with activity",
       {"metric": "stats.longestStreak", "op": ">=", "value": 7}, "flame"),
    _c("streak-30", "The Habit", "Epic", "30 days in a row with activity",
       {"metric": "stats.longestStreak", "op": ">=", "value": 30}, "calendar"),
    # Episodes & type breadth
    _c("episodes-100", "Episode Diver", "Common", "Watch 100 episodes",
       {"metric": "stats.episodesWatched", "op": ">=", "value": 100}, "tv"),
    _c("all-types", "Renaissance Soul", "Epic", "Track at least one title in 6 media types",
       {"metric": "stats.typeBreadth", "op": ">=", "value": 6}, "compass"),
    # Taste (profile-driven)
    _c("genre-devotion", "Genre Devotion", "Rare", "One genre with taste score above 10",
       {"metric": "profile.genres.0.score", "op": ">=", "value": 10}, "heart"),
    _c("night-owl-adjacent", "Loyal to a Decade", "Common", "One decade with 25+ titles",
       {"metric": "stats.decadeTop", "op": ">=", "value": 25}, "timecapsule"),
    # Rarity by share
    _c("favorites-25", " Hall of Fame", "Epic", "Mark 25 favorites",
       {"metric": "stats.favorites", "op": ">=", "value": 25}, "trophy"),
    _c("rewatch-10", "Again, From the Top", "Rare", "Rewatch 10 titles",
       {"metric": "stats.rewatches", "op": ">=", "value": 10}, "loop"),
    _c("completion-rate", "Nothing Left Behind", "Legendary",
       "Complete 80%+ of a 40-title library",
       [{"metric": "stats.total", "op": ">=", "value": 40},
        {"metric": "stats.completionRate", "op": ">=", "value": 80}], "crown"),
]
