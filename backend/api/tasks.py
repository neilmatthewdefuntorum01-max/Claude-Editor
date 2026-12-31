from fastapi import APIRouter

from ..core.workflow_engine import FLOWS
from ..database import repositories as repo

router = APIRouter()


@router.get("/tasks")
def all_():
    return repo.tasks()


@router.get("/workflows")
def flows():
    return FLOWS


@router.get("/assets")
def assets():
    return repo.assets()
