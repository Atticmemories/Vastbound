"""Vastbound Server — app.py with wrap endpoint."""
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from . import achievements, integrations, io_formats, library, metadata_gateway, stats_engine, taste, wrap
from .db import connect, migrate

DATA_DIR = Path(os.environ.get("VASTBOUND_DATA", Path(__file__).resolve().parent.parent / "data"))
DB_PATH = DATA_DIR / "vastbound.db"
AUTH_TOKEN = os.environ.get("AUTH_TOKEN", "")

conn = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global conn
    conn = connect(DB_PATH)
    migrate(conn)
    yield
    conn.close()


app = FastAPI(title="Vastbound Server", lifespan=lifespan)


async def check_auth(authorization: str = Header(default="")):
    if not AUTH_TOKEN:
        return
    token = authorization.removeprefix("Bearer ").strip()
    if token != AUTH_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


def build_ctx() -> dict:
    lib = library.get_full_library(conn)
    st = stats_engine.stats(conn)
    st["typeBreadth"] = len(st["byType"])
    st["decadeTop"] = max(st["byDecade"].values()) if st["byDecade"] else 0
    st["completionRate"] = round(100 * st["completed"] / st["total"]) if st["total"] else 0
    prof = taste.build_profile(conn)
    return {"library": lib, "stats": st, "profile": prof}


def after_mutation():
    ctx = build_ctx()
    unlocked = achievements.evaluate(conn, ctx)
    return unlocked


@app.get("/api/health")
async def health():
    return {"ok": True, "version": 1}


# --- Metadata Gateway ---

@app.get("/api/catalog/search")
async def catalog_search(q: str = "", type: str = "All", _=Depends(check_auth)):
    return metadata_gateway.search_catalog(q, type)


# --- Library ---

@app.get("/api/library")
async def get_library(_=Depends(check_auth)):
    return library.get_full_library(conn)


@app.post("/api/media")
async def add_media(request: Request, _=Depends(check_auth)):
    data = await request.json()
    try:
        media_id = library.add_media(conn, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    unlocked = after_mutation()
    return {"id": media_id, "unlocked": unlocked}


@app.patch("/api/media/{media_id}/entry")
async def patch_entry(media_id: int, request: Request, _=Depends(check_auth)):
    patch = await request.json()
    try:
        changed = library.update_entry(conn, media_id, patch)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    unlocked = after_mutation() if changed else []
    return {"ok": True, "unlocked": unlocked}


@app.delete("/api/media/{media_id}")
async def remove_media(media_id: int, _=Depends(check_auth)):
    library.delete_media(conn, media_id)
    return {"ok": True}


@app.post("/api/media/{media_id}/session")
async def add_session(media_id: int, request: Request, _=Depends(check_auth)):
    body = await request.json()
    try:
        library.log_session(conn, media_id, body.get("minutes", 0), source=body.get("source", "manual"))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    unlocked = after_mutation()
    return {"ok": True, "unlocked": unlocked}


@app.post("/api/media/{media_id}/episodes")
async def mark_episode(media_id: int, request: Request, _=Depends(check_auth)):
    body = await request.json()
    try:
        library.mark_episode(conn, media_id, int(body["season"]), int(body["episode"]),
                             watched=bool(body.get("watched", True)))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    unlocked = after_mutation()
    return {"ok": True, "unlocked": unlocked}


@app.get("/api/media/{media_id}/episodes")
async def get_episodes(media_id: int, _=Depends(check_auth)):
    rows = conn.execute(
        "SELECT season, episode, watched_at FROM episodes WHERE media_id=? AND watched_at IS NOT NULL ORDER BY season, episode",
        (media_id,),
    ).fetchall()
    return [dict(r) for r in rows]


# --- Stats, taste & wrap ---

@app.get("/api/stats")
async def get_stats(type: str = "All", days: int = 0, year: int | None = None, _=Depends(check_auth)):
    return stats_engine.stats(conn, type, days, year)


@app.get("/api/taste")
async def get_taste(_=Depends(check_auth)):
    return taste.build_profile(conn)


@app.get("/api/wrap/{year}")
async def get_wrap(year: int, _=Depends(check_auth)):
    return wrap.generate_wrap(conn, year)


# --- Achievements ---

@app.get("/api/achievements")
async def get_achievements(_=Depends(check_auth)):
    ctx = build_ctx()
    return achievements.catalog_with_progress(conn, ctx)


@app.post("/api/achievements/rules")
async def add_rule(request: Request, _=Depends(check_auth)):
    body = await request.json()
    name = str(body.get("name", "")).strip()[:80]
    if not name:
        raise HTTPException(status_code=400, detail="Name required")
    conn.execute(
        "INSERT OR REPLACE INTO custom_rules (name, rule_json, created_at) VALUES (?,?,datetime('now'))",
        (name, json.dumps(body.get("rule", {}))),
    )
    conn.commit()
    return {"ok": True}


@app.get("/api/achievements/rules")
async def list_rules(_=Depends(check_auth)):
    rows = conn.execute("SELECT id, name, rule_json, created_at FROM custom_rules").fetchall()
    return [{"id": r["id"], "name": r["name"], "rule": json.loads(r["rule_json"]), "created_at": r["created_at"]} for r in rows]


@app.delete("/api/achievements/rules/{rule_id}")
async def delete_rule(rule_id: int, _=Depends(check_auth)):
    conn.execute("DELETE FROM custom_rules WHERE id=?", (rule_id,))
    conn.commit()
    return {"ok": True}


# --- Integrations ---

@app.post("/api/webhooks/jellyfin")
async def jellyfin_webhook(request: Request, _=Depends(check_auth)):
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON")
    result = integrations.handle_jellyfin_webhook(conn, payload)
    if result.get("handled"):
        unlocked = after_mutation()
        result["unlocked"] = unlocked
    return result


@app.post("/api/integrations/jellyfin/sync")
async def run_jellyfin_sync(request: Request, _=Depends(check_auth)):
    body = await request.json()
    base = body.get("base_url") or os.environ.get("JELLYFIN_URL", "")
    key = body.get("api_key") or os.environ.get("JELLYFIN_TOKEN", "")
    user = body.get("user_id") or os.environ.get("JELLYFIN_USER_ID", "")
    if not (base and key and user):
        raise HTTPException(status_code=400, detail="Jellyfin base_url, api_key and user_id required")
    try:
        summary = integrations.jellyfin_sync(conn, base, key, user)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Jellyfin unreachable: {e}")
    after_mutation()
    return summary


@app.post("/api/integrations/kodi/sync")
async def run_kodi_sync(request: Request, _=Depends(check_auth)):
    body = await request.json()
    base = body.get("base_url") or os.environ.get("KODI_URL", "")
    user = body.get("username") or os.environ.get("KODI_USER", "")
    pw = body.get("password") or os.environ.get("KODI_PASS", "")
    if not base:
        raise HTTPException(status_code=400, detail="Kodi base_url required")
    try:
        summary = integrations.kodi_sync(conn, base, user, pw)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Kodi unreachable: {e}")
    after_mutation()
    return summary


# --- Import / export ---

@app.post("/api/import/vastbound")
async def import_vastbound(request: Request, _=Depends(check_auth)):
    data = await request.json()
    summary = io_formats.import_vastbound_json(conn, data)
    after_mutation()
    return summary


@app.post("/api/import/csv")
async def import_csv(request: Request):
    body = (await request.body()).decode("utf-8-sig")
    summary = io_formats.import_csv(conn, body)
    after_mutation()
    return summary


@app.get("/api/export/json")
async def export_json(_=Depends(check_auth)):
    return JSONResponse(io_formats.export_json(conn),
                        headers={"Content-Disposition": "attachment; filename=vastbound-export.json"})


@app.get("/api/export/csv")
async def export_csv(_=Depends(check_auth)):
    return PlainTextResponse(io_formats.export_csv(conn), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=vastbound-export.csv"})


# --- Settings & saved views ---

@app.get("/api/settings")
async def get_settings(_=Depends(check_auth)):
    return {r["key"]: json.loads(r["value"]) for r in conn.execute("SELECT key, value FROM settings")}


@app.put("/api/settings/{key}")
async def put_setting(key: str, request: Request, _=Depends(check_auth)):
    value = await request.json()
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key[:100], json.dumps(value)),
    )
    conn.commit()
    return {"ok": True}


# --- Static frontend ---

WEB_DIR = Path(__file__).resolve().parent.parent / "web"
if WEB_DIR.exists():
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
