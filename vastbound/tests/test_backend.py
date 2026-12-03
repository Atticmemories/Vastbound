"""Vastbound Server backend tests: library ops, achievements, taste, import/export, webhooks.

Run: python -m pytest vastbound/tests/test_backend.py -q
"""
import json
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server import achievements, io_formats, integrations, library, stats_engine, taste  # noqa: E402
from server.db import connect, migrate  # noqa: E402


@pytest.fixture()
def conn(tmp_path):
    c = connect(tmp_path / "test.db")
    migrate(c)
    yield c
    c.close()


def _ctx(c):
    st = stats_engine.stats(c)
    st["typeBreadth"] = len(st["byType"])
    st["decadeTop"] = max(st["byDecade"].values()) if st["byDecade"] else 0
    st["completionRate"] = round(100 * st["completed"] / st["total"]) if st["total"] else 0
    return {"library": library.get_full_library(c), "stats": st, "profile": taste.build_profile(c)}


def test_migrations_apply_once(conn):
    assert conn.execute("SELECT COUNT(*) FROM media").fetchone()[0] == 0
    from server.db import migrate
    assert migrate(conn) == 0  # already applied


def test_add_and_dedup_by_title(conn):
    mid = library.add_media(conn, {"type": "Movie", "title": "The Matrix", "year": 1999, "genres": ["Science fiction"]})
    # Same title different article casing dedups
    with pytest.raises(Exception):
        library.add_media(conn, {"type": "Movie", "title": "the matrix", "year": 1999})
    assert conn.execute("SELECT COUNT(*) FROM media").fetchone()[0] == 1
    assert mid == 1


def test_sort_title_moves_article(conn):
    library.add_media(conn, {"type": "Movie", "title": "The Matrix", "year": 1999})
    row = conn.execute("SELECT sort_title FROM media WHERE id=1").fetchone()
    assert row["sort_title"] == "matrix"


def test_provider_dedup(conn):
    library.add_media(conn, {"type": "Movie", "title": "Arrival", "source_provider": "tmdb", "source_id": "329865"})
    with pytest.raises(Exception):
        library.add_media(conn, {"type": "Movie", "title": "Arrival Again", "source_provider": "tmdb", "source_id": "329865"})


def test_status_transition_events(conn):
    mid = library.add_media(conn, {"type": "Book", "title": "Dune"})
    library.update_entry(conn, mid, {"status": "Completed"})
    actions = [r["action"] for r in conn.execute("SELECT action FROM events WHERE media_id=?", (mid,))]
    assert "completed" in actions
    library.update_entry(conn, mid, {"status": "Dropped"})
    actions = [r["action"] for r in conn.execute("SELECT action FROM events WHERE media_id=?", (mid,))]
    assert "dropped" in actions


def test_rating_validation(conn):
    mid = library.add_media(conn, {"type": "Movie", "title": "Up"})
    with pytest.raises(ValueError):
        library.update_entry(conn, mid, {"rating": 11})


def test_session_validation(conn):
    mid = library.add_media(conn, {"type": "Game", "title": "Hades"})
    with pytest.raises(ValueError):
        library.log_session(conn, mid, 0)
    with pytest.raises(ValueError):
        library.log_session(conn, mid, 2000)
    library.log_session(conn, mid, 90)
    st = stats_engine.stats(conn)
    assert st["loggedMinutes"] == 90


def test_episodes(conn):
    mid = library.add_media(conn, {"type": "TV", "title": "Severance"})
    library.mark_episode(conn, mid, 1, 1)
    library.mark_episode(conn, mid, 1, 2)
    library.mark_episode(conn, mid, 1, 1)  # idempotent upsert
    count = conn.execute("SELECT COUNT(*) FROM episodes WHERE media_id=?", (mid,)).fetchone()[0]
    assert count == 2
    library.mark_episode(conn, mid, 1, 2, watched=False)
    count = conn.execute("SELECT COUNT(*) FROM episodes WHERE media_id=? AND watched_at IS NOT NULL", (mid,)).fetchone()[0]
    assert count == 1


def test_achievement_first_entry_unlocks(conn):
    library.add_media(conn, {"type": "Movie", "title": "Contact"})
    unlocked = achievements.evaluate(conn, _ctx(conn))
    keys = [a["key"] for a in unlocked]
    assert "first-entry" in keys
    assert "first-finish" not in keys  # not completed yet


def test_achievement_does_not_double_unlock(conn):
    library.add_media(conn, {"type": "Movie", "title": "Contact"})
    achievements.evaluate(conn, _ctx(conn))
    unlocked = achievements.evaluate(conn, _ctx(conn))
    assert unlocked == []


def test_custom_rule(conn):
    conn.execute(
        "INSERT INTO custom_rules (name, rule_json, created_at) VALUES (?,?,?)",
        ("Five Games", json.dumps({"metric": "stats.byType.Game", "op": ">=", "value": 5}), "2026-01-01"),
    )
    for i in range(5):
        library.add_media(conn, {"type": "Game", "title": f"Game {i}"})
    unlocked = achievements.evaluate(conn, _ctx(conn))
    assert any(a["key"] == "custom:Five Games" for a in unlocked)


def test_stats_filters(conn):
    library.add_media(conn, {"type": "Movie", "title": "A", "year": 1985, "genres": ["Sci-fi"], "entry": {"status": "Completed"}})
    library.add_media(conn, {"type": "Book", "title": "B", "year": 2019, "entry": {"rating": 8}})
    st = stats_engine.stats(conn, media_type="Movie")
    assert st["total"] == 1 and st["byType"] == {"Movie": 1}
    # Windowed view: both titles added today, so a 2019 window is empty.
    assert stats_engine.stats(conn, year=2019)["total"] == 0
    st2 = stats_engine.stats(conn, days=1)
    assert st2["total"] == 2 and st2["avgRating"] == 8


def test_taste_profile_signals_and_learning_floor(conn):
    profile = taste.build_profile(conn)
    assert profile["learning"] is True
    for i in range(6):
        mid = library.add_media(conn, {"type": "Movie", "title": f"Sci {i}", "genres": ["Science fiction"], "entry": {"status": "Completed"}})
    library.update_entry(conn, 1, {"rating": 9})
    profile = taste.build_profile(conn)
    assert profile["genres"][0]["name"] == "Science fiction"
    assert profile["genres"][0]["score"] > 0


def test_taste_dropped_is_negative(conn):
    mid = library.add_media(conn, {"type": "Movie", "title": "Dropped Flick", "genres": ["Horror"], "entry": {"status": "Dropped"}})
    profile = taste.build_profile(conn)
    horror = next((g for g in profile["genres"] if g["name"] == "Horror"), None)
    assert horror is not None and horror["score"] < 0


def test_import_vastbound_json(conn):
    payload = {"items": [
        {"title": "Blade Runner 2049", "type": "Movie", "status": "Completed", "rating": 9, "genre": "Science fiction"},
        {"title": "The Hobbit", "type": "Book", "status": "In progress", "progress": {"current": 120, "total": 310, "unit": "pages"}},
    ]}
    summary = io_formats.import_vastbound_json(conn, payload)
    assert summary["imported"] == 2
    st = stats_engine.stats(conn)
    assert st["completed"] == 1
    row = conn.execute("SELECT progress_current, progress_total FROM entries WHERE media_id=2").fetchone()
    assert row["progress_current"] == 120 and row["progress_total"] == 310


def test_import_csv(conn):
    csv_text = "title,type,status,rating,year\nInception,movie,watched,9,2010\n" \
               "Meditations,book,reading,8,\n"
    summary = io_formats.import_csv(conn, csv_text)
    assert summary["imported"] == 2
    row = conn.execute("SELECT type, status FROM media m JOIN entries e ON e.media_id=m.id WHERE title='Inception'").fetchone()
    assert row["type"] == "Movie" and row["status"] == "Completed"


def test_import_dedup_merges(conn):
    library.add_media(conn, {"type": "Movie", "title": "Inception", "year": 2010})
    summary = io_formats.import_csv(conn, "title,type,status\nInception,movie,watched\n")
    assert summary["imported"] == 1
    assert conn.execute("SELECT COUNT(*) FROM media").fetchone()[0] == 1
    assert conn.execute("SELECT status FROM entries WHERE media_id=1").fetchone()["status"] == "Completed"


def test_export_roundtrip(conn):
    io_formats.import_vastbound_json(conn, {"items": [
        {"title": "Paprika", "type": "Anime", "status": "Completed", "rating": 10}]})
    data = io_formats.export_json(conn)
    assert data["kind"] == "vastbound-server-export"
    assert data["media"][0]["title"] == "Paprika"
    assert data["media"][0]["entry"]["rating"] == 10
    assert data["events"], "events must be exported"


def test_jellyfin_webhook_creates_and_completes(conn):
    payload = {
        "Event": "item.markplayed",
        "Item": {"Type": "Movie", "Name": "Test Film", "ProductionYear": 2020,
                 "ProviderIds": {"Tmdb": "123"}, "RunTimeTicks": 600_000_000 * 100},
    }
    result = integrations.handle_jellyfin_webhook(conn, payload)
    assert result["handled"] is True
    row = conn.execute("SELECT m.type, m.source_provider, e.status FROM media m JOIN entries e ON e.media_id=m.id").fetchone()
    assert row["type"] == "Movie" and row["source_provider"] == "tmdb" and row["status"] == "Completed"
    st = stats_engine.stats(conn)
    assert st["loggedMinutes"] == 100


def test_jellyfin_webhook_episode(conn):
    result = integrations.handle_jellyfin_webhook(conn, {
        "Event": "play",
        "Item": {"Type": "Episode", "Name": "Pilot", "SeriesName": "Dark",
                 "ParentIndexNumber": 2, "IndexNumber": 3, "RunTimeTicks": 0},
    })
    assert result["handled"]
    row = conn.execute("SELECT type, title FROM media").fetchone()
    assert row["type"] == "TV" and row["title"] == "Dark"
    ep = conn.execute("SELECT season, episode FROM episodes").fetchone()
    assert ep["season"] == 2 and ep["episode"] == 3


def test_jellyfin_webhook_dedup_against_manual(conn):
    library.add_media(conn, {"type": "Movie", "title": "Test Film", "year": 2020})
    result = integrations.handle_jellyfin_webhook(conn, {
        "Event": "play", "Item": {"Type": "Movie", "Name": "Test Film", "ProductionYear": 2020,
                                  "ProviderIds": {"Tmdb": "123"}},
    })
    # Title match without provider link merges (year known on both sides).
    assert conn.execute("SELECT COUNT(*) FROM media").fetchone()[0] == 1
    # With provider link it also merges and stores the provider id for next time:
    library.add_media(conn, {"type": "Movie", "title": "Linked Film", "source_provider": "tmdb", "source_id": "555"})
    integrations.handle_jellyfin_webhook(conn, {
        "Event": "play", "Item": {"Type": "Movie", "Name": "Linked Film", "ProviderIds": {"Tmdb": "555"}},
    })
    assert conn.execute("SELECT COUNT(*) FROM media WHERE source_id='555'").fetchone()[0] == 1


def test_export_csv(conn):
    io_formats.import_csv(conn, "title,type,status,rating\nFargo,movie,watched,9\n")
    text = io_formats.export_csv(conn)
    assert "Fargo" in text and "Completed" in text


def test_completion_rate_achievement(conn):
    for i in range(5):
        library.add_media(conn, {"type": "Movie", "title": f"M{i}", "entry": {"status": "Completed"}})
    ctx = _ctx(conn)
    assert ctx["stats"]["completionRate"] == 100
    unlocked = achievements.evaluate(conn, ctx)
    # 5 titles: first-entry/first-finish/ten-finish(5<10 no) etc.
    keys = [a["key"] for a in unlocked]
    assert "first-finish" in keys
