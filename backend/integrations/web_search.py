"""Research without a paid search: Wikipedia's official API. A Claude brain searches the whole web by itself instead."""
import json

from . import web


def search(words: list[str], language: str = "en", most: int = 6) -> list[dict]:
    """Pages with their text: [{title, url, text}]."""
    pages: dict[str, dict] = {}
    for lang in dict.fromkeys(["en", "tl" if language != "en" else "en"]):
        for q in words[:3]:
            d = json.loads(web.get(f"https://{lang}.wikipedia.org/w/api.php", {
                "action": "query", "format": "json", "formatversion": 2, "generator": "search", "gsrsearch": q, "gsrlimit": 3,
                "prop": "extracts|info", "inprop": "url", "explaintext": 1, "exlimit": "max", "exintro": 1}))
            for p in d.get("query", {}).get("pages", []):
                if p.get("extract") and p["fullurl"] not in pages:
                    pages[p["fullurl"]] = {"title": p["title"], "url": p["fullurl"], "text": p["extract"][:3000]}
    found = list(pages.values())[:most]
    if found:  # the page that fits best is read in full, not only its introduction
        lang = found[0]["url"].split("//")[1].split(".")[0]
        d = json.loads(web.get(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "format": "json", "formatversion": 2, "prop": "extracts", "explaintext": 1, "titles": found[0]["title"]}))
        found[0]["text"] = (d["query"]["pages"][0].get("extract") or found[0]["text"])[:12000]
    return found
