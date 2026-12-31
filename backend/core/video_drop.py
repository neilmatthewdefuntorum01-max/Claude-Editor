"""New videos in the owner's folders become projects. The original is copied, then put away in the same folder, and is never changed."""
import hashlib
import logging
import os
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path

from ..ai import provider_manager
from ..ai.response_handler import BrainError
from ..config import DATA, DROP, ROOT, SETTINGS
from ..database import library
from ..database import repositories as repo
from ..integrations import ffmpeg_engine
from ..storage import file_manager as files
from . import event_manager as events
from .orchestrator import Refusal
from .scheduler import scheduler
from .workflow_engine import FLOWS, tell

KINDS = (".mp4", ".mov", ".avi", ".mkv", ".webm")
WORDS = (".srt", ".vtt", ".txt")
log = logging.getLogger("drop")
taking = threading.Lock()


def allowed(text: str) -> Path:
    """A folder the office may watch, or Refusal with the reason."""
    if not text:
        DROP.mkdir(parents=True, exist_ok=True)
        return DROP.resolve()
    p = Path(text.strip().strip('"')).expanduser()
    if not p.is_absolute():
        raise Refusal("Give the folder's full address, such as C:\\Users\\You\\Videos\\Ready.")
    p = p.resolve()
    if not p.is_dir():
        raise Refusal("That folder isn't there.")
    if p != DROP.resolve() and (p.parent == p or p == Path.home().resolve() or any(p.is_relative_to(x) or x.is_relative_to(p) for x in (ROOT.resolve(), DATA.resolve(), Path(os.environ.get("WINDIR", "/usr")).resolve()))):
        raise Refusal("Choose a folder of its own for the videos, not a whole drive or a system folder.")
    return p


def free(folder: Path, name: str) -> Path:
    """A name in this folder that nothing uses yet."""
    folder.mkdir(parents=True, exist_ok=True)
    p, n = folder / name, 1
    while p.exists():
        n += 1
        p = folder / f"{Path(name).stem} ({n}){Path(name).suffix}"
    return p


def digest(file: Path) -> str:
    with file.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def spoken(file: Path) -> str:
    """The words from a subtitle or text file with the video's own name."""
    for end in WORDS:
        f = file.with_suffix(end)
        if f.is_file() and f.stat().st_size < 1_000_000:
            lines = f.read_text(encoding="utf-8-sig", errors="replace").splitlines()
            return " ".join(x.strip() for x in lines if x.strip() and "-->" not in x and not x.strip().isdigit() and x.strip() != "WEBVTT")[:20000]
    return ""


def register(file: Path, name: str, options: dict, folder_id: int | None = None) -> int:
    """A new project with its own copy of the video. Refusal: this video was used before."""
    with taking:
        sha = digest(file)
        old = library.video(sha)
        if old:
            raise Refusal(f"This video is already in the project “{old['project']}”.")
        meta = ffmpeg_engine.look(file)
        if meta["seconds"] < 1:
            raise BrainError("That video is shorter than a second.")
        title = " ".join(Path(name).stem.replace("_", " ").split())[:80] or "Video"
        pid = repo.create_project(title, options.get("note") or title, "repurpose", {**options, "ratio": meta["ratio"], "words": spoken(file)}, FLOWS["repurpose"], paused=True)
        to = files.place("casper", pid, "videos", f"original{Path(name).suffix.lower()}")
        try:
            shutil.copyfile(file, to)
            library.add_video(pid, folder_id, name[:200], sha, files.relative(to), meta)
        except Exception:
            to.unlink(missing_ok=True)
            repo.drop_project(pid)
            raise
        repo.add_asset(pid, "original", files.relative(to), {**meta, "name": name[:200]})
        repo.update("projects", pid, paused=0)
    tell("received", f"{name}: {round(meta['seconds'])} seconds, {meta['width']}×{meta['height']}", "sachi", pid)
    events.emit("project", id=pid, status="active")
    scheduler.nudge()
    return pid


def attach(pid: int, file: Path, name: str) -> dict:
    """A video that belongs to a project that already exists: kept and measured, but it starts nothing."""
    if not repo.project(pid):
        raise Refusal("That project doesn't exist.")
    meta = ffmpeg_engine.look(file)
    to = files.place("casper", pid, "videos", "footage-" + name)
    to = free(to.parent, to.name)
    shutil.copyfile(file, to)
    repo.add_asset(pid, "footage", files.relative(to), {**meta, "name": name[:200]})
    tell("received", f"{name}, for this project", "casper", pid)
    return meta


class Watcher:
    def __init__(self):
        self.seen: dict[Path, tuple[int, float]] = {}
        self.stop_now = threading.Event()

    def start(self) -> None:
        self.stop_now.clear()
        threading.Thread(target=self._loop, daemon=True, name="video-drop").start()

    def stop(self) -> None:
        self.stop_now.set()

    def _loop(self) -> None:
        while not self.stop_now.wait(SETTINGS["watch_seconds"]):
            try:
                self.tick()
            except Exception:  # noqa: BLE001 - one bad folder must not stop the others
                log.exception("video drop")

    def tick(self) -> None:
        if SETTINGS["paused"]:
            return
        now_there: dict[Path, tuple[int, float]] = {}
        for f in library.folders():
            if not f["active"]:
                continue
            folder = Path(f["path"])
            try:
                found = sorted(p for p in folder.iterdir() if p.suffix.lower() in KINDS and p.is_file() and not p.is_symlink())
            except OSError:
                self.say(f, "This folder can't be opened. Is the drive connected?")
                continue
            why = ""
            for p in found:
                try:
                    s = p.stat()
                    size = (s.st_size, s.st_mtime)
                except OSError:
                    continue
                now_there[p] = size
                if not size[0] or self.seen.get(p) != size:  # still being copied
                    continue
                why = provider_manager.missing() or (f"Today's limit of {f['options']['most']} videos is reached. The rest wait here." if library.today(f["id"]) >= f["options"]["most"] else "")
                if why:
                    break
                why = self.take(f, p)
                if why:
                    break
            self.say(f, why)
        self.seen = now_there

    def say(self, f: dict, why: str) -> None:
        if library.note_folder(f["id"], why) and why:
            repo.log("waiting", f"{Path(f['path']).name}: {why}", "sachi")

    def take(self, f: dict, p: Path) -> str:
        """Returns why it could not be taken, or an empty text."""
        try:
            with p.open("rb"):  # Windows refuses while another program still writes it
                pass
        except OSError:
            return ""
        folder = Path(f["path"])
        try:
            pid = register(p, p.name, f["options"], f["id"])
            to = free(folder / "Processed" / f"{datetime.now():%Y-%m}", p.name)
        except Refusal as e:
            pid, to = None, free(folder / "Already used", p.name)
            repo.log("skipped", f"{p.name}: {e}", "sachi")
        except BrainError as e:
            pid, to = None, free(folder / "Could not open", p.name)
            repo.log("failed", f"{p.name}: {e}", "casper")
        except OSError as e:
            return f"{p.name} can't be copied: {e.strerror or e}."
        for x in [p, *(p.with_suffix(e) for e in WORDS)]:
            if x.is_file():
                shutil.move(x, free(to.parent, x.name) if x != p else to)
        if pid:
            repo.log("put away", f"{p.name} is now in {to.parent.relative_to(folder).as_posix()}", "sachi", pid)
        events.emit("activity", action="video drop", details=p.name, employee_id="sachi", project_id=pid)
        return ""


watcher = Watcher()
