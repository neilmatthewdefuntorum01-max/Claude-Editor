import shutil

from ..ai.response_handler import NUM, STR, BusyError, many, obj
from ..integrations import ffmpeg_engine
from ..storage import file_manager as files
from ..storage import media_manager as media
from .base_agent import BaseAgent


STILLS = 24


class Casper(BaseAgent):
    """Video Editor: the real video file, made by FFmpeg and measured afterwards."""
    id = "casper"
    skill = "edit"
    steps = {"assemble": (("script", "plan", "visuals", "audio"), obj(video=STR, subtitles=STR, seconds=NUM, width=NUM, height=NUM, scene_seconds=many(STR))),
             "intake": ((), obj(preview=STR, frames=many(obj(file=STR, ms=NUM, score=NUM, problem=STR)))),
             "versions": (("reuse",), obj(versions=many(obj(platform=STR, video=STR, seconds=NUM, width=NUM, height=NUM, bytes=NUM))))}

    def assemble(self, job):
        scenes, shots = job.input["script"]["scenes"], job.input["plan"]["shots"]
        pictures, voices = job.input["visuals"]["scenes"], job.input["audio"]["lines"]
        work = job.path("videos", "work")
        shutil.rmtree(work, ignore_errors=True)
        work.mkdir()
        times, parts = [], []
        try:
            for i, s in enumerate(scenes):
                job.check()
                job.say(f"Editing scene {i + 1} of {len(scenes)}")
                voice = files.inside(voices[i]) if voices else None
                seconds = ffmpeg_engine.probe(voice)["seconds"] + 0.4 if voice else max(2.5, len(s["narration"].split()) / 2.4 + 0.6)
                # Without a voice the viewer has to read the story itself.
                words = s["caption"] if voice else s["narration"]
                cap = work / f"cap{i}.png" if words and (voices or pictures[i]["kind"] != "card" or words != s["caption"]) else None
                if cap:
                    media.caption(words, cap, job.ratio)
                parts.append(f"s{i}.mp4")
                ffmpeg_engine.scene(work, parts[-1], files.inside(pictures[i]["file"]), cap, voice, seconds, shots[i]["move"], job.ratio, job.check)
                times.append(round(seconds * ffmpeg_engine.FPS) / ffmpeg_engine.FPS)
            job.say("Joining the scenes")
            ffmpeg_engine.join(work, parts, work / "final.mp4", job.check)
            real = ffmpeg_engine.probe(work / "final.mp4")
            if (real["width"], real["height"]) != media.SIZES[job.ratio] or not real["sound"] or abs(real["seconds"] - sum(times)) > 1.5:
                raise BusyError(f"The finished video failed its check: {real}")
            out = job.path("exports", "documentary.mp4")
            job.check()
            shutil.move(work / "final.mp4", out)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        srt = job.save("subtitles", "exports", "documentary.srt", ffmpeg_engine.srt([(t, s["narration"]) for t, s in zip(times, scenes)]))
        job.say(f"The video is ready: {round(real['seconds'])} seconds")
        return {"video": job.keep("video", out, **real), "subtitles": srt, "seconds": round(real["seconds"]), "width": real["width"], "height": real["height"], "scene_seconds": [f"{t:.2f}" for t in times]}

    def intake(self, job):
        """The owner's own video: a light preview, and stills from all over it, measured and ranked."""
        v = job.video
        source = files.inside(v["file"])
        job.say("Making a preview")
        out = job.path("videos", "preview.mp4")
        ffmpeg_engine.preview(source, out, job.check)
        n = min(STILLS, max(6, round(v["seconds"] * 2)))
        frames = []
        for i in range(n):
            if i % 6 == 0:
                job.say(f"Taking stills, {i} of {n}")
            at = v["seconds"] * (i + 0.5) / n
            still = job.path("videos", f"still-{i + 1:02}.jpg")
            still.unlink(missing_ok=True)
            if ffmpeg_engine.frame(source, still, at, job.check):
                frames.append({"file": files.relative(still), "ms": round(at * 1000), **media.judge(still)})
        if not frames:
            raise BusyError("No picture could be taken from the video.")
        frames.sort(key=lambda f: -f["score"])
        for f in frames:
            job.keep("still", files.inside(f["file"]), second=f["ms"] / 1000, score=f["score"], problem=f["problem"])
        bad = sum(bool(f["problem"]) for f in frames)
        job.say(f"{len(frames)} stills ranked, {bad} blurry or badly lit")
        return {"preview": job.keep("preview", out), "frames": frames}

    def versions(self, job):
        """One file for each different cut Bruno asked for, measured afterwards."""
        v = job.video
        made, out = {}, []
        for p in job.input["reuse"]["versions"]:
            cut = (p["ratio"], p["fit"], p["start_ms"], p["end_ms"])
            if cut not in made:
                job.say(f"Making version {len(made) + 1}: {p['ratio']}")
                to = job.path("exports", f"version-{len(made) + 1}.mp4")
                part = to.with_name("part.mp4")
                try:
                    ffmpeg_engine.version(files.inside(v["file"]), part, p["start_ms"] / 1000, p["end_ms"] / 1000, p["ratio"], p["fit"], v["sound"], job.check)
                    real = ffmpeg_engine.probe(part)
                    if abs(real["seconds"] - (p["end_ms"] - p["start_ms"]) / 1000) > 1.5 or p["ratio"] != "original" and (real["width"], real["height"]) != media.SIZES[p["ratio"]]:
                        raise BusyError(f"The new version failed its check: {real}")
                    job.check()
                    part.replace(to)
                finally:
                    part.unlink(missing_ok=True)
                size = to.stat().st_size
                made[cut] = {"video": job.keep("version", to, **real, bytes=size), "seconds": round(real["seconds"]), "width": real["width"], "height": real["height"], "bytes": size}
            out.append({"platform": p["platform"], **made[cut]})
        job.say(f"{len(made)} version{'s are' if len(made) > 1 else ' is'} ready")
        return {"versions": out}
