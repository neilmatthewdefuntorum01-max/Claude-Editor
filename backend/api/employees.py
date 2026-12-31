from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..agents.agent_registry import AGENTS
from ..database import repositories as repo

router = APIRouter(prefix="/employees")


class Brain(BaseModel):
    provider: Literal["", "claude", "openrouter", "gemini", "openai"]
    model: str = Field("", max_length=100, pattern=r"^[A-Za-z0-9._:/-]*$")


@router.get("")
def all_():
    return [{**e, "skills": AGENTS[e["id"]].skills, "folders": AGENTS[e["id"]].folders} for e in repo.employees()]


@router.put("/{id}")
def change(id: str, d: Brain):
    if id not in AGENTS:
        raise HTTPException(404, "Nobody here has that name.")
    repo.update("employees", id, provider=d.provider, model=d.model if d.provider else "")
    return {"ok": True}
