from ..ai.response_handler import STR, many, obj
from ..database import repositories as repo
from .base_agent import BaseAgent
from .sachi import lined


class Tofu(BaseAgent):
    """SEO and Publishing Specialist: drafts only. Nothing here can post."""
    id = "tofu"
    skill = "publish"
    KIT = obj(title=STR, description=STR, keywords=many(STR), hashtags=many(STR), youtube=STR, facebook=STR, instagram=STR, tiktok=STR)
    steps = {"seo": (("script", "verify", "visuals", "assemble"), obj(**KIT["properties"], credits=STR))}

    def seo(self, job):
        job.say("Writing the titles, keywords and captions")
        s = job.input["script"]
        r = job.ask(f"""Prepare the publishing kit of this video. It is a draft for the owner.
“{s['title']}”
{lined(s['scenes'])}
title: up to 70 characters, the main search words first. description: 2 or 3 sentences. keywords: 8 to 15 phrases people really type, from general to exact; invent no search numbers. hashtags: 4 to 6, each starting with #. youtube, facebook, instagram, tiktok: the post text in each platform's own manner, without the hashtags.""", self.KIT, language=True).data
        r["hashtags"] = [f"#{h.lstrip('#').replace(' ', '')}" for h in r["hashtags"]][:6]
        sources = dict.fromkeys(f["source_url"] for f in job.input["verify"]["facts"] if f["status"] != "rejected")
        pictures = [f"{p['credit']} {p['link']}".strip() for p in job.input["visuals"]["scenes"] if p["credit"]]
        r["credits"] = "\n".join([*(["Sources:", *sources] if sources else []), *(["Pictures (cropped):", *pictures] if pictures else [])])
        for p in job.options["platforms"]:
            text = f"{r[p]}\n\n{' '.join(r['hashtags'])}\n\n{r['credits']}"
            repo.queue_post(job.pid, p, {"title": r["title"][:100], "description": text[:4900], "tags": r["keywords"][:15], "privacy": "private", "page": ""})
        job.save("publishing-kit", "publishing_queue", "kit.json", r)
        job.say(f"Drafts are ready for {len(job.options['platforms'])} platform{'s' if len(job.options['platforms']) != 1 else ''}")
        return r
