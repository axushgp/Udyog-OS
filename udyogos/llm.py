"""OpenAI-compatible LLM client for UDYOG-OS with Groq/OpenAI primary and Mistral automatic fallback."""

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
MISTRAL_DEFAULT_BASE_URL: Final = "https://api.mistral.ai/v1"
DEFAULT_TIMEOUT_S: Final = 60
MAX_TOKENS: Final = 850


class LLMError(RuntimeError):
    """Raised when configured LLM endpoints are unreachable, unconfigured, or error."""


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
        or "openai/gpt-oss-120b"
    )


def _endpoint_candidates(model_override: str | None = None) -> list[tuple[str, dict[str, str], str]]:
    """Return ordered list of (chat_completions_url, headers, model_name) candidates."""
    candidates: list[tuple[str, dict[str, str], str]] = []

    base = os.getenv("OPENAI_BASE_URL", "").strip() or DEFAULT_BASE_URL
    url = base.rstrip("/") + "/chat/completions"
    key = os.getenv("OPENAI_API_KEY", "").strip()
    primary_model = model_override or configured_model()
    if key or is_local_url(url):
        headers = {"Authorization": f"Bearer {key}"} if key else {}
        candidates.append((url, headers, primary_model))
        fb_raw = os.getenv("UDYOGOS_FALLBACK_MODEL", "").strip()
        for fb_model in [m.strip() for m in fb_raw.split(",") if m.strip()]:
            if fb_model != primary_model:
                candidates.append((url, headers, fb_model))

    mistral_key = os.getenv("MISTRAL_API_KEY", "").strip()
    if mistral_key:
        m_base = os.getenv("MISTRAL_BASE_URL", "").strip() or MISTRAL_DEFAULT_BASE_URL
        m_url = m_base.rstrip("/") + "/chat/completions"
        m_model = os.getenv("MISTRAL_MODEL", "").strip() or "mistral-small-latest"
        if not candidates or candidates[0][0] != m_url:
            candidates.append((m_url, {"Authorization": f"Bearer {mistral_key}"}, m_model))

    return candidates


def configured_endpoint() -> tuple[str, dict[str, str]]:
    candidates = _endpoint_candidates()
    if not candidates:
        raise LLMError("No LLM API key is configured")
    url, headers, _ = candidates[0]
    return url, headers


def is_llm_configured() -> bool:
    return bool(_endpoint_candidates())


@dataclass
class ToolCall:
    id: str
    name: str
    args: dict[str, Any] | None


@dataclass
class StreamStep:
    calls: list[ToolCall]
    cut: bool
    model_used: str = ""


def _parse_args(raw: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(raw or "{}")
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _stream_once(
    url: str,
    headers: dict[str, str],
    model_name: str,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    timeout: int,
) -> Iterator[str | StreamStep]:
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
            "User-Agent": "UDYOG-OS/0.1",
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
                    log.warning("LLM stream error (%s): %.200s", model_name, str(chunk["error"]))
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
        detail = exc.read().decode("utf-8", errors="replace")[:300]
        log.warning("LLM HTTP error %s (%s): %s", exc.code, model_name, detail)
        raise LLMError(f"LLM API error {exc.code}") from None
    except (OSError, http.client.HTTPException) as exc:
        log.warning("LLM connection error (%s): %s", model_name, exc)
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
    yield StreamStep(calls=parsed_calls, cut=finish in ("length", "content_filter"), model_used=model_name)


def stream_chat_step(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    model: str | None = None,
    timeout: int = DEFAULT_TIMEOUT_S,
) -> Iterator[str | StreamStep]:
    """Stream one Chat Completions step, trying primary provider and falling back to Mistral if needed."""
    candidates = _endpoint_candidates(model_override=model)
    if not candidates:
        raise LLMError("No LLM API key is configured")

    last_err: LLMError | None = None
    for url, headers, model_name in candidates:
        emitted_text = False
        try:
            for item in _stream_once(url, headers, model_name, messages, tools, timeout):
                if isinstance(item, str):
                    emitted_text = True
                yield item
            return
        except LLMError as exc:
            last_err = exc
            if emitted_text:
                raise
            log.info("Failing over from %s due to: %s", model_name, exc)
            continue

    raise last_err or LLMError("All configured LLM providers failed")


def complete_text(
    system: str,
    user: str,
    model: str | None = None,
    timeout: int = 20,
    max_tokens: int = 800,
) -> str:
    """Non-streaming chat completion helper for sub-agents with automatic provider fallback."""
    candidates = _endpoint_candidates(model_override=model)
    if not candidates:
        raise LLMError("No LLM API key is configured")

    last_err: LLMError | None = None
    for url, headers, model_name in candidates:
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
            headers={"Content-Type": "application/json", "User-Agent": "UDYOG-OS/0.1", **headers},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=tls_context()) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            choices = data.get("choices") or []
            if not choices:
                raise LLMError("Empty LLM response")
            return str((choices[0].get("message") or {}).get("content") or "").strip()
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:200]
            log.warning("LLM HTTP error %s (%s): %s", exc.code, model_name, detail)
            last_err = LLMError(f"LLM API error {exc.code}")
        except (OSError, http.client.HTTPException, ValueError) as exc:
            last_err = LLMError(f"LLM request failed: {exc}")

    raise last_err or LLMError("All LLM providers failed")
