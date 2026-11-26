"""OpenAI-compatible LLM client for UDYOG-OS (Groq, Mistral, Gemini, OpenAI, or local servers)."""

from __future__ import annotations

import http.client
import ipaddress
import json
import logging
import os
import ssl
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterator
from dataclasses import dataclass
from functools import cache
from typing import Any, Final

log = logging.getLogger("udyogos.llm")

DEFAULT_BASE_URL: Final = "https://api.openai.com/v1"
DEFAULT_TIMEOUT_S: Final = 60
MAX_TOKENS: Final = 2048


class LLMError(RuntimeError):
    """Raised when the configured LLM endpoint is unreachable, unconfigured, or errors."""


@cache
def tls_context() -> ssl.SSLContext:
    context = ssl.create_default_context()
    try:
        import certifi

        context.load_verify_locations(certifi.where())
    except (ImportError, OSError):
        pass
    return context


def is_local_url(url: str) -> bool:
    host = urllib.parse.urlsplit(url).hostname or ""
    if host == "localhost" or host.endswith(".local"):
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def configured_model() -> str:
    return (
        os.getenv("UDYOGOS_MODEL", "").strip()
        or os.getenv("KALAANA_MODEL", "").strip()
        or "llama-3.3-70b-versatile"
    )


def configured_endpoint() -> tuple[str, dict[str, str]]:
    base = os.getenv("OPENAI_BASE_URL", "").strip() or DEFAULT_BASE_URL
    url = base.rstrip("/") + "/chat/completions"
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key and not is_local_url(url):
        raise LLMError("OPENAI_API_KEY is not configured")
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    return url, headers


def is_llm_configured() -> bool:
    base = os.getenv("OPENAI_BASE_URL", "").strip() or DEFAULT_BASE_URL
    url = base.rstrip("/") + "/chat/completions"
    return bool(os.getenv("OPENAI_API_KEY", "").strip()) or is_local_url(url)


@dataclass
class ToolCall:
    id: str
    name: str
    args: dict[str, Any] | None


@dataclass
class StreamStep:
    calls: list[ToolCall]
    cut: bool


def _parse_args(raw: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(raw or "{}")
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def stream_chat_step(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    model: str | None = None,
    timeout: int = DEFAULT_TIMEOUT_S,
) -> Iterator[str | StreamStep]:
    """Stream one Chat Completions step, yielding text deltas and a final StreamStep."""
    url, headers = configured_endpoint()
    model_name = model or configured_model()
    body: dict[str, Any] = {
        "model": model_name,
        "messages": messages,
        "tools": tools,
        "stream": True,
        "max_tokens": MAX_TOKENS,
        "temperature": 0.2,
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
            **headers,
        },
    )
    calls: dict[int, dict[str, str]] = {}
    finish = ""
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=tls_context()) as resp:
            for raw_line in resp:
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if payload == "[DONE]":
                    continue
                chunk = json.loads(payload)
                if chunk.get("error"):
                    log.warning("LLM stream error: %.200s", str(chunk["error"]))
                    raise LLMError("LLM provider returned an error")
                for choice in chunk.get("choices") or []:
                    delta = choice.get("delta") or {}
                    if content := delta.get("content"):
                        yield content
                    for idx, piece in enumerate(delta.get("tool_calls") or []):
                        c = calls.setdefault(
                            piece.get("index", idx),
                            {"id": "", "name": "", "arguments": ""},
                        )
                        fn = piece.get("function") or {}
                        c["id"] = piece.get("id") or c["id"]
                        c["name"] = fn.get("name") or c["name"]
                        c["arguments"] += fn.get("arguments") or ""
                    finish = choice.get("finish_reason") or finish
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:200]
        log.warning("LLM HTTP error %s: %s", exc.code, detail)
        raise LLMError(f"LLM API error {exc.code}") from None
    except (OSError, http.client.HTTPException):
        raise LLMError("Could not reach the LLM API") from None
    except ValueError:
        raise LLMError("LLM API sent malformed JSON") from None

    ordered = [calls[k] for k in sorted(calls)]
    for i, c in enumerate(ordered):
        c["id"] = c["id"] or f"call_{i}"
    parsed_calls = [
        ToolCall(id=c["id"], name=c["name"], args=_parse_args(c["arguments"]))
        for c in ordered
        if c["name"]
    ]
    yield StreamStep(calls=parsed_calls, cut=finish in ("length", "content_filter"))


def complete_text(
    system: str,
    user: str,
    model: str | None = None,
    timeout: int = 20,
    max_tokens: int = 800,
) -> str:
    """Non-streaming chat completion helper for sub-agents."""
    url, headers = configured_endpoint()
    model_name = model or configured_model()
    body = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "stream": False,
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", **headers},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=tls_context()) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        choices = data.get("choices") or []
        if not choices:
            raise LLMError("Empty LLM response")
        return str((choices[0].get("message") or {}).get("content") or "").strip()
    except urllib.error.HTTPError as exc:
        log.warning("LLM HTTP error %s", exc.code)
        raise LLMError(f"LLM API error {exc.code}") from None
    except (OSError, http.client.HTTPException, ValueError) as exc:
        raise LLMError(f"LLM request failed: {exc}") from None
