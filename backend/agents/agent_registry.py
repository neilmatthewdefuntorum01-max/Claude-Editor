"""Who works here and what each one is good at. Sachi assigns from this list."""
from .base_agent import BaseAgent
from .bitong import Bitong
from .bruno import Bruno
from .casper import Casper
from .cloudy import Cloudy
from .cooper import Cooper
from .fluppy import Fluppy
from .nofie import Nofie
from .oreo import Oreo
from .sachi import Sachi
from .tofu import Tofu

AGENTS: dict[str, BaseAgent] = {c.id: c() for c in (Sachi, Nofie, Cloudy, Bruno, Oreo, Tofu, Bitong, Casper, Cooper, Fluppy)}
OWNER = {a.skill: a for a in AGENTS.values()}


def able(skill: str, tried=()) -> list[str]:
    """Everyone who can do this work, the best first, without those who already failed at it."""
    return sorted((id for id, a in AGENTS.items() if a.skills.get(skill) and id not in tried), key=lambda id: -AGENTS[id].skills[skill])
