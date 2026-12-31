"""The office's own state: settings, live events, stored files, backups, and the way to the connected accounts."""
import asyncio
import queue
import re
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field

from ..ai.provider_manager import PROVIDERS, configured, missing
from ..config import SETTINGS, save_settings, secret
from ..core import event_manager
from ..database.database import backup
from ..integrations import ffmpeg_engine, image_generation, text_to_speech
from ..storage import file_manager as files

router = APIRouter()
stopping = False


class Settings(BaseModel):
    provider: Literal["claude", "openrouter", "gemini", "openai"]
    model: str = Field(max_length=100, pattern=r"^[A-Za-z0-9._:/-]*$")
    project_budget_usd: float = Field(ge=0, le=100)


@router.get("/office")
def office():
    """Says which keys exist, never what they are."""
    return {
        "missing": missing(),
        "settings": {k: SETTINGS[k] for k in ("provider", "models", "project_budget_usd")},
        "providers": [{"id": id, "label": p.label, "env": p.env, "ready": configured(id), "searches": p.can_search} for id, p in PROVIDERS.items()],
        "integrations": [
            {"name": "FFmpeg video", "ready": bool(ffmpeg_engine.program()), "needs": "start.bat installs it"},
            {"name": "Free pictures (Openverse)", "ready": True, "needs": ""},
            {"name": "Generated pictures", "ready": image_generation.configured(), "needs": "IMAGE_API_URL, IMAGE_API_KEY and IMAGE_MODEL in .env"},
            {"name": "Narration (ElevenLabs)", "ready": text_to_speech.configured(), "needs": "ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env"},
            {"name": "Writing down speech (ElevenLabs)", "ready": bool(secret("ELEVENLABS_API_KEY")), "needs": "ELEVENLABS_API_KEY in .env. Without it, this browser can listen for free"},
        ],
    }


@router.put("/settings")
def settings(d: Settings):
    save_settings(provider=d.provider, models={**SETTINGS["models"], d.provider: d.model}, project_budget_usd=d.project_budget_usd)
    return office()


@router.post("/backup")
def save_backup():
    return {"file": backup(force=True).name}


@router.get("/events")
async def events(request: Request):
    async def stream():
        q = event_manager.listen()
        try:
            yield "retry: 2000\n\n"
            quiet = 0
            while not stopping and event_manager.listening(q) and not await request.is_disconnected():
                try:
                    yield f"data: {q.get_nowait()}\n\n"
                except queue.Empty:
                    await asyncio.sleep(0.15)
                    quiet += 1
                    if quiet % 100 == 0:
                        yield ": still here\n\n"
        finally:
            event_manager.leave(q)
    return StreamingResponse(stream(), media_type="text/event-stream", headers={"cache-control": "no-store"})


@router.get("/files/{path:path}")
def file(path: str, download: bool = False):
    f = files.inside(path)
    if not f.is_file():
        raise HTTPException(404, "That file isn't there.")
    # Never shown as a page: a stored text can't run as a script in the office's window.
    kind = {".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".mp4": "video/mp4"}.get(f.suffix, "text/plain; charset=utf-8")
    return FileResponse(f, media_type=kind, filename=f.name if download else None, headers={"x-content-type-options": "nosniff", "cache-control": "no-cache"})


@router.api_route("/accounts", methods=["GET"])
@router.api_route("/accounts/{path:path}", methods=["GET", "POST", "DELETE"])
async def accounts(request: Request, path: str = ""):
    """The Connect and Publish pages talk to the office's online server, as they do on the website."""
    if not re.fullmatch(r"[a-zA-Z0-9/-]*", path):
        raise HTTPException(400, "That address isn't right.")
    head = {k: v for k in ("x-office-key", "content-type", "content-length") if (v := request.headers.get(k))}
    async with httpx.AsyncClient(timeout=300) as c:
        try:
            r = await c.request(request.method, f"{SETTINGS['office_server']}/api/accounts{'/' if path else ''}{path}", params=request.query_params, headers=head, content=request.stream() if request.method == "POST" else None)
        except httpx.HTTPError as e:
            raise HTTPException(502, "The office's online server can't be reached.") from e
    return Response(r.content, r.status_code, media_type=r.headers.get("content-type"))
