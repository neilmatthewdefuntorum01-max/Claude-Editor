"""The only door to a brain. No agent knows which provider answers."""
import logging

from ..config import SETTINGS, secret
from ..database import repositories as repo
from . import claude_provider, token_tracker
from .compatible_provider import ALL
from .response_handler import BrainError, Reply, in_words, read_json

PROVIDERS = {"claude": claude_provider, **ALL}
log = logging.getLogger("ai")


def configured(id: str) -> bool:
    return id in PROVIDERS and bool(secret(PROVIDERS[id].env))


def chosen(employee: dict) -> tuple[str, str]:
    """The employee's own provider and model, else the office's."""
    p = employee["provider"] or SETTINGS["provider"]
    return p, employee["model"] or SETTINGS["models"].get(p, "")


def missing() -> str:
    """Why the team can't think yet, or an empty text."""
    for e in repo.employees():
        p, model = chosen(e)
        if not configured(p):
            return f"{PROVIDERS[p].label if p in PROVIDERS else p} needs its key. Put {PROVIDERS[p].env if p in PROVIDERS else 'a key'} in .env, then restart."
        if not model:
            return f"Choose a model for {PROVIDERS[p].label} in AI settings."
    return ""


def can_search(employee: dict) -> bool:
    return PROVIDERS[chosen(employee)[0]].can_search


def ask(employee: dict, system: str, prompt: str, *, project_id: int | None = None, schema: dict | None = None, web_search: bool = False, effort: str = "medium", images: tuple[bytes, ...] = ()) -> Reply:
    p, model = chosen(employee)
    if not configured(p):
        raise BrainError(f"{PROVIDERS[p].label} needs its key in .env.")
    token_tracker.check_budget(project_id)
    web_search = web_search and PROVIDERS[p].can_search
    if web_search and schema:  # an answer with web citations can't be forced into a shape
        system += in_words(schema)
    r = PROVIDERS[p].ask(model, system, prompt, None if web_search else schema, web_search, effort, images)
    token_tracker.record(employee["id"], project_id, r)  # an answer in the wrong form was still paid for
    log.info("answer", extra={"data": {"employee": employee["id"], "project": project_id, "provider": r.provider, "model": r.model, "in": r.input_tokens, "out": r.output_tokens, "usd": r.cost}})
    if schema:
        r.data = read_json(r.text, schema)
    return r
