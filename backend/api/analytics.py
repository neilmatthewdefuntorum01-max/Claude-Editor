from fastapi import APIRouter

from ..database.database import one, query

router = APIRouter()


@router.get("/analytics")
def numbers():
    """Counted from finished work only. Views and followers are not known here, so they are not shown."""
    return {
        "projects": one("SELECT count(*) total, sum(status='completed') completed, sum(status='active') active, sum(status='failed') failed FROM projects"),
        "tasks": one("SELECT count(*) total, sum(status='completed') completed, sum(status='failed') failed FROM tasks"),
        "ai": one("SELECT count(*) calls, coalesce(sum(input_tokens),0) input_tokens, coalesce(sum(output_tokens),0) output_tokens, sum(estimated_cost) cost, sum(estimated_cost IS NULL) unpriced FROM ai_usage"),
        "models": query("SELECT provider, model, count(*) calls, sum(input_tokens+output_tokens) tokens, sum(estimated_cost) cost FROM ai_usage GROUP BY provider, model ORDER BY calls DESC"),
        "steps": query("SELECT title, count(*) times, avg((julianday(ended_at)-julianday(started_at))*86400) seconds FROM tasks WHERE status='completed' AND ended_at IS NOT NULL GROUP BY step ORDER BY min(priority)"),
        "posts": query("SELECT platform, status, count(*) n FROM publishing_queue GROUP BY platform, status"),
    }


@router.get("/logs")
def logs(before: int = 2**62):
    return query("SELECT l.*, e.name employee, p.name project FROM activity_logs l LEFT JOIN employees e ON e.id=l.employee_id LEFT JOIN projects p ON p.id=l.project_id WHERE l.id<? ORDER BY l.id DESC LIMIT 200", before)
