from typing import Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from ..core import orchestrator
from ..database import repositories as repo

router = APIRouter(prefix="/publishing")
KEY = Header(pattern=r"^[0-9a-f]{64}$")  # the browser's own link to the connected accounts; never stored here


class Draft(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(max_length=4900)
    tags: list[str] = Field(max_length=15)
    privacy: Literal["private", "unlisted", "public"]
    page: str = Field("", pattern=r"^\d{0,30}$")
    thumbnail: str | None = Field(None, max_length=200)


class Post(BaseModel):
    confirm: Literal[True]
    scheduled_at: str | None = Field(None, max_length=40)
    again: bool = False  # the owner saw that it looks like an earlier post and still wants it


def _open(id: int) -> dict:
    q = next(iter(repo.posts(id)), None)
    if not q:
        raise HTTPException(404, "That draft doesn't exist.")
    return q


@router.get("")
def all_():
    return repo.posts()


@router.put("/{id}")
def change(id: int, d: Draft):
    q = _open(id)
    if q["status"] in ("published", "scheduled"):
        raise HTTPException(409, f"It is already {q['status']}.")
    repo.update("publishing_queue", id, metadata=repo.J({**q["metadata"], **d.model_dump(exclude_none=True)}))
    return {"ok": True}


@router.post("/refresh")
def refresh(x_office_key: str = KEY):
    orchestrator.refresh_posts(x_office_key)
    return repo.posts()


@router.post("/{id}/publish")
def publish(id: int, d: Post, x_office_key: str = KEY):
    return orchestrator.publish(id, x_office_key, d.scheduled_at, d.again)


@router.post("/{id}/unschedule")
def unschedule(id: int, x_office_key: str = KEY):
    orchestrator.unschedule(id, x_office_key)
    return {"ok": True}


@router.post("/{id}/not-there")
def not_there(id: int):
    """The owner looked at the account: the unclear post isn't there, so it may be tried again."""
    q = _open(id)
    repo.update("publishing_queue", id, metadata=repo.J({**q["metadata"], "unsure": False}))
    return {"ok": True}
