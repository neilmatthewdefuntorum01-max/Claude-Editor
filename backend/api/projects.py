import tempfile
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from ..core import orchestrator
from ..database import repositories as repo
from ..storage import file_manager as files

router = APIRouter(prefix="/projects")
MOST = 1_000_000_000


async def receive(request: Request, to: Path) -> None:
    """A video comes in pieces, so a large one doesn't fill the memory."""
    size = 0
    with to.open("wb") as out:
        async for part in request.stream():
            size += len(part)
            if size > MOST:
                raise HTTPException(413, "That video is too large. Put it in a watched folder instead.")
            out.write(part)


class New(BaseModel):
    description: str = Field(min_length=3, max_length=2000)
    language: Literal["en", "tl", "taglish"]
    ratio: Literal["9:16", "16:9", "1:1"] = "9:16"
    seconds: int = Field(60, ge=30, le=300)
    platforms: list[Literal["youtube", "facebook", "instagram", "tiktok"]] = Field(default=["youtube"], max_length=4)


class Again(BaseModel):
    step: str = Field(max_length=40)
    note: str = Field("", max_length=2000)


@router.get("")
def all_():
    return repo.projects()


@router.post("")
def new(d: New):
    return {"id": orchestrator.start(d.description.strip(), {**d.model_dump(exclude={"description"}), "platforms": list(dict.fromkeys(d.platforms))})}


@router.get("/{pid}")
def one(pid: int):
    p = repo.project(pid)
    if not p:
        raise HTTPException(404, "That project doesn't exist.")
    tasks = repo.tasks(pid)
    for t in tasks:
        t["output"] = repo.task(t["id"])["output_data"]
    return {**p, "tasks": tasks, "assets": repo.assets(pid), "cost": repo.spent(pid)}


@router.post("/{pid}/cancel")
def cancel(pid: int):
    orchestrator.cancel(pid)
    return {"ok": True}


@router.post("/{pid}/continue")
def go_on(pid: int):
    orchestrator.go_on(pid)
    return {"ok": True}


@router.post("/{pid}/redo")
def redo(pid: int, d: Again):
    orchestrator.redo(pid, d.step, d.note.strip())
    return {"ok": True}


@router.get("/{pid}/studio")
def studio(pid: int):
    return orchestrator.studio(pid)


@router.post("/{pid}/animation")
async def animation(pid: int, request: Request):
    if request.headers.get("content-type", "").split(";")[0] not in ("video/mp4", "video/webm"):
        raise HTTPException(415, "Send an MP4 or WebM video.")
    with tempfile.TemporaryDirectory(dir=files.inside("videos").parent) as d:
        f = Path(d) / "in"
        await receive(request, f)
        return await run_in_threadpool(orchestrator.animated, pid, f)
