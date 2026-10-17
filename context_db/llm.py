"""Thin wrapper around the one LLM API the project uses.

Every caller must work without a key: ``available()`` is False when no
Anthropic credentials are configured, and callers fall back to deterministic
logic. Set CONTEXT_DB_MODEL to override the model.
"""
from __future__ import annotations

import os
import re

DEFAULT_MODEL = "claude-opus-5-5"


def model() -> str:
    return os.environ.get("CONTEXT_DB_MODEL", DEFAULT_MODEL)


def available() -> bool:
    if os.environ.get("CONTEXT_DB_OFFLINE"):
        return False
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))


_client = None


def _get_client():
    global _client
    if _client is None:
        import anthropic

        _client = anthropic.Anthropic()
    return _client


def complete(prompt: str, system: str = "", max_tokens: int = 4000, effort: str = "low") -> str:
    """Single-turn completion; returns the concatenated text blocks."""
    kwargs = dict(
        model=model(),
        max_tokens=max_tokens,
        messages=[{"role": "user", "content": prompt}],
        output_config={"effort": effort},
    )
    if system:
        kwargs["system"] = system
    resp = _get_client().messages.create(**kwargs)
    if resp.stop_reason == "refusal":
        raise RuntimeError("model refused the request")
    return "".join(b.text for b in resp.content if b.type == "text")


def extract_sql(text: str) -> str | None:
    """Pull SQL out of a model reply; None if the model chose to abstain."""
    if re.search(r"\bABSTAIN\b", text):
        return None
    m = re.search(r"```(?:sql)?\s*(.+?)```", text, re.S | re.I)
    sql = (m.group(1) if m else text).strip().rstrip(";")
    return sql or None
