"""Filesystem paths for UDYOG-OS data, caches, and generated DPR artifacts."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Final

_HERE: Final = Path(__file__).resolve().parent
_ROOT: Final = _HERE.parent


def _default_mp_data_dir() -> Path:
    clone_dir = _ROOT / "data" / "mp"
    if clone_dir.is_dir():
        return clone_dir
    pkg_dir = _HERE / "data" / "mp"
    if pkg_dir.is_dir():
        return pkg_dir
    return clone_dir


MP_DATA_DIR: Final = Path(os.getenv("UDYOGOS_DATA_DIR") or _default_mp_data_dir())


def _default_cache_dir() -> Path:
    candidate = _ROOT / "data" / "cache" / "tavily"
    try:
        candidate.mkdir(parents=True, exist_ok=True)
        return candidate
    except OSError:
        fallback = Path(tempfile.gettempdir()) / "udyogos_cache" / "tavily"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


TAVILY_CACHE_DIR: Final = _default_cache_dir()


def get_dpr_dir() -> Path:
    dpr_dir = Path(os.getenv("UDYOGOS_DPR_DIR") or (Path(tempfile.gettempdir()) / "udyogos_dpr"))
    dpr_dir.mkdir(parents=True, exist_ok=True)
    return dpr_dir


def resolve_static_app_dir() -> Path | None:
    """Locate built frontend static assets without modifying frontend/."""
    candidates = [
        _HERE / "static" / "app",
        _ROOT / "frontend" / "dist",
        _ROOT / "kalaana" / "static" / "app",
    ]
    for path in candidates:
        if path.is_dir() and (path / "index.html").is_file():
            return path
    return None
