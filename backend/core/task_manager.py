"""Who takes which task, and what each employee's status is."""
from ..agents.agent_registry import AGENTS, able
from ..database import repositories as repo
from ..database.database import one
from . import event_manager as events


def status(employee_id: str, word: str, task: dict | None = None) -> None:
    repo.update("employees", employee_id, status=word)
    events.emit("employee", id=employee_id, status=word, task=task["title"] if task else "", project_id=task["project_id"] if task else None)


def settle(employee_id: str, done: str = "IDLE") -> None:
    """After a task: what is still true about this employee?"""
    t = one("SELECT * FROM tasks WHERE employee_id=? AND status IN ('waiting_approval','failed') AND project_id IN (SELECT id FROM projects WHERE status IN ('active','failed')) ORDER BY status DESC, updated_at DESC", employee_id)
    status(employee_id, {"waiting_approval": "WAITING_APPROVAL", "failed": "ERROR"}[t["status"]] if t else done, t)


def assign(task: dict, skill: str, busy: set[str]) -> str:
    """The best free employee, or an empty text while the right one is busy."""
    if task["status"] == "assigned" and task["employee_id"]:
        id = task["employee_id"]
    else:
        id = next(iter(able(skill, task["tried"]) or able(skill)))
        repo.update("tasks", task["id"], status="assigned", employee_id=id)
        repo.log("assigned", f"{task['title']} to {AGENTS[id].name}", "sachi", task["project_id"])
        events.emit("task", id=task["id"], project_id=task["project_id"], status="assigned")
    return "" if id in busy else id
