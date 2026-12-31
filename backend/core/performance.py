"""What the platforms really counted for the owner's own posts, and Fluppy's advice about it."""
from ..ai.response_handler import STR, Refusal, many, obj
from ..database import library
from ..integrations import social_media

ADVICE = obj(findings=many(STR), suggestions=many(STR))


def rate(n: dict) -> float | None:
    """Engagement in percent, only from numbers the platform sent."""
    parts = [n[k] for k in ("likes", "comments", "shares") if n[k] is not None]
    return round(100 * sum(parts) / n["views"], 2) if n["views"] and parts else None


def fetch(key: str, page: str) -> list[str]:
    """Asks every connected account. Returns what could not be read, in words."""
    try:
        linked = [p for p, s in social_media.accounts(key).items() if s == "connected"]
    except social_media.PostError as e:
        raise Refusal(str(e)) from e
    if not linked:
        raise Refusal("Connect an account first.")
    notes = []
    for p in linked:
        if p == "facebook" and not page:
            notes.append("Facebook: choose a Page first.")
            continue
        try:
            d = social_media.numbers(key, p, page)
        except social_media.PostError as e:
            notes.append(f"{p.capitalize()}: {e}")
            continue
        library.save_numbers(p, [v for v in d["videos"] if v.get("id")], d["followers"])
    return notes


def table() -> dict:
    return {"posts": [{**n, "engagement": rate(n)} for n in library.numbers()], "accounts": library.followers(), "advice": library.report("performance")}


def lines(most: int = 25) -> list[str]:
    out = []
    for n in library.numbers()[:most]:
        known = [f"{v:g} {k}" for k, v in (("views", n["views"]), ("likes", n["likes"]), ("comments", n["comments"]), ("shares", n["shares"]), ("minutes watched", n["minutes"] and round(n["minutes"], 1)), ("% of the video watched", n["kept"] and round(n["kept"], 1)), ("% engagement", rate(n))) if v is not None]
        out.append(f"{n['platform']}, posted {n['posted_at'][:10]}: “{n['title'][:80]}”: {', '.join(known) or 'no numbers shared'}")
    return out


def advise(ask) -> dict:
    rows = lines()
    if not rows:
        raise Refusal("There are no numbers yet. Get them from your accounts first.")
    r = ask("These are the real numbers of the owner's own posts.\n" + "\n".join(rows) + "\n\nfindings: 2 to 5 things these numbers show, each naming the posts it comes from; say so when there are too few posts to be sure. suggestions: 2 to 5 concrete things to do next. Use no number that isn't above and predict no views.", ADVICE).data
    library.add_report("performance", {**r, "posts": len(rows)})
    return r
