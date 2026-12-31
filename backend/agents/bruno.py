from ..ai.response_handler import STR, BusyError, choice, many, obj
from ..config import read
from ..integrations.ffmpeg_engine import MOVES
from .base_agent import BaseAgent
from .sachi import lined

WORDS = read("shots")  # what the office's 2D animation engine can draw
ONE = {k: choice(v) for k, v in WORDS.items()}


class Bruno(BaseAgent):
    """Video Production Director: one instruction for each scene, in the words the animation engine understands."""
    id = "bruno"
    skill = "direct"
    SHOT = obj(set=ONE["set"], sky=ONE["sky"], cast=many(obj(who=ONE["who"], act=ONE["act"], mood=ONE["mood"])), vehicle=ONE["vehicle"], effect=ONE["effect"], camera=ONE["camera"], move=choice(MOVES), direction=STR)
    steps = {"plan": (("script",), obj(shots=many(SHOT)))}

    def plan(self, job):
        job.say("Planning every shot")
        s = job.input["script"]
        r = job.ask(f"""Give the production instructions for “{s['title']}”, exactly one shot for each scene, in order.
{lined(s['scenes'])}
{chr(10).join(f"{k}: {', '.join(f'{a} ({b})' for a, b in v.items())}" for k, v in WORDS.items())}
cast: 1 to 3 different characters, the main one first; the same person is the same character in every scene. vehicle: only when the narration calls for it, otherwise none. move: how the camera crosses a still picture of this scene, not twice the same in a row. direction: one sentence, what we see happen.""", self.steps["plan"][1]).data
        if len(r["shots"]) != len(s["scenes"]) or not all(x["cast"] for x in r["shots"]):
            raise BusyError("The plan doesn't cover every scene.")
        job.save("plan", "projects", "production-plan.json", r)
        job.say(f"{len(r['shots'])} shots planned")
        return r
