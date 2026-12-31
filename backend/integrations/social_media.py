"""Posting goes through the office's own server, which uses each platform's official access (Composio).
Only publish() posts, and only core/orchestrator.py calls it, after the owner pressed the button for that exact post."""
import hashlib
import time
from pathlib import Path

import httpx

from ..config import SETTINGS

LIMIT = 95_000_000


class PostError(Exception):
    """unsure: the post may already be out."""

    def __init__(self, message: str, unsure: bool = False, busy: bool = False):
        super().__init__(message)
        self.unsure, self.busy = unsure, busy


def _call(key: str, method: str, path: str, **more) -> dict:
    last = method == "POST" and (path.endswith("/post") or path.startswith("/later/") and not path.startswith("/later/file"))
    try:
        r = httpx.request(method, f"{SETTINGS['office_server']}/api/accounts{path}", headers={"x-office-key": key, **more.pop("headers", {})}, timeout=300, **more)
    except httpx.HTTPError as e:
        raise PostError("No answer from the server. Check the account before you try again." if last else "The posting server can't be reached.", unsure=last, busy=True) from e
    d = r.json() if "json" in r.headers.get("content-type", "") else {}
    if r.status_code != 200:
        raise PostError(d.get("error") or f"The posting server answered HTTP {r.status_code}.", unsure=last and r.status_code == 502, busy=r.status_code >= 500)
    return d


def _patient(*args, **more) -> dict:
    """For steps that can't post anything by themselves: a busy server is asked three times."""
    for wait in (2, 6, 0):
        try:
            return _call(*args, **more)
        except PostError as e:
            if not (e.busy and wait):
                raise
            time.sleep(wait)
    raise AssertionError


def publish(key: str, platform: str, video: Path, details: dict, at_ms: int | None) -> dict:
    """Returns {status, note, later_id, url}. at_ms: the server posts at that time, even when this PC is off."""
    data = video.read_bytes()
    if len(data) > LIMIT:
        raise PostError("The video is larger than 95 MB, the most this can post.")
    where = "later" if at_ms else platform
    file = _patient(key, "POST", f"/{where}/file", params={"md5": hashlib.md5(data).hexdigest()}, content=data, headers={"content-type": "video/mp4"})
    if at_ms:
        _patient(key, "POST", f"/later/{file['id']}", json={"at": at_ms, "name": details["title"], "posts": [{"app": platform, **details}]})
        return {"status": "scheduled", "note": "It goes out at that time, even when this PC is off.", "later_id": file["id"], "url": ""}
    r = _call(key, "POST", f"/{platform}/post", json={**details, "file": file})
    return {"status": "published", "note": r.get("note", ""), "later_id": "", "url": r.get("url") or ""}


def waiting(key: str) -> dict[str, dict]:
    """What became of the scheduled posts, by their id on the server."""
    jobs = _call(key, "GET", "/later")
    return {j["id"]: j["posts"][0] for j in jobs if j.get("posts")} if isinstance(jobs, list) else {}


def unschedule(key: str, later_id: str) -> None:
    _patient(key, "DELETE", f"/later/{later_id}")


def accounts(key: str) -> dict[str, str]:
    return _patient(key, "GET", "")


def numbers(key: str, platform: str, page: str) -> dict:
    """{videos: [...], followers}: only what the platform sent; the rest is None."""
    d = _patient(key, "GET", f"/{platform}/stats", params={"all": 1, **({"page": page} if page else {})})
    return d if isinstance(d, dict) and isinstance(d.get("videos"), list) else {"videos": [], "followers": None}
