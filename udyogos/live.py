"""Live Tavily search client for UDYOG-OS with 1-hour on-disk cache and 8s timeout."""

from __future__ import annotations

import asyncio
import hashlib
import http.client
import json
import logging
import os
import re
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Final

from .llm import tls_context
from .paths import TAVILY_CACHE_DIR

log = logging.getLogger("udyogos.live")

TAVILY_ENDPOINT: Final = "https://api.tavily.com/search"
FRESH_S: Final = 3600  # 1-hour on-disk cache
TIMEOUT_S: Final = 8
MAX_RESULTS_DEFAULT: Final = 5


class LiveUnavailable(RuntimeError):
    """Raised when live Tavily search is unavailable (no key, timeout, or error)."""


def is_tavily_configured() -> bool:
    return bool(os.getenv("TAVILY_API_KEY", "").strip())


def _normalize_query(query: str) -> str:
    return re.sub(r"\s+", " ", query or "").strip()[:300]


def _cache_path(
    query: str,
    max_results: int,
    search_depth: str,
    include_domains: list[str] | tuple[str, ...] | None = None,
) -> Path:
    norm_domains = sorted({str(d).strip().lower() for d in (include_domains or []) if str(d).strip()})
    key = hashlib.sha256(
        json.dumps(
            {"q": query.lower(), "max": max_results, "depth": search_depth, "domains": norm_domains},
            sort_keys=True,
        ).encode("utf-8")
    ).hexdigest()[:24]
    return TAVILY_CACHE_DIR / f"{key}.json"


def _read_cache(path: Path) -> dict[str, Any] | None:
    try:
        if time.time() - path.stat().st_mtime < FRESH_S:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except (OSError, ValueError):
        pass
    return None


def _write_cache(path: Path, payload: dict[str, Any]) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tavily-")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        os.replace(tmp, path)
    except OSError:
        log.debug("Could not write Tavily cache file %s", path)


def _prune_stale_cache() -> None:
    try:
        for entry in TAVILY_CACHE_DIR.glob("*.json"):
            try:
                if time.time() - entry.stat().st_mtime >= FRESH_S:
                    entry.unlink()
            except OSError:
                pass
    except OSError:
        pass


def search_tavily(
    query: str,
    *,
    max_results: int = MAX_RESULTS_DEFAULT,
    search_depth: str = "basic",
    timeout: int = TIMEOUT_S,
    include_domains: list[str] | tuple[str, ...] | None = None,
) -> dict[str, Any]:
    """Run a Tavily web search with 1-hour on-disk cache and 8s timeout.

    Raises LiveUnavailable if TAVILY_API_KEY is unset or the request fails/times out.
    """
    norm_q = _normalize_query(query)
    if not norm_q:
        return {"query": "", "results": [], "cached": False, "available": True}

    norm_domains = [str(d).strip().lower() for d in (include_domains or []) if str(d).strip()]
    cache_file = _cache_path(norm_q, max_results, search_depth, norm_domains)
    if (cached := _read_cache(cache_file)) is not None:
        return {**cached, "cached": True, "available": True}

    api_key = os.getenv("TAVILY_API_KEY", "").strip()
    if not api_key:
        raise LiveUnavailable("TAVILY_API_KEY is not set; using static MP dataset.")

    _prune_stale_cache()

    body: dict[str, Any] = {
        "api_key": api_key,
        "query": norm_q,
        "search_depth": search_depth,
        "max_results": max_results,
        "include_answer": False,
        "include_raw_content": False,
    }
    if norm_domains:
        body["include_domains"] = norm_domains
    req = urllib.request.Request(
        TAVILY_ENDPOINT,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=tls_context()) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        log.warning("Tavily HTTP error %s", exc.code)
        raise LiveUnavailable(f"Tavily search returned HTTP {exc.code}.") from None
    except (OSError, http.client.HTTPException, ValueError) as exc:
        log.warning("Tavily search failed or timed out: %s", exc)
        raise LiveUnavailable("Tavily search timed out or could not be reached.") from None

    results = [
        {
            "title": str(r.get("title") or "").strip(),
            "url": str(r.get("url") or "").strip(),
            "snippet": str(r.get("content") or "").strip()[:350],
            "score": float(r.get("score") or 0.0),
        }
        for r in (raw.get("results") or [])[:max_results]
        if isinstance(r, dict)
    ]
    out = {
        "query": norm_q,
        "results": results,
        "cached": False,
        "available": True,
    }
    _write_cache(cache_file, out)
    return out


def safe_search_tavily(
    query: str,
    *,
    max_results: int = MAX_RESULTS_DEFAULT,
    search_depth: str = "basic",
    timeout: int = TIMEOUT_S,
    include_domains: list[str] | tuple[str, ...] | None = None,
) -> dict[str, Any]:
    """Never-raising wrapper around search_tavily for graceful static-only fallback."""
    try:
        return search_tavily(
            query,
            max_results=max_results,
            search_depth=search_depth,
            timeout=timeout,
            include_domains=include_domains,
        )
    except LiveUnavailable as exc:
        return {
            "query": _normalize_query(query),
            "results": [],
            "cached": False,
            "available": False,
            "fallback_reason": str(exc),
        }


async def asearch_tavily(
    query: str,
    *,
    max_results: int = MAX_RESULTS_DEFAULT,
    search_depth: str = "basic",
    timeout: int = TIMEOUT_S,
) -> dict[str, Any]:
    """Async wrapper for parallel Tavily searches with hard timeout guard."""
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(
                safe_search_tavily,
                query,
                max_results=max_results,
                search_depth=search_depth,
                timeout=timeout,
            ),
            timeout=float(timeout) + 1.0,
        )
    except asyncio.TimeoutError:
        return {
            "query": _normalize_query(query),
            "results": [],
            "cached": False,
            "available": False,
            "fallback_reason": "Tavily async search timed out at 8s.",
        }
