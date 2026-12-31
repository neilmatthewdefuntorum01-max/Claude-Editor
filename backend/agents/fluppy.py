from ..ai.response_handler import STR, many, obj
from ..core import performance
from ..database import repositories as repo
from .base_agent import BaseAgent


class Fluppy(BaseAgent):
    """Analytics Specialist: measured numbers first, then advice about them."""
    id = "fluppy"
    skill = "analyse"
    steps = {"analysis": (("verify", "script", "visuals", "audio", "assemble", "seo"), obj(numbers=many(STR), suggestions=many(STR))), "advice": (("intake", "listen", "watch", "versions", "kit"), obj(numbers=many(STR), suggestions=many(STR)))}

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

    def advice(self, job):
        job.say("Comparing with your earlier posts")
        i, v = job.input, job.video
        frames = i["intake"]["frames"]
        numbers = [f"The original: {v['seconds']:g} seconds, {v['width']}×{v['height']}, {v['bytes'] / 1e6:.1f} MB", f"Sound: {i['listen']['loudness']}", f"Stills: {sum(not f['problem'] for f in frames)} of {len(frames)} are sharp and well lit",
                   *(f"{x['platform']}: {x['seconds']} seconds, {x['width']}×{x['height']}, {x['bytes'] / 1e6:.1f} MB" for x in i["versions"]["versions"])]
        words = len(i["listen"]["words"].split())
        if words:
            numbers.append(f"Pace: {round(words / (v['seconds'] / 60))} words a minute")
        past = performance.lines(12)
        r = job.ask(f"""The owner's video “{i['watch']['title']}” is ready but not posted, so it has no views yet. Measured:
{chr(10).join(numbers)}
{"Real numbers of the owner's earlier posts:" + chr(10) + chr(10).join(past) if past else "No numbers of earlier posts are known, so don't compare with any."}
suggestions: 2 to 4 concrete things these numbers support, one sentence each. Mention no number that isn't above, and predict no views.""", obj(suggestions=many(STR)), effort="low").data
        out = {"numbers": numbers + ([f"Compared with {len(past)} earlier posts"] if past else ["No earlier posts to compare with yet"]), "suggestions": r["suggestions"]}
        job.save("advice", "exports", "advice.json", out)
        return out
