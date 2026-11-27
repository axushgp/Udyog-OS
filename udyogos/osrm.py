"""Road corridor distance & freight estimation via cached OSRM lookup + curated Indian hub matrix."""

from __future__ import annotations

import logging
import math
import threading
import urllib.error
import urllib.request
import json
from typing import Any, Final

from .llm import tls_context

log = logging.getLogger("udyogos.osrm")

OSRM_URL: Final = "https://router.project-osrm.org/route/v1/driving"
OSRM_TIMEOUT_S: Final = 2.5
ROAD_WINDING_FACTOR: Final = 1.28
AVG_TRUCK_KMPH: Final = 44.0

# Curated coordinates for India's major freight origins, ports, and regional markets.
CITY_COORDS: Final[dict[str, tuple[float, float, str]]] = {
    "indore": (22.7196, 75.8577, "Indore, MP"),
    "pithampur": (22.6108, 75.6805, "Pithampur, MP"),
    "dewas": (22.9676, 76.0534, "Dewas, MP"),
    "ujjain": (23.1765, 75.7885, "Ujjain, MP"),
    "bhopal": (23.2599, 77.4126, "Bhopal, MP"),
    "mandideep": (23.0956, 77.5150, "Mandideep, MP"),
    "narmadapuram": (22.7470, 77.7270, "Narmadapuram, MP"),
    "itarsi": (22.6126, 77.7654, "Itarsi Rail Junction, MP"),
    "ratlam": (23.3315, 75.0367, "Ratlam / NE-4, MP"),
    "jabalpur": (23.1815, 79.9864, "Jabalpur, MP"),
    "gwalior": (26.2183, 78.1828, "Gwalior, MP"),
    "central india": (23.2599, 77.4126, "Central India (Bhopal Hub)"),
    "madhya pradesh": (23.1815, 77.4126, "MP Regional Hub"),
    "mumbai": (19.0760, 72.8777, "Mumbai, MH"),
    "jnpt": (18.9499, 72.9510, "JNPT Nhava Sheva Port, MH"),
    "navasheva": (18.9499, 72.9510, "JNPT Nhava Sheva Port, MH"),
    "pune": (18.5204, 73.8567, "Pune Auto Belt, MH"),
    "nagpur": (21.1458, 79.0882, "Nagpur MIHAN, MH"),
    "ahmedabad": (23.0225, 72.5714, "Ahmedabad, GJ"),
    "vadodara": (22.3072, 73.1812, "Vadodara, GJ"),
    "ankleshwar": (21.6264, 73.0152, "Ankleshwar API Cluster, GJ"),
    "dahej": (21.7115, 72.5877, "Dahej PCPIR Port, GJ"),
    "hazira": (21.1160, 72.6480, "Hazira Port, GJ"),
    "mundra": (22.8395, 69.7213, "Mundra Port, GJ"),
    "kandla": (23.0330, 70.2190, "Deendayal Port Kandla, GJ"),
    "surat": (21.1702, 72.8311, "Surat, GJ"),
    "west india": (20.5937, 73.2500, "Western Corridor (GJ/MH)"),
    "gujarat": (22.3072, 72.8500, "Gujarat Industrial Corridor"),
    "delhi": (28.6139, 77.2090, "Delhi NCR"),
    "ncr": (28.4595, 77.0266, "Gurugram / Delhi NCR"),
    "gurgaon": (28.4595, 77.0266, "Gurugram, HR"),
    "noida": (28.5355, 77.3910, "Noida, UP"),
    "north india": (28.6139, 77.2090, "North India (NCR Hub)"),
    "jaipur": (26.9124, 75.7873, "Jaipur, RJ"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad Pharma/Tech, TS"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru, KA"),
    "chennai": (13.0827, 80.2707, "Chennai Port/Auto, TN"),
    "raipur": (21.2514, 81.6296, "Raipur, CG"),
    "kolkata": (22.5726, 88.3639, "Kolkata / Haldia, WB"),
    "pan-india": (21.1458, 79.0882, "Pan-India Central Hub (Nagpur)"),
    "export": (18.9499, 72.9510, "JNPT Export Gateway"),
}

_ROUTE_CACHE: dict[str, dict[str, Any]] = {}
_CACHE_LOCK = threading.Lock()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a))), 1)


def resolve_place(place: str, fallback_lat: float = 22.61, fallback_lng: float = 75.68) -> tuple[float, float, str]:
    raw = (place or "").strip()
    low = raw.lower()
    if low in CITY_COORDS:
        return CITY_COORDS[low]
    for key, coords in CITY_COORDS.items():
        if key in low:
            return coords
    return (fallback_lat, fallback_lng, raw or "Regional Corridor")


def _try_osrm_road(lat1: float, lng1: float, lat2: float, lng2: float) -> tuple[float, float] | None:
    url = f"{OSRM_URL}/{lng1:.5f},{lat1:.5f};{lng2:.5f},{lat2:.5f}?overview=false"
    req = urllib.request.Request(url, headers={"User-Agent": "UDYOG-OS/0.2"})
    try:
        with urllib.request.urlopen(req, timeout=OSRM_TIMEOUT_S, context=tls_context()) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        routes = payload.get("routes") or []
        if routes and isinstance(routes[0], dict):
            dist_km = round(float(routes[0]["distance"]) / 1000.0, 1)
            dur_h = round(float(routes[0]["duration"]) / 3600.0, 1)
            if dist_km > 0:
                return dist_km, dur_h
    except (OSError, urllib.error.URLError, ValueError, KeyError, TypeError) as exc:
        log.debug("OSRM lookup fallback to winding haversine: %s", exc)
    return None


def compute_corridor_route(
    from_lat: float,
    from_lng: float,
    place_name: str,
    *,
    direction: str = "inbound",
    use_live_osrm: bool = True,
) -> dict[str, Any]:
    """Compute realistic highway km, truck transit hours, and INR/ton freight cost."""
    to_lat, to_lng, resolved_label = resolve_place(place_name, fallback_lat=19.08, fallback_lng=72.88)
    cache_key = f"{from_lat:.3f},{from_lng:.3f}->{to_lat:.3f},{to_lng:.3f}:{int(use_live_osrm)}"

    with _CACHE_LOCK:
        cached = _ROUTE_CACHE.get(cache_key)
    if cached is not None:
        return {**cached, "place_label": place_name or resolved_label, "resolved_hub": resolved_label, "direction": direction}

    air_km = haversine_km(from_lat, from_lng, to_lat, to_lng)
    source = "haversine_winding"
    if air_km < 3.0:
        road_km = max(18.0, round(air_km * 1.4, 1))
        car_hours = round(road_km / 38.0, 1)
    else:
        osrm_hit = _try_osrm_road(from_lat, from_lng, to_lat, to_lng) if use_live_osrm else None
        if osrm_hit is not None:
            road_km, car_hours = osrm_hit
            source = "osrm_live"
        else:
            road_km = round(air_km * ROAD_WINDING_FACTOR, 1)
            car_hours = round(road_km / 54.0, 1)

    # Heavy commercial 20T truck runs slower + highway check-post/loading buffer
    truck_hours = round(max(1.2, (road_km / AVG_TRUCK_KMPH) + (1.5 if road_km > 150 else 0.5)), 1)
    # Full truck load freight formula in India (~Rs 4.10/km/ton + Rs 290/ton handling + toll factor)
    per_km_rate = 3.85 if road_km > 400 else 4.35
    cost_per_ton = round(290.0 + road_km * per_km_rate, 0)

    out = {
        "distance_km": road_km,
        "air_km": air_km,
        "transit_hours": truck_hours,
        "car_drive_hours": car_hours,
        "cost_per_ton_inr": cost_per_ton,
        "route_source": source,
    }
    with _CACHE_LOCK:
        if len(_ROUTE_CACHE) > 256:
            _ROUTE_CACHE.clear()
        _ROUTE_CACHE[cache_key] = out

    return {
        **out,
        "place_label": place_name or resolved_label,
        "resolved_hub": resolved_label,
        "direction": direction,
    }
