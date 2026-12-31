"""Narration from ElevenLabs. Called only after the owner approved the number of characters."""
import httpx

from ..ai.response_handler import BrainError, BusyError
from ..config import secret

MODEL = "eleven_multilingual_v2"


def configured() -> bool:
    return bool(secret("ELEVENLABS_API_KEY") and secret("ELEVENLABS_VOICE_ID"))


def speak(text: str) -> bytes:
    try:
        r = httpx.post(f"https://api.elevenlabs.io/v1/text-to-speech/{secret('ELEVENLABS_VOICE_ID')}", params={"output_format": "mp3_44100_128"},
                       headers={"xi-api-key": secret("ELEVENLABS_API_KEY")}, json={"text": text, "model_id": MODEL}, timeout=180)
    except httpx.HTTPError as e:
        raise BusyError("ElevenLabs can't be reached.") from e
    if r.status_code in (401, 402, 403):
        raise BrainError("ElevenLabs refused: check the key, its permissions and your credits.")
    if r.status_code != 200:
        raise (BusyError if r.status_code == 429 or r.status_code >= 500 else BrainError)(f"ElevenLabs answered HTTP {r.status_code}.")
    if not r.content:
        raise BusyError("ElevenLabs sent an empty recording.")
    return r.content


def write_down(audio: bytes) -> str:
    """The words of a recording. Called only after the owner approved the minutes."""
    try:
        r = httpx.post("https://api.elevenlabs.io/v1/speech-to-text", headers={"xi-api-key": secret("ELEVENLABS_API_KEY")}, data={"model_id": "scribe_v3"}, files={"file": ("speech.mp3", audio, "audio/mpeg")}, timeout=600)
    except httpx.HTTPError as e:
        raise BusyError("ElevenLabs can't be reached.") from e
    if r.status_code in (401, 402, 403):
        raise BrainError("ElevenLabs refused: check the key, its permissions and your credits.")
    if r.status_code != 200:
        raise (BusyError if r.status_code == 429 or r.status_code >= 500 else BrainError)(f"ElevenLabs answered HTTP {r.status_code}.")
    return str(r.json().get("text") or "").strip()
