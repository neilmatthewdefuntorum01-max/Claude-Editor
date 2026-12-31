"""One polite way out to the web, with a limit on size."""
import time

import httpx

from ..ai.response_handler import BusyError

HEAD = {"user-agent": "AI-Office/2.0 (local video production tool)"}


def get(url: str, params: dict | None = None, limit: int = 25_000_000) -> bytes:
    why = ""
    for wait in (0, 2, 5):
        time.sleep(wait)
        try:
            with httpx.stream("GET", url, params=params, headers=HEAD, timeout=30, follow_redirects=True) as r:
                if r.status_code == 200:
                    out = bytearray()
                    for part in r.iter_bytes():
                        out += part
                        if len(out) > limit:
                            raise BusyError("That file is too large.")
                    return bytes(out)
                why = f"HTTP {r.status_code}"
                if r.status_code != 429 and r.status_code < 500:
                    break
        except httpx.HTTPError:
            why = "no answer"
    raise BusyError(f"{httpx.URL(url).host}: {why}")
