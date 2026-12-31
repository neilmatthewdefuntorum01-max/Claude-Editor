from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..core import orchestrator
from ..database import repositories as repo

router = APIRouter(prefix="/approvals")


class Answer(BaseModel):
    approve: bool
    note: str = Field("", max_length=2000)
    step: str = Field("", max_length=40)


@router.get("")
def all_():
    return repo.approvals()


@router.post("/{id}")
def decide(id: int, d: Answer):
    orchestrator.decide(id, d.approve, d.note.strip(), d.step)
    return {"ok": True}
