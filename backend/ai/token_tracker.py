"""What every call used, and the owner's limit for each project."""
from ..config import SETTINGS
from ..database import repositories as repo

# US dollars for a million tokens, in and out. A model that isn't here is counted without a price.
PRICE = {"claude-opus-5-5": (4, 20), "claude-opus-5-6": (4, 20), "claude-sonnet-5-6": (2, 10), "claude-haiku-5-5": (0.1, 0.5)}
SEARCH = 0.01  # one web search


def cost(model: str, tin: int, tout: int, searches: int = 0) -> float | None:
    p = PRICE.get(model)
    return None if p is None else (tin * p[0] + tout * p[1]) / 1e6 + searches * SEARCH


def check_budget(project_id: int | None) -> None:
    from .response_handler import BrainError
    limit = SETTINGS["project_budget_usd"]
    if project_id and limit and repo.spent(project_id) >= limit:
        raise BrainError(f"This project reached your limit of ${limit:.2f}. Raise it in AI settings, then try again.")


def record(employee_id: str, project_id: int | None, reply) -> None:
    repo.add_usage(employee_id, project_id, reply.provider, reply.model, reply.input_tokens, reply.output_tokens, reply.cost)
