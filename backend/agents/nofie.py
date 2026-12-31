from ..ai import provider_manager
from ..ai.response_handler import NUM, STR, BusyError, many, obj
from ..integrations import web_search
from ..storage import file_manager as files
from ..storage import media_manager as media
from .base_agent import BaseAgent

PAGE = obj(title=STR, url=STR, text=STR)


class Nofie(BaseAgent):
    """Research Specialist: facts with the page each one comes from."""
    id = "nofie"
    skill = "research"
    ANSWER = obj(facts=many(obj(claim=STR, source_url=STR)), gaps=STR)
    steps = {"research": (("init",), obj(facts=many(obj(claim=STR, source_url=STR, source_title=STR)), gaps=STR, pages=many(PAGE))),
             "watch": (("intake", "listen"), obj(title=STR, summary=STR, topic=STR, on_screen=STR, moments=many(obj(second=NUM, what=STR)), claims=many(STR)))}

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

    def watch(self, job):
        """What the owner's video is about, from its own pictures and words."""
        v, words = job.video, job.input["listen"]["words"]
        stills = sorted([f for f in job.input["intake"]["frames"] if f["problem"] != "empty"][:12] or job.input["intake"]["frames"][:4], key=lambda f: f["ms"])
        job.say(f"Watching the video: {len(stills)} pictures and {len(words.split())} words")
        note = job.options.get("note")
        r = job.ask(f"""These {len(stills)} pictures come from one video of {round(v['seconds'])} seconds, in order, at: {', '.join(f"{f['ms'] / 1000:.0f} s" for f in stills)}.
File name: {job.project['name']}
{f"The owner says: {note}" if note else "The owner added no explanation."}
{f"What is said in it:{chr(10)}<words>{chr(10)}{words[:12000]}{chr(10)}</words>" if words else "The words were not written down, so judge from the pictures and don't guess what is said."}
title: a working title. summary: 2 to 4 sentences about what really happens. topic: the subject in a few words. on_screen: text that can be read in the pictures, or empty. moments: up to 8 important moments. claims: statements in the words or on the screen that could be true or false, such as prices, dates, results and facts, at most 8; an empty list when there are none. When you can't tell something, say so.""",
                    self.steps["watch"][1], images=[media.small(files.inside(f["file"])) for f in stills], language=True).data
        r["claims"] = r["claims"][:8]
        job.save("analysis", "research", "video.json", r)
        job.say(f"It is about {r['topic'][:120]}")
        return r
