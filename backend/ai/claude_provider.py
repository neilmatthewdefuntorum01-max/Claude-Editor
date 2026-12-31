"""Claude through Anthropic's own SDK."""
import base64

import anthropic

from ..config import secret
from .response_handler import BrainError, BusyError, Reply
from .token_tracker import cost

label = "Claude"
env = "ANTHROPIC_API_KEY"
can_search = True


def ask(model: str, system: str, prompt: str, schema: dict | None, web_search: bool, effort: str, images=()) -> Reply:
    client = anthropic.Anthropic(api_key=secret(env))  # it already retries short network and limit errors twice
    args: dict = {"model": model, "max_tokens": 16000, "system": system, "output_config": {"effort": effort}}
    if schema:
        args["output_config"]["format"] = {"type": "json_schema", "schema": schema}
    if web_search:
        args["tools"] = [{"type": "web_search_20260318", "name": "web_search", "max_uses": 4}]
    if "haiku" not in model:  # a safety refusal is tried once on another Claude model
        args |= {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
    seen_first = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(i).decode()}} for i in images]
    messages: list = [{"role": "user", "content": [*seen_first, {"type": "text", "text": prompt}] if images else prompt}]
    out = Reply("", "claude", model, cost=0.0)
    blocks: list = []
    try:
        for _ in range(5):
            with client.beta.messages.stream(messages=messages, **args) as s:
                msg = s.get_final_message()
            u = msg.usage
            tin = u.input_tokens + (u.cache_read_input_tokens or 0) + (u.cache_creation_input_tokens or 0)
            price = cost(msg.model, tin, u.output_tokens, u.server_tool_use.web_search_requests if u.server_tool_use else 0)
            out.model, out.input_tokens, out.output_tokens = msg.model, out.input_tokens + tin, out.output_tokens + u.output_tokens
            out.cost = None if price is None or out.cost is None else out.cost + price
            blocks += msg.content
            if msg.container:
                args["container"] = msg.container.id
            if msg.stop_reason != "pause_turn":
                break
            messages.append({"role": "assistant", "content": msg.content})
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as e:
        raise BrainError("Claude refused the key. Check ANTHROPIC_API_KEY in .env.") from e
    except anthropic.RateLimitError as e:
        raise BusyError("Claude's limit is reached for the moment.") from e
    except anthropic.APIStatusError as e:
        raise (BusyError if e.status_code >= 500 else BrainError)(f"Claude: {e.message}"[:300]) from e
    except anthropic.APIConnectionError as e:
        raise BusyError("Claude can't be reached. Check the internet.") from e
    if msg.stop_reason == "refusal":
        raise BrainError("Claude declined this topic. Try another one.")
    if msg.stop_reason != "end_turn":
        raise BusyError(f"The answer was cut short ({msg.stop_reason}).")
    out.text = "".join(b.text for b in blocks if b.type == "text").strip()
    seen = {}
    for b in blocks:
        if b.type == "web_search_tool_result" and isinstance(b.content, list):
            seen |= {r.url: {"title": r.title, "url": r.url} for r in b.content if r.url.startswith("http")}
    out.sources = list(seen.values())
    return out
