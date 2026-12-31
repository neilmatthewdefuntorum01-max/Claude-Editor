"""The owner's own way of writing captions: kept as examples and looked up for each new video. No model is trained."""
import csv
import io
import json
import re
from collections import Counter

from ..ai.response_handler import STR, BusyError, choice, many, obj
from ..config import SETTINGS
from ..database import library
from ..database.models import LIMITS, PLATFORMS

EMOJI = re.compile("[\U0001F1E6-\U0001FAFF\u2600-\u27BF]")
WORDS = re.compile(r"[^\W\d_]{3,}")
HAND = ("text", "caption", "captions", "description", "post", "title")
STYLE = obj(tone=STR, opening=STR, structure=STR, emoji=STR, hashtags=STR, language=STR, avoid=STR)


def words(text: str) -> set[str]:
    return {w.lower() for w in WORDS.findall(text)}


def split(text: str) -> list[str]:
    """Captions out of a pasted or opened file: JSON, a table with a caption column, blocks between lines of ---, or one for each paragraph."""
    text = text.lstrip("\ufeff").strip()
    out: list[str] = []
    if text[:1] in "[{":
        try:
            def walk(v):
                if isinstance(v, str):
                    out.append(v)
                elif isinstance(v, list):
                    for x in v:
                        walk(x)
                elif isinstance(v, dict):
                    key = next((k for k in HAND if isinstance(v.get(k), str) and v[k].strip()), None)
                    if key:
                        out.append(v[key])
                    else:
                        for x in v.values():
                            if isinstance(x, (list, dict)):
                                walk(x)
            walk(json.loads(text))
        except ValueError:
            pass
    if not out and "," in text.split("\n", 1)[0]:
        rows = csv.DictReader(io.StringIO(text))
        column = next((f for h in HAND for f in rows.fieldnames or [] if f.strip().lower() == h), None)
        if column:
            out = [r[column] or "" for r in rows]
    if not out:
        out = re.split(r"^\s*-{3,}\s*$" if re.search(r"^\s*-{3,}\s*$", text, re.M) else r"\n\s*\n", text, flags=re.M)
    return list(dict.fromkeys(x.strip()[:4900] for x in out if len(x.strip()) >= 5))[:500]


def measured(rows: list[dict]) -> dict:
    """The habits that can simply be counted."""
    t = [r["text"] for r in rows]
    n = len(t) or 1
    tags = Counter(h.lower() for x in t for h in re.findall(r"#\w+", x))
    return {"captions": len(t), "letters": round(sum(map(len, t)) / n), "emoji": round(sum(len(EMOJI.findall(x)) for x in t) / n, 1), "hashtags": round(sum(len(re.findall(r"#\w+", x)) for x in t) / n, 1),
            "lines": round(sum(len([y for y in x.splitlines() if y.strip()]) for x in t) / n, 1), "questions": round(100 * sum("?" in x for x in t) / n), "tags": [h for h, _ in tags.most_common(8)]}


def examples(platform: str, language: str, about: str, most: int = 6) -> tuple[list[dict], list[dict]]:
    """The captions most like this video that the owner liked, wrote or corrected, and the ones they disliked."""
    rows = library.captions()
    seen = Counter(w for r in rows for w in words(r["text"]))
    mine = words(about)
    views = sorted(r["views"] for r in rows if r["views"] is not None)
    middle = views[len(views) // 2] if views else 0

    def score(r):
        same = sum(1 / seen[w] for w in words(r["text"]) & mine)
        return same + (0.6 if r["platform"] == platform else 0) + (0.3 if r["language"] == language else 0) + 0.8 * r["rating"] + {"corrected": 0.5, "approved": 0.3}.get(r["source"], 0) + (0.5 if r["views"] and r["views"] > middle else 0)
    good = sorted((r for r in rows if r["rating"] >= 0), key=score, reverse=True)[:most]
    return good, sorted((r for r in rows if r["rating"] < 0), key=score, reverse=True)[:2]


def guide(platforms: list[str], language: str, about: str) -> str:
    """What Cloudy reads before writing."""
    good, bad = {}, {}
    for p in platforms:
        g, b = examples(p, language, about, 6 if len(platforms) == 1 else 3)
        good |= {r["id"]: r for r in g}
        bad |= {r["id"]: r for r in b}
    parts = []
    style = library.report("style")
    if style:
        parts.append("The owner's style: " + " ".join(f"{k}: {style[k]}" for k in STYLE["properties"]))
    if SETTINGS["caption_rules"]:
        parts.append(f"The owner's rules, always: {SETTINGS['caption_rules']}")
    if good:
        m = measured(list(good.values()))
        parts.append(f"Captions the owner used or liked (about {m['letters']} letters, {m['emoji']} emoji and {m['hashtags']} hashtags each). Take over their voice, rhythm and layout, never their facts:\n" + "\n".join(f"<example platform=\"{r['platform'] or 'any'}\">\n{r['text'][:700]}\n</example>" for r in good.values()))
        fixed = [r for r in good.values() if r["before"]]
        if fixed:
            parts.append("The owner corrected these drafts:\n" + "\n".join(f"<draft>{r['before'][:400]}</draft>\n<theirs>{r['text'][:400]}</theirs>" for r in fixed[:3]))
    if bad:
        parts.append("Not like these, which the owner disliked:\n" + "\n".join(f"- {r['text'][:300]}" for r in bad.values()))
    return "\n\n".join(parts) or "The owner has no caption examples yet. Write plainly and naturally."


def shape(platforms) -> dict:
    return obj(platforms=many(obj(platform=choice(platforms), captions=many(STR), hashtags=many(STR), keywords=many(STR))))


def write(ask, about: str, platforms: list[str], language: str) -> dict:
    """Three captions for each platform. ask: the way to Cloudy's brain."""
    r = ask(f"""Write the captions for this video.
{about}

{guide(platforms, language, about)}

Give one entry for each of: {', '.join(platforms)}. captions: 3 clearly different versions, the best first, each in that platform's own manner and ready to post, without hashtags. Letters at most: {', '.join(f"{p} {LIMITS[p][1] - 300}" for p in platforms)}. Claim only what the video shows or says. hashtags: 3 to 6, each starting with #. keywords: 5 to 12 phrases people really type; invent no search numbers.""", shape(PLATFORMS), language=True).data
    by = {p["platform"]: p for p in r["platforms"]}
    out = []
    for p in platforms:
        x = by.get(p)
        texts = [t.strip() for t in x["captions"] if t.strip()][:5] if x else []
        if not texts:
            raise BusyError(f"The captions for {p} are missing.")
        out.append({"platform": p, "captions": texts, "hashtags": [f"#{h.lstrip('#').replace(' ', '')}" for h in x["hashtags"]][:6], "keywords": x["keywords"][:15]})
    return {"platforms": out}


def learn(ask) -> dict:
    """Cloudy describes the owner's style from the stored captions."""
    rows = [r for r in library.captions() if r["rating"] >= 0][:40]
    if len(rows) < 3:
        raise BusyError("Add at least three captions first.")
    r = ask("Describe how the owner writes captions, so another writer can sound the same. Judge only from these examples. One or two sentences for each part; avoid: what they never do.\n\n" + "\n---\n".join(r["text"][:600] for r in rows), STYLE, effort="low").data
    library.add_report("style", {**r, "from": len(rows)})
    return r


def remember(platform: str, language: str, text: str, written: str, url: str) -> None:
    """A caption that was really posted becomes an example, with the draft it was corrected from."""
    text, written = (t.split("\n\nSources:")[0] for t in (text, written))  # credits are no style
    changed = bool(written) and written.strip() != text.strip()
    library.add_caption(platform, language, text.strip(), "corrected" if changed else "approved", written.strip() if changed else "", url)
