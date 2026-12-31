"""Settings from config/*.json and secrets from .env. A secret is only ever read here and in the integration that sends it."""
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("AI_OFFICE_DATA") or ROOT / "data")
LOGS = DATA / "logs" if os.environ.get("AI_OFFICE_DATA") else ROOT / "backend" / "logs"
WEB = ROOT / "docs"
DROP = (DATA if os.environ.get("AI_OFFICE_DATA") else ROOT) / "Video Drop"


def load_env(path: Path = ROOT / ".env") -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        m = re.match(r"\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$", line)
        if m and m[2]:
            os.environ.setdefault(m[1], m[2].strip("\"'"))


def read(name: str) -> dict:
    return json.loads((ROOT / "config" / f"{name}.json").read_text(encoding="utf-8"))


load_env()
SETTINGS = read("settings")
CHOICES = DATA / "settings.json"  # what the owner changed in the app
if CHOICES.exists():
    SETTINGS.update(json.loads(CHOICES.read_text(encoding="utf-8")))
SETTINGS["office_server"] = os.environ.get("AI_OFFICE_SERVER") or SETTINGS["office_server"]


def secret(name: str) -> str:
    return os.environ.get(name, "").strip()


def save_settings(**changes) -> None:
    SETTINGS.update(changes)
    old = json.loads(CHOICES.read_text(encoding="utf-8")) if CHOICES.exists() else {}
    tmp = CHOICES.with_suffix(".tmp")
    tmp.write_text(json.dumps({**old, **changes}, indent=1), encoding="utf-8")
    tmp.replace(CHOICES)
