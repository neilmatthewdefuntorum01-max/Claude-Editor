"""What every employee can do. An agent class adds its own steps; its name, prompt, skills and folders come from config/agents.json."""
import json

from ..ai import prompt_manager, provider_manager
from ..ai.response_handler import BusyError, matches
from ..config import read
from ..database import repositories as repo
from ..storage import file_manager as files

PROFILES = read("agents")


class NeedsApproval(Exception):
    """The step stops here until the owner answers."""

    def __init__(self, kind: str, detail: str):
        super().__init__(detail)
        self.kind, self.detail = kind, detail


class Redo(Exception):
    """The work goes back to an earlier step, with a reason."""

    def __init__(self, step: str, note: str):
        super().__init__(note)
        self.step, self.note = step, note


class Job:
    """One task on somebody's desk: what it may read, say, spend and save."""

    def __init__(self, project: dict, task: dict, employee: dict, owner: "BaseAgent", hooks):
        self.project, self.task, self.employee, self.owner, self.hooks = project, task, employee, owner, hooks
        self.pid, self.options, self.note = project["id"], project["options"], task["note"]
        self.ratio, self.language = self.options["ratio"], self.options["language"]
        self.input: dict = {}

    @property
    def video(self) -> dict:
        """The owner's own video: its measurements, and where the office's copy is."""
        a = next(a for a in repo.assets(self.pid) if a["asset_type"] == "original")
        return {**a["metadata"], "file": a["file_path"]}

    def say(self, text: str) -> None:
        self.hooks.say(self, text)

    def status(self, word: str) -> None:
        self.hooks.status(self.employee["id"], word)

    def check(self) -> None:
        """Raises when the project was cancelled, so a long step stops soon."""
        self.hooks.check(self)

    def ask(self, prompt: str, schema: dict, *, search: bool = False, effort: str = "medium", language: bool = False, images=()):
        self.check()
        cover = self.owner.name if self.owner.id != self.employee["id"] else ""
        if self.note:
            prompt += f"\n\nThe last version was sent back. Do this: {self.note}"
        r = provider_manager.ask(self.employee, prompt_manager.system(self.employee, self.language if language else "", cover), prompt, project_id=self.pid, schema=schema, web_search=search, effort=effort, images=tuple(images))
        self.check()
        return r

    def allowed(self, kind: str, detail: str) -> bool:
        """The owner's answer about spending. Stops the step when nobody has answered yet."""
        a = repo.answer(self.task["id"], kind)
        if not a:
            raise NeedsApproval(kind, detail)
        return a == "approved"

    def path(self, folder: str, name: str):
        return files.place(self.employee["id"], self.pid, folder, name)

    def keep(self, kind: str, path, **meta) -> str:
        self.check()
        rel = files.relative(path)
        repo.add_asset(self.pid, kind, rel, meta)
        return rel

    def save(self, kind: str, folder: str, name: str, data, **meta) -> str:
        return self.keep(kind, files.write(self.path(folder, name), data if isinstance(data, (str, bytes)) else json.dumps(data, ensure_ascii=False, indent=1)), **meta)


class BaseAgent:
    """id: the key in config/agents.json. skill: the work this class owns. steps: {step: (steps it reads, shape of its result)}."""
    id = ""
    skill = ""
    steps: dict[str, tuple[tuple[str, ...], dict]] = {}

    def __init__(self):
        p = PROFILES[self.id]
        self.name, self.role, self.skills, self.folders, self.working = p["name"], p["role"], p["skills"], p["folders"], p["working"]

    def run(self, job: Job) -> dict:
        """Reads the input, does the step, and refuses a result in the wrong shape."""
        step = job.task["step"]
        needs, shape = self.steps[step]
        for s in needs:
            t = repo.task_of(job.pid, s)
            if not t or t["output_data"] is None:
                raise BusyError(f"The result of “{s}” is missing.")
            job.input[s] = t["output_data"]
        out = getattr(self, step)(job)
        if not matches(out, shape):
            raise BusyError("The result was incomplete.")
        return out
