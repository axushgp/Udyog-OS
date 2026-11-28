"""End-to-end integration tests for UDYOG-OS (FastAPI routes, 13 MP tools, DPR PDF export, and 3 demo journeys)."""

from __future__ import annotations

import io
import json
import os
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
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
    assert over["totals"]["tools"] == 14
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

    c13, _ = mp_tools.run_site_arbitrage_debate("Pharmaceuticals", 5.0, 20.0, 150, "Dhar", "Ankleshwar", "JNPT Mumbai")
    assert c13["kind"] == "arbitrage_debate"
    assert len(c13["candidates"]) >= 2
    assert c13["recommended_zone_id"]

    # Confirm de-stubbed OSRM/village/NIC-CPCB/vendor diversity
    c9_alt, _ = mp_tools.run_supply_chain_gravity("mandideep-industrial-area", "Pune", "Delhi NCR", "Auto")
    assert c9_alt["inbound_corridor"]["distance_km"] != 580.0
    assert c9_alt["inbound_corridor"]["distance_km"] != c9["inbound_corridor"]["distance_km"]
    c10_dewas, _ = mp_tools.run_panchayat_friction_check("dewas-industrial-area", "Auto Components")
    assert all(v["name"] != "Sagore" for v in c10_dewas["adjacent_villages"])
    c5_box, _ = mp_tools.run_pollution_check("Packaging & Corrugated Boxes", "Corrugated carton glue line", "Low wash")
    assert c5_box["nic_code"] == "17021"
    assert c5_box["cpcb_category"] == "Green"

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
        assert ("arbitrage_debate" in cards or "warehouse_yield" in cards)
        assert any(e["type"] == "done" for e in events)


def test_phase8_os_workspace_and_execution_apis(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "test_os.sqlite"
    dpr_dir = tmp_path / "test_dpr"
    monkeypatch.setenv("UDYOGOS_DB_PATH", str(db_file))
    monkeypatch.setenv("UDYOGOS_DPR_DIR", str(dpr_dir))

    from udyogos import db
    db.init_db(force_seed=True)
    warm_cache()
    client = TestClient(app)

    # 1. Seeded workspaces & auto-snapshot on GET
    r_list = client.get("/api/workspaces")
    assert r_list.status_code == 200
    wss = r_list.json()["workspaces"]
    assert len(wss) >= 2

    r_get = client.get("/api/workspaces/ws-pharma-pithampur")
    assert r_get.status_code == 200
    ws_detail = r_get.json()["workspace"]
    assert "arbitrage_debate" in ws_detail["snapshot"]
    assert "dpr_ready" in ws_detail["snapshot"]

    # 2. Create custom workspace + analyze overrides
    r_create = client.post(
        "/api/workspaces",
        json={
            "name": "Malwa Box Makers Pvt Ltd",
            "sector": "Packaging & Corrugated Boxes",
            "district": "Dewas",
            "acres": 3.0,
            "capex_cr": 5.0,
            "workers": 60,
            "raw_material_origin": "Ahmedabad",
            "customer_region": "Delhi NCR",
        },
    )
    assert r_create.status_code == 200
    new_ws = r_create.json()["workspace"]
    ws_id = new_ws["id"]
    assert new_ws["cpcb_category"] == "Green"

    r_run = client.post(
        f"/api/workspaces/{ws_id}/analyze",
        json={"raw_material_origin": "Pune", "customer_region": "Central India"},
    )
    assert r_run.status_code == 200
    assert r_run.json()["workspace"]["raw_material_origin"] == "Pune"

    # 3. Regulatory Submission ZIP (4 PDFs + manifest.json)
    r_zip = client.get(f"/api/workspaces/{ws_id}/packet.zip")
    assert r_zip.status_code == 200
    assert r_zip.headers["content-type"].startswith("application/zip")
    with zipfile.ZipFile(io.BytesIO(r_zip.content), "r") as zf:
        names = set(zf.namelist())
        expected_pdfs = {
            "01_InvestMP_eNivesh_CAF.pdf",
            "02_MPPCB_CTE_Technical_Annexure.pdf",
            "03_MPIDC_Land_Allotment_Letter.pdf",
            "04_Bankable_5Yr_DPR.pdf",
        }
        assert expected_pdfs.issubset(names)
        assert "manifest.json" in names
        for p in expected_pdfs:
            assert zf.read(p)[:5] == b"%PDF-"

    # 4. DPI schemas
    r_dpi = client.get(f"/api/workspaces/{ws_id}/dpi-schemas")
    assert r_dpi.status_code == 200
    assert "invest_mp_caf" in r_dpi.json()["schemas"]
    assert "disclaimer" in r_dpi.json()

    # 5. Procurement search, RFQ create/patch & AI quote parser
    r_sup = client.post(
        "/api/procurement/search",
        json={"category": "PEB & Civil", "sector": "Packaging", "district": "Dewas"},
    )
    assert r_sup.status_code == 200
    assert len(r_sup.json()["suppliers"]) >= 1

    r_rfq = client.post(
        f"/api/workspaces/{ws_id}/rfq",
        json={"vendor_name": "Test PEB Partner", "category": "PEB & Civil"},
    )
    assert r_rfq.status_code == 200
    rfq_id = r_rfq.json()["rfq"]["id"]

    r_pq = client.post(
        "/api/procurement/parse-quote",
        json={
            "rfq_id": rfq_id,
            "quote_text": "Rs 65 Lakh basic + 18% GST, delivery in 8 weeks, 24 months warranty.",
        },
    )
    assert r_pq.status_code == 200
    pq = r_pq.json()
    assert pq["base_price_inr"] == 6500000.0
    assert pq["total_landed_inr"] is not None
    assert pq["counter_offer_script"]
    assert pq["rfq_updated"]["status"] == "Quote Received"

    # 6. Compliance calendar toggle, Radar updates, Shop-floor Hinglish, Tally XML & TReDS
    first_task_id = new_ws["compliance_tasks"][0]["id"]
    r_comp = client.patch(f"/api/workspaces/{ws_id}/compliance/{first_task_id}", json={"done": True, "notes": "Filed"})
    assert r_comp.status_code == 200
    assert r_comp.json()["task"]["done"] in (1, True)

    r_rad = client.post(f"/api/workspaces/{ws_id}/radar")
    assert r_rad.status_code == 200
    assert len(r_rad.json()["updates"]) >= 4

    r_sf = client.post(
        f"/api/workspaces/{ws_id}/shopfloor",
        json={"transcript": "Line 2 boiler motor garam ho raha hai aur pressure drop hai"},
    )
    assert r_sf.status_code == 200
    assert r_sf.json()["log"]["severity"] == "High"

    r_xml = client.get(f"/api/workspaces/{ws_id}/tally.xml")
    assert r_xml.status_code == 200
    root = ET.fromstring(r_xml.content)
    assert root.tag == "ENVELOPE"

    r_treds = client.post(
        f"/api/workspaces/{ws_id}/treds",
        json={"annual_revenue_cr": 15.0, "receivable_days": 60, "bank_cc_rate_pct": 12.0, "treds_rate_pct": 8.2},
    )
    assert r_treds.status_code == 200
    tr = r_treds.json()
    assert tr["cash_freed_cr"] > 0
    assert tr["annual_interest_saved_lakhs"] > 0

    # 7. Hinglish Voice JSON parser + Delete workspace cleanup
    r_voice = client.post(
        "/api/voice/transcribe",
        json={"transcript": "Bhaiya Dewas mein 3 acre par 5 crore ka corrugated box plant lagana hai, 60 workers", "mode": "setup"},
    )
    assert r_voice.status_code == 200
    v_data = r_voice.json()
    assert v_data["extracted"]["district"] == "Dewas"
    assert v_data["extracted"]["capex_cr"] == 5.0
    assert v_data["extracted"]["acres"] == 3.0

    r_del = client.delete(f"/api/workspaces/{ws_id}")
    assert r_del.status_code == 200
    assert r_del.json()["deleted"] is True


def test_supabase_postgrest_dual_backend_adapter(monkeypatch) -> None:
    """Verify db.py routes cleanly through Supabase PostgREST HTTPS transport when configured."""
    from udyogos import db

    monkeypatch.delenv("UDYOGOS_DB_PATH", raising=False)
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test_key")
    assert db.is_supabase_configured() is True
    assert db.db_backend() == "supabase"

    seen_calls: list[tuple[str, str, str]] = []

    def fake_sb(method: str, table: str, *, query: str = "", body=None, prefer: str = "return=representation"):
        seen_calls.append((method, table, query))
        if method == "GET" and table == "workspaces" and "limit=1" in query:
            return [{"id": "ws-pharma-pithampur"}]
        if method == "GET" and table == "workspaces":
            return [{
                "id": "ws-pharma-pithampur",
                "name": "Malwa Pharma Packaging Unit",
                "sector": "Pharmaceuticals",
                "district": "Dhar",
                "zone_id": "pithampur-pharma-sez",
                "acres": 5.0,
                "capex_cr": 20.0,
                "workers": 150,
                "raw_material_origin": "Ankleshwar",
                "customer_region": "JNPT Mumbai",
                "plant_type": "Packaging",
                "nic_code": "21002",
                "cpcb_category": "Orange",
                "status": "Active",
                "snapshot": {"analyzed": True},
                "created_at": "2026-11-28T00:00:00Z",
                "updated_at": "2026-11-28T00:00:00Z",
            }]
        if method == "GET":
            return []
        if method == "PATCH" and table == "compliance_tasks":
            return [{"id": "t1", "workspace_id": "ws-pharma-pithampur", "done": True, "notes": "Done"}]
        return [body] if isinstance(body, dict) else []

    monkeypatch.setattr(db, "_sb_request", fake_sb)
    monkeypatch.setattr(db, "_SUPABASE_SEEDED_URL", None)

    wss = db.list_workspaces()
    assert len(wss) == 1
    assert wss[0]["snapshot"] == {"analyzed": True}

    ws = db.get_workspace("ws-pharma-pithampur")
    assert ws is not None and ws["compliance_tasks"] == []

    task = db.toggle_compliance_task("ws-pharma-pithampur", "t1", True, "Done")
    assert task is not None and task["done"] is True
    assert any(m == "PATCH" and t == "compliance_tasks" for m, t, _ in seen_calls)
