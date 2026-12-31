"""Runs one task from start to end: the lock, the work, approvals, retries and handing it to somebody else."""
import logging

from ..agents.agent_registry import AGENTS, OWNER, able
from ..agents.base_agent import Job, NeedsApproval, Redo
from ..ai.response_handler import BrainError, BusyError
from ..config import SETTINGS, read
from ..database import repositories as repo
from ..database.database import now
from . import event_manager as events
from . import task_manager

FLOWS = read("workflows")
log = logging.getLogger("work")


class Cancelled(Exception):
    pass


def step_of(project: dict, key: str) -> dict:
    return next(s for s in FLOWS[project["project_type"]] if s["key"] == key)


def tell(action: str, details: str, employee_id: str | None, project_id: int, **more) -> None:
    repo.log(action, details, employee_id, project_id)
    events.emit("activity", action=action, details=details, employee_id=employee_id, project_id=project_id, **more)


class Hooks:
    """What an agent's words turn into."""

    def __init__(self, task: dict):
        self.task = task

    def say(self, job: Job, text: str) -> None:
        job.check()
        tell("working", text, job.employee["id"], job.pid)

    def status(self, employee_id: str, word: str) -> None:
        task_manager.status(employee_id, word, self.task)

    def check(self, job: Job) -> None:
        t = repo.task(job.task["id"])
        if not t or t["status"] != "in_progress":
            raise Cancelled


def run(task: dict, employee_id: str) -> float:
    """Does the task. Returns how many seconds to wait before it may be tried again."""
    project = repo.project(task["project_id"])
    step = step_of(project, task["step"])
    owner = OWNER[step["skill"]]
    employee = repo.employee(employee_id)
    if not repo.claim(task["id"], employee_id, {"reads": owner.steps[task["step"]][0], "note": task["note"]}):
        return 0  # somebody else has it
    task = repo.task(task["id"])
    pid, name = project["id"], AGENTS[employee_id].name
    changed = lambda s: events.emit("task", id=task["id"], project_id=pid, status=s)  # noqa: E731
    changed("in_progress")
    task_manager.status(employee_id, AGENTS[employee_id].working if employee_id == owner.id else owner.working, task)
    tell("started", task["title"], employee_id, pid)
    done = "IDLE"
    wait = 0.0
    try:
        out = owner.run(Job(project, task, employee, owner, Hooks(task)))
        kind = step.get("approval")
        if kind:
            ask(task, kind, task["title"], employee_id, out)
        elif repo.finish(task["id"], out):
            tell("completed", task["title"], employee_id, pid)
        else:
            raise Cancelled
        done = "COMPLETED"
        changed("waiting_approval" if kind else "completed")
    except Cancelled:
        tell("stopped", f"{task['title']} was cancelled", employee_id, pid)
    except NeedsApproval as e:
        if repo.hold(task["id"], e.kind, e.detail):
            tell("needs you", e.detail, employee_id, pid)
            changed("waiting_approval")
    except Redo as e:
        repo.redo(pid, e.step, e.note)
        repo.set_options(pid, {**project["options"], "revisions": project["options"].get("revisions", 0) + 1})
        tell("sent back", f"{step_of(project, e.step)['title']}: {e.note}", employee_id, pid)
        changed("pending")
    except Exception as e:  # noqa: BLE001 - whatever an agent does, the office keeps running
        wait = failed(project, task, step, employee_id, e)
        changed("failed")
    task_manager.settle(employee_id, done)
    log.info("task", extra={"data": {"task": task["id"], "step": task["step"], "employee": name, "status": repo.task(task["id"])["status"]}})
    return wait


def ask(task: dict, kind: str, detail: str, employee_id: str, out: dict) -> None:
    if not repo.hold(task["id"], kind, detail, out):
        raise Cancelled
    tell("needs you", detail, employee_id, task["project_id"])


def failed(project: dict, task: dict, step: dict, employee_id: str, e: Exception) -> float:
    """Tries again, then Sachi gives it to somebody else, then it waits for the owner."""
    known = isinstance(e, (BrainError, BusyError))
    if not known:
        log.exception("task crashed", extra={"data": {"task": task["id"]}})
    why = str(e) if known else f"Unexpected problem ({type(e).__name__}). The details are in backend/logs."
    if repo.task(task["id"])["status"] != "in_progress":
        return 0
    n, most = task["attempts"], SETTINGS["max_attempts"]
    if isinstance(e, BrainError) or n >= most:
        repo.fail(task["id"], why)
        tell("failed", f"{task['title']}: {why}", employee_id, project["id"])
        events.emit("project", id=project["id"], status="failed")
        return 0
    others = able(step["skill"], [*task["tried"], employee_id])
    if n >= most - 1 and others:
        repo.update("tasks", task["id"], status="assigned", employee_id=others[0], tried=repo.J([*task["tried"], employee_id]), error_message=why, updated_at=now())
        tell("reassigned", f"{task['title']} from {AGENTS[employee_id].name} to {AGENTS[others[0]].name}: {why}", "sachi", project["id"])
    else:
        repo.update("tasks", task["id"], status="assigned", error_message=why, updated_at=now())
        tell("retrying", f"{task['title']}: {why}", employee_id, project["id"])
    return SETTINGS.get("retry_seconds", 5) * 3 ** (n - 1)
