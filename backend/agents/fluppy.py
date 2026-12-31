from ..ai.response_handler import STR, many, obj
from ..database import repositories as repo
from .base_agent import BaseAgent


class Fluppy(BaseAgent):
    """Analytics Specialist: measured numbers first, then advice about them."""
    id = "fluppy"
    skill = "analyse"
    steps = {"analysis": (("verify", "script", "visuals", "audio", "assemble", "seo"), obj(numbers=many(STR), suggestions=many(STR)))}

    def analysis(self, job):
        job.say("Measuring the video")
        i = job.input
        words = [len(s["narration"].split()) for s in i["script"]["scenes"]]
        secs = [float(x) for x in i["assemble"]["scene_seconds"]]
        slow = max(range(len(secs)), key=secs.__getitem__)
        facts = [f["status"] for f in i["verify"]["facts"]]
        use = repo.one("SELECT coalesce(sum(input_tokens+output_tokens),0) tokens, sum(estimated_cost) usd, count(*) calls, count(estimated_cost) priced FROM ai_usage WHERE project_id=?", job.pid)
        numbers = [f"Length: {i['assemble']['seconds']} seconds in {len(secs)} scenes", f"Pace: {round(sum(words) / (sum(secs) / 60))} words a minute", f"The hook takes {secs[0]:.1f} seconds",
                   f"Longest scene: {slow + 1}, {secs[slow]:.1f} seconds", f"Facts: {facts.count('confirmed')} confirmed, {facts.count('uncertain')} uncertain, {facts.count('rejected')} rejected",
                   f"Pictures: {sum(p['kind'] != 'card' for p in i['visuals']['scenes'])} of {len(secs)} scenes", f"Title: {len(i['seo']['title'])} characters",
                   f"AI so far: {use['calls']} calls, {use['tokens']:,} tokens" + (f", about ${use['usd']:.3f}" if use["priced"] == use["calls"] else ", price unknown")]
        r = job.ask(f"""These numbers were measured on the finished video “{i['script']['title']}”. It has not been posted, so there are no views yet.
{chr(10).join(numbers)}
First line: {i['script']['scenes'][0]['narration']}
suggestions: 2 to 4 concrete changes these numbers support, one sentence each. Mention no number that isn't above, and predict no views.""", obj(suggestions=many(STR)), effort="low").data
        out = {"numbers": numbers, "suggestions": r["suggestions"]}
        job.save("analysis", "exports", "analysis.json", out)
        job.say("The numbers are ready")
        return out
