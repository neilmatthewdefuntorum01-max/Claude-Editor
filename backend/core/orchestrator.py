"""Sachi's desk: everything the owner can decide about a project goes through here."""
import hashlib
import json
import threading
from datetime import datetime, timedelta, timezone

from ..agents.agent_registry import AGENTS
from ..ai import prompt_manager, provider_manager
from ..ai.response_handler import Refusal
from ..database import repositories as repo
from ..database.database import now, one, query
from ..integrations import ffmpeg_engine, social_media
from ..storage import file_manager as files
from . import event_manager as events
from . import caption_style, post_calendar, task_manager
from .scheduler import scheduler
from .workflow_engine import FLOWS, tell

posting = threading.Lock()


class Twin(Refusal):
    """It looks like a post that already went out. The owner may still want it."""


def _project(pid: int) -> dict:
    p = repo.project(pid)
    if not p:
        raise Refusal("That project doesn't exist.")
    return p


def _idle(pid: int) -> None:
    # A step that waits for the owner or is done has nothing left to save, even while its thread is still closing.
    if any(t["id"] in scheduler.running and t["status"] not in ("waiting_approval", "completed") for t in repo.tasks(pid)):
        raise Refusal("The team is working on this project right now. Wait for the step to finish, or stop the project first.")


def _settle_all() -> None:
    for id in AGENTS:
        if id not in scheduler.running.values():
            task_manager.settle(id)


def start(description: str, options: dict, kind: str = "documentary") -> int:
    why = provider_manager.missing()
    if why:
        raise Refusal(why)
    pid = repo.create_project(description[:80], description, kind, options, FLOWS[kind])
    tell("created", description[:200], "sachi", pid)
    events.emit("project", id=pid, status="active")
    scheduler.nudge()
    return pid


def cancel(pid: int) -> None:
    if _project(pid)["status"] not in ("active", "failed"):
        raise Refusal("This project isn't running.")
    repo.cancel(pid)
    tell("cancelled", "You stopped the project", None, pid)
    events.emit("project", id=pid, status="cancelled")
    _settle_all()


def pause(pid: int, on: bool) -> None:
    """A step that already runs is finished; the next one waits."""
    if _project(pid)["status"] != "active":
        raise Refusal("This project isn't running.")
    repo.update("projects", pid, paused=int(on), updated_at=now())
    tell("paused" if on else "resumed", "You paused the project" if on else "You let the project go on", None, pid)
    events.emit("project", id=pid, status="active")
    scheduler.nudge()


def restart(pid: int) -> None:
    """All the work again, from the first step."""
    redo(pid, FLOWS[_project(pid)["project_type"]][0]["key"], "")


def heard(pid: int, words: str) -> None:
    """The words of a dropped video, written down by the owner or by the listening in their browser."""
    p = _project(pid)
    if p["project_type"] != "repurpose":
        raise Refusal("Only a project made from your own video needs this.")
    _idle(pid)
    repo.set_options(pid, {**p["options"], "words": words})
    if repo.task_of(pid, "listen")["status"] != "pending":
        redo(pid, "listen", "")


def redo(pid: int, step: str, note: str) -> None:
    p = _project(pid)
    if step not in {s["key"] for s in FLOWS[p["project_type"]]}:
        raise Refusal("That step doesn't exist.")
    _idle(pid)
    t = repo.task_of(pid, step)
    if one("SELECT 1 FROM task_dependencies d JOIN tasks b ON b.id=d.depends_on_task_id WHERE d.task_id=? AND b.status<>'completed'", t["id"]):
        raise Refusal("An earlier step isn't finished yet. Start from that one.")
    repo.revive(pid)
    repo.redo(pid, step, note)
    repo.update("projects", pid, paused=0)
    tell("sent back", f"{t['title']}{f': {note}' if note else ''}", None, pid)
    events.emit("project", id=pid, status="active")
    _settle_all()
    scheduler.nudge()


def go_on(pid: int) -> None:
    """Continues a failed or stopped project from its first unfinished step."""
    if _project(pid)["status"] not in ("failed", "cancelled"):
        raise Refusal("This project doesn't need that.")
    t = one("SELECT step, note FROM tasks WHERE project_id=? AND status IN ('failed','cancelled') ORDER BY priority", pid)
    if t:
        redo(pid, t["step"], t["note"])


def decide(id: int, yes: bool, note: str, step: str = "") -> None:
    a = one("SELECT * FROM approvals WHERE id=?", id)
    if not a or a["status"] != "waiting":
        raise Refusal("That question was already answered.")
    pid, t = a["project_id"], repo.task(a["task_id"])
    if a["approval_type"] != "spend" and not yes:
        _idle(pid)
        if not note:
            raise Refusal("Say what should change.")
        step = step or ("script" if repo.task_of(pid, "script") else "captions")
        if not repo.task_of(pid, step):
            raise Refusal("That step doesn't exist.")
    if not repo.decide(id, "approved" if yes else "rejected", note):
        raise Refusal("That question was already answered.")
    tell("approved" if yes else "declined", a["detail"] + (f": {note}" if note else ""), None, pid)
    if a["approval_type"] == "spend":  # the same step goes on, knowing the answer
        repo.update("tasks", t["id"], status="assigned", updated_at=now())
    elif yes:
        repo.update("tasks", t["id"], status="completed", updated_at=now())
        if a["approval_type"] == "final":
            repo.update("projects", pid, status="completed", updated_at=now())
            tell("finished", "You approved the final video", "sachi", pid)
            events.emit("project", id=pid, status="completed")
    else:
        redo(pid, step, note)
    events.emit("approval", id=id)
    _settle_all()
    scheduler.nudge()


def studio(pid: int) -> dict:
    """The project in the words of the office's own studio, which draws the 2D animation."""
    p = _project(pid)
    out = {t["step"]: json.loads(t["output_data"]) for t in query("SELECT step, output_data FROM tasks WHERE project_id=? AND output_data IS NOT NULL", pid)}
    if "plan" not in out:
        raise Refusal("Bruno's plan isn't ready yet.")
    voices = out.get("audio", {}).get("lines", [])
    kit = out.get("seo")
    return {
        "id": pid, "title": out["script"]["title"], "ratio": p["options"]["ratio"], "language": p["options"]["language"],
        "sources": [{"title": f["source_title"], "url": f["source_url"]} for f in {f["source_url"]: f for f in out["verify"]["facts"]}.values()],
        "scenes": [{**s, "seconds": max(2.0, len(s["narration"].split()) / 2.4 + 0.4), "voice": voices[i] if voices else "", "shot": {k: v for k, v in out["plan"]["shots"][i].items() if k not in ("move", "direction")}} for i, s in enumerate(out["script"]["scenes"])],
        "kit": kit and {"title": kit["title"], "description": kit["description"], "hashtags": kit["hashtags"]},
    }


def animated(pid: int, source) -> dict:
    """The owner's 2D animation from the studio becomes the project's video for posting."""
    _project(pid)
    out = files.place("casper", pid, "exports", "animation.mp4")
    tmp = out.with_name("animation-new.mp4")
    try:
        ffmpeg_engine.convert(source, tmp)
        real = ffmpeg_engine.probe(tmp)
        tmp.replace(out)
    finally:
        tmp.unlink(missing_ok=True)
    repo.add_asset(pid, "animation", files.relative(out), real)
    tell("saved", f"The 2D animation, {round(real['seconds'])} seconds", "casper", pid)
    return real


def video_of(pid: int) -> str:
    """The 2D animation when there is one, else Casper's own cut."""
    v = one("SELECT file_path FROM assets WHERE project_id=? AND asset_type IN ('animation','video') ORDER BY asset_type LIMIT 1", pid)
    if not v or not files.inside(v["file_path"]).exists():
        raise Refusal("This project has no video yet.")
    return v["file_path"]


def publish(id: int, key: str, at: str | None, again: bool = False) -> dict:
    """Runs only when the owner pressed Post and confirmed it, for one platform at a time."""
    if not posting.acquire(blocking=False):
        raise Refusal("Another post is being sent. Wait for it to finish.")
    try:
        q = next(iter(repo.posts(id)), None)
        if not q:
            raise Refusal("That draft doesn't exist.")
        if q["status"] in ("published", "scheduled"):
            raise Refusal(f"It is already {q['status']}.")
        if _project(q["project_id"])["status"] != "completed":
            raise Refusal("Approve the final video first.")
        if q["metadata"].get("unsure"):
            raise Refusal("The last try had no clear answer. Look at the account first, then press “It isn't there” to try again.")
        when = None
        if at:
            when = datetime.fromisoformat(at.replace("Z", "+00:00"))
            if not when.tzinfo or when < datetime.now(timezone.utc) + timedelta(minutes=2):
                raise Refusal("Choose a time at least two minutes from now.")
        meta = q["metadata"]
        video = files.inside(meta.get("video") or video_of(q["project_id"]))
        if not video.is_file():
            raise Refusal("The video of this post isn't there any more. Make its version again.")
        meta["sha"] = hashlib.sha256(video.read_bytes()).hexdigest()
        twin = "" if again else post_calendar.alike(q)
        if twin:
            raise Twin(twin)
        approval = repo.note_yes(q["project_id"], "publish", f"{q['platform']}: {q['metadata']['title']}")
        repo.update("publishing_queue", id, status="approved", approval_id=approval, scheduled_at=at)
        tell("approved", f"You approved posting to {q['platform']}", None, q["project_id"])
        try:
            r = social_media.publish(key, q["platform"], video, {k: meta[k] for k in ("title", "description", "tags", "privacy", "page")}, int(when.timestamp() * 1000) if when else None)
        except social_media.PostError as e:
            repo.update("publishing_queue", id, status="failed", metadata=repo.J({**meta, "note": str(e), "unsure": e.unsure}))
            tell("not posted", f"{q['platform']}: {e}", "tofu", q["project_id"])
            raise Refusal(str(e)) from e
        repo.update("publishing_queue", id, status=r["status"], metadata=repo.J({**meta, "note": r["note"], "later_id": r["later_id"], "unsure": False}), published_url=r["url"])
        caption_style.remember(q["platform"], _project(q["project_id"])["options"]["language"], meta["description"], meta.get("written", ""), r["url"])
        tell(r["status"], f"{q['platform']}: {r['note']}", "tofu", q["project_id"])
        return r
    finally:
        posting.release()


def refresh_posts(key: str) -> None:
    """Asks the posting server what became of the scheduled posts."""
    waiting = [q for q in repo.posts() if q["status"] == "scheduled"]
    if not waiting:
        return
    try:
        jobs = social_media.waiting(key)
    except social_media.PostError as e:
        raise Refusal(str(e)) from e
    for q in waiting:
        j = jobs.get(q["metadata"].get("later_id"))
        if j and j.get("state") in ("done", "failed", "unsure"):
            ok = j["state"] == "done"
            repo.update("publishing_queue", q["id"], status="published" if ok else "failed", metadata=repo.J({**q["metadata"], "note": j.get("note") or "", "unsure": j["state"] == "unsure"}), published_url=j.get("url") or "")
            if ok and j.get("url"):
                caption_style.remember(q["platform"], "", q["metadata"]["description"], "", j["url"])
            tell("published" if ok else "not posted", f"{q['platform']}: {j.get('note') or j['state']}", "tofu", q["project_id"])


def unschedule(id: int, key: str) -> None:
    q = next(iter(repo.posts(id)), None)
    if not q or q["status"] != "scheduled":
        raise Refusal("That post isn't scheduled.")
    try:
        social_media.unschedule(key, q["metadata"]["later_id"])
    except social_media.PostError as e:
        raise Refusal(str(e)) from e
    repo.update("publishing_queue", id, status="draft", scheduled_at=None, metadata=repo.J({**q["metadata"], "later_id": "", "note": "You took it out of the schedule."}))
    tell("unscheduled", f"{q['platform']}: {q['metadata']['title']}", None, q["project_id"])


def ask_as(employee_id: str):
    """A question for one employee outside a project, such as Fluppy's report. The office's 3D bot works meanwhile."""
    def ask(prompt: str, schema: dict, *, effort: str = "medium", language: str | bool = False):
        why = provider_manager.missing()
        if why:
            raise Refusal(why)
        e = repo.employee(employee_id)
        task_manager.status(employee_id, AGENTS[employee_id].working)
        try:
            return provider_manager.ask(e, prompt_manager.system(e, language if isinstance(language, str) else "", ""), prompt, schema=schema, effort=effort)
        finally:
            if employee_id not in scheduler.running.values():
                task_manager.settle(employee_id)
    return ask
