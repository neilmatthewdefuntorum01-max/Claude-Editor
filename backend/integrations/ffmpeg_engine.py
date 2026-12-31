"""FFmpeg: every video made here is really encoded, then measured again."""
import re
import shutil
import subprocess
import time
from pathlib import Path

from ..ai.response_handler import BrainError
from ..storage.media_manager import SIZES

FPS = 30
QUIET = {"creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0)}


def program() -> str:
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError):
        return shutil.which("ffmpeg") or ""


def run(args: list[str], folder: Path, check=lambda: None, limit: int = 1800) -> str:
    """Runs FFmpeg without a shell; check() stops it when the owner cancels."""
    exe = program()
    if not exe:
        raise BrainError("FFmpeg is missing. Run start.bat again to install it.")
    with (folder / "ffmpeg.log").open("w+", encoding="utf-8", errors="replace") as log:
        p = subprocess.Popen([exe, "-hide_banner", "-nostdin", "-y", *args], cwd=folder, stdout=subprocess.DEVNULL, stderr=log, **QUIET)
        end = time.monotonic() + limit
        try:
            while p.poll() is None:
                check()
                if time.monotonic() > end:
                    raise BrainError("FFmpeg took too long.")
                time.sleep(0.1)
        finally:
            if p.poll() is None:
                p.kill()
                p.wait()
        log.seek(0)
        text = log.read()
    if p.returncode:
        raise BrainError(f"FFmpeg failed: {' '.join(text.strip().splitlines()[-2:])[:300]}")
    return text


def probe(file: Path) -> dict:
    """What is really in a file: length, size, and whether it has sound."""
    r = subprocess.run([program(), "-hide_banner", "-nostdin", "-i", str(file), "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900, **QUIET)
    times = re.findall(r"time=(\d+):(\d+):([\d.]+)", r.stderr)
    size = re.search(r"Video:.*?(\d{2,5})x(\d{2,5})", r.stderr)
    if r.returncode or not times:
        raise BrainError("That file can't be played.")
    h, m, s = times[-1]
    return {"seconds": round(int(h) * 3600 + int(m) * 60 + float(s), 2), "width": int(size[1]) if size else 0, "height": int(size[2]) if size else 0, "sound": "Audio:" in r.stderr}


MOVES = {
    "zoom_in": ("1+0.10*on/{n}", "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)"), "zoom_out": ("1.10-0.10*on/{n}", "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)"),
    "pan_left": ("1.10", "(iw-iw/zoom)*(1-on/{n})", "ih/2-(ih/zoom/2)"), "pan_right": ("1.10", "(iw-iw/zoom)*on/{n}", "ih/2-(ih/zoom/2)"), "still": ("1", "0", "0"),
}


def scene(folder: Path, out: str, picture: Path, caption: Path | None, voice: Path | None, seconds: float, move: str, ratio: str, check) -> None:
    w, h = SIZES[ratio]
    n = max(1, round(seconds * FPS))
    z, x, y = (v.format(n=n) for v in MOVES[move])
    args = ["-i", str(picture)]
    args += ["-i", str(caption)] if caption else []
    args += ["-i", str(voice)] if voice else ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
    # Enlarged first: zoompan moves in whole pixels, and this keeps the motion smooth.
    graph = f"[0:v]scale={w * 2}:{h * 2},zoompan=z='{z}':x='{x}':y='{y}':d={n}:s={w}x{h}:fps={FPS},fade=t=in:d=0.25[v]"
    graph += ";[v][1:v]overlay=0:0,format=yuv420p[o]" if caption else ";[v]format=yuv420p[o]"
    sound = 2 if caption else 1
    graph += f";[{sound}:a]aresample=44100,aformat=channel_layouts=stereo,apad[a]"
    run([*args, "-filter_complex", graph, "-map", "[o]", "-map", "[a]", "-t", f"{n / FPS:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-video_track_timescale", "30000", out], folder, check)


def join(folder: Path, parts: list[str], out: Path, check) -> None:
    (folder / "parts.txt").write_text("".join(f"file '{p}'\n" for p in parts), encoding="utf-8")
    run(["-f", "concat", "-safe", "0", "-i", "parts.txt", "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "44100", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out)], folder, check)


def convert(source: Path, out: Path) -> None:
    """Turns the browser's recording into an MP4 that every platform accepts."""
    run(["-i", str(source), "-map", "0:v:0", "-map", "0:a:0?", "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out)], source.parent)


def clock(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def srt(lines: list[tuple[float, str]]) -> str:
    out, t = [], 0.0
    for i, (seconds, text) in enumerate(lines, 1):
        out.append(f"{i}\n{clock(t)} --> {clock(t + seconds)}\n{text}\n")
        t += seconds
    return "\n".join(out)
