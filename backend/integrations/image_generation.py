"""Pictures for scenes: free and credited ones from Openverse, or generated ones when the owner set up a service."""
import base64
import json
import uuid

import httpx

from ..ai.response_handler import BrainError, BusyError
from ..config import secret
from . import web


def configured() -> bool:
    return all(secret(k) for k in ("IMAGE_API_URL", "IMAGE_API_KEY", "IMAGE_MODEL"))


def find(words: str) -> list[dict]:
    """Free pictures that may be used commercially and changed."""
    d = json.loads(web.get("https://api.openverse.org/v1/images/", {"q": words, "page_size": 8, "license_type": "commercial,modification", "mature": "false"}))
    out = []
    for r in d.get("results", []):
        try:
            id = str(uuid.UUID(r["id"]))
        except (KeyError, ValueError):
            continue
        name = r["license"].upper() if r["license"] in ("cc0", "pdm") else f"CC {r['license'].upper()} {r.get('license_version') or ''}".strip()
        out.append({"id": id, "title": r.get("title") or words, "author": r.get("creator") or "unknown author", "license": name, "link": r.get("foreign_landing_url") or ""})
    return out


def download(id: str) -> bytes:
    return web.get(f"https://api.openverse.org/v1/images/{id}/thumb/", {"full_size": "true"})


def generate(prompt: str, ratio: str) -> bytes:
    """Costs money at the owner's service. Called only after an approval."""
    size = {"9:16": "1024x1536", "16:9": "1536x1024", "1:1": "1024x1024"}[ratio]
    url = secret("IMAGE_API_URL").rstrip("/")
    if not url.startswith("https://"):
        raise BrainError("IMAGE_API_URL must start with https://.")
    try:
        r = httpx.post(f"{url}/images/generations", headers={"authorization": f"Bearer {secret('IMAGE_API_KEY')}"}, json={"model": secret("IMAGE_MODEL"), "prompt": prompt, "n": 1, "size": size}, timeout=180)
    except httpx.HTTPError as e:
        raise BusyError("The picture service can't be reached.") from e
    if r.status_code != 200:
        raise (BusyError if r.status_code == 429 or r.status_code >= 500 else BrainError)(f"The picture service answered HTTP {r.status_code}.")
    d = r.json()["data"][0]
    return base64.b64decode(d["b64_json"]) if d.get("b64_json") else web.get(d["url"])
