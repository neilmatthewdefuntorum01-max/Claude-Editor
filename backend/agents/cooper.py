from ..ai import provider_manager
from ..ai.response_handler import STR, BrainError, BusyError, choice, many, obj
from .base_agent import BaseAgent
from .sachi import lined

STATES = ("confirmed", "uncertain", "rejected")


class Cooper(BaseAgent):
    """Fact Checker: the research before the script, and the script after it."""
    id = "cooper"
    skill = "verify"
    FACT = obj(claim=STR, status=choice(STATES), reason=STR, source_url=STR, source_title=STR)
    steps = {"verify": (("research",), obj(facts=many(FACT))), "script_check": (("verify", "script"), obj(problems=many(obj(scene={"type": "integer"}, problem=STR))))}

    def verify(self, job):
        r = job.input["research"]
        search = provider_manager.can_search(job.employee)
        job.say("Checking each fact against its source")
        text = "" if search else "\n\n".join(f"[{p['url']}]\n{p['text']}" for p in r["pages"])
        a = job.ask(f"""Check every fact, in this order. {'Search the web and look for a second, independent source.' if search else 'Compare it word for word with the page it names.'}
{chr(10).join(f"{i}. {f['claim']} [{f['source_url']}]" for i, f in enumerate(r['facts'], 1))}
{text}
facts: one answer for each fact, in the same order. status: “confirmed” when a source clearly supports it, “uncertain” when sources disagree or support only a part, “rejected” when it is wrong or unsupported. claim: the fact, corrected when a detail was wrong. reason: one short sentence.""",
                    obj(facts=many(obj(status=choice(STATES), claim=STR, reason=STR))), search=search).data["facts"]
        if len(a) != len(r["facts"]):
            raise BusyError("Some facts were left unchecked.")
        out = {"facts": [{**x, "source_url": f["source_url"], "source_title": f["source_title"]} for x, f in zip(a, r["facts"])]}
        n = {s: sum(f["status"] == s for f in out["facts"]) for s in STATES}
        job.save("fact-check", "research", "facts.json", out, **n)
        if n["confirmed"] < 3:
            raise BrainError(f"Only {n['confirmed']} facts could be confirmed. Give the topic a more exact name, or send the research back with a note.")
        job.say(f"{n['confirmed']} confirmed, {n['uncertain']} uncertain, {n['rejected']} rejected")
        return out

    def script_check(self, job):
        job.say("Checking the script line by line")
        s, facts = job.input["script"], job.input["verify"]["facts"]
        a = job.ask(f"""Compare the script with the checked facts. Report only real problems: a name, date, number or claim that no fact supports, an uncertain fact told as certain, or a changed meaning.
Facts:
{chr(10).join(f"[{f['status']}] {f['claim']}" for f in facts if f['status'] != 'rejected')}
Script:
{lined(s['scenes'])}
problems: one entry for each problem, with the scene's number. An empty list when everything is supported.""", self.steps["script_check"][1]).data
        a["problems"] = [p for p in a["problems"] if 1 <= p["scene"] <= len(s["scenes"])]
        job.say(f"{len(a['problems'])} problems found" if a["problems"] else "Every line is supported")
        return a
