"""AI Office on this PC: python -m backend.main"""
import json
import logging
import socket
import sys
import threading
import webbrowser
from contextlib import asynccontextmanager
from logging.handlers import RotatingFileHandler

import uvicorn
from fastapi import Depends, FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from .agents.base_agent import PROFILES
from .ai.response_handler import BrainError, BusyError
from .api import analytics, approvals, automation, employees, office, projects, publishing, security, tasks
from .config import DATA, LOGS, SETTINGS, WEB
from .core.orchestrator import Refusal, Twin
from .core.scheduler import scheduler
from .core.video_drop import watcher
from .database import repositories as repo
from .database.database import backup, migrate
from .storage.file_manager import FOLDERS, Refused

log = logging.getLogger("office")


class Lines(logging.Formatter):
    def format(self, r):
        out = {"at": self.formatTime(r), "level": r.levelname, "from": r.name, "message": r.getMessage(), **getattr(r, "data", {})}
        if r.exc_info:
            out["error"] = self.formatException(r.exc_info)
        return json.dumps(out, ensure_ascii=False)


def start_logs() -> None:
    LOGS.mkdir(parents=True, exist_ok=True)
    h = RotatingFileHandler(LOGS / "office.log", maxBytes=2_000_000, backupCount=5, encoding="utf-8")
    h.setFormatter(Lines())
    logging.basicConfig(level=logging.INFO, handlers=[h], force=True)
    for noisy in ("httpx", "httpcore", "anthropic", "httpx2"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


@asynccontextmanager
async def life(_):
    start_logs()
    for f in FOLDERS:
        (DATA / f).mkdir(parents=True, exist_ok=True)
    backup()  # before anything changes
    migrate()
    repo.seed(PROFILES)
    n = repo.recover()
    if n:
        repo.log("recovered", f"{n} unfinished task{'s' if n > 1 else ''} went back to the queue after a restart")
    office.stopping = scheduler.stopping = False
    scheduler.start()
    watcher.start()
    log.info("open")
    yield
    office.stopping = True
    watcher.stop()
    scheduler.stop()
    log.info("closed")


app = FastAPI(title="AI Office", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
for part in (office, projects, employees, tasks, approvals, publishing, analytics, automation):
    app.include_router(part.router, prefix="/api", dependencies=[Depends(security.guard)])


@app.exception_handler(Refusal)
def refusal(_, e):
    return JSONResponse({"detail": str(e)}, 409)


@app.exception_handler(Twin)
def twin(_, e):
    return JSONResponse({"detail": str(e), "twin": True}, 409)


@app.exception_handler(BrainError)
def unusable(_, e):
    return JSONResponse({"detail": str(e)}, 422)


@app.exception_handler(BusyError)
def busy(_, e):
    return JSONResponse({"detail": f"{e} Try again in a minute."}, 503)


@app.exception_handler(Refused)
def refused(_, e):
    return JSONResponse({"detail": str(e)}, 403)


@app.exception_handler(Exception)
def crash(_, e):
    log.error("request failed", exc_info=e)
    return JSONResponse({"detail": "Something went wrong. The details are in the logs."}, 500)


@app.get("/")
@app.get("/index.html")
def home(request: Request, key: str = ""):
    if not security.local(request.headers.get("host", "")):
        return JSONResponse({"detail": "This address isn't allowed."}, 403)
    if key:  # start.bat opens this once; the key leaves the address bar right away
        r = RedirectResponse("/", 303)
        if security.right(key):
            r.set_cookie(security.COOKIE, key, httponly=True, samesite="strict", max_age=31536000)
        return r
    page = (WEB / "index.html").read_text(encoding="utf-8").replace("<head>", '<head>\n<meta name="office-backend" content="1">', 1)
    return HTMLResponse(page, headers={"cache-control": "no-store", "referrer-policy": "no-referrer"})


app.mount("/", StaticFiles(directory=WEB))


def main() -> None:
    if not any((WEB / "vendor").glob("office3d.js")):
        sys.exit("The docs folder is incomplete. Download the whole project again.")
    host, port = SETTINGS["host"], SETTINGS["port"]
    if host not in ("127.0.0.1", "localhost"):
        sys.exit("The office only opens on this PC. Set host to 127.0.0.1 in config/settings.json.")
    url = f"http://127.0.0.1:{port}/?key={security.key()}"
    try:
        socket.create_connection((host, port), 1).close()
    except OSError:
        pass
    else:
        print(f"Something already uses port {port}. If the office is open in another window, it opens now. If not, change the port in config/settings.json.")
        webbrowser.open(url)
        return
    print("AI Office is open in your browser. Keep this window open while the team works; press Ctrl+C to close.")
    if "--no-browser" not in sys.argv:
        threading.Timer(1.5, webbrowser.open, (url,)).start()
    uvicorn.run(app, host=host, port=port, log_config=None, access_log=False, timeout_graceful_shutdown=5)


if __name__ == "__main__":
    main()
