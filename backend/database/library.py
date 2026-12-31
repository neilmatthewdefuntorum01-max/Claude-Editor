"""Reads and writes for the automation: dropped videos, the caption library, and what the platforms counted."""
import json
from datetime import datetime, timedelta, timezone

from .database import now, one, query, tx
from .repositories import J


def folders() -> list[dict]:
    rows = query("SELECT f.*, (SELECT count(*) FROM videos v WHERE v.folder_id=f.id) videos FROM drop_folders f ORDER BY f.id")
    for r in rows:
        r["options"] = json.loads(r["options"])
    return rows


def add_folder(path: str, options: dict) -> int:
    with tx() as c:
        return c.execute("INSERT INTO drop_folders(path,options,created_at) VALUES(?,?,?)", (path, J(options), now())).lastrowid


def remove_folder(id: int) -> None:
    with tx() as c:
        c.execute("DELETE FROM drop_folders WHERE id=?", (id,))


def note_folder(id: int, note: str) -> bool:
    """True when the note is a new one."""
    with tx() as c:
        return c.execute("UPDATE drop_folders SET note=? WHERE id=? AND note<>?", (note, id, note)).rowcount == 1


def today(folder_id: int) -> int:
    return one("SELECT count(*) n FROM videos WHERE folder_id=? AND created_at>=?", folder_id, (datetime.now(timezone.utc) - timedelta(days=1)).isoformat())["n"]


def video(sha256: str) -> dict | None:
    return one("SELECT v.*, p.name project FROM videos v JOIN projects p ON p.id=v.project_id WHERE sha256=?", sha256)


def add_video(project_id: int, folder_id: int | None, name: str, sha256: str, path: str, meta: dict) -> None:
    with tx() as c:
        c.execute("INSERT INTO videos(project_id,folder_id,name,sha256,file_path,metadata,created_at) VALUES(?,?,?,?,?,?,?)", (project_id, folder_id, name, sha256, path, J(meta), now()))


def videos() -> list[dict]:
    rows = query("SELECT v.id, v.project_id, v.name, v.metadata, v.created_at, p.status, p.paused FROM videos v JOIN projects p ON p.id=v.project_id ORDER BY v.id DESC LIMIT 100")
    for r in rows:
        r["metadata"] = json.loads(r["metadata"])
    return rows


def captions() -> list[dict]:
    """With the newest views of the post each one was used in, when that is known."""
    return query("""SELECT c.*, (SELECT n.views FROM post_numbers n WHERE c.url<>'' AND n.url=c.url ORDER BY n.day DESC LIMIT 1) views
      FROM captions c ORDER BY c.id DESC LIMIT 1000""")


def add_caption(platform: str, language: str, text: str, source: str, before: str = "", url: str = "") -> bool:
    with tx() as c:
        return c.execute("""INSERT INTO captions(platform,language,text,source,before,url,created_at) VALUES(?,?,?,?,?,?,?)
          ON CONFLICT(platform,text) DO UPDATE SET url=CASE WHEN excluded.url<>'' THEN excluded.url ELSE url END""", (platform, language, text, source, before, url, now())).rowcount == 1


def remove_caption(id: int) -> None:
    with tx() as c:
        c.execute("DELETE FROM captions WHERE id=?", (id,))


NUMBERS = ("views", "likes", "comments", "shares", "minutes", "kept", "followers")


def save_numbers(platform: str, rows: list[dict], followers: int | None) -> None:
    """One row a day for each post: the newest look of that day."""
    t = now()
    with tx() as c:
        for r in rows:
            c.execute(f"""INSERT INTO post_numbers(platform,video_id,day,title,url,posted_at,{','.join(NUMBERS)},taken_at) VALUES(?,?,?,?,?,?,{','.join('?' * len(NUMBERS))},?)
              ON CONFLICT(platform,video_id,day) DO UPDATE SET title=excluded.title,{','.join(f'{k}=excluded.{k}' for k in NUMBERS)},taken_at=excluded.taken_at""",
                      (platform, r["id"], t[:10], r.get("title") or "", r.get("url") or "", r.get("at") or "", *(r.get(k) for k in NUMBERS), t))
        if followers is not None:
            c.execute("INSERT INTO account_numbers(platform,day,followers) VALUES(?,?,?) ON CONFLICT(platform,day) DO UPDATE SET followers=excluded.followers", (platform, t[:10], followers))


def numbers() -> list[dict]:
    """The newest look at each post, with the views of the look before it."""
    return query("""SELECT n.*, (SELECT b.views FROM post_numbers b WHERE b.platform=n.platform AND b.video_id=n.video_id AND b.day<n.day ORDER BY b.day DESC LIMIT 1) views_before,
      (SELECT max(b.day) FROM post_numbers b WHERE b.platform=n.platform AND b.video_id=n.video_id AND b.day<n.day) day_before
      FROM post_numbers n WHERE n.day=(SELECT max(day) FROM post_numbers x WHERE x.platform=n.platform AND x.video_id=n.video_id) ORDER BY n.posted_at DESC LIMIT 200""")


def followers() -> list[dict]:
    return query("""SELECT a.platform, a.followers, a.day, (SELECT b.followers FROM account_numbers b WHERE b.platform=a.platform ORDER BY b.day LIMIT 1) first, (SELECT min(b.day) FROM account_numbers b WHERE b.platform=a.platform) since
      FROM account_numbers a WHERE a.day=(SELECT max(day) FROM account_numbers x WHERE x.platform=a.platform)""")


def add_report(kind: str, data: dict) -> None:
    with tx() as c:
        c.execute("INSERT INTO reports(kind,data,created_at) VALUES(?,?,?)", (kind, J(data), now()))


def report(kind: str) -> dict | None:
    r = one("SELECT data, created_at FROM reports WHERE kind=? ORDER BY id DESC", kind)
    return {**json.loads(r["data"]), "at": r["created_at"]} if r else None
