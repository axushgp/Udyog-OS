"""UDYOG-OS FastAPI web server: MP industrial intelligence API, SSE chat, DPR delivery, and SPA."""

from __future__ import annotations

import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Final

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import __version__, chat, llm, mp_tools
from .agents import dpr_agent
from .data_loader import get_mp_data, warm_cache
from .live import is_tavily_configured
from .paths import resolve_static_app_dir

load_dotenv()

log = logging.getLogger("udyogos.web")

_FALLBACK_ZONES: Final[list[dict[str, Any]]] = [
    {
        "id": "MPIDC-PTH-SEC3",
        "name": "Pithampur Industrial Area Sector III (Smart Industrial Park)",
        "district": "Dhar",
        "lat": 22.6108,
        "lng": 75.6805,
        "zone_type": "midc",
        "sector_dominant": "Auto & EV",
        "total_area_ha": 420.0,
        "available_area_ha": 17.0,
        "land_rate_min": 2700.0,
        "land_rate_max": 3000.0,
        "cetp": True,
        "nearest_icd_km": 9.5,
        "nearest_icd_name": "CONCOR ICD Tihi (Pithampur)",
        "power_substation_km": 1.8,
        "nh_access": "AB Road (NH-52) 4.2 km",
        "special_features": ["10 MLD CETP", "Narmada Bulk Water", "NATRAX Proximity"],
    },
    {
        "id": "MPIDC-PTH-SEZ",
        "name": "Pithampur Special Economic Zone (Phase II)",
        "district": "Dhar",
        "lat": 22.625,
        "lng": 75.642,
        "zone_type": "sez",
        "sector_dominant": "Pharmaceuticals & Engineering",
        "total_area_ha": 1100.0,
        "available_area_ha": 28.0,
        "land_rate_min": 3200.0,
        "land_rate_max": 3600.0,
        "cetp": True,
        "nearest_icd_km": 7.0,
        "nearest_icd_name": "CONCOR ICD Tihi (Pithampur)",
        "power_substation_km": 1.2,
        "nh_access": "NH-52 / Rau-Pithampur 4-lane",
        "special_features": ["SEZ Customs Bonded", "Export Duty Benefits", "CETP"],
    },
    {
        "id": "MPIDC-MND-IND",
        "name": "Mandideep Industrial Area",
        "district": "Raisen",
        "lat": 23.091,
        "lng": 77.523,
        "zone_type": "midc",
        "sector_dominant": "Engineering, Pharma & FMCG",
        "total_area_ha": 680.0,
        "available_area_ha": 14.5,
        "land_rate_min": 2300.0,
        "land_rate_max": 2600.0,
        "cetp": True,
        "nearest_icd_km": 16.0,
        "nearest_icd_name": "ICD Mandideep",
        "power_substation_km": 2.1,
        "nh_access": "NH-46 (Bhopal-Hoshangabad)",
        "special_features": ["Rail Siding", "Bhopal Metro/Airport Access", "CETP"],
    },
]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    warm_cache()
    yield


app = FastAPI(
    title="UDYOG-OS API",
    version=__version__,
    description="Madhya Pradesh Industrial Site, Subsidy, Clearance, and DPR Intelligence API.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

if origins := [o.strip() for o in os.getenv("UDYOGOS_CORS", "*").split(",") if o.strip()]:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )


class Turn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=4000)


class Conversation(BaseModel):
    messages: list[Turn] = Field(min_length=1, max_length=200)


class DPRRequest(BaseModel):
    project_name: str = "Pithampur Precision Manufacturing Unit"
    location: str = "Pithampur Sector III, Dhar, MP"
    sector: str = "Auto Components"
    capex_cr: float = 45.0
    total_incentive_cr: float = 13.8
    ebitda_margin_pct: float = 20.0
    notes: str = ""


@app.get("/api/health")
def health() -> dict[str, Any]:
    cache = get_mp_data()
    return {
        "status": "ok",
        "service": "udyogos",
        "version": __version__,
        "toml_loaded": cache.loaded,
        "counts": {
            "zones": len(cache.zones),
            "clearances": len(cache.clearances),
            "officers": len(cache.officers),
            "clusters": len(cache.clusters),
            "dignitaries": len(cache.dignitaries),
            "logistics": len(cache.logistics),
            "vendors": len(cache.vendors),
        },
        "llm_configured": llm.is_llm_configured(),
        "llm_model": llm.configured_model(),
        "tavily_configured": is_tavily_configured(),
    }


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    cache = get_mp_data()
    zones = cache.zones if cache.zones else _FALLBACK_ZONES
    districts = sorted({str(z.get("district") or "") for z in zones if z.get("district")})
    return {
        "state": "Madhya Pradesh",
        "policy_framework": (cache.subsidies.get("meta") or {}).get("policy_name")
        or "MP Industrial Promotion Policy 2021 (Amended 2025)",
        "single_window": "Invest MP (invest.mp.gov.in)",
        "totals": {
            "zones": len(zones),
            "districts": len(districts),
            "tools": len(mp_tools.MP_TOOLS),
            "clearances": len(cache.clearances) or 5,
            "vendors": len(cache.vendors) or 3,
        },
        "districts": districts,
        "zones": zones,
        "tools": list(mp_tools.MP_TOOLS.keys()),
    }


@app.get("/api/zones")
def list_zones(
    district: str = Query("", description="Filter by MP district (case-insensitive)"),
    sector: str = Query("", description="Filter by dominant sector (case-insensitive)"),
) -> dict[str, Any]:
    cache = get_mp_data()
    zones = cache.zones if cache.zones else _FALLBACK_ZONES
    source = "data/mp/zones.toml" if cache.zones else "static_fallback"

    filtered = zones
    if district.strip():
        d_l = district.strip().lower()
        filtered = [z for z in filtered if d_l in str(z.get("district") or "").lower()]
    if sector.strip():
        s_l = sector.strip().lower()
        filtered = [z for z in filtered if s_l in str(z.get("sector_dominant") or "").lower()]

    return {
        "count": len(filtered),
        "source": source,
        "zones": filtered,
    }


@app.post("/api/chat")
def chat_endpoint(conversation: Conversation) -> StreamingResponse:
    messages = [t.model_dump() for t in conversation.messages]
    try:
        chat.normalize_history(messages)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None

    def event_stream() -> Any:
        try:
            for event in chat.reply(messages):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception:
            log.exception("Chat stream failed")
            yield f"data: {json.dumps({'type': 'error', 'text': 'Something went wrong while generating the response.'})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'by': 'none', 'memory': ''})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@app.post("/api/dpr/{session_id}")
def trigger_dpr(
    session_id: str,
    payload: DPRRequest,
    background_tasks: BackgroundTasks,
    async_mode: bool = Query(False, description="Run DPR compilation in background"),
) -> dict[str, Any]:
    ctx = {**payload.model_dump(), "session_id": session_id}
    if async_mode:
        background_tasks.add_task(dpr_agent.compile_dpr_background, session_id, ctx)
        return {"status": "queued", "session_id": session_id, "download_url": f"/api/dpr/{session_id}"}
    card, summary = dpr_agent.compile_dpr_report(ctx)
    return {"status": "ready", "card": card, "summary": summary}


@app.get("/api/dpr/{session_id}")
def download_dpr(session_id: str) -> FileResponse:
    artifact = dpr_agent.get_dpr_artifact(session_id)
    if artifact is None:
        raise HTTPException(
            status_code=404,
            detail=f"DPR artifact for session {session_id!r} not found. Run compile_dpr or POST /api/dpr/{session_id} first.",
        )
    path, media_type = artifact
    return FileResponse(path, media_type=media_type, filename=path.name)


@app.api_route("/api", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/api/{rest:path}", methods=["GET", "HEAD"], include_in_schema=False)
def api_unknown(rest: str = "") -> JSONResponse:
    return JSONResponse({"detail": f"No API endpoint /api/{rest}. See /api/docs."}, status_code=404)


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def spa(path: str = "") -> FileResponse:
    build_dir = resolve_static_app_dir()
    if build_dir is None:
        raise HTTPException(
            status_code=503,
            detail="Frontend static build not found in static/app/ or frontend/dist/.",
        )
    target = (build_dir / path).resolve()
    if path and target.is_file() and build_dir.resolve() in target.parents:
        headers = {"Cache-Control": "public, max-age=31536000, immutable"} if path.startswith("assets/") else None
        return FileResponse(target, headers=headers)
    if Path(path).suffix:
        raise HTTPException(status_code=404, detail=f"No file {path}")
    return FileResponse(build_dir / "index.html", headers={"Cache-Control": "no-cache"})


def main() -> None:
    import uvicorn

    host = os.getenv("UDYOGOS_HOST", "127.0.0.1")
    port = int(os.getenv("UDYOGOS_PORT", "8000"))
    uvicorn.run("udyogos.web:app", host=host, port=port, reload=False)
