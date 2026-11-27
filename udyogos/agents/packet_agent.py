"""Regulatory Packet & DPI Schema Export sub-agent for UDYOG-OS.

Builds an in-memory submission-ready ZIP packet containing four real FPDF/DPR PDFs
(Invest MP eNivesh CAF, MPPCB CTE Annexure, MPIDC Land Allotment Cover Letter,
Bankable 5-Yr DPR) plus manifest.json, and generates DPI-aligned JSON schemas.
"""

from __future__ import annotations

import io
import json
import zipfile
from datetime import datetime, timezone
from typing import Any, Final

from fpdf import FPDF

from ..data_loader import get_mp_data
from ..paths import get_dpr_dir
from . import dpr_agent

SQM_PER_ACRE: Final = 4046.86

_PDF_CHAR_MAP: Final[dict[str, str]] = {
    "₹": "Rs.",
    "—": "-",
    "–": "-",
    "−": "-",
    "’": "'",
    "‘": "'",
    "“": '"',
    "”": '"',
    "•": "-",
    "·": "-",
    "°": " deg",
    "×": "x",
    "≥": ">=",
    "≤": "<=",
    "…": "...",
    "\u00a0": " ",
}


def sanitize_pdf_text(text: Any) -> str:
    """Normalize Unicode punctuation and strip non-latin-1 chars for FPDF Helvetica."""
    raw = str(text if text is not None else "")
    for src, dst in _PDF_CHAR_MAP.items():
        raw = raw.replace(src, dst)
    return raw.encode("latin-1", "ignore").decode("latin-1")


def _resolve_workspace_context(ws: dict[str, Any]) -> dict[str, Any]:
    """Gather normalized workspace metrics, zone info, pollution, subsidies, and supply chain."""
    from ..mp_tools import (
        calculate_subsidies,
        run_pollution_check,
        run_supply_chain_gravity,
    )

    data = get_mp_data()
    ws_id = str(ws.get("id") or "ws-udyogos")
    name = str(ws.get("name") or "Industrial Project Unit")
    sector = str(ws.get("sector") or "Auto Components")
    district = str(ws.get("district") or "Dhar")
    zone_id = str(ws.get("zone_id") or "pithampur-sector-1-2-3")
    acres = max(float(ws.get("acres") or 3.0), 0.1)
    capex_cr = max(float(ws.get("capex_cr") or 10.0), 0.5)
    workers = max(int(ws.get("workers") or 60), 1)
    plant_type = str(ws.get("plant_type") or "Manufacturing Unit")
    origin = str(ws.get("raw_material_origin") or "Mumbai")
    destination = str(ws.get("customer_region") or "Delhi NCR")
    tier = "Mega" if capex_cr >= 100.0 else ("Large" if capex_cr >= 50.0 else "MSME")

    zone = next((z for z in data.zones if str(z.get("id") or "").lower() == zone_id.lower()), None)
    if zone is None:
        zone = next((z for z in data.zones if district.lower() in str(z.get("district") or "").lower()), None)
    zone_name = str(zone.get("name") or zone_id) if zone else zone_id
    cetp_connected = bool(zone.get("cetp", True)) if zone else True
    nearest_icd = str(zone.get("nearest_icd_name") or "CONCOR ICD Pithampur") if zone else "CONCOR ICD Pithampur"

    snapshot = ws.get("snapshot") if isinstance(ws.get("snapshot"), dict) else {}

    poll_card = snapshot.get("pollution") if isinstance(snapshot.get("pollution"), dict) and "cpcb_category" in snapshot.get("pollution", {}) else None
    if poll_card is None:
        poll_card, _ = run_pollution_check(sector, plant_type, "Industrial process effluent")

    sub_card = snapshot.get("subsidies") if isinstance(snapshot.get("subsidies"), dict) and "total_incentive_cr" in snapshot.get("subsidies", {}) else None
    if sub_card is None:
        sub_card, _ = calculate_subsidies(district, sector, capex_cr, workers, tier)

    grav_card = snapshot.get("supply_chain") if isinstance(snapshot.get("supply_chain"), dict) and "inbound_corridor" in snapshot.get("supply_chain", {}) else None
    if grav_card is None:
        grav_card, _ = run_supply_chain_gravity(zone_id, origin, destination, sector)

    sec_l = sector.lower()
    if any(k in sec_l for k in ("pharma", "chemical", "bulk", "dye")):
        water_kld = round(max(15.0, capex_cr * 2.2 + workers * 0.12), 1)
    elif any(k in sec_l for k in ("food", "agro", "textile")):
        water_kld = round(max(12.0, capex_cr * 1.8 + workers * 0.10), 1)
    elif any(k in sec_l for k in ("warehous", "logistics")):
        water_kld = round(max(4.0, workers * 0.08), 1)
    else:
        water_kld = round(max(8.0, capex_cr * 0.9 + workers * 0.08), 1)

    power_kva = round(max(125.0, capex_cr * 45.0 + workers * 1.5), 0)

    return {
        "ws_id": ws_id,
        "name": name,
        "sector": sector,
        "district": district,
        "zone_id": zone_id,
        "zone_name": zone_name,
        "cetp_connected": cetp_connected,
        "nearest_icd": nearest_icd,
        "acres": acres,
        "area_sqm": round(acres * SQM_PER_ACRE, 1),
        "capex_cr": capex_cr,
        "workers": workers,
        "tier": tier,
        "plant_type": plant_type,
        "origin": origin,
        "destination": destination,
        "water_kld": water_kld,
        "power_kva": power_kva,
        "nic_code": str(ws.get("nic_code") or poll_card.get("nic_code") or "29301"),
        "nic_label": str(poll_card.get("nic_label") or sector),
        "cpcb_category": str(ws.get("cpcb_category") or poll_card.get("cpcb_category") or "Orange"),
        "pollution_index": int(poll_card.get("pollution_index_score") or 50),
        "zld_mandated": bool(poll_card.get("zld_mandated", False)),
        "zld_threshold_kld": int(poll_card.get("zld_threshold_kld") or 25),
        "cetp_eligible": bool(poll_card.get("cetp_connection_eligible", True)),
        "cetp_facility": str(poll_card.get("cetp_facility") or "MPIDC Zone CETP"),
        "consent_fee_inr": float(poll_card.get("consent_fee_inr") or 75000.0),
        "controls": [str(c) for c in (poll_card.get("required_mitigation_controls") or [])],
        "risks": [str(r) for r in (poll_card.get("compliance_risks") or [])],
        "policy_framework": str(sub_card.get("policy_framework") or "MPIPP 2023-28"),
        "total_incentive_cr": float(sub_card.get("total_incentive_cr") or 0.0),
        "incentive_items": sub_card.get("incentive_items") or [],
        "supply_chain": grav_card,
    }


def _write_para(pdf: FPDF, line_h: float, text: Any) -> None:
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(pdf.epw, line_h, sanitize_pdf_text(text), new_x="LMARGIN", new_y="NEXT")


def _new_pdf(title: str, subtitle: str) -> FPDF:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_text_color(20, 48, 120)
    _write_para(pdf, 8, title)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(80, 90, 105)
    _write_para(pdf, 5.5, subtitle)
    pdf.ln(3)
    return pdf


def _write_kv_table(pdf: FPDF, rows: list[tuple[str, str]], label_w: float = 64.0) -> None:
    val_w = max(pdf.epw - label_w, 60.0)
    for key, val in rows:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_fill_color(241, 245, 249)
        pdf.set_text_color(30, 41, 59)
        pdf.cell(label_w, 7, sanitize_pdf_text(key)[:40], border=1, fill=True)
        pdf.set_font("Helvetica", "", 9.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(val_w, 7, sanitize_pdf_text(val)[:82], border=1, new_x="LMARGIN", new_y="NEXT")


def _section_heading(pdf: FPDF, heading: str) -> None:
    pdf.ln(3)
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B", 11.5)
    pdf.set_text_color(30, 64, 175)
    pdf.cell(pdf.epw, 7, sanitize_pdf_text(heading), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(31, 41, 55)


def _render_caf_pdf(ctx: dict[str, Any]) -> bytes:
    pdf = _new_pdf(
        "INVEST MP (eNivesh) - Common Application Form (CAF) Schedule",
        f"Prepared via UDYOG-OS | Workspace: {ctx['ws_id']} | Date: {datetime.now(timezone.utc).strftime('%Y-%m-%d')}",
    )
    _section_heading(pdf, "1. Applicant Unit & Industrial Classification")
    _write_kv_table(
        pdf,
        [
            ("Project / Enterprise Name", ctx["name"]),
            ("Industry Sector", ctx["sector"]),
            ("Facility Type", ctx["plant_type"]),
            ("NIC-2008 Code & Label", f"{ctx['nic_code']} - {ctx['nic_label'][:56]}"),
            ("CPCB Pollution Category", f"{ctx['cpcb_category']} (Pollution Index: {ctx['pollution_index']})"),
            ("Investment Tier", f"{ctx['tier']} Enterprise"),
        ],
    )

    _section_heading(pdf, "2. Proposed Site, Land & Utility Demand")
    _write_kv_table(
        pdf,
        [
            ("District & MPIDC Zone", f"{ctx['district']} | {ctx['zone_name'][:52]}"),
            ("Zone Slug ID", ctx["zone_id"]),
            ("Land Requirement", f"{ctx['acres']:.2f} Acres ({ctx['area_sqm']:,.1f} sq.m)"),
            ("Total Fixed CapEx", f"Rs. {ctx['capex_cr']:.2f} Cr"),
            ("Direct Employment", f"{ctx['workers']} workers / staff"),
            ("Est. HT Power Load", f"{ctx['power_kva']:.0f} kVA (MPPKVVCL / MPMKVVCL 33 kV)"),
            ("Est. Industrial Water", f"{ctx['water_kld']:.1f} KLD (MPIDC Bulk Supply)"),
        ],
    )

    _section_heading(pdf, f"3. {ctx['policy_framework']} Incentive Summary")
    _write_kv_table(
        pdf,
        [
            ("Total Estimated Incentives", f"Rs. {ctx['total_incentive_cr']:.2f} Cr"),
            *[
                (str(item.get("name") or "Incentive")[:36], f"Rs. {float(item.get('amount_cr') or 0):.2f} Cr ({item.get('disbursement_schedule', '')[:34]})")
                for item in ctx["incentive_items"]
            ],
        ],
    )
    return bytes(pdf.output())


def _render_mppcb_pdf(ctx: dict[str, Any]) -> bytes:
    pdf = _new_pdf(
        "MPPCB Consent to Establish (CTE) - Technical Annexure",
        f"XGN Portal Pre-Filing Sheet | Project: {ctx['name']} | District: {ctx['district']}",
    )
    _section_heading(pdf, "1. Environmental & CPCB Classification")
    _write_kv_table(
        pdf,
        [
            ("NIC-2008 Activity Code", f"{ctx['nic_code']} ({ctx['nic_label'][:52]})"),
            ("CPCB Category", ctx["cpcb_category"]),
            ("Pollution Index (PI) Score", f"{ctx['pollution_index']} / 100"),
            ("ETP / ZLD Mandate", f"{'Mandatory ZLD' if ctx['zld_mandated'] else 'ETP + Reuse / CETP'} (Threshold: {ctx['zld_threshold_kld']} KLD)"),
            ("Zone CETP Availability", "Connected / Eligible" if ctx["cetp_connected"] else "No Zone CETP - Standalone ETP Required"),
            ("CETP & TSDF Routing", f"{ctx['cetp_facility'][:36]} | Pithampur TSDF (MPWMP)"),
            ("Est. Consent Fee (MPPCB)", f"Rs. {ctx['consent_fee_inr']:,.0f}"),
            ("Est. Process Water / Effluent", f"{ctx['water_kld']:.1f} KLD intake (~{round(ctx['water_kld'] * 0.75, 1)} KLD effluent)"),
        ],
    )

    _section_heading(pdf, "2. Required Mitigation Controls & Pollution Safeguards")
    for idx, ctrl in enumerate(ctx["controls"] or ["Standard ETP/STP + acoustic DG enclosure + rainwater recharge"], start=1):
        _write_para(pdf, 6, f"{idx}. {ctrl}")

    _section_heading(pdf, "3. Compliance Risk & Monitoring Notes")
    for idx, risk in enumerate(ctx["risks"] or ["Maintain XGN annual Form V and TSDF hazardous manifest."], start=1):
        _write_para(pdf, 6, f"- {risk}")

    return bytes(pdf.output())


def _mpidc_regional_office(district: str) -> tuple[str, str]:
    d = district.strip().lower()
    if d in {"bhopal", "raisen", "narmadapuram", "sehore", "vidisha", "betul", "harda"}:
        return (
            "Regional Executive Director, MPIDC Regional Office Bhopal",
            "1st Floor, Tawa Complex, Bittan Market, E-5 Arera Colony, Bhopal, MP 462016",
        )
    if d in {"gwalior", "bhind", "morena", "datia", "shivpuri", "guna", "ashoknagar"}:
        return (
            "Regional Executive Director, MPIDC Regional Office Gwalior",
            "Tansen Road, Near Collectorate, Gwalior, MP 474002",
        )
    if d in {"jabalpur", "katni", "chhindwara", "sagar", "seoni", "damoh", "mandla"}:
        return (
            "Regional Executive Director, MPIDC Regional Office Jabalpur",
            "Udyog Bhawan, Katanga Crossing, Jabalpur, MP 482001",
        )
    return (
        "Regional Executive Director, MPIDC Regional Office Indore",
        "1st Floor, Atulya IT Park, Khandwa Road, Indore, MP 452001",
    )


def _render_mpidc_letter_pdf(ctx: dict[str, Any]) -> bytes:
    addressee, address = _mpidc_regional_office(ctx["district"])
    today_str = datetime.now(timezone.utc).strftime("%d %b %Y")
    pdf = _new_pdf(
        "APPLICATION FOR INDUSTRIAL LAND ALLOTMENT (MPIDC)",
        f"Ref: UDYOG-CAF/{ctx['ws_id'].upper()} | Date: {today_str}",
    )
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(31, 41, 55)
    _write_para(pdf, 5.5, f"To,\n{addressee}\n{address}\n")
    pdf.ln(3)
    pdf.set_font("Helvetica", "B", 10.5)
    _write_para(
        pdf,
        6,
        f"Subject: Request for Allotment of {ctx['acres']:.2f} Acres Industrial Land at {ctx['zone_name']} ({ctx['district']}) for {ctx['name']}",
    )
    pdf.ln(3)
    pdf.set_font("Helvetica", "", 10)
    body = (
        f"Respected Sir/Madam,\n\n"
        f"We propose to establish a {ctx['plant_type']} in the {ctx['sector']} sector "
        f"(NIC-2008: {ctx['nic_code']}, CPCB {ctx['cpcb_category']} Category) with a total fixed capital "
        f"investment of Rs. {ctx['capex_cr']:.2f} Cr and direct employment generation for {ctx['workers']} personnel.\n\n"
        f"Pursuant to the Madhya Pradesh Industrial Land & Building Management Rules and Invest MP Single Window "
        f"facilitation, we request allotment of a contiguous {ctx['acres']:.2f}-acre ({ctx['area_sqm']:,.0f} sq.m) parcel "
        f"in {ctx['zone_name']} ({ctx['district']} District), along with bulk water allocation of {ctx['water_kld']:.1f} KLD "
        f"and 33 kV HT power feasibility for {ctx['power_kva']:.0f} kVA.\n\n"
        f"Enclosures:\n"
        f"  1. Pre-filled Invest MP Common Application Form (01_InvestMP_eNivesh_CAF.pdf)\n"
        f"  2. MPPCB Consent to Establish Technical Annexure (02_MPPCB_CTE_Technical_Annexure.pdf)\n"
        f"  3. Bankable 5-Year Detailed Project Report (04_Bankable_5Yr_DPR.pdf)\n\n"
        f"Yours faithfully,\n\n"
        f"Authorized Signatory\n"
        f"{ctx['name']}\n"
        f"Location Target: {ctx['zone_name']}, {ctx['district']}, Madhya Pradesh"
    )
    _write_para(pdf, 5.8, body)
    return bytes(pdf.output())


def _render_dpr_pdf_bytes(ctx: dict[str, Any]) -> tuple[bytes, dict[str, Any]]:
    session_id = f"pkt-{ctx['ws_id']}"
    card, summary = dpr_agent.compile_dpr_report(
        {
            "session_id": session_id,
            "project_name": sanitize_pdf_text(ctx["name"]),
            "location": sanitize_pdf_text(f"{ctx['zone_name']}, {ctx['district']}, MP"),
            "sector": sanitize_pdf_text(ctx["sector"]),
            "capex_cr": ctx["capex_cr"],
            "total_incentive_cr": ctx["total_incentive_cr"],
            "notes": sanitize_pdf_text(
                f"NIC-2008 {ctx['nic_code']} | CPCB {ctx['cpcb_category']} | "
                f"Land: {ctx['acres']:.2f} acres | Jobs: {ctx['workers']}."
            ),
        }
    )
    artifact_path = get_dpr_dir() / str(card["artifact_filename"])
    if artifact_path.is_file() and artifact_path.suffix.lower() == ".pdf":
        raw = artifact_path.read_bytes()
        if raw.startswith(b"%PDF-"):
            return raw, summary

    # Pure FPDF fallback if weasyprint produced non-PDF or failed.
    fin = dpr_agent.compute_financial_model(
        {
            "capex_cr": ctx["capex_cr"],
            "total_incentive_cr": ctx["total_incentive_cr"],
        }
    )
    fallback_path = get_dpr_dir() / f"{session_id}-fallback.pdf"
    dpr_agent._write_fpdf_pdf(
        fallback_path,
        session_id,
        sanitize_pdf_text(ctx["name"]),
        sanitize_pdf_text(f"{ctx['zone_name']}, {ctx['district']}, MP"),
        sanitize_pdf_text(ctx["sector"]),
        fin,
        {"notes": "Generated via UDYOG-OS regulatory packet builder."},
    )
    return fallback_path.read_bytes(), summary


def build_regulatory_zip(ws: dict[str, Any]) -> bytes:
    """Build an in-memory submission-ready ZIP packet with 4 PDFs and manifest.json."""
    ctx = _resolve_workspace_context(ws)

    caf_bytes = _render_caf_pdf(ctx)
    mppcb_bytes = _render_mppcb_pdf(ctx)
    letter_bytes = _render_mpidc_letter_pdf(ctx)
    dpr_bytes, dpr_summary = _render_dpr_pdf_bytes(ctx)

    manifest = {
        "workspace_id": ctx["ws_id"],
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "project_name": ctx["name"],
        "policy_framework": ctx["policy_framework"],
        "documents": [
            {"filename": "01_InvestMP_eNivesh_CAF.pdf", "purpose": "Invest MP Common Application Form schedule"},
            {"filename": "02_MPPCB_CTE_Technical_Annexure.pdf", "purpose": "MPPCB XGN Consent to Establish annexure"},
            {"filename": "03_MPIDC_Land_Allotment_Letter.pdf", "purpose": "Formal cover letter to Regional Executive Director, MPIDC"},
            {"filename": "04_Bankable_5Yr_DPR.pdf", "purpose": "5-year bankable DPR with P&L, DSCR, IRR & BEP"},
            {"filename": "manifest.json", "purpose": "Machine-readable Invest MP field mapping"},
        ],
        "invest_mp_field_mapping": {
            "enterprise_name": ctx["name"],
            "nic_2008_code": ctx["nic_code"],
            "cpcb_category": ctx["cpcb_category"],
            "pollution_index": ctx["pollution_index"],
            "district": ctx["district"],
            "industrial_area_id": ctx["zone_id"],
            "industrial_area_name": ctx["zone_name"],
            "land_acres": ctx["acres"],
            "land_sqm": ctx["area_sqm"],
            "fixed_capex_cr": ctx["capex_cr"],
            "proposed_employment": ctx["workers"],
            "power_load_kva": ctx["power_kva"],
            "water_demand_kld": ctx["water_kld"],
            "estimated_incentive_cr": ctx["total_incentive_cr"],
        },
        "dpr_summary": dpr_summary,
    }

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("01_InvestMP_eNivesh_CAF.pdf", caf_bytes)
        zf.writestr("02_MPPCB_CTE_Technical_Annexure.pdf", mppcb_bytes)
        zf.writestr("03_MPIDC_Land_Allotment_Letter.pdf", letter_bytes)
        zf.writestr("04_Bankable_5Yr_DPR.pdf", dpr_bytes)
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))
    return buf.getvalue()


def build_dpi_schemas(ws: dict[str, Any]) -> dict[str, Any]:
    """Generate export-ready DPI JSON payloads (Invest MP CAF, Udyam NIC, ULIP Freight)."""
    ctx = _resolve_workspace_context(ws)
    sc = ctx["supply_chain"]
    inbound = sc.get("inbound_corridor") or {}
    outbound = sc.get("outbound_corridor") or {}
    capex_cr = ctx["capex_cr"]

    if capex_cr <= 1.0:
        msme_class = "Micro"
    elif capex_cr <= 10.0:
        msme_class = "Small"
    elif capex_cr <= 50.0:
        msme_class = "Medium"
    else:
        msme_class = "Large / Non-MSME"

    nic = ctx["nic_code"]
    annual_tons = max(400.0, round(capex_cr * 180.0, 1))

    return {
        "workspace_id": ctx["ws_id"],
        "mode_note": (
            "Export-ready schemas aligned to DPI specs "
            "(requires official agency sandbox onboarding for live API submission)"
        ),
        "disclaimer": (
            "Export-ready schemas aligned to DPI specs "
            "(requires official agency sandbox onboarding for live API submission)"
        ),
        "schemas": {
            "invest_mp_caf": {
                "schema_standard": "InvestMP-eNivesh-CAF-v2",
                "portal_endpoint": "https://invest.mp.gov.in",
                "applicant_unit": ctx["name"],
                "sector": ctx["sector"],
                "plant_type": ctx["plant_type"],
                "nic_2008_code": nic,
                "cpcb_category": ctx["cpcb_category"],
                "land_request": {
                    "district": ctx["district"],
                    "zone_id": ctx["zone_id"],
                    "zone_name": ctx["zone_name"],
                    "area_acres": ctx["acres"],
                    "area_sqm": ctx["area_sqm"],
                },
                "utilities_request": {
                    "ht_power_kva": ctx["power_kva"],
                    "water_kld": ctx["water_kld"],
                    "cetp_required": not ctx["zld_mandated"],
                },
                "investment_profile": {
                    "fixed_capex_inr_cr": capex_cr,
                    "proposed_employment": ctx["workers"],
                    "investment_tier": ctx["tier"],
                    "estimated_mpipp_incentive_cr": ctx["total_incentive_cr"],
                },
            },
            "udyam_nic_profile": {
                "schema_standard": "Udyam-NIC2008-v1",
                "enterprise_name": ctx["name"],
                "msme_classification": msme_class,
                "major_activity": "Services / Logistics" if "warehous" in ctx["sector"].lower() else "Manufacturing",
                "nic_2_digit": nic[:2],
                "nic_4_digit": nic[:4],
                "nic_5_digit": nic,
                "nic_description": ctx["nic_label"],
                "state": "Madhya Pradesh",
                "district": ctx["district"],
                "employment_total": ctx["workers"],
                "investment_plant_machinery_cr": round(capex_cr * 0.65, 2),
            },
            "ulip_freight_brief": {
                "schema_standard": "ULIP-Logistics-Corridor-v1",
                "inbound_origin": ctx["origin"],
                "plant_location": f"{ctx['zone_name']}, {ctx['district']}, MP",
                "outbound_market": ctx["destination"],
                "estimated_annual_tonnage": annual_tons,
                "inbound_distance_km": inbound.get("distance_km", 580.0),
                "inbound_cost_per_ton_inr": inbound.get("cost_per_ton_inr", 2400.0),
                "outbound_distance_km": outbound.get("distance_km", 610.0),
                "outbound_cost_per_ton_inr": outbound.get("cost_per_ton_inr", 2500.0),
                "nearest_icd": ctx["nearest_icd"],
                "recommended_ulip_apis": ["FOIS (Rail Freight)", "VAHAN / e-Way Bill", "ICEGATE / CONCOR ICD"],
            },
        },
    }
