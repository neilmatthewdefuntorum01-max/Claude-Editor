from ..ai.response_handler import NUM, STR, choice, many, obj
from ..database import repositories as repo
from ..core import post_calendar
from ..database.models import LIMITS, PLATFORMS
from .base_agent import BaseAgent
from .sachi import lined


class Tofu(BaseAgent):
    """SEO and Publishing Specialist: drafts only. Nothing here can post."""
    id = "tofu"
    skill = "publish"
    KIT = obj(title=STR, description=STR, keywords=many(STR), hashtags=many(STR), youtube=STR, facebook=STR, instagram=STR, tiktok=STR)
    steps = {"seo": (("script", "verify", "visuals", "assemble"), obj(**KIT["properties"], credits=STR)),
             "kit": (("watch", "captions", "versions", "thumbs"), obj(title=STR, keywords=many(STR), posts=many(obj(platform=STR, caption=NUM, why=STR, planned_at=STR))))}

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

    def kit(self, job):
        job.say("Preparing the posts")
        i = job.input
        ways = {p["platform"]: p for p in i["captions"]["platforms"]}
        r = job.ask(f"""Prepare the posts for “{i['watch']['title']}”. {i['watch']['summary']}
{chr(10).join(f"{p}:{chr(10)}" + chr(10).join(f"  {n}. {c}" for n, c in enumerate(w['captions'], 1)) + f"{chr(10)}  keywords: {', '.join(w['keywords'])}" for p, w in ways.items())}
title: for YouTube and Facebook, up to 70 characters, the main search words first, honest. keywords: 8 to 15 phrases people really type, from general to exact; invent no search numbers. posts: for each platform the number of its strongest caption, and why in one sentence.""",
                    obj(title=STR, keywords=many(STR), posts=many(obj(platform=choice(PLATFORMS), caption=NUM, why=STR))), effort="low", language=True).data
        pick = {p["platform"]: p for p in r["posts"]}
        files_ = {v["platform"]: v for v in i["versions"]["versions"]}
        posts = []
        for p, w in ways.items():
            n = pick.get(p, {}).get("caption", 1)
            n = n if 1 <= n <= len(w["captions"]) else 1
            texts = [f"{c}\n\n{' '.join(w['hashtags'])}".strip()[: LIMITS[p][1]] for c in w["captions"]]
            at = post_calendar.next_free(p)
            v = files_[p]
            shape = "wide" if v["width"] > v["height"] else "tall" if v["width"] < v["height"] else "square"
            repo.queue_post(job.pid, p, {"title": r["title"].strip()[:100] or i["watch"]["title"][:100], "description": texts[n - 1], "written": texts[n - 1], "options": texts, "tags": [k[:30] for k in r["keywords"][:15]], "privacy": "private", "page": "",
                                         "video": v["video"], "thumbnail": i["thumbs"]["concepts"][0]["files"][shape], "planned_at": at})
            posts.append({"platform": p, "caption": n, "why": pick.get(p, {}).get("why", ""), "planned_at": at})
        out = {"title": r["title"], "keywords": r["keywords"], "posts": posts}
        job.save("publishing-kit", "publishing_queue", "kit.json", out)
        planned = sum(bool(p["planned_at"]) for p in posts)
        job.say(f"{len(posts)} drafts ready" + (f", {planned} with a time from your calendar" if planned else ""))
        return out
