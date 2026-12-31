"""The automation control center: watched folders, dropped videos, captions, thumbnails, the calendar and the real numbers."""
import sqlite3
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import AwareDatetime, BaseModel, Field

from ..ai import provider_manager
from ..config import SETTINGS, save_settings
from ..core import caption_style, orchestrator, performance, post_calendar, video_drop
from ..core.orchestrator import Refusal
from ..core.scheduler import scheduler
from ..core.workflow_engine import tell
from ..database import library
from ..database import repositories as repo
from ..integrations import ffmpeg_engine
from ..storage import file_manager as files
from ..storage import media_manager as media
from .projects import receive
from .publishing import KEY

router = APIRouter()
Platform = Literal["youtube", "facebook", "instagram", "tiktok"]
Language = Literal["en", "tl", "taglish"]


class Options(BaseModel):
    language: Language
    platforms: list[Platform] = Field(min_length=1, max_length=4)
    note: str = Field("", max_length=1000)


class Folder(Options):
    path: str = Field("", max_length=500)
    most: int = Field(10, ge=1, le=50)


class Switch(BaseModel):
    on: bool


class Words(BaseModel):
    words: str = Field(min_length=1, max_length=20000)


class Import(BaseModel):
    text: str = Field(min_length=5, max_length=2_000_000)
    platform: Platform | Literal[""] = ""
    language: Language | Literal[""] = ""


class Fixed(BaseModel):
    text: str = Field(min_length=1, max_length=4900)
    before: str = Field("", max_length=4900)
    platform: Platform
    language: Language


class Rating(BaseModel):
    rating: Literal[-1, 0, 1]


class Rules(BaseModel):
    rules: str = Field(max_length=1000)


class Ask(BaseModel):
    about: str = Field(min_length=3, max_length=3000)
    language: Language
    platforms: list[Platform] = Field(min_length=1, max_length=4)


class Slot(BaseModel):
    days: list[int] = Field(min_length=1, max_length=7)
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    platforms: list[Platform] = Field(min_length=1, max_length=4)


class Calendar(BaseModel):
    timezone: str = Field(max_length=60)
    slots: list[Slot] = Field(max_length=30)


class Plan(BaseModel):
    at: AwareDatetime | None


class Thumb(BaseModel):
    still: str = Field("", max_length=200)
    second: float | None = Field(None, ge=0)
    headline: str = Field("", max_length=60)
    ratio: Literal["16:9", "9:16", "1:1"]
    place: Literal["top", "middle", "bottom"] = "middle"


class Page(BaseModel):
    page: str = Field("", pattern=r"^\d{0,30}$")


# ---------- Video drop and control ----------
@router.get("/automation")
def control():
    return {"paused": SETTINGS["paused"], "missing": provider_manager.missing(), "folders": library.folders(), "videos": library.videos(), "drop": str(video_drop.DROP)}


@router.put("/automation")
def switch(d: Switch):
    save_settings(paused=not d.on)
    repo.log("resumed" if d.on else "paused", "All automation" if d.on else "All automation. A step that already runs is finished first")
    scheduler.nudge()
    return control()


@router.post("/folders")
def add_folder(d: Folder):
    p = video_drop.allowed(d.path)
    try:
        library.add_folder(str(p), {**d.model_dump(exclude={"path"}), "platforms": list(dict.fromkeys(d.platforms))})
    except sqlite3.IntegrityError as e:
        raise Refusal("The office already watches that folder.") from e
    repo.log("watching", str(p))
    return control()


@router.put("/folders/{id}")
def folder(id: int, d: Switch):
    repo.update("drop_folders", id, active=int(d.on), note="")
    return control()


@router.delete("/folders/{id}")
def forget_folder(id: int):
    """The folder and its videos stay on the PC."""
    library.remove_folder(id)
    return control()


@router.post("/drop")
async def drop(request: Request, name: str, language: Language, platforms: str, note: str = ""):
    d = Options(language=language, platforms=platforms.split(","), note=note[:1000])
    if Path(name).suffix.lower() not in video_drop.KINDS:
        raise HTTPException(415, "Choose an MP4, MOV, AVI, MKV or WebM video.")
    why = provider_manager.missing()
    if why:
        raise Refusal(why)
    with tempfile.TemporaryDirectory(dir=files.inside("videos").parent) as t:
        f = Path(t) / "in"
        await receive(request, f)
        return {"id": await run_in_threadpool(video_drop.register, f, Path(name).name, d.model_dump())}


@router.post("/projects/{pid}/footage")
async def footage(pid: int, request: Request, name: str):
    if Path(name).suffix.lower() not in video_drop.KINDS:
        raise HTTPException(415, "Choose an MP4, MOV, AVI, MKV or WebM video.")
    with tempfile.TemporaryDirectory(dir=files.inside("videos").parent) as t:
        f = Path(t) / "in"
        await receive(request, f)
        return await run_in_threadpool(video_drop.attach, pid, f, Path(name).name)


@router.post("/projects/{pid}/pause")
def pause(pid: int):
    orchestrator.pause(pid, True)
    return {"ok": True}


@router.post("/projects/{pid}/resume")
def resume(pid: int):
    orchestrator.pause(pid, False)
    return {"ok": True}


@router.post("/projects/{pid}/restart")
def restart(pid: int):
    orchestrator.restart(pid)
    return {"ok": True}


@router.post("/projects/{pid}/words")
def words(pid: int, d: Words):
    orchestrator.heard(pid, d.words.strip())
    return {"ok": True}


# ---------- Captions ----------
@router.get("/captions")
def captions():
    rows = library.captions()
    return {"items": rows, "style": library.report("style"), "measured": caption_style.measured([r for r in rows if r["rating"] >= 0]), "rules": SETTINGS["caption_rules"]}


@router.post("/captions/import")
def bring(d: Import):
    found = caption_style.split(d.text)
    if not found:
        raise HTTPException(422, "No captions were found in that text.")
    before = len(library.captions())
    for t in found:
        library.add_caption(d.platform, d.language, t, "imported")
    return {"found": len(found), "new": len(library.captions()) - before}


@router.post("/captions")
def fixed(d: Fixed):
    caption_style.remember(d.platform, d.language, d.text, d.before, "")
    return {"ok": True}


@router.post("/captions/style")
def style():
    return caption_style.learn(orchestrator.ask_as("cloudy"))


@router.put("/captions/rules")
def rules(d: Rules):
    save_settings(caption_rules=d.rules.strip())
    return {"ok": True}


@router.post("/captions/write")
def write(d: Ask):
    ask = orchestrator.ask_as("cloudy")
    return caption_style.write(lambda prompt, schema, **k: ask(prompt, schema, **{**k, "language": d.language}), d.about, list(dict.fromkeys(d.platforms)), d.language)


@router.put("/captions/{id}")
def rate(id: int, d: Rating):
    repo.update("captions", id, rating=d.rating)
    return {"ok": True}


@router.delete("/captions/{id}")
def forget(id: int):
    library.remove_caption(id)
    return {"ok": True}


# ---------- Thumbnails ----------
@router.get("/thumbnails")
def thumbnails():
    return [a for a in repo.assets() if a["asset_type"] == "thumbnail"]


@router.post("/projects/{pid}/thumbnail")
def thumbnail(pid: int, d: Thumb):
    """The owner's own thumbnail, always a new file. The still is one of the project's pictures, or a moment of its video."""
    mine = {a["file_path"]: a for a in repo.assets(pid)}
    taken = files.place("oreo", pid, "thumbnails", "moment.jpg")
    try:
        if d.second is not None:
            v = next((a for a in mine.values() if a["asset_type"] == "original"), None)
            source = v["file_path"] if v else orchestrator.video_of(pid)
            if not ffmpeg_engine.frame(files.inside(source), taken, d.second, lambda: None):
                raise Refusal("The video has no picture at that moment.")
            picture = taken
        elif mine.get(d.still, {}).get("asset_type") in ("still", "image"):
            picture = files.inside(d.still)
        else:
            raise Refusal("Choose one of the project's pictures.")
        to = video_drop.free(taken.parent, "own.jpg")
        media.thumbnail(picture, d.headline.strip(), to, d.ratio, d.place)
    finally:
        taken.unlink(missing_ok=True)
    repo.add_asset(pid, "thumbnail", files.relative(to), {"headline": d.headline.strip(), "ratio": d.ratio, "own": True, "still": d.still, "place": d.place})
    return {"file": files.relative(to)}


# ---------- Calendar ----------
@router.get("/calendar")
def calendar():
    return {"timezone": SETTINGS["timezone"], "slots": SETTINGS["slots"]}


@router.put("/calendar")
def set_calendar(d: Calendar):
    try:
        ZoneInfo(d.timezone)
    except Exception as e:  # noqa: BLE001 - unknown names raise several kinds
        raise HTTPException(422, "That time zone isn't known.") from e
    if any(x not in range(7) for s in d.slots for x in s.days):
        raise HTTPException(422, "Choose the days of the week.")
    save_settings(timezone=d.timezone, slots=[s.model_dump() for s in d.slots])
    return calendar()


@router.post("/calendar/fill")
def fill():
    """Gives every draft without a time, or with one that has passed, the next free weekly time. Nothing is posted by this."""
    if not SETTINGS["slots"]:
        raise Refusal("Add your weekly posting times first.")
    n = 0
    now = datetime.now(timezone.utc)
    for q in sorted(repo.posts(), key=lambda q: q["id"]):
        at = q["metadata"].get("planned_at")
        if q["status"] in ("published", "scheduled") or at and post_calendar.when(at) > now:
            continue
        free = post_calendar.next_free(q["platform"])
        if free:
            repo.update("publishing_queue", q["id"], metadata=repo.J({**q["metadata"], "planned_at": free}))
            n += 1
    return {"planned": n}


@router.put("/publishing/{id}/plan")
def plan(id: int, d: Plan):
    q = next(iter(repo.posts(id)), None)
    if not q or q["status"] in ("published", "scheduled"):
        raise Refusal("Only a draft can get a planned time.")
    repo.update("publishing_queue", id, metadata=repo.J({**q["metadata"], "planned_at": d.at.astimezone(timezone.utc).isoformat() if d.at else ""}))
    return {"ok": True}


# ---------- Real numbers ----------
@router.get("/performance")
def numbers():
    return performance.table()


@router.post("/performance/refresh")
def fetch(d: Page, x_office_key: str = KEY):
    return {"notes": performance.fetch(x_office_key, d.page), **performance.table()}


@router.post("/performance/advice")
def advice():
    return performance.advise(orchestrator.ask_as("fluppy"))
