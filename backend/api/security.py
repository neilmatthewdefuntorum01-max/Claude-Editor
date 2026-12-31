"""Only this PC, and only the office's own window.
The key is made on the first start, stays in data/, and reaches the browser as a cookie that scripts can't read."""
import secrets
from urllib.parse import urlsplit

from fastapi import HTTPException, Request

from ..config import DATA, SETTINGS

COOKIE = "ai_office"


def key() -> str:
    f = DATA / "access.key"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(secrets.token_urlsafe(32))
        f.chmod(0o600)
    return f.read_text().strip()


def right(given: str) -> bool:
    return secrets.compare_digest(given.encode(), key().encode())


def local(host: str) -> bool:
    """Another site can point its own name at this PC, so the name itself is checked."""
    return host in {f"{h}:{SETTINGS['port']}" for h in ("127.0.0.1", "localhost")}


def guard(request: Request) -> None:
    if not local(request.headers.get("host", "")):
        raise HTTPException(403, "This address isn't allowed.")
    if not right(request.cookies.get(COOKIE, "")):
        raise HTTPException(401, "Open the office with start.bat.")
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD") and (not origin or not local(urlsplit(origin).netloc)):
        raise HTTPException(403, "Only the office's own window may do this.")
