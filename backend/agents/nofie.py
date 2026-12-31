from ..ai import provider_manager
from ..ai.response_handler import STR, BusyError, many, obj
from ..integrations import web_search
from .base_agent import BaseAgent

PAGE = obj(title=STR, url=STR, text=STR)


class Nofie(BaseAgent):
    """Research Specialist: facts with the page each one comes from."""
    id = "nofie"
    skill = "research"
    ANSWER = obj(facts=many(obj(claim=STR, source_url=STR)), gaps=STR)
    steps = {"research": (("init",), obj(facts=many(obj(claim=STR, source_url=STR, source_title=STR)), gaps=STR, pages=many(PAGE)))}

    def research(self, job):
        brief = job.input["init"]
        want = f"""Subject: {job.project['description']}
Angle: {brief['angle']}
Questions:
{chr(10).join('- ' + q for q in brief['questions'])}
facts: 8 to 14 facts that answer them, most important first. claim: one checkable sentence with its names, dates and numbers. source_url: the exact address of the page it comes from. gaps: what you could not find, or empty."""
        if provider_manager.can_search(job.employee):
            job.say("Searching the web")
            r = job.ask(f"Research this on the web, with reputable sources.\n{want}", self.ANSWER, search=True)
            pages = [{**s, "text": ""} for s in r.sources]
        else:
            job.say("Reading Wikipedia")
            pages = web_search.search(brief["search"], job.language)
            if not pages:
                raise BusyError("Wikipedia has no page about this. Use a more exact name.")
            text = "\n\n".join(f"[{p['url']}] {p['title']}\n{p['text']}" for p in pages)
            r = job.ask(f"Use only these pages.\n\n{text}\n\n{want}", self.ANSWER)
        known = {p["url"].rstrip("/"): p for p in pages}
        # A source that was never opened is not a source.
        facts = [{"claim": f["claim"], "source_url": p["url"], "source_title": p["title"]} for f in r.data["facts"] if (p := known.get(f["source_url"].rstrip("/")))]
        if len(facts) < 3:
            raise BusyError(f"Only {len(facts)} facts came with a real source.")
        used = {f["source_url"] for f in facts}
        out = {"facts": facts, "gaps": r.data["gaps"], "pages": [p for p in pages if p["url"] in used]}
        job.save("research", "research", "research.json", out)
        job.say(f"Found {len(facts)} facts from {len(used)} source{'s' if len(used) > 1 else ''}")
        return out
