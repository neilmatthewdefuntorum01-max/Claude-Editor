"""When a post may go out: the owner's weekly times in their own time zone, and posts that are too much alike."""
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from zoneinfo import ZoneInfo

from ..config import SETTINGS
from ..database import repositories as repo


def when(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def taken(platform: str) -> set[datetime]:
    out = set()
    for q in repo.posts():
        at = q["scheduled_at"] if q["status"] == "scheduled" else q["metadata"].get("planned_at") if q["status"] != "published" else None
        if at and q["platform"] == platform:
            out.add(when(at).replace(second=0, microsecond=0))
    return out


def next_free(platform: str, start: datetime | None = None) -> str:
    """The next weekly time nobody uses yet, or an empty text when the owner set none for this platform."""
    zone = ZoneInfo(SETTINGS["timezone"])
    start = start or datetime.now(timezone.utc) + timedelta(hours=1)
    used = taken(platform)
    first = start.astimezone(zone).date()
    times = []
    for i in range(60):
        day = first + timedelta(days=i)
        for s in SETTINGS["slots"]:
            if platform in s["platforms"] and day.weekday() in s["days"]:
                h, m = map(int, s["time"].split(":"))
                times.append(datetime(day.year, day.month, day.day, h, m, tzinfo=zone).astimezone(timezone.utc))
    return next((t.isoformat() for t in sorted(times) if t > start and t not in used), "")


def alike(q: dict) -> str:
    """Why this looks like a post that already went out, or an empty text."""
    mine = " ".join(q["metadata"]["description"].lower().split())[:600]
    for o in repo.posts():
        if o["id"] == q["id"] or o["platform"] != q["platform"] or o["status"] not in ("published", "scheduled"):
            continue
        theirs = " ".join(o["metadata"]["description"].lower().split())[:600]
        if q["metadata"].get("sha") and q["metadata"]["sha"] == o["metadata"].get("sha"):
            return f"The same video is already {o['status']} there, from “{o['project']}”."
        if mine and SequenceMatcher(None, mine, theirs, autojunk=False).ratio() > 0.9:
            return f"Almost the same text is already {o['status']} there, from “{o['project']}”."
    return ""
