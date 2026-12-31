"""One shape for every provider's answer and error."""
import json
import re
from dataclasses import dataclass, field


class BrainError(Exception):
    """Trying again won't help: the owner has to do something, or the request itself is refused."""


class BusyError(Exception):
    """Trying again later can help."""


@dataclass
class Reply:
    text: str
    provider: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    cost: float | None = None
    sources: list[dict] = field(default_factory=list)
    data: dict | None = None


def matches(v, s: dict) -> bool:
    t = s.get("type")
    if t == "object":
        return isinstance(v, dict) and all(k in v and matches(v[k], s["properties"][k]) for k in s["required"])
    if t == "array":
        return isinstance(v, list) and all(matches(x, s["items"]) for x in v)
    if t == "boolean":
        return isinstance(v, bool)
    if t == "integer":
        return isinstance(v, int) and not isinstance(v, bool)
    return isinstance(v, str) and ("enum" not in s or v in s["enum"])


def read_json(text: str, schema: dict) -> dict:
    """A free model may wrap its JSON in words. The first object that fits the schema counts."""
    clean = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    for m in re.finditer(r"\{", clean):
        try:
            v, _ = json.JSONDecoder().raw_decode(clean[m.start():])
        except ValueError:
            continue
        if matches(v, schema):
            return v
    raise BusyError("The answer came back in the wrong form.")


def in_words(schema: dict) -> str:
    """For brains, and for web searches, where the shape can't be enforced."""
    return f"\nAnswer with one JSON object only, no other text, in this shape: {json.dumps(schema)}"


def obj(**props) -> dict:
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def many(item: dict) -> dict:
    return {"type": "array", "items": item}


STR = {"type": "string"}
BOOL = {"type": "boolean"}
NUM = {"type": "integer"}


def choice(values) -> dict:
    return {"type": "string", "enum": list(values)}


class Refusal(Exception):
    """A request that can't be done now, with the reason for the owner."""
