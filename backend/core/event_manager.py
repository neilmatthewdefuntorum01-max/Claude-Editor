"""Live events for every open office window, sent as the work really happens."""
import json
import queue
import threading

_lock = threading.Lock()
_open: set[queue.Queue] = set()


def emit(kind: str, **data) -> None:
    line = json.dumps({"kind": kind, **data}, ensure_ascii=False)
    with _lock:
        for q in list(_open):
            try:
                q.put_nowait(line)
            except queue.Full:  # a sleeping window reloads everything when it wakes up
                _open.discard(q)


def listen() -> queue.Queue:
    q: queue.Queue = queue.Queue(500)
    with _lock:
        _open.add(q)
    return q


def leave(q: queue.Queue) -> None:
    with _lock:
        _open.discard(q)


def listening(q: queue.Queue) -> bool:
    return q in _open
