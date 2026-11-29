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
from ..impact import build_impact_receipt
from ..paths import get_dpr_dir
from ..qr import generate_qr_matrix
from . import arbitrage_agent, dpr_agent, finance_agent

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
    "≈": "~",
    "→": "->",
    "…": "...",
    "\u00a0": " ",
}


def sanitize_pdf_text(text: Any) -> str:
    """Normalize Unicode punctuation and strip non-latin-1 chars for FPDF Helvetica."""
    raw = str(text if text is not None else "")
    for src, dst in _PDF_CHAR_MAP.items():
        raw = raw.replace(src, dst)
    return raw.encode("latin-1", "ignore").decode("latin-1")


def _truncate_words(text: Any, max_len: int) -> str:
    """Truncate cleanly at a word boundary without chopping words mid-token."""
    s = sanitize_pdf_text(text).strip()
    if len(s) <= max_len:
        return s
    cut = s[: max(1, max_len - 3)].rsplit(" ", 1)[0].rstrip(" ,(-")
    if len(cut) < max(6, max_len // 3):
        cut = s[: max(1, max_len - 3)].rstrip()
    return f"{cut}..."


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


def _wrap_text_lines(pdf: FPDF, text: str, max_w: float) -> list[str]:
    words = sanitize_pdf_text(text).split()
    if not words:
        return [""]
    lines: list[str] = []
    cur = words[0]
    for w in words[1:]:
        cand = f"{cur} {w}"
        if pdf.get_string_width(cand) <= max_w:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


def _write_kv_table(
    pdf: FPDF,
    rows: list[tuple[str, str]],
    label_w: float = 64.0,
    row_h: float = 6.2,
    font_size: float = 8.8,
) -> None:
    val_w = max(pdf.epw - label_w, 60.0)
    line_h = 4.2
    for key, val in rows:
        pdf.set_font("Helvetica", "", font_size)
        val_lines = _wrap_text_lines(pdf, str(val), val_w - 3.6)
        cell_h = max(row_h, len(val_lines) * line_h + 2.0)
        if pdf.get_y() + cell_h > pdf.page_break_trigger:
            pdf.add_page()
        x0 = pdf.l_margin
        y0 = pdf.get_y()

        pdf.set_fill_color(241, 245, 249)
        pdf.set_draw_color(180, 190, 205)
        pdf.rect(x0, y0, label_w, cell_h, style="DF")
        pdf.rect(x0 + label_w, y0, val_w, cell_h, style="D")

        pdf.set_xy(x0 + 1.8, y0 + 1.1)
        pdf.set_font("Helvetica", "B", font_size)
        pdf.set_text_color(30, 41, 59)
        pdf.cell(label_w - 3.6, line_h, sanitize_pdf_text(key)[:44])

        pdf.set_font("Helvetica", "", font_size)
        pdf.set_text_color(15, 23, 42)
        for idx, line in enumerate(val_lines):
            pdf.set_xy(x0 + label_w + 1.8, y0 + 1.1 + idx * line_h)
            pdf.cell(val_w - 3.6, line_h, line)

        pdf.set_draw_color(0, 0, 0)
        pdf.set_xy(x0, y0 + cell_h)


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


def _render_dpr_pdf_bytes(ctx: dict[str, Any], ws: dict[str, Any] | None = None) -> tuple[bytes, dict[str, Any]]:
    session_id = f"pkt-{ctx['ws_id']}"
    cma_pkg = finance_agent.compute_cma_and_prospectus(ws) if ws is not None else None
    cost = cma_pkg["cost_of_project"] if cma_pkg else {}
    card, summary = dpr_agent.compile_dpr_report(
        {
            "session_id": session_id,
            "project_name": sanitize_pdf_text(ctx["name"]),
            "location": sanitize_pdf_text(f"{ctx['zone_name']}, {ctx['district']}, MP"),
            "sector": sanitize_pdf_text(ctx["sector"]),
            "capex_cr": ctx["capex_cr"],
            "land_cost_cr": float(cost.get("land_cr") or 0.0),
            "total_incentive_cr": ctx["total_incentive_cr"],
            "cma_package": cma_pkg,
            "site_summary": {"zone_name": ctx["zone_name"]},
            "pollution_summary": {"cpcb_category": ctx["cpcb_category"], "pollution_index": ctx["pollution_index"]},
            "clearance_summary": (ws.get("snapshot") or {}).get("clearance_pipeline") or {} if ws is not None else {},
            "supply_summary": ctx["supply_chain"],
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
            "land_cost_cr": float(cost.get("land_cr") or 0.0),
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
        {"notes": "Generated via UDYOG-OS regulatory packet builder.", "cma_package": cma_pkg},
    )
    return fallback_path.read_bytes(), summary


def build_regulatory_zip(ws: dict[str, Any]) -> bytes:
    """Build an in-memory submission-ready ZIP packet with 4 PDFs and manifest.json."""
    ctx = _resolve_workspace_context(ws)

    caf_bytes = _render_caf_pdf(ctx)
    mppcb_bytes = _render_mppcb_pdf(ctx)
    letter_bytes = _render_mpidc_letter_pdf(ctx)
    dpr_bytes, dpr_summary = _render_dpr_pdf_bytes(ctx, ws)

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
    pm_est_cr = round(capex_cr * 0.55, 2)
    turnover_est_cr = round(pm_est_cr * dpr_agent.DEFAULT_ASSET_TURNOVER_X, 2)
    msme_info = finance_agent.classify_msme_apr2025(pm_est_cr, turnover_est_cr)
    msme_class = f"{msme_info['msme_class']} ({msme_info['gazette_ref']})"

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


def _draw_qr_in_pdf(pdf: FPDF, text: str, x: float, y: float, size_mm: float = 34.0) -> None:
    """Draw a vector QR code onto the PDF page at (x, y) within size_mm x size_mm."""
    matrix = generate_qr_matrix(text)
    n = len(matrix)
    border = 2
    cell = size_mm / (n + 2 * border)
    pdf.set_fill_color(255, 253, 249)
    pdf.set_draw_color(220, 212, 198)
    pdf.rect(x, y, size_mm, size_mm, style="FD")
    pdf.set_fill_color(28, 21, 48)
    for r, row in enumerate(matrix):
        for c, dark in enumerate(row):
            if dark:
                pdf.rect(x + (c + border) * cell, y + (r + border) * cell, cell, cell, style="F")


def build_executive_brief_pdf(ws: dict[str, Any], share_url: str) -> bytes:
    """Build a 1-page Banker & Investor Executive Brief PDF with embedded QR dossier link."""
    ctx = _resolve_workspace_context(ws)
    snapshot = ws.get("snapshot") if isinstance(ws.get("snapshot"), dict) else {}

    arb_card = snapshot.get("arbitrage_debate") or snapshot.get("arbitrage")
    if not isinstance(arb_card, dict) or not arb_card.get("candidates"):
        arb_card, _ = arbitrage_agent.evaluate_site_arbitrage(
            sector=ctx["sector"],
            acres=ctx["acres"],
            capex_cr=ctx["capex_cr"],
            workers=ctx["workers"],
            preferred_district=ctx["district"],
            raw_material_origin=ctx["origin"],
            customer_region=ctx["destination"],
            plant_type=ctx["plant_type"],
        )

    clr_card = snapshot.get("clearance_pipeline") or snapshot.get("clearances")
    critical_days = int(clr_card.get("critical_path_days") or 135) if isinstance(clr_card, dict) else 135

    fin = dpr_agent.compute_financial_model(
        {
            "capex_cr": ctx["capex_cr"],
            "total_incentive_cr": ctx["total_incentive_cr"],
        }
    )
    cap = fin["capital_structure"]
    ratios = fin["ratios"]

    pdf = FPDF()
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # Top-right QR box positioned first so left header width never collides with QR
    qr_x = pdf.w - pdf.r_margin - 36.0
    qr_y = 11.0
    left_w = qr_x - pdf.l_margin - 6.0
    _draw_qr_in_pdf(pdf, share_url, qr_x, qr_y, size_mm=34.0)
    pdf.set_xy(qr_x - 2, qr_y + 35.0)
    pdf.set_font("Helvetica", "B", 7.5)
    pdf.set_text_color(90, 63, 192)
    pdf.cell(38, 4, "Scan Live Dossier", align="C")

    # Left Header constrained strictly to left_w
    pdf.set_xy(pdf.l_margin, 11.0)
    pdf.set_font("Helvetica", "B", 14.5)
    pdf.set_text_color(30, 58, 138)
    pdf.multi_cell(left_w, 6.5, sanitize_pdf_text("UDYOG-OS | Executive Investment & Bankability Brief"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 8.2)
    pdf.set_text_color(80, 90, 105)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    pdf.multi_cell(
        left_w,
        4.2,
        sanitize_pdf_text(f"Ref: UDYOG-{ctx['ws_id'].upper()} | {ctx['policy_framework']} | {date_str}"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Enterprise table on left (leaving room for QR)
    pdf.set_xy(pdf.l_margin, max(pdf.get_y() + 2.0, 29.0))
    label_w = 40.0
    val_w = left_w - label_w
    meta_rows = [
        ("Enterprise", _truncate_words(ctx["name"], 46)),
        ("Sector / Type", _truncate_words(f"{ctx['sector']} ({ctx['tier']})", 46)),
        ("NIC / CPCB", _truncate_words(f"{ctx['nic_code']} | {ctx['cpcb_category']} (PI {ctx['pollution_index']})", 46)),
        ("Target Zone", _truncate_words(f"{ctx['zone_name']}, {ctx['district']}", 46)),
        ("Scale & Scale-Out", f"{ctx['acres']:.2f} ac | Rs. {ctx['capex_cr']:.2f} Cr | {ctx['workers']} staff"),
    ]
    for k, v in meta_rows:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_fill_color(241, 245, 249)
        pdf.set_text_color(30, 41, 59)
        pdf.cell(label_w, 6.0, sanitize_pdf_text(k), border=1, fill=True)
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(val_w, 6.0, sanitize_pdf_text(v), border=1, new_x="LMARGIN", new_y="NEXT")

    pdf.set_y(max(pdf.get_y(), qr_y + 42.0) + 1)

    # Build Impact Receipt strictly from verified real fields
    receipt_input = {
        **snapshot,
        "subsidy_breakdown": snapshot.get("subsidy_breakdown")
        or snapshot.get("subsidies")
        or {
            "total_incentive_cr": ctx["total_incentive_cr"],
            "policy_framework": ctx["policy_framework"],
        },
        "clearance_pipeline": clr_card if isinstance(clr_card, dict) else {},
        "arbitrage_debate": arb_card if isinstance(arb_card, dict) else {},
        "dpr_ready": snapshot.get("dpr_ready")
        or {
            "bankability_score": ratios["bankability_score"],
            "financial_highlights": ratios,
        },
    }
    receipt = build_impact_receipt(receipt_input)

    # First Block: Sourced impact estimate
    _section_heading(pdf, "1. Sourced impact estimate (Value, Time Saved & Sources)")
    box_w = pdf.epw / 3.0
    sub_str = f"Rs. {receipt['subsidy_cr']:.2f} Cr" if receipt["subsidy_cr"] is not None else "N/A"
    sub_gap = (
        f"Gap if unopt: Rs. {receipt['subsidy_missed_if_unoptimized_cr']:.2f} Cr"
        if receipt["subsidy_missed_if_unoptimized_cr"] is not None
        else "MPIPP 2023-28 eligible"
    )
    days_str = f"{receipt['days_saved']} days saved" if receipt["days_saved"] is not None else "N/A"
    days_sub = (
        f"{receipt['days_parallel']} vs {receipt['days_sequential']} seq. days"
        if receipt["days_parallel"] is not None and receipt["days_sequential"] is not None
        else "Parallel Lok Seva DAG"
    )
    irr_str = (
        f"{receipt['irr_pct']:.2f}% / {receipt['avg_dscr']:.2f}x"
        if receipt["irr_pct"] is not None and receipt["avg_dscr"] is not None
        else "N/A"
    )
    bank_sub = (
        f"Bankability {receipt['bankability_score']:.1f}/100"
        if receipt["bankability_score"] is not None
        else "5-Yr DPR Model"
    )

    tiles = [
        ("Subsidy identified (eligible)", sub_str, sub_gap),
        ("Clearance Time Saved", days_str, days_sub),
        ("IRR & Avg. DSCR", irr_str, bank_sub),
    ]
    start_y = pdf.get_y()
    for idx, (lbl, val, sub_lbl) in enumerate(tiles):
        tx = pdf.l_margin + idx * box_w
        pdf.set_fill_color(246, 243, 255)
        pdf.set_draw_color(205, 196, 232)
        pdf.rect(tx, start_y, box_w - 2.0, 14.5, style="FD")
        pdf.set_xy(tx + 2.0, start_y + 1.2)
        pdf.set_font("Helvetica", "B", 7.2)
        pdf.set_text_color(90, 63, 192)
        pdf.cell(box_w - 6.0, 3.5, sanitize_pdf_text(lbl))
        pdf.set_xy(tx + 2.0, start_y + 4.8)
        pdf.set_font("Helvetica", "B", 10.5)
        pdf.set_text_color(28, 21, 48)
        pdf.cell(box_w - 6.0, 4.8, sanitize_pdf_text(val))
        pdf.set_xy(tx + 2.0, start_y + 9.8)
        pdf.set_font("Helvetica", "", 7.0)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(box_w - 6.0, 3.5, sanitize_pdf_text(sub_lbl)[:38])

    pdf.set_y(start_y + 15.8)
    for est in (receipt.get("estimates") or [])[:2]:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 7.3)
        pdf.set_text_color(146, 64, 14)
        pdf.multi_cell(
            pdf.epw,
            3.8,
            sanitize_pdf_text(
                f"Estimate ({est['label']}): {est['low']}-{est['high']} {est['unit']} — {est['assumption']}"
            ),
            new_x="LMARGIN",
            new_y="NEXT",
        )
    if receipt.get("sources"):
        footnotes = "  |  ".join(
            f"[{i + 1}] {s['metric']}: {s['dataset']} (as of {s['as_of']})"
            for i, s in enumerate(receipt["sources"][:4])
        )
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "I", 7.0)
        pdf.set_text_color(80, 90, 105)
        pdf.multi_cell(pdf.epw, 3.6, sanitize_pdf_text(f"Sources: {footnotes}"), new_x="LMARGIN", new_y="NEXT")

    _section_heading(pdf, "2. Bankability & Capital Structure Highlights")
    _write_kv_table(
        pdf,
        [
            ("Gross Fixed CapEx / Net CapEx", f"Rs. {cap['total_capex_cr']:.2f} Cr  ->  Net Rs. {cap['net_effective_capex_cr']:.2f} Cr"),
            ("MPIPP State Subsidies", f"Rs. {cap['projected_subsidies_cr']:.2f} Cr ({round((cap['projected_subsidies_cr'] / max(cap['total_capex_cr'], 0.01)) * 100, 1)}% offset)"),
            ("Project IRR / Avg. DSCR", f"{ratios['project_irr_pct']:.2f}% IRR  |  {ratios['average_dscr']:.2f}x DSCR (Min {ratios['minimum_dscr']:.2f}x)"),
            ("Payback / Bankability Score", f"{ratios['payback_period_years']:.2f} yrs  |  {ratios['bankability_score']:.1f} / 100"),
            ("Utilities & Critical Path", f"{ctx['power_kva']:.0f} kVA  |  {ctx['water_kld']:.1f} KLD  |  {critical_days}d clearance critical path"),
        ],
        label_w=60.0,
    )

    _section_heading(pdf, "3. Multi-District Site Arbitrage (5-Year Net Value Comparison)")
    widths = [64.0, 26.0, 25.0, 24.0, 24.0, 27.0]
    headers = ["MPIDC Zone", "District", "Subsidy", "Land", "5Y Freight", "Net 5Y"]
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_fill_color(239, 246, 255)
    pdf.set_text_color(30, 58, 138)
    for w, h in zip(widths, headers):
        pdf.cell(w, 6.2, h, border=1, fill=True, align="L" if h in ("MPIDC Zone", "District") else "R")
    pdf.ln()

    pdf.set_font("Helvetica", "", 8.2)
    pdf.set_text_color(15, 23, 42)
    for c in (arb_card.get("candidates") or [])[:3]:
        pdf.set_x(pdf.l_margin)
        row_vals = [
            _truncate_words(c.get("name") or "", 33),
            _truncate_words(c.get("district") or "", 14),
            f"Rs. {float(c.get('incentive_5yr_cr') or 0):.2f}Cr",
            f"Rs. {float(c.get('land_cost_cr') or 0):.2f}Cr",
            f"Rs. {float(c.get('freight_5yr_cr') or 0):.2f}Cr",
            f"Rs. {float(c.get('net_5yr_value_cr') or 0):.2f}Cr",
        ]
        for idx, (w, val) in enumerate(zip(widths, row_vals)):
            pdf.cell(w, 5.8, val, border=1, align="L" if idx < 2 else "R")
        pdf.ln()

    if arb_card.get("final_synthesis"):
        pdf.ln(1.5)
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(55, 65, 81)
        _write_para(pdf, 4.4, arb_card["final_synthesis"])

    _section_heading(pdf, "4. Supply Chain Corridor & Shareable Verification")
    inbound = ctx["supply_chain"].get("inbound_corridor") or {}
    outbound = ctx["supply_chain"].get("outbound_corridor") or {}
    _write_para(
        pdf,
        5.0,
        f"Inbound ({ctx['origin']}): {inbound.get('distance_km', '-')} km | "
        f"Outbound ({ctx['destination']}): {outbound.get('distance_km', '-')} km | "
        f"Nearest ICD: {ctx['nearest_icd']}",
    )
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_text_color(90, 63, 192)
    _write_para(pdf, 5.0, f"Interactive Dossier URL: {share_url}")
    return bytes(pdf.output())


def build_investor_prospectus_pdf(
    ws: dict[str, Any],
    share_url: str,
    mode: str = "investor",
) -> bytes:
    """Build a bank-ready Debt CMA Package OR Investor/JV Prospectus PDF with embedded QR."""
    pkg = finance_agent.compute_cma_and_prospectus(ws)
    ctx = _resolve_workspace_context(ws)
    cost = pkg["cost_of_project"]
    means = pkg["means_of_finance"]
    cma = pkg["cma_model"]
    schemes = pkg["scheme_matches"]
    prosp = pkg["investor_prospectus"]
    cov = cma["covenants"]
    f1 = cma["form_1_limits"]
    is_investor = mode.strip().lower() == "investor"

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    qr_x = pdf.w - pdf.r_margin - 34.0
    qr_y = 11.0
    left_w = qr_x - pdf.l_margin - 6.0
    _draw_qr_in_pdf(pdf, share_url, qr_x, qr_y, size_mm=32.0)

    pdf.set_xy(pdf.l_margin, 11.0)
    pdf.set_font("Helvetica", "B", 14.5)
    pdf.set_text_color(30, 58, 138)
    title_str = (
        "UDYOG-OS | Investor & JV Equity Prospectus"
        if is_investor
        else "UDYOG-OS | Bank Credit Appraisal & CMA Package (Forms I-VI)"
    )
    pdf.multi_cell(left_w, 6.5, sanitize_pdf_text(title_str), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(80, 90, 105)
    pdf.multi_cell(
        left_w,
        4.4,
        sanitize_pdf_text(
            f"{_truncate_words(ctx['name'], 50)} | {_truncate_words(ctx['zone_name'], 32)}, {ctx['district']} (MP) | "
            f"MSME Tier: {schemes['msme_classification']['msme_class']} ({schemes['msme_classification']['gazette_ref']})"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_y(max(pdf.get_y() + 2.0, qr_y + 36.0))

    # Section 1: Cost of Project & Means of Finance
    _section_heading(pdf, "1. Cost of Project (5-Bucket Split) & Means of Finance")
    q_pct = (cost.get("verification") or {}).get("quoted_pct", 0.0)
    _write_kv_table(
        pdf,
        [
            ("Land & Site Dev (0% EFCI)", f"Rs. {cost['land_cr']:.2f} Cr (Excluded from Depreciation & MP EFCI)"),
            ("Factory Shed & Civil Works", f"Rs. {cost['civil_cr']:.2f} Cr (EFCI Cap: {cost['civil_cap_pct_of_pm']:.0f}% of P&M)"),
            ("Plant Machinery & ETP / Solar", f"Rs. {cost['plant_machinery_cr'] + cost['etp_solar_cr']:.2f} Cr (100% EFCI | {q_pct:.0f}% RFQ-Quoted)"),
            ("Pre-Op / IDC + NWC Margin", f"Rs. {cost['preop_idc_cr'] + cost['wc_margin_cr']:.2f} Cr (Total Project Cost: Rs. {means['total_cost_cr']:.2f} Cr)"),
            ("Means of Finance", f"Term Debt: Rs. {means['term_loan_cr']:.2f} Cr ({means['debt_equity_ratio']}) | Equity: Rs. {means['promoter_equity_cr']:.2f} Cr | Post-COD Subsidies: Rs. {means['post_cod_state_subsidy_cr']:.2f} Cr"),
        ],
        label_w=60.0,
    )

    if is_investor:
        _section_heading(pdf, "2. Investor Cap-Table, Use of Funds & Equity Returns")
        _write_kv_table(
            pdf,
            [
                ("Promoter vs Investor Equity", f"Promoter Rs. {prosp['promoter_equity_cr']:.2f} Cr | Target Investor Rs. {prosp['investor_equity_cr']:.2f} Cr ({prosp['investor_dilution_pct']:.0f}% stake)"),
                ("Equity IRR (Assumed Exit)", f"{prosp['equity_irr_pct']:.2f}% IRR (Explicit assumption: {prosp['exit_ebitda_multiple_assumption']:.1f}x Year-5 EBITDA exit)"),
                ("Year-3 Pre-Tax RoCE / Payback", f"{prosp['roce_yr3_pct']:.1f}% RoCE | {prosp['payback_years']:.2f} yrs payback | Rs. {prosp['revenue_per_worker_lakhs_yr3']:.1f} L rev/worker"),
                ("GST Capital ITC & Subsidy Shield", f"Est. GST ITC Rs. {cost['est_capital_gst_itc_cr']:.2f} Cr | MP + Central Grants Rs. {prosp['state_central_subsidy_cr']:.2f} Cr"),
            ],
            label_w=60.0,
        )
    else:
        _section_heading(pdf, "2. SBI / SIDBI Credit Covenants, Working Capital & CGTMSE Cover")
        cgt = schemes["cgtmse"]
        _write_kv_table(
            pdf,
            [
                ("Working Capital Assessment", f"{f1['wc_assessment_method']} | Peak CC: Rs. {f1['working_capital_cc_cr']:.2f} Cr | NWC: Rs. {f1['promoter_nwc_margin_cr']:.2f} Cr"),
                ("CGTMSE Guarantee Structure", f"{cgt['mode']} | {cgt['guarantee_pct']:.0f}% cover on Rs. {cgt['covered_loan_cr']:.2f} Cr | AGF {cgt['agf_pct']:.2f}% p.a."),
                ("Core Bank Covenants", f"Avg DSCR {cov['avg_dscr']:.2f}x | Min DSCR {cov['min_dscr']:.2f}x | Current Ratio {cov['current_ratio_y1']:.2f}x | TOL/TNW {cov['tol_tnw_y1']:.2f}x | FACR {cov['facr_y1']:.2f}x"),
                ("TReDS Working Capital Offset", f"Rs. {f1['treds_cash_freed_cr']:.2f} Cr cash freed | Rs. {f1['treds_annual_savings_lakhs']:.2f} L/yr net interest savings"),
            ],
            label_w=60.0,
        )

    _section_heading(pdf, "3. Matched MP 2025 & Central Financing Schemes (Verified Rules)")
    for sc in (schemes.get("eligible_schemes") or [])[:5]:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(10, 116, 73)
        _write_para(pdf, 4.6, f"[ELIGIBLE] {sc['name']} — {sc['estimated_benefit']}")
        pdf.set_font("Helvetica", "", 8.0)
        pdf.set_text_color(71, 85, 105)
        _write_para(pdf, 4.2, f"Basis: {'; '.join(sc.get('reasons') or [])} ({sc.get('source_ref')})")

    _section_heading(pdf, "4. 7-Year CMA Operating & Debt Service Schedule (INR Crore)")
    widths = [20.0, 16.0, 22.0, 22.0, 22.0, 22.0, 20.0, 22.0, 24.0]
    headers = ["Year", "Util%", "Rev", "EBITDA", "PAT", "Subsidy", "DSCR", "CurRat", "TOL/TNW"]
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B", 8.0)
    pdf.set_fill_color(239, 246, 255)
    pdf.set_text_color(30, 58, 138)
    for w, h in zip(widths, headers):
        pdf.cell(w, 5.8, h, border=1, fill=True, align="C")
    pdf.ln()
    pdf.set_font("Helvetica", "", 8.0)
    pdf.set_text_color(15, 23, 42)
    for r in cma["form_2_operating_7yr"]:
        pdf.set_x(pdf.l_margin)
        vals = [
            r["year"], f"{r['utilization_pct']:.0f}%", f"{r['revenue_cr']:.2f}", f"{r['ebitda_cr']:.2f}",
            f"{r['pat_cr']:.2f}", f"{r['subsidy_inflow_cr']:.2f}", f"{r['dscr']:.2f}x",
            f"{r['current_ratio']:.2f}", f"{r['tol_tnw']:.2f}",
        ]
        for idx, (w, val) in enumerate(zip(widths, vals)):
            pdf.cell(w, 5.3, val, border=1, align="L" if idx == 0 else "R")
        pdf.ln()

    if not is_investor and cma.get("stress_matrix"):
        _section_heading(pdf, "5. Credit Stress Matrix & Automated Pre-Sanction Red-Flag Linter")
        for st in cma["stress_matrix"]:
            pdf.set_x(pdf.l_margin)
            pdf.set_font("Helvetica", "", 8.2)
            _write_para(pdf, 4.5, f"- {st['scenario']}: Avg DSCR {st['avg_dscr']:.2f}x | Min DSCR {st['min_dscr']:.2f}x | Verdict: {st['verdict']}")
        for rf in (cma.get("red_flags") or [])[:4]:
            pdf.set_font("Helvetica", "B", 8.0)
            pdf.set_text_color(180, 83, 9)
            _write_para(pdf, 4.3, f"[{rf['severity']} Flag] {rf['title']} -> Fix: {rf['fix']}")

    pdf.ln(2)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_text_color(90, 63, 192)
    _write_para(pdf, 4.8, f"Verified Live Dossier QR URL: {share_url}?mode={'investor' if is_investor else 'debt'}")
    return bytes(pdf.output())

