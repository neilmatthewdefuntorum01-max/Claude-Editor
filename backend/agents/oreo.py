import hashlib

from ..ai.response_handler import NUM, STR, BusyError, choice, many, obj
from ..integrations import image_generation as images
from ..storage import file_manager as files
from ..storage import media_manager as media
from .base_agent import BaseAgent


class Oreo(BaseAgent):
    """Creative Designer: a picture for each scene, and the thumbnail."""
    id = "oreo"
    skill = "design"
    PICTURE = obj(file=STR, kind=choice(["free", "generated", "card"]), credit=STR, link=STR)
    steps = {"visuals": (("script", "plan"), obj(scenes=many(PICTURE), thumbnail=STR, headline=STR)),
             "thumbs": (("intake", "watch"), obj(concepts=many(obj(headline=STR, idea=STR, frame=STR, place=STR, files=obj(wide=STR, tall=STR, square=STR)))))}

    def visuals(self, job):
        script, shots = job.input["script"], job.input["plan"]["shots"]
        scenes = script["scenes"]
        made = images.configured() and job.allowed("spend", f"Make {len(scenes)} pictures with your picture service. It charges your account for each one. Say no to use free pictures.")
        found = [[] for _ in scenes]
        if not made:
            for i, s in enumerate(scenes):
                job.check()
                job.say(f"Looking for pictures, scene {i + 1} of {len(scenes)}")
                try:
                    found[i] = images.find(s["query"])
                except BusyError as e:
                    job.say(f"No picture list for scene {i + 1}: {e}")
        job.say("Choosing the pictures")
        lists = "\n\n".join(f"Scene {i}. {s['narration']}\n" + ("\n".join(f"  {k}: {p['title'][:90]}" for k, p in enumerate(found[i - 1])) or "  (none found)") for i, s in enumerate(scenes, 1))
        pick = job.ask(f"""Choose the picture for each scene of “{script['title']}” by its title.
{lists}
picks: one number for each scene, in order: the picture that truly shows what the narration is about, or -1 when none does. Don't use one picture twice. headline: 2 to 4 strong words for the thumbnail, honest about the video. cover: the number of the scene whose picture suits the thumbnail best.""",
                       obj(picks=many({"type": "integer"}), headline=STR, cover={"type": "integer"}), effort="low", language=True).data
        hue = int(hashlib.md5(script["title"].encode()).hexdigest()[:2], 16)
        out = []
        for i, s in enumerate(scenes):
            job.check()
            job.say(f"Making the picture for scene {i + 1} of {len(scenes)}")
            out.append(self.generated(job, i, s, shots[i]) if made else self.free(job, i, found[i], pick["picks"][i] if i < len(pick["picks"]) else -1) or self.card(job, i, s, hue))
        cover = out[min(max(pick["cover"], 1), len(out)) - 1]
        if cover["kind"] == "card":
            cover = next((p for p in out if p["kind"] != "card"), cover)
        thumb = job.path("thumbnails", "thumbnail.jpg")
        media.thumbnail(files.inside(cover["file"]), pick["headline"], thumb)
        real = sum(p["kind"] != "card" for p in out)
        job.say(f"{real} pictures and {len(out) - real} title cards are ready")
        return {"scenes": out, "thumbnail": job.keep("thumbnail", thumb, headline=pick["headline"], credit=cover["credit"], link=cover["link"]), "headline": pick["headline"]}

    def free(self, job, i, found, pick):
        if not 0 <= pick < len(found):
            return None
        p = found[pick]
        try:
            data = images.download(p["id"])
        except BusyError:
            return None
        if not media.is_picture(data):
            return None
        to = job.path("images", f"scene-{i + 1:02}.jpg")
        media.fit(data, to, job.ratio)
        credit = f"“{p['title'][:90]}” by {p['author'][:60]}, {p['license']}"
        return {"file": job.keep("image", to, scene=i + 1, credit=credit, link=p["link"]), "kind": "free", "credit": credit, "link": p["link"]}

    def generated(self, job, i, s, shot):
        prompt = f"Flat 2D cartoon illustration, bold ink outlines, bright colours, no text. {shot['direction']} Subject: {s['query']}."
        # The same picture is never paid for twice: its name is its order.
        raw = job.path("images", f"made-{hashlib.md5(f'{prompt}{job.ratio}'.encode()).hexdigest()[:16]}.img")
        if not raw.exists():
            data = images.generate(prompt, job.ratio)
            if not media.is_picture(data):
                raise BusyError("The picture service sent something that isn't a picture.")
            files.write(raw, data)
        to = job.path("images", f"scene-{i + 1:02}.jpg")
        media.fit(raw.read_bytes(), to, job.ratio)
        return {"file": job.keep("image", to, scene=i + 1, credit="Made for this video"), "kind": "generated", "credit": "", "link": ""}

    def card(self, job, i, s, hue):
        to = job.path("images", f"scene-{i + 1:02}.jpg")
        media.card(s["caption"] or s["query"], to, job.ratio, hue + i * 9)
        return {"file": job.keep("image", to, scene=i + 1, credit="Title card"), "kind": "card", "credit": "", "link": ""}

    def thumbs(self, job):
        """Casper ranked the stills; Oreo looks at the best ones and designs three different thumbnails in every shape."""
        w, ranked = job.input["watch"], job.input["intake"]["frames"]
        good = [f for f in ranked if not f["problem"]] or ranked[:1]
        best: list[dict] = []
        gap = job.video["seconds"] * 1000 / 16
        for f in good:  # not eight times the same moment
            if len(best) < 8 and all(abs(f["ms"] - b["ms"]) > gap for b in best):
                best.append(f)
        job.say(f"Designing thumbnails from {len(best)} good stills")
        r = job.ask(f"""Design 3 clearly different thumbnails for “{w['title']}”. {w['summary']}
The pictures are Casper's sharpest and best lit stills, numbered from 1 to {len(best)}.
concepts: frame: the picture's number. headline: 2 to 4 strong words that are true of the video, or empty when the picture says it alone. place: where the words cover nothing important, no face above all. idea: one sentence about why it makes people look.""",
                    obj(concepts=many(obj(frame=NUM, headline=STR, place=choice(media.PLACES), idea=STR))), images=[media.small(files.inside(f["file"])) for f in best], language=True).data["concepts"][:3]
        if not r:
            raise BusyError("No thumbnail idea came back.")
        out = []
        for n, c in enumerate(r, 1):
            still = best[min(max(c["frame"], 1), len(best)) - 1]
            made = {}
            for key, ratio in media.SHAPES.items():
                job.check()
                to = job.path("thumbnails", f"concept-{n}-{key}.jpg")
                media.thumbnail(files.inside(still["file"]), c["headline"], to, ratio, c["place"])
                made[key] = job.keep("thumbnail", to, headline=c["headline"], ratio=ratio, concept=n, still=still["file"], place=c["place"])
            out.append({"headline": c["headline"], "idea": c["idea"], "frame": still["file"], "place": c["place"], "files": made})
        job.say(f"{len(out)} thumbnail concepts, each in 3 shapes")
        return {"concepts": out}
