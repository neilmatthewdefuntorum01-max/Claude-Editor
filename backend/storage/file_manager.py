"""Files live in data/<folder>/<project>/. Nothing outside those folders can be read or written from here."""
import re
from pathlib import Path

from ..config import DATA, read

FOLDERS = ("projects", "research", "scripts", "audio", "images", "thumbnails", "videos", "exports", "publishing_queue")
ALLOWED = {id: set(a["folders"]) for id, a in read("agents").items()}


class Refused(PermissionError):
    pass


def inside(relative: str) -> Path:
    """The real path of a stored file, or Refused. Links and '..' are resolved before the check."""
    p = (DATA / relative).resolve()
    if not any(p.is_relative_to((DATA / f).resolve()) for f in FOLDERS):
        raise Refused("That file is outside the office's folders.")
    return p


def place(employee_id: str, project_id: int, folder: str, name: str) -> Path:
    """Where this employee may put a file."""
    if folder not in FOLDERS or folder not in ALLOWED.get(employee_id, ()):
        raise Refused(f"{employee_id} may not write in {folder}.")
    p = inside(f"{folder}/{project_id}/{re.sub(r'[^A-Za-z0-9._-]+', '-', name).lstrip('.') or 'file'}")
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


def write(path: Path, data: bytes | str) -> Path:
    """Written beside and then swapped in, so a crash never leaves half a file."""
    tmp = path.with_name(path.name + ".part")
    tmp.write_bytes(data.encode() if isinstance(data, str) else data)
    tmp.replace(path)
    return path


def relative(path: Path) -> str:
    return path.resolve().relative_to(DATA.resolve()).as_posix()
