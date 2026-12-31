"""FFmpeg: every video made here is really encoded, then measured again."""
import math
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


def look(file: Path) -> dict:
    """What a video's own header says, without playing it."""
    r = subprocess.run([program(), "-hide_banner", "-nostdin", "-i", str(file)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60, **QUIET).stderr
    video = re.search(r"Stream #.*?Video: (\w+).*?[ ,](\d{2,5})x(\d{2,5})", r)
    if not video:
        raise BrainError("That file isn't a video that can be played.")
    w, h = int(video[2]), int(video[3])
    turned = re.search(r"rotation of (-?\d+)", r)
    if turned and int(turned[1]) % 180:  # a phone held upright stores the picture on its side
        w, h = h, w
    long = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r)
    seconds = int(long[1]) * 3600 + int(long[2]) * 60 + float(long[3]) if long else probe(file)["seconds"]
    fps = re.search(r"([\d.]+) fps", r)
    return {"seconds": round(seconds, 2), "width": w, "height": h, "fps": float(fps[1]) if fps else 0, "codec": video[1], "sound": "Audio:" in r, "bytes": file.stat().st_size, "ratio": shape(w, h)}


def shape(w: int, h: int) -> str:
    """The office's shape closest to this one."""
    return min(SIZES, key=lambda r: abs(math.log(w / h) - math.log(SIZES[r][0] / SIZES[r][1])))


def preview(source: Path, out: Path, check) -> None:
    run(["-i", str(source), "-map", "0:v:0", "-map", "0:a:0?", "-t", "600", "-vf", "scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(out)], out.parent, check)


def frame(source: Path, out: Path, second: float, check) -> bool:
    """One still. False when the video has no picture at that moment."""
    run(["-ss", f"{second:.2f}", "-i", str(source), "-frames:v", "1", "-vf", "scale=1920:1920:force_original_aspect_ratio=decrease", "-q:v", "2", str(out)], out.parent, check)
    return out.exists()


def loudness(source: Path, folder: Path, check) -> float | None:
    """In LUFS, or None for silence. The platforms play at about -14."""
    found = re.findall(r"I:\s+(-?[\d.]+) LUFS", run(["-i", str(source), "-map", "0:a:0", "-af", "ebur128", "-f", "null", "-"], folder, check))
    return float(found[-1]) if found and float(found[-1]) > -69 else None


def speech(source: Path, out: Path, check) -> None:
    run(["-i", str(source), "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-b:a", "48k", str(out)], out.parent, check)


def version(source: Path, out: Path, start: float, end: float, ratio: str, fit: str, sound: bool, check) -> None:
    """A new file for posting. ratio: one of SIZES, or "original". fit: crop, or blur for a soft copy behind the whole picture."""
    if ratio == "original":
        graph = "[0:v]scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2[v]"
    else:
        w, h = SIZES[ratio]
        graph = f"[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}[v]"
        if fit == "blur":
            graph = f"[0:v]split[a][b];[a]scale={w // 4}:{h // 4}:force_original_aspect_ratio=increase,crop={w // 4}:{h // 4},gblur=sigma=12,eq=brightness=-0.12,scale={w}:{h}[back];[b]scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2[front];[back][front]overlay=(W-w)/2:(H-h)/2[v]"
    most = min(8000, int(88_000_000 * 8 / 1000 / max(end - start, 1)) - 160)  # posting takes files up to 95 MB
    if most < 300:
        raise BrainError("This video is too long to post from here: it can't stay under 95 MB in a good quality.")
    run(["-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(source), "-filter_complex", graph, "-map", "[v]", "-map", "0:a:0?", *(["-af", "loudnorm=I=-14:TP=-1.5", "-ar", "44100"] if sound else []),
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-maxrate", f"{most}k", "-bufsize", f"{most * 2}k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out)], out.parent, check)
