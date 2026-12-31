import shutil

from ..ai.response_handler import STR, BusyError, many, obj
from ..integrations import ffmpeg_engine
from ..storage import file_manager as files
from ..storage import media_manager as media
from .base_agent import BaseAgent

NUM = {"type": "integer"}


class Casper(BaseAgent):
    """Video Editor: the real video file, made by FFmpeg and measured afterwards."""
    id = "casper"
    skill = "edit"
    steps = {"assemble": (("script", "plan", "visuals", "audio"), obj(video=STR, subtitles=STR, seconds=NUM, width=NUM, height=NUM, scene_seconds=many(STR)))}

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
