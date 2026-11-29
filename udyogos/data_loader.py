"""Startup-cached TOML loader for Madhya Pradesh industrial datasets (data/mp/*.toml)."""

from __future__ import annotations

import logging
import threading
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .paths import MP_DATA_DIR

log = logging.getLogger("udyogos.data_loader")

_LOCK = threading.Lock()


@dataclass
class MPDataCache:
    """In-memory snapshot of all data/mp/*.toml datasets."""

    zones: list[dict[str, Any]] = field(default_factory=list)
    zones_meta: dict[str, Any] = field(default_factory=dict)
    subsidies: dict[str, Any] = field(default_factory=dict)
    central_schemes: dict[str, Any] = field(default_factory=dict)
    clearances: list[dict[str, Any]] = field(default_factory=list)
    clearances_meta: dict[str, Any] = field(default_factory=dict)
    officers: list[dict[str, Any]] = field(default_factory=list)
    clusters: list[dict[str, Any]] = field(default_factory=list)
    dignitaries: list[dict[str, Any]] = field(default_factory=list)
    logistics: list[dict[str, Any]] = field(default_factory=list)
    vendors: list[dict[str, Any]] = field(default_factory=list)
    nic_cpcb: list[dict[str, Any]] = field(default_factory=list)
    adjacent_villages: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    loaded: bool = False


_CACHE = MPDataCache()


def _load_toml(path: Path) -> dict[str, Any]:
    if not path.is_file():
        log.warning("TOML file not found: %s (using fallback data)", path)
        return {}
    try:
        with path.open("rb") as f:
            data = tomllib.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, tomllib.TOMLDecodeError) as exc:
        log.warning("Failed to parse %s: %s (using fallback data)", path, exc)
        return {}


def _as_list(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    return [item for item in raw if isinstance(item, dict)]


def warm_cache(force: bool = False) -> MPDataCache:
    """Load all data/mp/*.toml files into memory. Safe to call multiple times."""
    global _CACHE
    with _LOCK:
        if _CACHE.loaded and not force:
            return _CACHE

        zones_raw = _load_toml(MP_DATA_DIR / "zones.toml")
        subsidies_raw = _load_toml(MP_DATA_DIR / "subsidies.toml")
        schemes_raw = _load_toml(MP_DATA_DIR / "central_schemes.toml")
        clearances_raw = _load_toml(MP_DATA_DIR / "clearances.toml")
        officers_raw = _load_toml(MP_DATA_DIR / "officers.toml")
        clusters_raw = _load_toml(MP_DATA_DIR / "clusters.toml")
        dignitaries_raw = _load_toml(MP_DATA_DIR / "dignitaries.toml")
        logistics_raw = _load_toml(MP_DATA_DIR / "logistics.toml")
        vendors_raw = _load_toml(MP_DATA_DIR / "vendors.toml")
        nic_cpcb_raw = _load_toml(MP_DATA_DIR / "nic_cpcb.toml")
        adj_raw = zones_raw.get("adjacent_villages")
        adj_map = (
            {str(k).lower(): _as_list(v) for k, v in adj_raw.items() if isinstance(v, list)}
            if isinstance(adj_raw, dict)
            else {}
        )

        _CACHE = MPDataCache(
            zones=_as_list(zones_raw.get("zone")),
            zones_meta=zones_raw.get("meta") if isinstance(zones_raw.get("meta"), dict) else {},
            subsidies=subsidies_raw,
            central_schemes=schemes_raw,
            clearances=_as_list(clearances_raw.get("clearance")),
            clearances_meta=clearances_raw.get("meta") if isinstance(clearances_raw.get("meta"), dict) else {},
            officers=_as_list(officers_raw.get("officer")),
            clusters=_as_list(clusters_raw.get("cluster")),
            dignitaries=_as_list(dignitaries_raw.get("dignitary")),
            logistics=_as_list(logistics_raw.get("node")),
            vendors=_as_list(vendors_raw.get("vendor")),
            nic_cpcb=_as_list(nic_cpcb_raw.get("sector")),
            adjacent_villages=adj_map,
            loaded=True,
        )
        log.info(
            "MP TOML cache warmed: zones=%d clearances=%d officers=%d clusters=%d dignitaries=%d logistics=%d vendors=%d",
            len(_CACHE.zones),
            len(_CACHE.clearances),
            len(_CACHE.officers),
            len(_CACHE.clusters),
            len(_CACHE.dignitaries),
            len(_CACHE.logistics),
            len(_CACHE.vendors),
        )
        return _CACHE


def get_mp_data() -> MPDataCache:
    """Return the cached MP datasets, warming the cache on first access."""
    if not _CACHE.loaded:
        return warm_cache()
    return _CACHE
