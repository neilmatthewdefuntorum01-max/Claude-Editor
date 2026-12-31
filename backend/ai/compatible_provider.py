"""OpenRouter, Gemini and OpenAI: three services with the same kind of address."""
import base64

import httpx

from ..config import secret
from .response_handler import BrainError, BusyError, Reply, in_words


class Compatible:
    can_search = False

    def __init__(self, id: str, label: str, env: str, base: str):
        self.id, self.label, self.env, self.base = id, label, env, base

    def ask(self, model: str, system: str, prompt: str, schema: dict | None, web_search: bool, effort: str, images=()) -> Reply:
        if schema:
            system += in_words(schema)
        body = {"model": model, "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}]}
        if images:
            body["messages"][1]["content"] = [*({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64.b64encode(i).decode()}"}} for i in images), {"type": "text", "text": prompt}]
        if schema:
            body["response_format"] = {"type": "json_object"}
        try:
            r = httpx.post(f"{self.base}/chat/completions", headers={"authorization": f"Bearer {secret(self.env)}"}, json=body, timeout=240)
        except httpx.HTTPError as e:
            raise BusyError(f"{self.label} can't be reached. Check the internet.") from e
        if r.status_code in (401, 403):
            raise BrainError(f"{self.label} refused the key. Check {self.env} in .env.")
        if r.status_code == 402:
            raise BrainError(f"Your {self.label} credits ran out.")
        if r.status_code == 429 or r.status_code >= 500:
            raise BusyError(f"{self.label} is busy or its limit is used up.")
        if r.status_code != 200:
            raise BrainError(f"{self.label}: HTTP {r.status_code}. Check the model name in AI settings{', and choose one that can look at pictures' if images else ''}.")
        try:
            d = r.json()
            text = d["choices"][0]["message"]["content"] or ""
        except (ValueError, KeyError, IndexError, TypeError) as e:
            raise BusyError(f"{self.label} sent an empty answer.") from e
        u = d.get("usage") or {}
        return Reply(text.strip(), self.id, model, u.get("prompt_tokens") or 0, u.get("completion_tokens") or 0, u.get("cost"))


ALL = {p.id: p for p in (
    Compatible("openrouter", "OpenRouter", "OPENROUTER_API_KEY", "https://openrouter.ai/api/v1"),
    Compatible("gemini", "Google Gemini", "GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai"),
    Compatible("openai", "OpenAI", "OPENAI_API_KEY", "https://api.openai.com/v1"),
)}
