"""SQLite: one short connection for each transaction, migrations by number, and a daily backup."""
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from ..config import DATA, SETTINGS

FILE = DATA / "ai_office.db"
MIGRATIONS = Path(__file__).parent / "migrations"


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _open(path: Path | None = None) -> sqlite3.Connection:
    c = sqlite3.connect(path or FILE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


@contextmanager
def tx():
    """Everything inside is saved together or not at all."""
    c = _open()
    try:
        c.execute("BEGIN IMMEDIATE")
        yield c
        c.execute("COMMIT")
    except BaseException:
        if c.in_transaction:
            c.execute("ROLLBACK")
        raise
    finally:
        c.close()


def query(sql: str, *args) -> list[dict]:
    c = _open()
    try:
        return [dict(r) for r in c.execute(sql, args)]
    finally:
        c.close()


def one(sql: str, *args) -> dict | None:
    return next(iter(query(sql, *args)), None)


def migrate() -> None:
    FILE.parent.mkdir(parents=True, exist_ok=True)
    c = _open()
    try:
        c.execute("PRAGMA journal_mode = WAL")
        done = c.execute("PRAGMA user_version").fetchone()[0]
        for f in sorted(MIGRATIONS.glob("[0-9]*.sql")):
            n = int(f.name.split("_")[0])
            if n > done:
                c.executescript(f"BEGIN;\n{f.read_text(encoding='utf-8')}\nPRAGMA user_version = {n};\nCOMMIT;")
    finally:
        c.close()


def backup(force: bool = False) -> Path | None:
    """A consistent copy even while the office works. Once a day, and the newest few are kept."""
    if not FILE.exists():
        return None
    folder = DATA / "backups"
    folder.mkdir(exist_ok=True)
    to = folder / f"ai_office-{datetime.now():%Y%m%d}{datetime.now():-%H%M%S}.db" if force else folder / f"ai_office-{datetime.now():%Y%m%d}.db"
    if to.exists():
        return None
    a, b = _open(), sqlite3.connect(to)
    try:
        a.backup(b)
    finally:
        a.close()
        b.close()
    for old in sorted(folder.glob("ai_office-*.db"))[: -SETTINGS["backups_kept"]]:
        old.unlink()
    return to
