from ..ai.response_handler import NUM, STR, BusyError, choice, many, obj
from ..config import read
from ..database.models import LIMITS, PLATFORMS, RATIOS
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
    steps = {"plan": (("script",), obj(shots=many(SHOT))),
             "reuse": (("watch", "listen"), obj(versions=many(obj(platform=choice(PLATFORMS), ratio=choice(["original", *RATIOS]), fit=choice(["blur", "crop"]), start_ms=NUM, end_ms=NUM, reason=STR))))}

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

    def reuse(self, job):
        job.say("Planning a version for each platform")
        v, w, platforms = job.video, job.input["watch"], job.options["platforms"]
        whole = int(v["seconds"] * 1000)
        r = job.ask(f"""Plan how the owner's video is used again, one version for each of: {', '.join(platforms)}.
The video: {v['width']}x{v['height']}, closest to {v['ratio']}, {whole} ms long. {w['summary']}
Moments: {'; '.join(f"{m['second']} s {m['what']}" for m in w['moments']) or 'none noted'}
Words: {job.input['listen']['words'][:3000] or 'not written down'}
ratio: “original” unless another shape clearly suits the platform better; Reels and TikTok are watched as 9:16. fit: “blur” keeps the whole picture on a soft background, “crop” fills the shape and loses the sides; choose crop only when nothing important is at the edges. start_ms, end_ms: 0 and {whole} for the whole video; cut only a dead start or end, never a sentence. reason: one sentence.""", self.steps["reuse"][1], effort="low").data
        by = {x["platform"]: x for x in r["versions"]}
        if set(platforms) - set(by):
            raise BusyError("The plan doesn't cover every platform.")
        out = []
        for p in platforms:
            x = by[p]
            if not 0 <= x["start_ms"] < x["end_ms"] <= whole or x["end_ms"] - x["start_ms"] < min(3000, whole):
                x |= {"start_ms": 0, "end_ms": whole}
            x["end_ms"] = min(x["end_ms"], x["start_ms"] + LIMITS[p][0] * 1000)
            out.append(x)
        job.save("plan", "projects", "repurposing-plan.json", out)
        return {"versions": out}
