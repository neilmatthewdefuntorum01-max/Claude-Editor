"""Sachi's desk: everything the owner can decide about a project goes through here."""
import json
import threading
from datetime import datetime, timedelta, timezone

from ..agents.agent_registry import AGENTS
from ..ai import provider_manager
from ..database import repositories as repo
from ..database.database import now, one, query
from ..integrations import ffmpeg_engine, social_media
from ..storage import file_manager as files
from . import event_manager as events
from . import task_manager
from .scheduler import scheduler
from .workflow_engine import FLOWS, tell

posting = threading.Lock()


class Refusal(Exception):
    """A request that can't be done now, with the reason for the owner."""


def _project(pid: int) -> dict:
    p = repo.project(pid)
    if not p:
        raise Refusal("That project doesn't exist.")
    return p


def _idle(pid: int) -> None:
    if any(t["id"] in scheduler.running for t in repo.tasks(pid)):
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
        step = step or "script"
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


def publish(id: int, key: str, at: str | None) -> dict:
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
        video = files.inside(video_of(q["project_id"]))
        approval = repo.note_yes(q["project_id"], "publish", f"{q['platform']}: {q['metadata']['title']}")
        repo.update("publishing_queue", id, status="approved", approval_id=approval, scheduled_at=at)
        tell("approved", f"You approved posting to {q['platform']}", None, q["project_id"])
        meta = q["metadata"]
        try:
            r = social_media.publish(key, q["platform"], video, {k: meta[k] for k in ("title", "description", "tags", "privacy", "page")}, int(when.timestamp() * 1000) if when else None)
        except social_media.PostError as e:
            repo.update("publishing_queue", id, status="failed", metadata=repo.J({**meta, "note": str(e), "unsure": e.unsure}))
            tell("not posted", f"{q['platform']}: {e}", "tofu", q["project_id"])
            raise Refusal(str(e)) from e
        repo.update("publishing_queue", id, status=r["status"], metadata=repo.J({**meta, "note": r["note"], "later_id": r["later_id"], "unsure": False}))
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
            repo.update("publishing_queue", q["id"], status="published" if ok else "failed", metadata=repo.J({**q["metadata"], "note": j.get("note") or "", "unsure": j["state"] == "unsure"}))
            tell("published" if ok else "not posted", f"{q['platform']}: {j.get('note') or j['state']}", "tofu", q["project_id"])
