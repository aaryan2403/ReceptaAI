"""Free-tier LLM access: Gemini first, Groq as fallback. Both return raw JSON text."""
import os
import time

import httpx

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")


class LLMUnavailable(Exception):
    pass


def _gemini(prompt: str, key: str) -> str:
    r = httpx.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
        headers={"x-goog-api-key": key},
        json={"contents": [{"role": "user", "parts": [{"text": prompt}]}],
              "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"}},
        timeout=60)
    r.raise_for_status()
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def _groq(prompt: str, key: str) -> str:
    r = httpx.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={"model": GROQ_MODEL, "temperature": 0.1,
              "response_format": {"type": "json_object"},
              "messages": [{"role": "user", "content": prompt}]},
        timeout=60)
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


_disabled: set[str] = set()


def complete(prompt: str) -> str:
    """Try each configured provider; a provider that hits its quota (429) is disabled for the run."""
    providers = [("gemini", _gemini, (os.getenv("GEMINI_API_KEY") or "").strip()),
                 ("groq", _groq, (os.getenv("GROQ_API_KEY") or "").strip())]
    errors = []
    for name, fn, key in providers:
        if not key or name in _disabled:
            continue
        for attempt in range(2):
            try:
                return fn(prompt, key)
            except httpx.HTTPStatusError as e:
                code = e.response.status_code
                errors.append(f"{name} {code}")
                if code == 429 and attempt == 0:
                    time.sleep(8)  # per-minute limit: brief wait, then retry once
                    continue
                if code in (401, 403, 429):
                    _disabled.add(name)
                break
            except (httpx.HTTPError, KeyError, IndexError) as e:
                errors.append(f"{name} {type(e).__name__}")
                break
    raise LLMUnavailable("; ".join(errors) or "no LLM key configured")
