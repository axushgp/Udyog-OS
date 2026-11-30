"""UDYOG-OS FastAPI web server: Industrial OS workspaces, multi-agent APIs, SSE chat, and SPA."""

from __future__ import annotations

import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Final, Literal

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field

from . import __version__, chat, db, impact, llm, mp_tools, qr, voice
from .agents import arbitrage_agent, dpr_agent, finance_agent, ops_agent, packet_agent, procurement_agent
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
    db.init_db()
    yield


app = FastAPI(
    title="UDYOG-OS API",
    version=__version__,
    description="Madhya Pradesh Industrial OS, Site Arbitrage, Procurement, Regulatory & DPR Intelligence API.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

if origins := [o.strip() for o in os.getenv("UDYOGOS_CORS", "*").split(",") if o.strip()]:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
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


class WorkspaceCreate(BaseModel):
    name: str = ""
    sector: str = Field(default="Auto Components", min_length=1, max_length=120)
    district: str = Field(default="Dhar", min_length=1, max_length=80)
    zone_id: str = Field(default="", max_length=120)
    acres: float = Field(default=3.0, gt=0.0, le=5000.0)
    capex_cr: float = Field(default=10.0, gt=0.0, le=50000.0)
    workers: int = Field(default=60, ge=1, le=100000)
    raw_material_origin: str = "Mumbai"
    customer_region: str = "Delhi NCR"
    plant_type: str = "Manufacturing Unit"
    nic_code: str = ""
    cpcb_category: str = ""
    run_analysis: bool = True


class ArbitrageRequest(BaseModel):
    sector: str = Field(min_length=1, max_length=120)
    acres: float = Field(default=5.0, gt=0.0, le=5000.0)
    capex_cr: float = Field(default=20.0, gt=0.0, le=50000.0)
    workers: int = Field(default=120, ge=1, le=100000)
    preferred_district: str = ""
    raw_material_origin: str = "Mumbai"
    customer_region: str = "Delhi NCR"
    plant_type: str = "Manufacturing Unit"


class ProcurementSearchRequest(BaseModel):
    category: str = Field(min_length=1, max_length=120)
    sector: str = "Manufacturing"
    district: str = "Dhar"
    location_hint: str = ""


class RFQCreateRequest(BaseModel):
    vendor_name: str = Field(min_length=1, max_length=200)
    category: str = "Industrial EPC"
    source: str = "mp_catalog"
    location: str = "Madhya Pradesh"
    contact: str = ""
    source_url: str = ""
    cost_band: str = "BOQ Request"
    lead_time_weeks: int = Field(default=8, ge=1, le=200)
    boq_summary: str = ""
    status: str = "Draft"


class RFQPatchRequest(BaseModel):
    status: str | None = None
    quoted_price_inr: float | None = None
    quoted_gst_pct: float | None = None
    quoted_lead_weeks: int | None = None
    warranty_months: int | None = None
    quote_raw: str | None = None
    boq_summary: str | None = None


class ParseQuoteRequest(BaseModel):
    quote_text: str = Field(min_length=1, max_length=4000)
    vendor_name: str = ""
    benchmark_inr: float | None = Field(default=None, gt=0.0)
    rfq_id: str | None = None
    workspace_id: str | None = None
    category: str | None = None
    target_discount_pct: float | None = None


class WorkspaceRunOverrides(BaseModel):
    raw_material_origin: str | None = None
    customer_region: str | None = None
    acres: float | None = Field(default=None, gt=0.0, le=5000.0)
    capex_cr: float | None = Field(default=None, gt=0.0, le=50000.0)
    workers: int | None = Field(default=None, ge=1, le=100000)
    district: str | None = None
    sector: str | None = None
    zone_id: str | None = None


class CompliancePatchRequest(BaseModel):
    done: bool
    notes: str | None = None


class ShopFloorRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=2000)
    line_name: str | None = None
    severity: str | None = None


class TReDSSimulateRequest(BaseModel):
    capex_cr: float | None = Field(default=None, gt=0.0)
    annual_revenue_cr: float | None = Field(default=None, gt=0.0)
    receivable_days: int = Field(default=60, ge=1, le=365)
    msme_share_pct: float = Field(default=70.0, ge=0.0, le=100.0)
    cc_rate_pct: float | None = Field(default=None, ge=0.0, le=40.0)
    bank_cc_rate_pct: float | None = Field(default=None, ge=0.0, le=40.0)
    treds_rate_pct: float = Field(default=8.2, ge=0.0, le=40.0)


class BlueprintBlockPayload(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    kind: str = Field(pattern="^(shed|solar|warehouse|etp|substation|docks|admin)$")
    label: str = Field(min_length=1, max_length=120)
    x: float = Field(ge=0.0, le=1.0)
    y: float = Field(ge=0.0, le=1.0)
    w: float = Field(gt=0.0, le=1.0)
    h: float = Field(gt=0.0, le=1.0)
    heightM: float = Field(default=10.0, ge=1.5, le=40.0)
    notes: str | None = None


class BlueprintSaveRequest(BaseModel):
    version: int = 1
    gridSnapM: float = Field(default=2.0, ge=0.0, le=20.0)
    blocks: list[BlueprintBlockPayload] = Field(min_length=1, max_length=40)


class CapitalProfileUpdateRequest(BaseModel):
    project_type: Literal["greenfield", "expansion"] | None = None
    promoter_category: str | None = Field(default=None, max_length=40)
    vintage_years: int | None = Field(default=None, ge=0, le=50)
    udyam_pre_capex: bool | None = None
    rural_location: bool | None = None
    land_cr: float | None = Field(default=None, ge=0.0, le=20000.0)
    civil_cr: float | None = Field(default=None, ge=0.0, le=20000.0)
    plant_machinery_cr: float | None = Field(default=None, gt=0.0, le=30000.0)
    etp_solar_cr: float | None = Field(default=None, ge=0.0, le=5000.0)
    preop_idc_cr: float | None = Field(default=None, ge=0.0, le=5000.0)
    debt_ratio_pct: float | None = Field(default=None, ge=0.0, le=85.0)
    interest_rate_pct: float | None = Field(default=None, ge=4.0, le=22.0)
    loan_tenure_years: int | None = Field(default=None, ge=1, le=15)
    moratorium_months: int | None = Field(default=None, ge=0, le=24)
    collateral_cr: float | None = Field(default=None, ge=0.0, le=5000.0)
    use_cgtmse: bool | None = None
    ebitda_margin_pct: float | None = Field(default=None, ge=5.0, le=60.0)
    asset_turnover_x: float | None = Field(default=None, ge=0.5, le=6.0)
    receivable_days: int | None = Field(default=None, ge=15, le=180)
    inventory_days: int | None = Field(default=None, ge=7, le=180)
    payable_days: int | None = Field(default=None, ge=0, le=150)
    treds_carveout_pct: float | None = Field(default=None, ge=0.0, le=90.0)
    cc_rate_pct: float | None = Field(default=None, ge=5.0, le=22.0)
    treds_rate_pct: float | None = Field(default=None, ge=4.0, le=18.0)
    investor_equity_share_pct: float | None = Field(default=None, ge=0.0, le=80.0)
    exit_ebitda_multiple: float | None = Field(default=None, ge=2.0, le=12.0)
    anchor_rfq_quotes: bool | None = None
    report_mode: Literal["debt", "investor"] | None = None


class SchemeDiscoverRequest(BaseModel):
    sector: str = Field(default="", max_length=120)
    district: str = Field(default="", max_length=80)


def _attach_impact(ws: dict[str, Any]) -> dict[str, Any]:
    out = dict(ws)
    out["impact_receipt"] = impact.build_impact_receipt(out.get("snapshot") or {})
    return out


def _require_workspace(ws_id: str, auto_analyze: bool = False) -> dict[str, Any]:
    ws = db.get_workspace(ws_id)
    if ws is None:
        raise HTTPException(status_code=404, detail=f"Workspace {ws_id!r} not found.")
    if auto_analyze and not ws.get("snapshot"):
        ws = _run_workspace_analysis(ws)
    return ws


def _run_workspace_analysis(ws: dict[str, Any]) -> dict[str, Any]:
    """Execute full MP industrial intelligence + arbitrage + DPR pipeline for a workspace."""
    warm_cache()
    zones = get_mp_data().zones
    ws_zone_id = str(ws.get("zone_id") or "")
    matched_zone = next((z for z in zones if str(z.get("id") or "").lower() == ws_zone_id.lower()), None)

    district = str(ws.get("district") or (matched_zone.get("district") if matched_zone else "Dhar"))
    sector = str(ws.get("sector") or "Auto Components")
    plant_type = str(ws.get("plant_type") or "Manufacturing Unit")
    acres = max(float(ws.get("acres") or 3.0), 0.1)
    capex_cr = max(float(ws.get("capex_cr") or 10.0), 0.5)
    workers = max(int(ws.get("workers") or 60), 1)
    origin = str(ws.get("raw_material_origin") or "Mumbai")
    destination = str(ws.get("customer_region") or "Delhi NCR")
    tier = "Mega" if capex_cr >= 100.0 else ("Large" if capex_cr >= 50.0 else "MSME")

    site_loc = str(matched_zone.get("name")) if matched_zone else district
    site_card, site_sum = mp_tools.assess_site(site_loc, sector, plant_type, acres)
    effective_zone_id = ws_zone_id if matched_zone else str(site_sum.get("zone_id") or "pithampur-sector-1-2-3")
    effective_zone_name = str(matched_zone.get("name")) if matched_zone else str(site_sum.get("zone_name") or effective_zone_id)
    zone_type = "SEZ" if (matched_zone and str(matched_zone.get("zone_type")).lower() == "sez") else "MPIDC Notified Industrial Area"

    poll_card, poll_sum = mp_tools.run_pollution_check(sector, plant_type, "Industrial process effluent")
    sub_card, sub_sum = mp_tools.calculate_subsidies(district, sector, capex_cr, workers, tier)
    clr_card, clr_sum = mp_tools.get_clearance_pipeline(sector, zone_type, tier)
    off_card, off_sum = mp_tools.get_nodal_officers(district, ["Land", "CTE", "Power", "Subsidies"])
    grav_card, grav_sum = mp_tools.run_supply_chain_gravity(effective_zone_id, origin, destination, sector)
    panch_card, panch_sum = mp_tools.run_panchayat_friction_check(effective_zone_id, plant_type)
    arb_card, arb_sum = arbitrage_agent.evaluate_site_arbitrage(
        sector=sector,
        acres=acres,
        capex_cr=capex_cr,
        workers=workers,
        preferred_district=district,
        raw_material_origin=origin,
        customer_region=destination,
        plant_type=plant_type,
    )
    existing_snap = ws.get("snapshot") if isinstance(ws.get("snapshot"), dict) else {}
    ws_for_cma = {
        **ws,
        "zone_id": effective_zone_id,
        "district": district,
        "sector": sector,
        "acres": acres,
        "capex_cr": capex_cr,
        "workers": workers,
        "snapshot": existing_snap,
    }
    cma_pkg = finance_agent.compute_cma_and_prospectus(ws_for_cma)
    sub_card = cma_pkg["subsidy_summary"]
    sub_sum = {
        "policy_framework": sub_card["policy_framework"],
        "policy_track": sub_card.get("policy_track", ""),
        "efci_cr": sub_card.get("efci_cr", 0.0),
        "total_incentive_cr": sub_card["total_incentive_cr"],
        "effective_capex_reduction_pct": sub_card["effective_capex_reduction_pct"],
        "capex_cr": capex_cr,
    }
    cost_proj = cma_pkg["cost_of_project"]
    dpr_card, dpr_sum = dpr_agent.compile_dpr_report(
        {
            "session_id": ws["id"],
            "project_name": ws["name"],
            "location": f"{effective_zone_name}, {district}, MP",
            "sector": sector,
            "capex_cr": capex_cr,
            "land_cost_cr": float(cost_proj.get("land_cr") or 0.0),
            "total_incentive_cr": sub_sum.get("total_incentive_cr", 0.0),
            "cma_package": cma_pkg,
            "site_summary": site_sum,
            "pollution_summary": poll_sum,
            "clearance_summary": clr_sum,
            "supply_summary": grav_sum,
        }
    )

    snapshot = {
        "analyzed_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "site": site_card,
        "zone_assessment": site_card,
        "pollution": poll_card,
        "pollution_assessment": poll_card,
        "subsidies": sub_card,
        "subsidy_breakdown": sub_card,
        "clearances": clr_card,
        "clearance_pipeline": clr_card,
        "officers": off_card,
        "officer_contacts": off_card,
        "supply_chain": grav_card,
        "supply_chain_gravity": grav_card,
        "panchayat": panch_card,
        "panchayat_protocol": panch_card,
        "arbitrage": arb_card,
        "arbitrage_debate": arb_card,
        "dpr": dpr_card,
        "dpr_ready": dpr_card,
        "capital_profile": cma_pkg["capital_profile"],
        "cost_of_project": cma_pkg["cost_of_project"],
        "means_of_finance": cma_pkg["means_of_finance"],
        "scheme_matches": cma_pkg["scheme_matches"],
        "cma_model": cma_pkg["cma_model"],
        "investor_prospectus": cma_pkg["investor_prospectus"],
        "summaries": {
            "site": site_sum,
            "pollution": poll_sum,
            "subsidies": sub_sum,
            "clearances": clr_sum,
            "officers": off_sum,
            "supply_chain": grav_sum,
            "panchayat": panch_sum,
            "arbitrage": arb_sum,
            "dpr": dpr_sum,
        },
    }
    existing_bp = existing_snap.get("custom_blueprint")
    if isinstance(existing_bp, dict):
        snapshot["custom_blueprint"] = existing_bp
    if isinstance(existing_snap.get("live_scheme_circulars"), dict):
        snapshot["live_scheme_circulars"] = existing_snap["live_scheme_circulars"]
    updated = db.update_workspace_snapshot(
        ws["id"],
        snapshot,
        updates={
            "zone_id": effective_zone_id,
            "district": district,
            "nic_code": str(poll_sum.get("nic_code") or ws.get("nic_code") or "29301"),
            "cpcb_category": str(poll_sum.get("cpcb_category") or ws.get("cpcb_category") or "Orange"),
            "status": "Active · Analyzed",
        },
    )
    return updated or ws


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
        "db_backend": db.db_backend(),
        "supabase_configured": db.is_supabase_configured(),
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


@app.get("/api/logistics")
def list_logistics_nodes() -> dict[str, Any]:
    cache = get_mp_data()
    nodes = cache.logistics
    return {
        "count": len(nodes),
        "source": "data/mp/logistics.toml" if nodes else "empty",
        "nodes": nodes,
    }


@app.get("/api/workspaces")
def list_workspaces_endpoint() -> dict[str, Any]:
    items = db.list_workspaces()
    return {"count": len(items), "workspaces": items}


def _resolve_zone_id_for_district(
    district: str,
    sector: str,
    plant_type: str,
    acres: float,
) -> str:
    """Resolve the best-fit MPIDC zone_id for a given district and sector."""
    warm_cache()
    zones = get_mp_data().zones
    dist_l = district.strip().lower()
    sec_l = sector.strip().lower()
    in_district = [z for z in zones if str(z.get("district") or "").strip().lower() == dist_l]
    if in_district:
        req_ha = max(acres, 0.1) * 0.404686
        best = max(
            in_district,
            key=lambda z: (
                1 if sec_l and sec_l in str(z.get("sector_dominant") or "").lower() else 0,
                1 if float(z.get("available_area_ha") or 0.0) >= req_ha else 0,
                1 if z.get("cetp") else 0,
            ),
        )
        return str(best.get("id") or "pithampur-sector-1-2-3")
    _, site_sum = mp_tools.assess_site(district, sector, plant_type, acres)
    return str(site_sum.get("zone_id") or "pithampur-sector-1-2-3")


@app.post("/api/workspaces")
def create_workspace_endpoint(payload: WorkspaceCreate) -> dict[str, Any]:
    data = payload.model_dump()
    run_analysis = bool(data.pop("run_analysis", True))
    if not data["zone_id"].strip():
        data["zone_id"] = _resolve_zone_id_for_district(
            data["district"],
            data["sector"],
            data["plant_type"],
            data["acres"],
        )
    if not data["nic_code"] or not data["cpcb_category"]:
        _, poll_sum = mp_tools.run_pollution_check(
            data["sector"],
            data["plant_type"],
            "Industrial process effluent",
        )
        data["nic_code"] = data["nic_code"] or str(poll_sum.get("nic_code") or "29301")
        data["cpcb_category"] = data["cpcb_category"] or str(poll_sum.get("cpcb_category") or "Orange")
    if not data["name"].strip():
        data["name"] = f"{data['sector']} Unit ({data['district']})"

    ws = db.create_workspace(data)
    if run_analysis and ws:
        ws = _run_workspace_analysis(ws)
    return {"workspace": _attach_impact(ws)}


@app.get("/api/workspaces/{ws_id}")
def get_workspace_endpoint(ws_id: str) -> dict[str, Any]:
    return {"workspace": _attach_impact(_require_workspace(ws_id, auto_analyze=True))}


@app.get("/api/workspaces/{ws_id}/impact")
def get_workspace_impact_endpoint(ws_id: str) -> dict[str, Any]:
    ws = _require_workspace(ws_id, auto_analyze=True)
    return impact.build_impact_receipt(ws.get("snapshot") or {})


@app.delete("/api/workspaces/{ws_id}")
def delete_workspace_endpoint(ws_id: str) -> dict[str, Any]:
    _require_workspace(ws_id)
    db.delete_workspace(ws_id)
    return {"deleted": True, "id": ws_id}


def _apply_run_overrides(ws_id: str, overrides: WorkspaceRunOverrides | None) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    if overrides:
        patch = {k: v for k, v in overrides.model_dump().items() if v is not None and (not isinstance(v, str) or v.strip())}
        if "district" in patch and "zone_id" not in patch:
            patch["zone_id"] = _resolve_zone_id_for_district(
                str(patch["district"]),
                str(patch.get("sector") or ws.get("sector") or "Auto Components"),
                str(ws.get("plant_type") or "Manufacturing Unit"),
                float(patch.get("acres") or ws.get("acres") or 3.0),
            )
        if patch:
            ws = db.update_workspace_fields(ws_id, patch) or ws
    return _run_workspace_analysis(ws)


@app.post("/api/workspaces/{ws_id}/run")
def run_workspace_endpoint(ws_id: str, payload: WorkspaceRunOverrides | None = None) -> dict[str, Any]:
    return {"workspace": _attach_impact(_apply_run_overrides(ws_id, payload))}


@app.post("/api/workspaces/{ws_id}/analyze")
def analyze_workspace_endpoint(ws_id: str, payload: WorkspaceRunOverrides | None = None) -> dict[str, Any]:
    return {"workspace": _attach_impact(_apply_run_overrides(ws_id, payload))}


@app.put("/api/workspaces/{ws_id}/blueprint")
@app.patch("/api/workspaces/{ws_id}/blueprint", include_in_schema=False)
def save_workspace_blueprint(ws_id: str, payload: BlueprintSaveRequest) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    snapshot = dict(ws.get("snapshot") or {})
    bp_dict = payload.model_dump()
    bp_dict["updatedAt"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    snapshot["custom_blueprint"] = bp_dict
    updated = db.update_workspace_snapshot(ws_id, snapshot)
    return {"workspace": updated or ws, "custom_blueprint": bp_dict}


@app.post("/api/arbitrage")
def arbitrage_endpoint(payload: ArbitrageRequest) -> dict[str, Any]:
    card, summary = arbitrage_agent.evaluate_site_arbitrage(
        sector=payload.sector,
        acres=payload.acres,
        capex_cr=payload.capex_cr,
        workers=payload.workers,
        preferred_district=payload.preferred_district,
        raw_material_origin=payload.raw_material_origin,
        customer_region=payload.customer_region,
        plant_type=payload.plant_type,
    )
    return {"card": card, "summary": summary}


@app.get("/api/workspaces/{ws_id}/packet.zip")
def download_regulatory_packet(ws_id: str) -> Response:
    ws = _require_workspace(ws_id)
    zip_bytes = packet_agent.build_regulatory_zip(ws)
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{ws_id}_regulatory_packet.zip"'},
    )


@app.get("/api/workspaces/{ws_id}/dpi-schemas")
def get_dpi_schemas(ws_id: str) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    return packet_agent.build_dpi_schemas(ws)


def _share_url_for_workspace(request: Request, ws_id: str) -> str:
    if public_base := os.getenv("UDYOGOS_PUBLIC_WEB_URL", "").strip().rstrip("/"):
        return f"{public_base}/share/{ws_id}"
    xf_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    xf_host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    if xf_host and xf_proto in {"http", "https"}:
        base = f"{xf_proto}://{xf_host}"
    else:
        base = str(request.base_url).rstrip("/")
    return f"{base}/share/{ws_id}"


@app.put("/api/workspaces/{ws_id}/capital")
@app.patch("/api/workspaces/{ws_id}/capital", include_in_schema=False)
def update_workspace_capital(ws_id: str, payload: CapitalProfileUpdateRequest) -> dict[str, Any]:
    ws = _require_workspace(ws_id, auto_analyze=True)
    patch = {k: v for k, v in payload.model_dump().items() if v is not None}
    cma_pkg = finance_agent.compute_cma_and_prospectus(ws, patch)
    snap = dict(ws.get("snapshot") or {})
    snap["capital_profile"] = cma_pkg["capital_profile"]
    snap["cost_of_project"] = cma_pkg["cost_of_project"]
    snap["means_of_finance"] = cma_pkg["means_of_finance"]
    snap["scheme_matches"] = cma_pkg["scheme_matches"]
    snap["cma_model"] = cma_pkg["cma_model"]
    snap["investor_prospectus"] = cma_pkg["investor_prospectus"]
    snap["subsidies"] = cma_pkg["subsidy_summary"]
    snap["subsidy_breakdown"] = cma_pkg["subsidy_summary"]

    summaries = dict(snap.get("summaries") or {})
    summaries["subsidies"] = {
        "policy_framework": cma_pkg["subsidy_summary"]["policy_framework"],
        "policy_track": cma_pkg["subsidy_summary"].get("policy_track", ""),
        "efci_cr": cma_pkg["subsidy_summary"].get("efci_cr", 0.0),
        "total_incentive_cr": cma_pkg["subsidy_summary"]["total_incentive_cr"],
        "effective_capex_reduction_pct": cma_pkg["subsidy_summary"]["effective_capex_reduction_pct"],
        "capex_cr": cma_pkg["cost_of_project"]["fixed_capex_cr"],
    }
    snap["summaries"] = summaries

    dpr_card, dpr_sum = dpr_agent.compile_dpr_report(
        {
            "session_id": ws["id"],
            "project_name": ws["name"],
            "location": f"{ws.get('zone_id')}, {ws.get('district')}, MP",
            "sector": ws.get("sector"),
            "capex_cr": cma_pkg["cost_of_project"]["fixed_capex_cr"],
            "land_cost_cr": float(cma_pkg["cost_of_project"].get("land_cr") or 0.0),
            "total_incentive_cr": cma_pkg["subsidy_summary"]["total_incentive_cr"],
            "debt_ratio": float(cma_pkg["capital_profile"]["debt_ratio_pct"]) / 100.0,
            "interest_rate_pct": float(cma_pkg["capital_profile"]["interest_rate_pct"]),
            "loan_tenure_years": int(cma_pkg["capital_profile"]["loan_tenure_years"]),
            "ebitda_margin_pct": float(cma_pkg["capital_profile"]["ebitda_margin_pct"]),
            "cma_package": cma_pkg,
            "site_summary": summaries.get("site"),
            "pollution_summary": summaries.get("pollution"),
            "clearance_summary": summaries.get("clearances"),
            "supply_summary": summaries.get("supply_chain"),
        }
    )
    snap["dpr"] = dpr_card
    snap["dpr_ready"] = dpr_card
    summaries["dpr"] = dpr_sum

    updated = db.update_workspace_snapshot(ws_id, snap)
    return {"workspace": _attach_impact(updated or {**ws, "snapshot": snap}), "capital_package": cma_pkg}


@app.post("/api/workspaces/{ws_id}/schemes/discover")
def discover_workspace_schemes(ws_id: str, payload: SchemeDiscoverRequest | None = None) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    res = finance_agent.discover_live_schemes(
        ws,
        sector=payload.sector if payload else "",
        district=payload.district if payload else "",
    )
    snap = dict(ws.get("snapshot") or {})
    snap["live_scheme_circulars"] = res
    db.update_workspace_snapshot(ws_id, snap)
    return res


@app.get("/api/workspaces/{ws_id}/cma.json")
def get_workspace_cma_json(ws_id: str) -> dict[str, Any]:
    ws = _require_workspace(ws_id, auto_analyze=True)
    snap = ws.get("snapshot") if isinstance(ws.get("snapshot"), dict) else {}
    if isinstance(snap.get("cma_model"), dict) and isinstance(snap.get("cost_of_project"), dict):
        return {
            "workspace_id": ws_id,
            "capital_profile": snap.get("capital_profile"),
            "cost_of_project": snap.get("cost_of_project"),
            "means_of_finance": snap.get("means_of_finance"),
            "scheme_matches": snap.get("scheme_matches"),
            "cma_model": snap.get("cma_model"),
            "investor_prospectus": snap.get("investor_prospectus"),
        }
    pkg = finance_agent.compute_cma_and_prospectus(ws)
    return {"workspace_id": ws_id, **pkg}


@app.get("/api/workspaces/{ws_id}/cma.csv")
def download_workspace_cma_csv(ws_id: str) -> Response:
    ws = _require_workspace(ws_id, auto_analyze=True)
    pkg = finance_agent.compute_cma_and_prospectus(ws)
    csv_bytes = finance_agent.cma_to_csv_bytes(ws, pkg)
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{ws_id}_cma_schedule.csv"'},
    )


@app.get("/api/workspaces/{ws_id}/prospectus.pdf")
def download_workspace_prospectus_pdf(
    ws_id: str,
    request: Request,
    mode: Literal["investor", "debt"] = Query("investor", description="Export debt CMA appraisal or investor prospectus"),
) -> Response:
    ws = _require_workspace(ws_id, auto_analyze=True)
    share_url = _share_url_for_workspace(request, ws_id)
    pdf_bytes = packet_agent.build_investor_prospectus_pdf(ws, share_url, mode=mode)
    suffix = "investor_prospectus" if mode == "investor" else "bank_cma_appraisal"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ws_id}_{suffix}.pdf"'},
    )


@app.get("/api/workspaces/{ws_id}/brief.pdf")
def download_executive_brief_pdf(ws_id: str, request: Request) -> Response:
    ws = _require_workspace(ws_id, auto_analyze=True)
    share_url = _share_url_for_workspace(request, ws_id)
    pdf_bytes = packet_agent.build_executive_brief_pdf(ws, share_url)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ws_id}_executive_brief.pdf"'},
    )


@app.get("/api/workspaces/{ws_id}/qr.svg")
def get_workspace_qr_svg(ws_id: str, request: Request) -> Response:
    _require_workspace(ws_id)
    share_url = _share_url_for_workspace(request, ws_id)
    svg = qr.qr_svg(share_url)
    return Response(
        content=svg.encode("utf-8"),
        media_type="image/svg+xml; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/procurement/search")
def search_procurement_suppliers(payload: ProcurementSearchRequest) -> dict[str, Any]:
    return procurement_agent.search_suppliers(
        category=payload.category,
        sector=payload.sector,
        district=payload.district,
        location_hint=payload.location_hint,
    )


@app.post("/api/workspaces/{ws_id}/rfq")
@app.post("/api/workspaces/{ws_id}/rfqs", include_in_schema=False)
def add_workspace_rfq(ws_id: str, payload: RFQCreateRequest) -> dict[str, Any]:
    _require_workspace(ws_id)
    entry = db.add_rfq_entry(ws_id, payload.model_dump())
    return {"rfq": entry}


@app.patch("/api/rfq/{rfq_id}")
@app.patch("/api/rfqs/{rfq_id}", include_in_schema=False)
def patch_rfq_entry(rfq_id: str, payload: RFQPatchRequest) -> dict[str, Any]:
    patch = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not patch:
        raise HTTPException(status_code=400, detail="No RFQ fields provided for update.")
    updated = db.update_rfq_entry(rfq_id, patch)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"RFQ entry {rfq_id!r} not found.")
    return {"rfq": updated}


@app.post("/api/procurement/parse-quote")
def parse_quote_endpoint(payload: ParseQuoteRequest) -> dict[str, Any]:
    v_name = payload.vendor_name
    if payload.rfq_id and not v_name:
        row = db.get_rfq_entry(payload.rfq_id)
        if row:
            v_name = str(row.get("vendor_name") or "")
    parsed = procurement_agent.parse_vendor_quote(
        quote_text=payload.quote_text,
        vendor_name=v_name,
        benchmark_inr=payload.benchmark_inr,
    )
    rfq_updated = None
    if payload.rfq_id:
        rfq_patch: dict[str, Any] = {
            "status": "Quote Received",
            "quote_raw": payload.quote_text,
        }
        if parsed["quoted_price_inr"] is not None:
            rfq_patch["quoted_price_inr"] = parsed["quoted_price_inr"]
        if parsed["quoted_gst_pct"] is not None:
            rfq_patch["quoted_gst_pct"] = parsed["quoted_gst_pct"]
        if parsed["quoted_lead_weeks"] is not None:
            rfq_patch["quoted_lead_weeks"] = parsed["quoted_lead_weeks"]
        if parsed["warranty_months"] is not None:
            rfq_patch["warranty_months"] = parsed["warranty_months"]
        rfq_updated = db.update_rfq_entry(payload.rfq_id, rfq_patch)
    parsed["rfq_updated"] = rfq_updated
    return parsed


@app.patch("/api/workspaces/{ws_id}/compliance/{task_id}")
def toggle_workspace_compliance(
    ws_id: str,
    task_id: str,
    payload: CompliancePatchRequest,
) -> dict[str, Any]:
    _require_workspace(ws_id)
    updated = db.toggle_compliance_task(ws_id, task_id, payload.done, payload.notes)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Compliance task {task_id!r} not found in {ws_id!r}.")
    return {"task": updated}


@app.post("/api/workspaces/{ws_id}/radar")
def workspace_regulatory_radar(ws_id: str) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    return ops_agent.scan_regulatory_radar(
        sector=str(ws.get("sector") or "Manufacturing"),
        district=str(ws.get("district") or "Dhar"),
        nic_code=str(ws.get("nic_code") or "29301"),
    )


@app.post("/api/workspaces/{ws_id}/shopfloor")
def log_shop_floor_incident(ws_id: str, payload: ShopFloorRequest) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    analysis = ops_agent.parse_shop_floor_log(payload.transcript, str(ws.get("sector") or "Manufacturing"))
    line_name = (payload.line_name or "").strip() or analysis["line_name"]
    severity = (payload.severity or "").strip() or analysis["severity"]
    entry = db.add_shop_floor_log(
        ws_id,
        line_name=line_name,
        severity=severity,
        transcript=payload.transcript,
        action_item=analysis["action_item"],
    )
    return {"log": entry, "analysis": analysis}


@app.get("/api/workspaces/{ws_id}/tally.xml")
def download_tally_xml(ws_id: str) -> Response:
    ws = _require_workspace(ws_id)
    xml_text = ops_agent.build_tally_xml(ws)
    return Response(
        content=xml_text.encode("utf-8"),
        media_type="application/xml; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{ws_id}_tally_masters.xml"'},
    )


@app.get("/api/workspaces/{ws_id}/tally-preview")
def get_tally_preview(ws_id: str) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    return ops_agent.tally_preview_payload(ws)


@app.post("/api/workspaces/{ws_id}/treds-simulate")
@app.post("/api/workspaces/{ws_id}/treds")
def simulate_workspace_treds(ws_id: str, payload: TReDSSimulateRequest) -> dict[str, Any]:
    ws = _require_workspace(ws_id)
    capex_cr = payload.capex_cr if payload.capex_cr is not None else float(ws.get("capex_cr") or 10.0)
    annual_rev_cr = (
        payload.annual_revenue_cr
        if payload.annual_revenue_cr is not None
        else round(capex_cr * 1.5, 2)
    )
    cc_rate = payload.bank_cc_rate_pct if payload.bank_cc_rate_pct is not None else (payload.cc_rate_pct if payload.cc_rate_pct is not None else 11.5)
    return ops_agent.simulate_treds_cashflow(
        capex_cr=capex_cr,
        annual_revenue_cr=annual_rev_cr,
        receivable_days=payload.receivable_days,
        msme_share_pct=payload.msme_share_pct,
        cc_rate_pct=cc_rate,
        treds_rate_pct=payload.treds_rate_pct,
    )


@app.post("/api/voice/transcribe")
async def transcribe_voice_endpoint(request: Request) -> JSONResponse:
    ct = (request.headers.get("content-type") or "").strip().lower()
    if ct.startswith("application/json"):
        try:
            body = await request.json()
        except ValueError:
            return JSONResponse(
                status_code=400,
                content={"error": "Invalid JSON body.", "voice_source": "none"},
            )
        if not isinstance(body, dict):
            return JSONResponse(
                status_code=400,
                content={"error": "JSON body must be an object.", "voice_source": "none"},
            )
        transcript = str(
            body.get("transcript") or body.get("text") or body.get("text_override") or ""
        ).strip()
        mode = str(body.get("mode") or request.query_params.get("mode") or "setup")
        if not transcript:
            return JSONResponse(
                status_code=400,
                content={"error": "Empty transcript text in JSON payload.", "voice_source": "none"},
            )
        res = voice.transcribe_and_extract(
            b"",
            "application/json",
            mode=mode,
            text_override=transcript,
        )
    else:
        raw_bytes = await request.body()
        audio_mime = request.headers.get("x-audio-mime") or ct or "audio/webm"
        mode = request.headers.get("x-voice-mode") or request.query_params.get("mode") or "setup"
        res = voice.transcribe_and_extract(raw_bytes, audio_mime, mode=mode)

    if "error" in res:
        status_code = int(res.pop("status_code", 400))
        return JSONResponse(status_code=status_code, content=res)
    return JSONResponse(status_code=200, content=res)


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
        ws = db.get_workspace(session_id)
        if ws is not None:
            ws = _run_workspace_analysis(ws)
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
