import hashlib

from ..ai.response_handler import BOOL, STR, BrainError, BusyError, choice, many, obj
from ..config import secret
from ..integrations import ffmpeg_engine, text_to_speech
from ..storage import file_manager as files
from .base_agent import BaseAgent


class Bitong(BaseAgent):
    """Audio Sound Engineer: one recording for each scene, each checked by playing it through."""
    id = "bitong"
    skill = "sound"
    steps = {"audio": (("script",), obj(recorded=BOOL, reason=STR, lines=many(STR))),
             "listen": (("intake",), obj(words=STR, source=choice(["given", "transcribed", "none"]), loudness=STR))}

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

    def listen(self, job):
        v = job.video
        if not v["sound"]:
            job.say("This video has no sound")
            return {"words": job.options.get("words", ""), "source": "given" if job.options.get("words") else "none", "loudness": "No sound"}
        job.say("Measuring the sound")
        folder = job.path("audio", "speech.mp3")
        lufs = ffmpeg_engine.loudness(files.inside(v["file"]), folder.parent, job.check)
        loud = "Silent" if lufs is None else f"{lufs:g} LUFS, {'good' if -17 <= lufs <= -11 else 'too quiet, raised to -14 in the versions' if lufs < -17 else 'too loud, lowered to -14 in the versions'}"
        words, source = job.options.get("words", ""), "given"
        if not words:
            source = "none"
            minutes = max(1, round(v["seconds"] / 60))
            if lufs is not None and secret("ELEVENLABS_API_KEY") and job.allowed("spend", f"Write down what the video says with ElevenLabs: about {minutes} minute{'s' if minutes > 1 else ''} from your plan. Say no to go on without the words."):
                job.say("Writing down what the video says")
                if not folder.exists():
                    ffmpeg_engine.speech(files.inside(v["file"]), folder, job.check)
                words = text_to_speech.write_down(folder.read_bytes())[:20000]
                source = "transcribed" if words else "none"
        job.say(f"Sound: {loud}. {len(words.split())} words" if words else f"Sound: {loud}. No words are written down")
        return {"words": words, "source": source, "loudness": loud}
