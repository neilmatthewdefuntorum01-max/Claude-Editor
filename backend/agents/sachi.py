from ..ai.response_handler import BOOL, STR, choice, many, obj
from .base_agent import BaseAgent, Redo


def lined(scenes: list[dict]) -> str:
    return "\n".join(f"{i}. {s['narration']}" for i, s in enumerate(scenes, 1))


class Sachi(BaseAgent):
    """Bot Manager: the brief, the script review, and the final report."""
    id = "sachi"
    skill = "manage"
    BRIEF = obj(title=STR, angle=STR, audience=STR, questions=many(STR), search=many(STR))
    REVIEW = obj(verdict=choice(["ready", "revise"]), strengths=STR, changes=STR)
    REPORT = obj(summary=STR, concerns=many(STR), ready=BOOL)
    steps = {"init": ((), BRIEF), "review": (("init", "verify", "script", "script_check"), REVIEW), "final": (("init", "script", "script_check", "visuals", "audio", "assemble", "seo", "analysis"), REPORT),
             "wrap": (("watch", "listen", "versions", "thumbs", "kit", "check", "advice"), REPORT)}

    def init(self, job):
        job.say("Writing the brief for the team")
        return job.ask(f"""The owner wants a short 2D documentary animation of about {job.options['seconds']} seconds.
Their request: {job.project['description']}
Write the brief. title: a working title. angle: the one story or question the video follows. audience: who it is for. questions: 4 to 6 questions the research must answer. search: 3 short English search terms, the most exact name of the subject first.""", self.BRIEF, effort="low").data

    def review(self, job):
        job.say("Reviewing the script")
        script, bad = job.input["script"], job.input["script_check"]["problems"]
        found = "\n".join(f"Scene {p['scene']}: {p['problem']}" for p in bad) or "none"
        r = job.ask(f"""Review this script against the brief before the owner sees it.
Angle: {job.input['init']['angle']}
Script “{script['title']}”:
{lined(script['scenes'])}
Cooper's fact problems: {found}
verdict: “revise” when a fact problem is open, the first line doesn't hook, scenes repeat, or the ending is weak; otherwise “ready”. strengths: one sentence. changes: exactly what to change, scene by scene, or empty when ready.""", self.REVIEW).data
        if (r["verdict"] == "revise" or bad) and job.project["options"].get("revisions", 0) < 1:
            raise Redo("script", "\n".join(x for x in (r["changes"], found if bad else "") if x) or "Make it stronger.")
        return r

    def final(self, job):
        job.say("Checking everything for the final report")
        i, video = job.input, job.input["assemble"]
        real = [p for p in i["visuals"]["scenes"] if p["kind"] != "card"]
        state = f"""Video: {video['seconds']} s, {video['width']}x{video['height']}, made and played through without an error.
Narration: {'recorded for every scene' if i['audio']['recorded'] else 'NOT recorded. ' + i['audio']['reason']}
Pictures: {len(real)} of {len(i['visuals']['scenes'])} scenes have a picture, the others have a title card.
Open fact problems: {len(i['script_check']['problems'])}
Title for posting: {i['seo']['title']}
Fluppy's suggestions: {' '.join(i['analysis']['suggestions'])}"""
        r = job.ask(f"""Write the final report for the owner about “{i['script']['title']}”. Use only this:
{state}
summary: 2 or 3 sentences. concerns: what is unfinished or weak, or an empty list. ready: true only when nothing important is missing.""", self.REPORT, effort="low").data
        job.save("report", "exports", "final-report.md", f"# {i['script']['title']}\n\n{r['summary']}\n\n" + "".join(f"- {c}\n" for c in r["concerns"]) + f"\n## Measured\n\n{state}\n")
        return r

    def wrap(self, job):
        job.say("Checking everything for the final report")
        i = job.input
        state = f"""Versions: {'; '.join(f"{v['platform']} {v['seconds']} s {v['width']}x{v['height']}" for v in i['versions']['versions'])}, each played through without an error.
Words of the video: {'known' if i['listen']['words'] else 'NOT written down, so the captions follow the pictures and the owner\'s note only'}
Thumbnails: {len(i['thumbs']['concepts'])} concepts in 3 shapes
Title: {i['kit']['title']}
Planned times: {', '.join(f"{p['platform']} {p['planned_at'][:16] or 'none'}" for p in i['kit']['posts'])}
Claims: {', '.join(f"{f['claim']} ({f['status']})" for f in i['check']['facts']) or 'none'}
Things to look at: {'; '.join(f"{p['platform']}: {p['problem']}" for p in i['check']['problems']) or 'none'}
Fluppy's suggestions: {' '.join(i['advice']['suggestions'])}"""
        r = job.ask(f"""Write the final report for the owner about their video “{i['watch']['title']}”, which the team prepared for posting. Use only this:
{state}
summary: 2 or 3 sentences. concerns: what is unfinished, weak or needs their decision, or an empty list. ready: true only when nothing important stands in the way.""", self.REPORT, effort="low").data
        job.save("report", "exports", "final-report.md", f"# {i['watch']['title']}\n\n{r['summary']}\n\n" + "".join(f"- {c}\n" for c in r["concerns"]) + f"\n## Measured\n\n{state}\n")
        return r
