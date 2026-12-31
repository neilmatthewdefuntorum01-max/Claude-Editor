from ..ai.response_handler import STR, BusyError, many, obj
from .base_agent import BaseAgent


class Cloudy(BaseAgent):
    """Scriptwriter."""
    id = "cloudy"
    skill = "write"
    SCRIPT = obj(title=STR, scenes=many(obj(narration=STR, caption=STR, query=STR)))
    steps = {"script": (("init", "verify"), SCRIPT)}

    def script(self, job):
        job.say("Rewriting the script" if job.note else "Writing the script")
        seconds = job.options["seconds"]
        n = max(5, round(seconds / 7))
        b = job.input["init"]
        facts = "\n".join(f"[{f['status']}] {f['claim']}" for f in job.input["verify"]["facts"] if f["status"] != "rejected")
        r = job.ask(f"""Write the script of a 2D documentary animation: {n} scenes, about {round(seconds * 2.3)} spoken words in total.
Angle: {b['angle']}. Audience: {b['audience']}.
Use only these facts. Word an [uncertain] fact as uncertain.
{facts}
The first scene hooks with the most surprising true thing; every scene leads to the next; the last one pays the hook off. No “in this video”, no “follow for more”.
narration: 1 to 3 short spoken sentences, only the words that are said. caption: 1 to 6 words shown on the screen. query: 2 to 4 English words to find a photo of the real thing, person or place in that scene.""", self.SCRIPT, language=True).data
        r["scenes"] = [{k: v.strip() for k, v in s.items()} for s in r["scenes"] if s["narration"].strip()][:40]
        if len(r["scenes"]) < 3:
            raise BusyError("The script came back too short.")
        job.save("script", "scripts", "script.md", f"# {r['title']}\n\n" + "\n\n".join(f"{i}. **{s['caption']}**\n\n   {s['narration']}" for i, s in enumerate(r["scenes"], 1)))
        job.say(f"“{r['title']}”, {len(r['scenes'])} scenes")
        return r
