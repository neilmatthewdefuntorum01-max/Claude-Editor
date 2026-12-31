import hashlib

from ..ai.response_handler import BOOL, STR, BrainError, BusyError, many, obj
from ..config import secret
from ..integrations import ffmpeg_engine, text_to_speech
from ..storage import file_manager as files
from .base_agent import BaseAgent


class Bitong(BaseAgent):
    """Audio Sound Engineer: one recording for each scene, each checked by playing it through."""
    id = "bitong"
    skill = "sound"
    steps = {"audio": (("script",), obj(recorded=BOOL, reason=STR, lines=many(STR)))}

    def audio(self, job):
        scenes = job.input["script"]["scenes"]
        if not text_to_speech.configured():
            why = "Narration requires configuration: put ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env, or record it yourself in the studio."
            job.say(why)
            return {"recorded": False, "reason": why, "lines": []}
        voice = secret("ELEVENLABS_VOICE_ID")
        paths = [job.path("audio", f"{hashlib.md5(f'{text_to_speech.MODEL}{voice}{s['narration']}'.encode()).hexdigest()[:16]}.mp3") for s in scenes]
        letters = sum(len(s["narration"]) for s, p in zip(scenes, paths) if not p.exists())
        if letters and not job.allowed("spend", f"Record the narration with ElevenLabs: {letters:,} characters from your plan. Say no to make the video without a voice."):
            return {"recorded": False, "reason": "You chose no recorded voice.", "lines": []}
        lines = []
        for i, (s, p) in enumerate(zip(scenes, paths), 1):
            job.check()
            if not p.exists():  # a line already paid for is used again
                job.say(f"Recording scene {i} of {len(scenes)}")
                files.write(p, text_to_speech.speak(s["narration"]))
            try:
                seconds = ffmpeg_engine.probe(p)["seconds"]
            except BrainError as e:
                p.unlink(missing_ok=True)
                raise BusyError(f"The recording of scene {i} was broken.") from e
            lines.append(job.keep("audio", p, scene=i, seconds=seconds))
        job.say(f"All {len(lines)} scenes have a voice")
        return {"recorded": True, "reason": "", "lines": lines}
