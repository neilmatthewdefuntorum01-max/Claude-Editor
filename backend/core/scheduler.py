"""Hands ready tasks to free employees, side by side where the workflow allows it."""
import logging
import threading
import time

from ..config import SETTINGS
from ..database import repositories as repo
from ..database.database import backup
from . import task_manager, workflow_engine

log = logging.getLogger("scheduler")


class Scheduler:
    def __init__(self):
        self.lock = threading.Lock()
        self.wake = threading.Event()
        self.running: dict[int, str] = {}  # task id: employee id
        self.later: dict[int, float] = {}
        self.stopping = False
        self.thread: threading.Thread | None = None

    def start(self) -> None:
        self.thread = threading.Thread(target=self._loop, daemon=True, name="scheduler")
        self.thread.start()

    def stop(self, seconds: float = 8) -> None:
        """No new work; what runs gets a moment. Anything unfinished goes back to the queue at the next start."""
        self.stopping = True
        self.wake.set()
        end = time.monotonic() + seconds
        while self.running and time.monotonic() < end:
            time.sleep(0.1)

    def nudge(self) -> None:
        self.wake.set()

    def _loop(self) -> None:
        while not self.stopping:
            self.wake.clear()
            try:
                self.tick()
                backup()
            except Exception:  # noqa: BLE001
                log.exception("scheduler")
            self.wake.wait(1)

    def tick(self) -> None:
        if SETTINGS["paused"]:
            return
        for t in repo.ready():
            with self.lock:
                if self.stopping or len(self.running) >= SETTINGS["workers"]:
                    return
                if t["id"] in self.running or self.later.get(t["id"], 0) > time.monotonic():
                    continue
                who = task_manager.assign(t, workflow_engine.step_of(repo.project(t["project_id"]), t["step"])["skill"], set(self.running.values()))
                if not who:
                    continue
                self.running[t["id"]] = who
            threading.Thread(target=self._work, args=(t, who), daemon=True, name=f"task-{t['id']}").start()

    def _work(self, t: dict, who: str) -> None:
        wait = 0.0
        try:
            wait = workflow_engine.run(t, who)
        except Exception:  # noqa: BLE001
            log.exception("worker")
        finally:
            with self.lock:
                self.later[t["id"]] = time.monotonic() + wait
                del self.running[t["id"]]
            self.nudge()


scheduler = Scheduler()
