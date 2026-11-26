"""End-to-end integration tests for UDYOG-OS (FastAPI routes, 13 MP tools, DPR PDF export, and 3 demo journeys)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from udyogos import chat, mp_tools
from udyogos.data_loader import warm_cache
from udyogos.web import app


def test_overview_health_and_zones() -> None:
    warm_cache()
    client = TestClient(app)

    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    h = r_health.json()
    assert h["status"] == "ok"
    assert h["counts"]["zones"] >= 8
    assert h["counts"]["clearances"] >= 12
    assert h["counts"]["dignitaries"] >= 10

    r_over = client.get("/api/overview")
    assert r_over.status_code == 200
    over = r_over.json()
    assert over["state"] == "Madhya Pradesh"
    assert over["totals"]["tools"] == 13
    assert len(over["zones"]) >= 8

    r_zones = client.get("/api/zones")
    assert r_zones.status_code == 200
    z = r_zones.json()
    assert z["source"] == "data/mp/zones.toml"
    assert z["count"] >= 8


def test_all_13_tools_and_real_pdf_dpr() -> None:
    warm_cache()

    c1, _ = mp_tools.assess_site("Pithampur", "Pharmaceuticals", "Formulation Unit", 5.0)
    assert c1["kind"] == "zone_assessment"
    assert c1["recommended_zone"]["district"] == "Dhar"

    c2, _ = mp_tools.calculate_subsidies("Dhar", "Pharmaceuticals", 20.0, 150, "MSME")
    assert c2["kind"] == "subsidy_breakdown"
    assert c2["total_incentive_cr"] > 0

    c3, _ = mp_tools.get_clearance_pipeline("Pharmaceuticals", "SEZ", "MSME")
    assert c3["kind"] == "clearance_pipeline"
    assert c3["critical_path_days"] > 0

    c4, _ = mp_tools.get_nodal_officers("Dhar", ["Land", "CTE"])
    assert c4["kind"] == "officer_contacts"
    assert len(c4["officers"]) >= 1

    c5, _ = mp_tools.run_pollution_check("Pharmaceuticals", "API formulation", "Liquid chemical effluent")
    assert c5["kind"] == "pollution_assessment"
    assert c5["cpcb_category"] == "Red"

    c6, _ = mp_tools.run_cluster_synergy_check("Auto Components", "pithampur-sector-1-2-3")
    assert c6["kind"] == "cluster_synergy"
    assert len(c6["anchor_oems"]) >= 1

    c7, _ = mp_tools.recommend_vendors("CNC Machining", "PEB + Civil", "Auto Components", "Dhar")
    assert c7["kind"] == "vendor_recommendation"
    assert len(c7["vendors"]) >= 1

    c8, _ = mp_tools.run_dignitary_intelligence("Dhar", "Pharmaceuticals", "Large")
    assert c8["kind"] == "dignitary_protocol"
    assert len(c8["ranked_dignitaries"]) == 3
    for d in c8["ranked_dignitaries"]:
        assert len(d["invite_rationale"]) == 3

    c9, _ = mp_tools.run_supply_chain_gravity("pithampur-sector-1-2-3", "Mumbai", "Central India", "Auto Components")
    assert c9["kind"] == "supply_chain_gravity"
    assert c9["gravity_score"] > 0

    c10, _ = mp_tools.run_panchayat_friction_check("pithampur-sector-1-2-3", "CNC Machining")
    assert c10["kind"] == "panchayat_protocol"
    assert c10["panchayat_noc_required"] is False

    c11, _ = mp_tools.run_warehouse_yield_model("sanwer-road-indore", 85000.0, "Grade-A Ambient", "3PL")
    assert c11["kind"] == "warehouse_yield"
    assert c11["projected_irr_pct"] > 0

    c12, _ = mp_tools.get_2036_readiness_score("Auto Components", {"clear_height_m": 12.0, "cool_roof": True}, {"solar_pct": 35.0, "open_access": True})
    assert c12["kind"] == "future_readiness"
    assert c12["overall_score"] > 70

    # DPR compile + PDF download endpoint sanity check
    client = TestClient(app)
    r_dpr = client.post(
        "/api/dpr/test-pharma-001",
        json={
            "project_name": "Pithampur Pharma Packaging Unit",
            "location": "Pithampur SEZ, Dhar, MP",
            "sector": "Pharmaceuticals",
            "capex_cr": 20.0,
            "total_incentive_cr": 6.4,
            "ebitda_margin_pct": 22.0,
        },
    )
    assert r_dpr.status_code == 200
    dpr_payload = r_dpr.json()
    card = dpr_payload["card"]
    assert card["kind"] == "dpr_ready"
    fin = card["financial_highlights"]
    assert 12.0 <= fin["project_irr_pct"] <= 60.0
    assert fin["average_dscr"] >= 1.2

    r_dl = client.get(card["download_url"])
    assert r_dl.status_code == 200
    assert r_dl.content[:5] == b"%PDF-"


def test_deterministic_demo_journeys_sse() -> None:
    warm_cache()
    journeys = [
        "I want to set up a pharma packaging plant near Indore, 5 acres, 20 Cr capex, 150 employees.",
        "Auto components stamping unit, Dewas, 3 acres, 8 Cr, 80 workers.",
        "3PL warehouse near Indore bypass, 2 acres, 4 Cr, dry storage.",
    ]
    for prompt in journeys:
        events = list(chat._rules_fallback([{"role": "user", "content": prompt}]))
        cards = [e["card"]["kind"] for e in events if e["type"] == "card"]
        assert "zone_assessment" in cards
        assert any(e["type"] == "done" for e in events)
