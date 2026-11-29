"""Quote-to-CMA, Central+MP 2025 Scheme Matcher, Bank Appraisal & Investor Prospectus Engine.

Pure deterministic Python engine for:
- 5-Bucket CapEx breakdown (Land, Civil/PEB, Plant & Machinery, Utilities/ETP/Solar, Pre-Op/IDC + NWC)
  anchored to zone land rates and quoted RFQ entries.
- April 2025 MSME S.O. 1364(E) classification & MP 2025 EFCI subsidy compliance checks.
- Central + MP Scheme Matching (CGTMSE Rs 10 Cr & Hybrid AGF slabs, MP Udyam Kranti, PMEGP,
  PMFME, SIDBI EXPRESS/SPEED, MUDRA Tarun Plus, RAMP MSE-SPICE, MP ETP/ZLD & 5% subvention).
- Indian Bank Credit Monitoring Arrangement (CMA Forms I-VI), Construction Moratorium,
  Nayak 20%/5% vs MPBF Method II Working Capital (with TReDS offset), 4-scenario Stress Matrix,
  Credit Officer Red-Flag Linter, and Dual Debt vs Investor Prospectus outputs.
- Quarantined Tavily gov-domain Live Scheme Radar (advisory-only; never auto-mutates model math).
"""

from __future__ import annotations

import csv
import io
import math
from typing import Any, Final

from .. import live, mp_tools
from ..data_loader import get_mp_data
from . import dpr_agent, ops_agent

SQM_PER_ACRE: Final[float] = 4046.86
INR_PER_CR: Final[float] = 10_000_000.0
DEFAULT_LAND_RATE_INR: Final[float] = 2200.0

TRUSTED_SCHEME_DOMAINS: Final[tuple[str, ...]] = (
    "invest.mp.gov.in",
    "mpmsme.gov.in",
    "msme.gov.in",
    "sidbi.in",
    "cgtmse.in",
    "jansamarth.in",
    "rbi.org.in",
    "pib.gov.in",
    "mofpi.gov.in",
    "kvic.org.in",
)


def _clamp_float(val: Any, default: float, lo: float, hi: float) -> float:
    try:
        num = float(val)
    except (TypeError, ValueError):
        return default
    if math.isnan(num) or math.isinf(num):
        return default
    return max(lo, min(hi, num))


def _clamp_int(val: Any, default: int, lo: int, hi: int) -> int:
    try:
        num = int(round(float(val)))
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, num))


def infer_rfq_bucket(category: str) -> str:
    """Map an RFQ vendor category to a 5-bucket CapEx category."""
    cat = (category or "").lower()
    if any(k in cat for k in ("peb", "civil", "shed", "building", "warehouse", "rack", "cold", "struct")):
        return "civil_peb"
    if any(k in cat for k in ("etp", "zld", "stp", "water", "solar", "ro ", "power", "effluent")):
        return "etp_utilities"
    return "plant_machinery"


def summarize_rfq_quotes(ws: dict[str, Any]) -> dict[str, Any]:
    """Aggregate received vendor quotes by CapEx bucket."""
    entries = ws.get("rfq_entries") if isinstance(ws.get("rfq_entries"), list) else []
    by_bucket: dict[str, float] = {"civil_peb": 0.0, "plant_machinery": 0.0, "etp_utilities": 0.0}
    items: list[dict[str, Any]] = []

    for row in entries:
        if not isinstance(row, dict):
            continue
        price = row.get("quoted_price_inr")
        if price is None:
            continue
        try:
            price_val = float(price)
        except (TypeError, ValueError):
            continue
        if price_val <= 0:
            continue

        gst_pct = float(row.get("quoted_gst_pct") or 18.0)
        bucket = str(row.get("capex_bucket") or infer_rfq_bucket(str(row.get("category") or "")))
        if bucket not in by_bucket:
            bucket = "plant_machinery"
        base_cr = round(price_val / INR_PER_CR, 3)
        by_bucket[bucket] = round(by_bucket[bucket] + base_cr, 3)
        items.append(
            {
                "id": str(row.get("id") or ""),
                "vendor_name": str(row.get("vendor_name") or "Vendor"),
                "category": str(row.get("category") or ""),
                "bucket": bucket,
                "base_cr": base_cr,
                "gst_pct": round(gst_pct, 1),
                "status": str(row.get("status") or "Quote Received"),
            }
        )

    total_quoted_cr = round(sum(by_bucket.values()), 2)
    return {
        "total_quoted_cr": total_quoted_cr,
        "by_bucket_cr": {k: round(v, 2) for k, v in by_bucket.items()},
        "quoted_items": items,
        "quoted_count": len(items),
    }


def _zone_land_cost_cr(ws: dict[str, Any]) -> tuple[float, dict[str, Any]]:
    zones = get_mp_data().zones
    z_id = str(ws.get("zone_id") or "").lower()
    zone = next((z for z in zones if str(z.get("id") or "").lower() == z_id), None)
    acres = max(float(ws.get("acres") or 3.0), 0.1)
    if zone:
        r_min = float(zone.get("land_rate_min") or DEFAULT_LAND_RATE_INR)
        r_max = float(zone.get("land_rate_max") or r_min)
        avg_rate = (r_min + r_max) / 2.0
    else:
        avg_rate = DEFAULT_LAND_RATE_INR
    raw_land_cr = (avg_rate * acres * SQM_PER_ACRE) / INR_PER_CR
    return round(raw_land_cr, 2), (zone or {})


def normalize_capital_profile(ws: dict[str, Any], raw_profile: dict[str, Any] | None = None) -> dict[str, Any]:
    """Merge persisted snapshot capital profile with sensible sector defaults."""
    snap = ws.get("snapshot") if isinstance(ws.get("snapshot"), dict) else {}
    saved = snap.get("capital_profile") if isinstance(snap.get("capital_profile"), dict) else {}
    merged = {**saved, **(raw_profile or {})}

    capex_total = _clamp_float(ws.get("capex_cr"), 10.0, 0.2, 50000.0)
    zone_land_cr, zone = _zone_land_cost_cr(ws)
    rfq_summary = summarize_rfq_quotes(ws)
    sec_l = str(ws.get("sector") or "").lower()

    default_land = min(round(capex_total * 0.42, 2), max(0.35, zone_land_cr)) if zone_land_cr > 0 else round(capex_total * 0.22, 2)
    if "warehous" in sec_l or "3pl" in sec_l or "logis" in sec_l:
        def_pm_share, def_civ_share, def_etp_share = 0.26, 0.42, 0.05
    elif "pharma" in sec_l or "chem" in sec_l:
        def_pm_share, def_civ_share, def_etp_share = 0.44, 0.24, 0.10
    else:
        def_pm_share, def_civ_share, def_etp_share = 0.50, 0.22, 0.06

    rem_after_land = max(0.25, capex_total - default_land)
    norm_sum = def_pm_share + def_civ_share + def_etp_share + 0.08

    default_pm = round(rem_after_land * (def_pm_share / norm_sum), 2)
    default_civ = round(rem_after_land * (def_civ_share / norm_sum), 2)
    default_etp = round(rem_after_land * (def_etp_share / norm_sum), 2)
    default_preop = round(max(0.05, rem_after_land - (default_pm + default_civ + default_etp)), 2)

    if merged.get("anchor_rfq_quotes", True) and rfq_summary["quoted_count"] > 0:
        qb = rfq_summary["by_bucket_cr"]
        if qb["plant_machinery"] > 0 and "plant_machinery_cr" not in (raw_profile or {}):
            default_pm = max(default_pm, qb["plant_machinery"])
        if qb["civil_peb"] > 0 and "civil_cr" not in (raw_profile or {}):
            default_civ = max(default_civ, qb["civil_peb"])
        if qb["etp_utilities"] > 0 and "etp_solar_cr" not in (raw_profile or {}):
            default_etp = max(default_etp, qb["etp_utilities"])

    land_cr = _clamp_float(merged.get("land_cr"), default_land, 0.0, 20000.0)
    civil_cr = _clamp_float(merged.get("civil_cr"), default_civ, 0.0, 20000.0)
    plant_machinery_cr = _clamp_float(merged.get("plant_machinery_cr"), default_pm, 0.05, 30000.0)
    etp_solar_cr = _clamp_float(merged.get("etp_solar_cr"), default_etp, 0.0, 5000.0)
    preop_idc_cr = _clamp_float(merged.get("preop_idc_cr"), default_preop, 0.0, 5000.0)

    project_type = str(merged.get("project_type") or "greenfield").strip().lower()
    if project_type not in {"greenfield", "expansion"}:
        project_type = "greenfield"

    promoter_cat = str(merged.get("promoter_category") or "General").strip()
    if promoter_cat not in {"General", "Women", "SC/ST", "ZED-MSME"}:
        promoter_cat = "General"

    report_mode = str(merged.get("report_mode") or "debt").strip().lower()
    if report_mode not in {"debt", "investor"}:
        report_mode = "debt"

    return {
        "project_type": project_type,
        "promoter_category": promoter_cat,
        "vintage_years": _clamp_int(merged.get("vintage_years"), 4 if project_type == "expansion" else 0, 0, 50),
        "udyam_pre_capex": bool(merged.get("udyam_pre_capex", True)),
        "rural_location": bool(merged.get("rural_location", False)),
        "land_cr": round(land_cr, 2),
        "civil_cr": round(civil_cr, 2),
        "plant_machinery_cr": round(plant_machinery_cr, 2),
        "etp_solar_cr": round(etp_solar_cr, 2),
        "preop_idc_cr": round(preop_idc_cr, 2),
        "debt_ratio_pct": round(_clamp_float(merged.get("debt_ratio_pct"), 70.0, 0.0, 85.0), 1),
        "interest_rate_pct": round(_clamp_float(merged.get("interest_rate_pct"), dpr_agent.DEFAULT_INTEREST_RATE_PCT, 4.0, 22.0), 2),
        "loan_tenure_years": _clamp_int(merged.get("loan_tenure_years"), dpr_agent.DEFAULT_LOAN_TENURE_YEARS, 1, 15),
        "moratorium_months": _clamp_int(merged.get("moratorium_months"), 12, 0, 24),
        "collateral_cr": round(_clamp_float(merged.get("collateral_cr"), 0.0, 0.0, 5000.0), 2),
        "use_cgtmse": bool(merged.get("use_cgtmse", True)),
        "ebitda_margin_pct": round(_clamp_float(merged.get("ebitda_margin_pct"), 21.0 if "pharma" in sec_l else 19.0, 5.0, 60.0), 1),
        "asset_turnover_x": round(_clamp_float(merged.get("asset_turnover_x"), dpr_agent.DEFAULT_ASSET_TURNOVER_X, 0.5, 6.0), 2),
        "receivable_days": _clamp_int(merged.get("receivable_days"), 60, 15, 180),
        "inventory_days": _clamp_int(merged.get("inventory_days"), 45, 7, 180),
        "payable_days": _clamp_int(merged.get("payable_days"), 30, 0, 150),
        "treds_carveout_pct": round(_clamp_float(merged.get("treds_carveout_pct"), 60.0, 0.0, 90.0), 1),
        "cc_rate_pct": round(_clamp_float(merged.get("cc_rate_pct"), 10.75, 5.0, 22.0), 2),
        "treds_rate_pct": round(_clamp_float(merged.get("treds_rate_pct"), 8.2, 4.0, 18.0), 2),
        "investor_equity_share_pct": round(_clamp_float(merged.get("investor_equity_share_pct"), 35.0, 0.0, 80.0), 1),
        "exit_ebitda_multiple": round(_clamp_float(merged.get("exit_ebitda_multiple"), 4.0, 2.0, 12.0), 1),
        "anchor_rfq_quotes": bool(merged.get("anchor_rfq_quotes", True)),
        "report_mode": report_mode,
        "zone_land_benchmark_cr": zone_land_cr,
        "zone_cetp_connected": bool(zone.get("cetp", False)),
    }


def classify_msme_apr2025(plant_machinery_cr: float, turnover_cr: float) -> dict[str, Any]:
    """Classify enterprise under S.O. 1364(E) effective April 1, 2025."""
    cfg = (get_mp_data().central_schemes or {}).get("msme_classification") or {}
    m_pm = float(cfg.get("micro_pm_max_cr", 2.5))
    m_to = float(cfg.get("micro_turnover_max_cr", 10.0))
    s_pm = float(cfg.get("small_pm_max_cr", 25.0))
    s_to = float(cfg.get("small_turnover_max_cr", 100.0))
    md_pm = float(cfg.get("medium_pm_max_cr", 125.0))
    md_to = float(cfg.get("medium_turnover_max_cr", 500.0))

    if plant_machinery_cr <= m_pm and turnover_cr <= m_to:
        cls = "Micro"
    elif plant_machinery_cr <= s_pm and turnover_cr <= s_to:
        cls = "Small"
    elif plant_machinery_cr <= md_pm and turnover_cr <= md_to:
        cls = "Medium"
    else:
        cls = "Large"

    return {
        "msme_class": cls,
        "gazette_ref": str(cfg.get("gazette_ref") or "S.O. 1364(E) effective 2025-04-01"),
        "plant_machinery_cr": round(plant_machinery_cr, 2),
        "projected_turnover_cr": round(turnover_cr, 2),
        "is_msme": cls in {"Micro", "Small", "Medium"},
    }


def _cgtmse_agf_rate(loan_cr: float, women_or_scst_or_zed: bool) -> float:
    cfg = (get_mp_data().central_schemes or {}).get("cgtmse") or {}
    slabs = cfg.get("agf_slabs") or [
        {"max_cr": 0.10, "rate_pct": 0.37},
        {"max_cr": 0.50, "rate_pct": 0.55},
        {"max_cr": 2.00, "rate_pct": 0.85},
        {"max_cr": 5.00, "rate_pct": 1.00},
        {"max_cr": 10.00, "rate_pct": 1.20},
    ]
    rate = float(slabs[-1]["rate_pct"])
    for s in slabs:
        if loan_cr <= float(s["max_cr"]):
            rate = float(s["rate_pct"])
            break
    if women_or_scst_or_zed:
        disc = float(cfg.get("agf_discount_women_scst_zed_pct", 10.0)) / 100.0
        rate = round(rate * (1.0 - disc), 3)
    return rate


def match_financing_schemes(
    ws: dict[str, Any],
    profile: dict[str, Any],
    buckets: dict[str, Any],
    term_loan_cr: float,
    mp_subsidy_summary: dict[str, Any],
    msme_info: dict[str, Any],
) -> dict[str, Any]:
    """Match Central & MP State 2025 schemes strictly against TOML policy rules."""
    schemes_cfg = get_mp_data().central_schemes or {}
    scheme_rows = schemes_cfg.get("scheme") if isinstance(schemes_cfg.get("scheme"), list) else []
    meta = schemes_cfg.get("meta") if isinstance(schemes_cfg.get("meta"), dict) else {}

    sec_l = str(ws.get("sector") or "").lower()
    msme_cls = msme_info["msme_class"]
    ptype = profile["project_type"]
    women_scst_zed = profile["promoter_category"] in {"Women", "SC/ST", "ZED-MSME"}
    pm_etp_cr = buckets["plant_machinery_cr"] + buckets["etp_solar_cr"]
    tot_fci_cr = buckets["fixed_capex_cr"]

    matched: list[dict[str, Any]] = []
    cgtmse_details: dict[str, Any] = {
        "eligible": False,
        "covered_loan_cr": 0.0,
        "guarantee_pct": 0.0,
        "agf_pct": 0.0,
        "annual_fee_cr": 0.0,
        "mode": "Collateral Backed / Non-MSE",
    }

    for row in scheme_rows:
        if not isinstance(row, dict):
            continue
        sid = str(row.get("id") or "")
        allowed_ptypes = [str(x).lower() for x in (row.get("project_types") or ["greenfield", "expansion"])]
        allowed_cls = [str(x) for x in (row.get("msme_classes") or ["Micro", "Small", "Medium", "Large"])]
        sec_filter = [str(x).lower() for x in (row.get("sectors") or [])]

        status = "eligible"
        reasons: list[str] = []
        est_benefit = str(row.get("benefit_summary") or "")
        est_amount_cr: float | None = None

        if ptype not in allowed_ptypes:
            status = "not_applicable"
            reasons.append(f"Requires {'/'.join(allowed_ptypes)} project (active: {ptype}).")
        if msme_cls not in allowed_cls:
            status = "not_applicable"
            reasons.append(f"Targets {'/'.join(allowed_cls)} enterprises (active: {msme_cls}).")
        if sec_filter and not any(k in sec_l for k in sec_filter):
            status = "not_applicable"
            reasons.append(f"Sector-specific scheme ({', '.join(sec_filter[:4])}).")

        # Specific numeric gates & deterministic amounts
        if sid == "cgtmse-cgs1" and status != "not_applicable":
            cfg_c = schemes_cfg.get("cgtmse") or {}
            ceil_cr = float(cfg_c.get("ceiling_cr", 10.0))
            collateral = profile["collateral_cr"]
            uncovered = max(0.0, term_loan_cr - collateral)
            cov_loan = min(uncovered, ceil_cr)
            if cov_loan <= 0:
                status = "conditional"
                reasons.append("Full immovable collateral covers debt; CGTMSE only needed if pledging less collateral.")
            else:
                g_pct = (
                    float(cfg_c.get("women_scst_guarantee_pct", 85.0))
                    if (msme_cls == "Micro" or profile["promoter_category"] in {"Women", "SC/ST"})
                    else float(cfg_c.get("base_guarantee_pct", 75.0))
                )
                agf_pct = _cgtmse_agf_rate(cov_loan, women_scst_zed)
                agf_cr = round(cov_loan * (agf_pct / 100.0), 4)
                mode = (
                    "Hybrid Security (Partial Collateral + CGTMSE)"
                    if collateral > 0
                    else ("Collateral-Free CGTMSE Guarantee" if uncovered <= ceil_cr else "Capped Hybrid (₹10 Cr Cover + Excess Collateral)")
                )
                if uncovered > ceil_cr:
                    status = "conditional"
                    reasons.append(f"Debt ₹{term_loan_cr:.2f} Cr exceeds ₹10 Cr CGTMSE ceiling; bank needs ₹{uncovered - ceil_cr:.2f} Cr collateral for excess.")
                else:
                    reasons.append(f"{g_pct:.0f}% guarantee on ₹{cov_loan:.2f} Cr unsecured loan ({mode}; AGF {agf_pct:.2f}% p.a.).")
                cgtmse_details = {
                    "eligible": bool(profile["use_cgtmse"]),
                    "covered_loan_cr": round(cov_loan, 2),
                    "guarantee_pct": g_pct,
                    "agf_pct": agf_pct,
                    "annual_fee_cr": round(agf_cr, 3),
                    "mode": mode,
                }
                est_benefit = f"{g_pct:.0f}% guarantee on ₹{cov_loan:.2f} Cr · AGF ₹{round(agf_cr * 100, 2):.2f} L/yr"

        elif sid == "mp-msme-dev-2025" and status != "not_applicable":
            max_pm = float(row.get("max_pm_cr", 50.0))
            if buckets["plant_machinery_cr"] > max_pm:
                status = "not_applicable"
                reasons.append(f"P&M ₹{buckets['plant_machinery_cr']:.2f} Cr exceeds ₹{max_pm:.0f} Cr MSME track ceiling.")
            else:
                est_amount_cr = float(mp_subsidy_summary.get("total_incentive_cr") or 0.0)
                est_benefit = f"₹{est_amount_cr:.2f} Cr verified over 5-7 yrs on ₹{buckets['efci_eligible_cr']:.2f} Cr EFCI"
                if not profile["udyam_pre_capex"]:
                    status = "conditional"
                    reasons.append("Critical gate: Udyam Registration & Invest MP IEM/intention must predate major CapEx.")
                else:
                    reasons.append(f"Verified EFCI ₹{buckets['efci_eligible_cr']:.2f} Cr (Land excluded, Civil within cap).")

        elif sid == "mp-ipp-2025-bipa" and status != "not_applicable":
            min_efci = float(row.get("min_efci_cr", 50.0))
            if buckets["efci_eligible_cr"] < min_efci and msme_cls != "Large":
                status = "not_applicable"
                reasons.append(f"Unit qualifies under MSME Policy 2025 track (EFCI ₹{buckets['efci_eligible_cr']:.2f} Cr < ₹50 Cr BIPA threshold).")
            else:
                est_amount_cr = float(mp_subsidy_summary.get("total_incentive_cr") or 0.0)
                est_benefit = f"₹{est_amount_cr:.2f} Cr BIPA package over 7 annual installments"
                reasons.append("Large/Mega DIPIP track active.")

        elif sid in {"mp-udyam-kranti", "pmegp-kvic"} and status != "not_applicable":
            max_p = float(row.get("max_project_cr", 0.50))
            if tot_fci_cr > max_p:
                status = "not_applicable"
                reasons.append(f"Fixed CapEx ₹{tot_fci_cr:.2f} Cr exceeds ₹{max_p * 100:.0f} Lakh scheme ceiling.")
            else:
                if sid == "pmegp-kvic":
                    pct = 35.0 if (profile["rural_location"] and women_scst_zed) else (25.0 if (profile["rural_location"] or women_scst_zed) else 15.0)
                    est_amount_cr = round(tot_fci_cr * (pct / 100.0), 3)
                    est_benefit = f"{pct:.0f}% margin money (₹{est_amount_cr * 100:.1f} L) via JanSamarth (3-yr TDR lock-in)"
                else:
                    est_amount_cr = round(term_loan_cr * 0.03 * 5, 3)
                    est_benefit = f"3% interest subsidy (~₹{est_amount_cr * 100:.1f} L est.) + CGTMSE fee cover"
                reasons.append("Within ₹50 Lakh greenfield ceiling.")

        elif sid == "pmfme-mofpi" and status != "not_applicable":
            sub_val = min(0.10, round(buckets["plant_machinery_cr"] * 0.35, 3))
            est_amount_cr = sub_val
            est_benefit = f"35% credit-linked subsidy = ₹{sub_val * 100:.1f} L (capped at ₹10 L)"
            reasons.append("Eligible Food/Agro processing machinery credit-linked grant.")

        elif sid == "mse-spice-ramp" and status != "not_applicable":
            if buckets["etp_solar_cr"] <= 0 and "recycl" not in sec_l and "plastic" not in sec_l and "solar" not in sec_l:
                status = "conditional"
                reasons.append("Applies when allocating circular/green/ZLD machinery upgrades (<=₹50L component).")
            else:
                sub_val = min(0.125, round(max(buckets["etp_solar_cr"], 0.1) * 0.25, 3))
                est_amount_cr = sub_val
                est_benefit = f"25% circular/ETP grant = ₹{sub_val * 100:.1f} L (cap ₹12.5 L)"
                reasons.append("Matches green/circular equipment investment.")

        elif sid == "sidbi-express-machinery" and status != "not_applicable":
            if profile["vintage_years"] < int(row.get("min_vintage_years", 3)):
                status = "conditional"
                reasons.append("Requires >= 3 years audited financials & GST returns (use SPEED/Term Loan for greenfield).")
            elif buckets["plant_machinery_cr"] > float(row.get("max_loan_cr", 3.0)):
                status = "conditional"
                reasons.append("P&M exceeds ₹3 Cr EXPRESS limit; step up to SIDBI SPEED (≤₹15 Cr).")
            else:
                reasons.append("Qualifies for fast-track SIDBI machinery invoice finance (up to 60 months).")

        elif sid == "mudra-tarun-plus" and status != "not_applicable":
            if term_loan_cr > 0.20:
                status = "not_applicable"
                reasons.append(f"Term debt ₹{term_loan_cr:.2f} Cr exceeds ₹20 Lakh Tarun Plus limit.")
            else:
                status = "conditional"
                reasons.append("Requires prior Mudra Tarun loan repayment history (CGFMU collateral-free).")

        elif sid == "mp-etp-zld-grant" and status != "not_applicable":
            if buckets["etp_solar_cr"] <= 0:
                status = "conditional"
                reasons.append("Add ETP/ZLD allocation in CapEx buckets to unlock 50% MP Green assistance.")
            else:
                etp_grant = min(10.0, round(buckets["etp_solar_cr"] * 0.50, 2))
                est_amount_cr = etp_grant
                est_benefit = f"50% ETP/ZLD assistance = ₹{etp_grant:.2f} Cr (up to ₹10 Cr cap)"
                reasons.append("Matches MP 2025 Green Industrialization ETP/ZLD allocation.")

        matched.append(
            {
                "id": sid,
                "name": str(row.get("name") or sid),
                "authority": str(row.get("authority") or ""),
                "kind": str(row.get("kind") or "scheme"),
                "status": status,
                "estimated_benefit": est_benefit,
                "estimated_amount_cr": est_amount_cr,
                "reasons": reasons,
                "portal_url": str(row.get("portal_url") or ""),
                "source_ref": str(row.get("source_ref") or ""),
                "trust_tier": "Verified Policy Rule",
            }
        )

    order = {"eligible": 0, "conditional": 1, "not_applicable": 2}
    matched.sort(key=lambda s: order.get(s["status"], 9))
    eligible_schemes = [s for s in matched if s["status"] == "eligible"]
    return {
        "as_of": str(meta.get("as_of") or "2025-04-01"),
        "msme_classification": msme_info,
        "cgtmse": cgtmse_details,
        "eligible_count": len(eligible_schemes),
        "eligible_schemes": eligible_schemes,
        "all_schemes": matched,
    }


def build_five_bucket_capex(ws: dict[str, Any], profile: dict[str, Any]) -> dict[str, Any]:
    """Compute 5-bucket Cost of Project, RFQ verification share & MP 2025 EFCI eligibility."""
    sec_l = str(ws.get("sector") or "").lower()
    land_cr = profile["land_cr"]
    civil_cr = profile["civil_cr"]
    pm_cr = profile["plant_machinery_cr"]
    etp_cr = profile["etp_solar_cr"]
    preop_cr = profile["preop_idc_cr"]

    # Estimate working capital margin (Nayak 5% NWC or 25% of peak current assets)
    fixed_capex_cr = round(land_cr + civil_cr + pm_cr + etp_cr + preop_cr, 2)
    est_y1_rev_cr = round(fixed_capex_cr * profile["asset_turnover_x"] * 0.70, 2)
    wc_margin_est_cr = round(max(0.05, est_y1_rev_cr * 0.05), 2)
    total_project_cost_cr = round(fixed_capex_cr + wc_margin_est_cr, 2)

    is_pharma = "pharma" in sec_l or "med" in sec_l
    sub_rules = (get_mp_data().subsidies or {}).get("efci_rules") or {}
    bldg_cap_pct = float(
        sub_rules.get("pharma_building_cap_pct_of_pm", 200.0)
        if is_pharma
        else sub_rules.get("building_cap_pct_of_pm", 100.0)
    )
    eligible_pm_base = pm_cr + etp_cr
    civil_cap_cr = round(eligible_pm_base * (bldg_cap_pct / 100.0), 2)
    civil_efci_cr = round(min(civil_cr, civil_cap_cr), 2)
    building_over_cap_cr = round(max(0.0, civil_cr - civil_cap_cr), 2)
    efci_eligible_cr = round(eligible_pm_base + civil_efci_cr, 2)

    rfq = summarize_rfq_quotes(ws)
    qb = rfq["by_bucket_cr"]
    quoted_cov = (
        min(civil_cr, qb["civil_peb"])
        + min(pm_cr, qb["plant_machinery"])
        + min(etp_cr, qb["etp_utilities"])
    )
    denom = max(0.01, civil_cr + pm_cr + etp_cr)
    quoted_pct = round(min(100.0, (quoted_cov / denom) * 100.0), 1)
    est_gst_itc_cr = round((pm_cr + etp_cr) * 0.18 * 0.85, 2)

    return {
        "land_cr": land_cr,
        "civil_cr": civil_cr,
        "plant_machinery_cr": pm_cr,
        "etp_solar_cr": etp_cr,
        "preop_idc_cr": preop_cr,
        "wc_margin_cr": wc_margin_est_cr,
        "fixed_capex_cr": fixed_capex_cr,
        "total_project_cost_cr": total_project_cost_cr,
        "efci_eligible_cr": efci_eligible_cr,
        "civil_cap_pct_of_pm": bldg_cap_pct,
        "building_over_cap_cr": building_over_cap_cr,
        "est_capital_gst_itc_cr": est_gst_itc_cr,
        "verification": {
            "rfq_quoted_cr": round(quoted_cov, 2),
            "indicative_benchmark_cr": round(max(0.0, denom - quoted_cov), 2),
            "quoted_pct": quoted_pct,
            "quoted_count": rfq["quoted_count"],
            "land_anchored_to_mpidc": land_cr > 0,
            "quoted_items": rfq["quoted_items"],
        },
    }


def _annuity_or_straight_irr(cash_flows: list[float]) -> float:
    return dpr_agent._compute_irr(cash_flows)


def compute_cma_and_prospectus(ws: dict[str, Any], raw_profile: dict[str, Any] | None = None) -> dict[str, Any]:
    """Compute complete 5-bucket Cost of Project, Schemes, CMA Forms I-VI, Stress Matrix & Investor Prospectus."""
    profile = normalize_capital_profile(ws, raw_profile)
    buckets = build_five_bucket_capex(ws, profile)

    fixed_capex = buckets["fixed_capex_cr"]
    wc_margin = buckets["wc_margin_cr"]
    tot_cost = buckets["total_project_cost_cr"]

    debt_ratio = profile["debt_ratio_pct"] / 100.0
    term_loan_cr = round(fixed_capex * debt_ratio, 2)
    promoter_equity_cr = round(max(0.05, tot_cost - term_loan_cr), 2)

    tier = "Mega" if fixed_capex >= 100.0 else ("Large" if fixed_capex >= 50.0 else "MSME")
    sub_card, sub_sum = mp_tools.calculate_subsidies(
        str(ws.get("district") or "Dhar"),
        str(ws.get("sector") or "Auto Components"),
        fixed_capex,
        max(int(ws.get("workers") or 60), 1),
        tier,
        efci_cr=buckets["efci_eligible_cr"],
        land_cost_cr=buckets["land_cr"],
        plant_machinery_cr=buckets["plant_machinery_cr"] + buckets["etp_solar_cr"],
        building_cr=buckets["civil_cr"],
        promoter_category=profile["promoter_category"],
        term_loan_cr=term_loan_cr,
    )

    full_rev_cr = round(max(0.5, (buckets["plant_machinery_cr"] + buckets["civil_cr"] + buckets["etp_solar_cr"]) * profile["asset_turnover_x"]), 2)
    msme_info = classify_msme_apr2025(buckets["plant_machinery_cr"] + buckets["etp_solar_cr"], full_rev_cr)
    schemes = match_financing_schemes(ws, profile, buckets, term_loan_cr, sub_sum, msme_info)

    cgtmse_agf_annual_cr = float(schemes["cgtmse"]["annual_fee_cr"]) if profile["use_cgtmse"] and schemes["cgtmse"]["eligible"] else 0.0
    total_subsidy_cr = float(sub_sum.get("total_incentive_cr") or 0.0)

    # Extract IPA + Interest Subvention schedule separately from one-time stamp duty
    sub_items = {it["id"]: float(it["amount_cr"]) for it in (sub_card.get("incentive_items") or [])}
    annual_ipa_inflow = round((sub_items.get("ipa", 0.0) + sub_items.get("employment_grant", 0.0) + sub_items.get("interest_subvention", 0.0)) / 7.0, 2)

    # Moratorium & 7-Year Projection
    moratorium_yr_frac = min(1.0, profile["moratorium_months"] / 12.0)
    tenure_yrs = max(3, profile["loan_tenure_years"])
    repayment_yrs = max(2, tenure_yrs - (1 if profile["moratorium_months"] >= 12 else 0))
    annual_principal_base = round(term_loan_cr / repayment_yrs, 2)

    # Realistic Non-Land Depreciation (0% on Land, 5% on Civil/PEB, 10% on P&M + ETP/Solar)
    annual_dep_cr = round(buckets["civil_cr"] * 0.05 + (buckets["plant_machinery_cr"] + buckets["etp_solar_cr"]) * 0.10, 2)
    util_7yr = (0.65, 0.75, 0.85, 0.90, 0.95, 0.95, 0.95)
    ebitda_margin = profile["ebitda_margin_pct"] / 100.0
    tl_rate = profile["interest_rate_pct"] / 100.0
    cc_rate = profile["cc_rate_pct"] / 100.0
    treds_rate = profile["treds_rate_pct"] / 100.0
    tax_rate = dpr_agent.DEFAULT_TAX_RATE

    def _simulate_7yr(rev_mult: float = 1.0, margin_delta: float = 0.0, rate_delta_bps: float = 0.0, delay_y1_hit: float = 0.0) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        rem_debt = term_loan_cr
        cum_reserves = 0.0
        rows: list[dict[str, Any]] = []
        dscr_list: list[float] = []
        bank_cf: list[float] = [-fixed_capex]
        eq_cf: list[float] = [-promoter_equity_cr]
        eff_tl_rate = max(0.04, tl_rate + rate_delta_bps / 10000.0)
        eff_cc_rate = max(0.05, cc_rate + rate_delta_bps / 10000.0)
        eff_margin = max(0.05, ebitda_margin + margin_delta)

        peak_cc_limit = 0.0
        peak_nwc = 0.0
        wc_method = "Nayak Committee Turnover (20% CC / 5% NWC)"

        for yr_idx, u in enumerate(util_7yr, start=1):
            eff_u = max(0.35, u * (1.0 - delay_y1_hit)) if yr_idx == 1 else u
            rev = round(full_rev_cr * eff_u * rev_mult, 2)
            ebitda = round(rev * eff_margin, 2)

            # Working capital cycle: Nayak 20%/5% <= 5 Cr turnover limit OR MPBF Method II
            recv_gross = rev * (profile["receivable_days"] / 365.0)
            treds_carve = recv_gross * (profile["treds_carveout_pct"] / 100.0)
            net_recv = recv_gross - treds_carve
            inv_val = (rev * (1.0 - eff_margin)) * (profile["inventory_days"] / 365.0)
            payables = (rev * (1.0 - eff_margin)) * (profile["payable_days"] / 365.0)
            gross_ca = round(inv_val + net_recv + (rev * 0.03), 2)
            wc_gap = max(0.05, gross_ca - payables)

            if rev <= 25.0:
                wc_method = "Nayak Committee Turnover (20% Bank CC + 5% NWC)"
                cc_limit = round(max(0.05, min(wc_gap * 0.85, rev * 0.20)), 2)
                nwc_req = round(max(wc_margin, rev * 0.05), 2)
            else:
                wc_method = "CMA Form V — Tandon MPBF Method II (75% WCG)"
                nwc_req = round(max(wc_margin, gross_ca * 0.25), 2)
                cc_limit = round(max(0.05, gross_ca - payables - nwc_req), 2)

            if yr_idx == 1:
                peak_cc_limit = cc_limit
                peak_nwc = nwc_req

            cc_int = round(cc_limit * eff_cc_rate + treds_carve * treds_rate, 2)
            principal = 0.0 if (yr_idx == 1 and profile["moratorium_months"] >= 12) else (
                round(annual_principal_base * max(0.0, 1.0 - moratorium_yr_frac), 2) if yr_idx == 1 else min(rem_debt, annual_principal_base)
            )
            tl_int = round(rem_debt * eff_tl_rate, 2)
            agf_fee = round(cgtmse_agf_annual_cr if rem_debt > 0 else 0.0, 3)

            ebit = round(ebitda - annual_dep_cr, 2)
            pbt = round(ebit - tl_int - cc_int - agf_fee, 2)
            tax = round(max(0.0, pbt) * tax_rate, 2)
            pat = round(pbt - tax, 2)

            sub_in = annual_ipa_inflow if yr_idx <= 7 else 0.0
            op_cf = round(pat + annual_dep_cr + sub_in, 2)
            debt_svc = round(principal + tl_int, 2)
            dscr = round((pat + annual_dep_cr + tl_int) / max(debt_svc, 0.01), 2) if debt_svc > 0 else 9.99
            if yr_idx <= 5:
                dscr_list.append(dscr)

            net_asset_block = round(max(buckets["land_cr"], fixed_capex - annual_dep_cr * yr_idx), 2)
            rem_debt = round(max(0.0, rem_debt - principal), 2)
            cum_reserves = round(cum_reserves + max(0.0, pat), 2)
            tnw = round(promoter_equity_cr + cum_reserves, 2)
            tol = round(rem_debt + cc_limit + payables, 2)
            cur_liab = max(0.05, cc_limit + payables)
            cur_ratio = round(gross_ca / cur_liab, 2)
            tol_tnw = round(tol / max(tnw, 0.05), 2)
            facr = round(net_asset_block / max(rem_debt, 0.05), 2) if rem_debt > 0 else 9.99

            # Variable vs fixed split for cash break-even
            var_cost = max(0.01, (rev - ebitda) * 0.68)
            fixed_cash = max(0.01, (rev - ebitda) * 0.32 + tl_int + cc_int)
            contrib = max(0.01, rev - var_cost)
            bep_pct = round(min(100.0, (fixed_cash / contrib) * 100.0), 1)

            if yr_idx <= 5:
                bank_cf.append(round(pat + annual_dep_cr + tl_int, 2))
                eq_cf.append(round(op_cf - debt_svc + (ebitda * profile["exit_ebitda_multiple"] if yr_idx == 5 else 0.0), 2))

            rows.append(
                {
                    "year": f"Year {yr_idx}",
                    "utilization_pct": round(eff_u * 100.0, 0),
                    "revenue_cr": rev,
                    "ebitda_cr": ebitda,
                    "depreciation_cr": annual_dep_cr,
                    "tl_interest_cr": tl_int,
                    "cc_and_agf_cr": round(cc_int + agf_fee, 2),
                    "tax_cr": tax,
                    "pat_cr": pat,
                    "subsidy_inflow_cr": sub_in,
                    "principal_repaid_cr": round(principal, 2),
                    "closing_debt_cr": rem_debt,
                    "cc_limit_cr": cc_limit,
                    "operating_cash_flow_cr": op_cf,
                    "dscr": dscr,
                    "current_ratio": cur_ratio,
                    "tol_tnw": tol_tnw,
                    "facr": facr,
                    "bep_pct": bep_pct,
                }
            )

        avg_d = round(sum(dscr_list) / max(len(dscr_list), 1), 2)
        min_d = round(min(dscr_list), 2) if dscr_list else 0.0
        return rows, {
            "avg_dscr": avg_d,
            "min_dscr": min_d,
            "current_ratio_y1": rows[0]["current_ratio"],
            "tol_tnw_y1": rows[0]["tol_tnw"],
            "facr_y1": rows[0]["facr"],
            "avg_bep_pct": round(sum(r["bep_pct"] for r in rows[:5]) / 5.0, 1),
            "bank_irr_pct": _annuity_or_straight_irr(bank_cf),
            "equity_irr_pct": _annuity_or_straight_irr(eq_cf),
            "peak_cc_limit_cr": peak_cc_limit,
            "peak_nwc_cr": peak_nwc,
            "wc_method": wc_method,
        }

    base_rows, base_metrics = _simulate_7yr()
    stress_scenarios = [
        ("Base Case (Assumed)", base_metrics),
        ("Stress 1: -10% Revenue", _simulate_7yr(rev_mult=0.90)[1]),
        ("Stress 2: -200 bps EBITDA Margin", _simulate_7yr(margin_delta=-0.02)[1]),
        ("Stress 3: +150 bps Interest Rate", _simulate_7yr(rate_delta_bps=150.0)[1]),
        ("Stress 4: 6-Month COD Delay (Yr-1)", _simulate_7yr(delay_y1_hit=0.35)[1]),
    ]
    stress_matrix = [
        {
            "scenario": label,
            "avg_dscr": m["avg_dscr"],
            "min_dscr": m["min_dscr"],
            "bank_irr_pct": m["bank_irr_pct"],
            "verdict": "Pass" if m["min_dscr"] >= 1.25 else ("Watch" if m["min_dscr"] >= 1.05 else "Stretch"),
        }
        for label, m in stress_scenarios
    ]

    # Day-0 TReDS working capital interest savings integration
    treds_sim = ops_agent.simulate_treds_cashflow(
        capex_cr=fixed_capex,
        annual_revenue_cr=full_rev_cr * 0.70,
        receivable_days=profile["receivable_days"],
        msme_share_pct=profile["treds_carveout_pct"],
        cc_rate_pct=profile["cc_rate_pct"],
        treds_rate_pct=profile["treds_rate_pct"],
    )

    # Automated SBI / SIDBI Credit Officer Red-Flag Linter
    red_flags: list[dict[str, str]] = []
    if buckets["building_over_cap_cr"] > 0:
        red_flags.append(
            {
                "severity": "High",
                "code": "EFCI_BUILDING_CAP",
                "title": f"Factory building exceeds MP 2025 {buckets['civil_cap_pct_of_pm']:.0f}% P&M cap by ₹{buckets['building_over_cap_cr']:.2f} Cr",
                "fix": "Shift civil budget into P&M foundations/utilities or cap civil share so EFCI subsidy is not forfeited.",
            }
        )
    if not profile["udyam_pre_capex"]:
        red_flags.append(
            {
                "severity": "High",
                "code": "PRE_CAPEX_UDYAM",
                "title": "Udyam Registration flagged as NOT completed prior to CapEx",
                "fix": "Complete Udyam & Invest MP intention filing before ordering plant machinery to keep MSME 2025 eligibility.",
            }
        )
    if base_metrics["min_dscr"] < 1.25:
        red_flags.append(
            {
                "severity": "High",
                "code": "LOW_MIN_DSCR",
                "title": f"Year-1/Min DSCR ({base_metrics['min_dscr']:.2f}x) below 1.25x SBI/SIDBI threshold",
                "fix": "Increase construction moratorium to 12-18 months or extend loan tenure from 5 to 7-8 years.",
            }
        )
    if buckets["verification"]["quoted_pct"] < 30.0:
        red_flags.append(
            {
                "severity": "Medium",
                "code": "LOW_RFQ_COVERAGE",
                "title": f"Only {buckets['verification']['quoted_pct']:.0f}% of plant/civil CapEx is backed by vendor quotes",
                "fix": "Import at least 2 PEB/machinery quotes from Procurement Desk before submitting bank DPR.",
            }
        )
    if base_metrics["current_ratio_y1"] < 1.25:
        red_flags.append(
            {
                "severity": "Medium",
                "code": "LOW_CURRENT_RATIO",
                "title": f"Year-1 Current Ratio ({base_metrics['current_ratio_y1']:.2f}x) tight vs Tandon 1.33x norm",
                "fix": "Bring additional promoter NWC margin or activate TReDS discounting to shrink CC dependence.",
            }
        )

    # Investor Prospectus summary (explicitly distinguishes equity assumptions from debt metrics)
    inv_share = profile["investor_equity_share_pct"] / 100.0
    inv_req_cr = round(promoter_equity_cr * inv_share, 2)
    prom_contrib_cr = round(promoter_equity_cr - inv_req_cr, 2)
    workers = max(int(ws.get("workers") or 60), 1)
    y3_rev = base_rows[2]["revenue_cr"]
    y3_ebitda = base_rows[2]["ebitda_cr"]
    roce_y3_pct = round(((y3_ebitda - annual_dep_cr) / max(tot_cost, 0.1)) * 100.0, 1)
    cum_cf = -tot_cost
    payback = 6.5
    for idx, r in enumerate(base_rows, start=1):
        prev = cum_cf
        cum_cf += r["operating_cash_flow_cr"]
        if cum_cf >= 0:
            payback = round((idx - 1) + abs(prev) / max(r["operating_cash_flow_cr"], 0.01), 2)
            break

    investor_prospectus = {
        "total_project_cost_cr": tot_cost,
        "promoter_equity_cr": prom_contrib_cr,
        "investor_equity_cr": inv_req_cr,
        "investor_dilution_pct": profile["investor_equity_share_pct"],
        "debt_cr": term_loan_cr,
        "state_central_subsidy_cr": total_subsidy_cr,
        "equity_irr_pct": base_metrics["equity_irr_pct"],
        "exit_ebitda_multiple_assumption": profile["exit_ebitda_multiple"],
        "roce_yr3_pct": roce_y3_pct,
        "payback_years": payback,
        "revenue_per_worker_lakhs_yr3": round((y3_rev * 100.0) / workers, 1),
        "use_of_funds": [
            {"bucket": "Plant, Machinery & Installation", "amount_cr": buckets["plant_machinery_cr"], "pct": round(buckets["plant_machinery_cr"] / tot_cost * 100, 1)},
            {"bucket": "MPIDC Land & Site Development", "amount_cr": buckets["land_cr"], "pct": round(buckets["land_cr"] / tot_cost * 100, 1)},
            {"bucket": "PEB Shed & Civil Works", "amount_cr": buckets["civil_cr"], "pct": round(buckets["civil_cr"] / tot_cost * 100, 1)},
            {"bucket": "ETP / ZLD & Solar Power", "amount_cr": buckets["etp_solar_cr"], "pct": round(buckets["etp_solar_cr"] / tot_cost * 100, 1)},
            {"bucket": "Pre-Op / IDC / Working Capital Margin", "amount_cr": round(buckets["preop_idc_cr"] + wc_margin, 2), "pct": round((buckets["preop_idc_cr"] + wc_margin) / tot_cost * 100, 1)},
        ],
        "moats_and_risks": [
            f"EFCI-verified MP MSME/IPP 2025 capital & interest package reduces net post-COD capital intensity by ₹{total_subsidy_cr:.2f} Cr.",
            f"Capital goods GST ITC bridge of ~₹{buckets['est_capital_gst_itc_cr']:.2f} Cr offsets Year-1 output tax liability.",
            f"Key Risk & Mitigant: {red_flags[0]['title']} -> {red_flags[0]['fix']}" if red_flags else "Zero structural red flags under SBI/SIDBI base covenants; maintain pre-COD Udyam & e-Nivesh compliance.",
        ],
    }

    return {
        "capital_profile": profile,
        "cost_of_project": buckets,
        "means_of_finance": {
            "total_cost_cr": tot_cost,
            "term_loan_cr": term_loan_cr,
            "promoter_equity_cr": promoter_equity_cr,
            "debt_equity_ratio": f"{int(round(debt_ratio * 100))}:{int(round((1 - debt_ratio) * 100))}",
            "moratorium_months": profile["moratorium_months"],
            "loan_tenure_years": profile["loan_tenure_years"],
            "interest_rate_pct": profile["interest_rate_pct"],
            "post_cod_state_subsidy_cr": total_subsidy_cr,
            "note": "Post-COD MP state subsidies flow in Years 2-8 cashflow (never deducted from Day-0 project funding).",
        },
        "subsidy_summary": sub_card,
        "scheme_matches": schemes,
        "cma_model": {
            "form_1_limits": {
                "term_loan_cr": term_loan_cr,
                "working_capital_cc_cr": base_metrics["peak_cc_limit_cr"],
                "total_fund_based_cr": round(term_loan_cr + base_metrics["peak_cc_limit_cr"], 2),
                "wc_assessment_method": base_metrics["wc_method"],
                "promoter_nwc_margin_cr": base_metrics["peak_nwc_cr"],
                "treds_cash_freed_cr": treds_sim["cash_freed_cr"],
                "treds_annual_savings_lakhs": treds_sim["annual_interest_saved_lakhs"],
            },
            "form_2_operating_7yr": base_rows,
            "covenants": base_metrics,
            "stress_matrix": stress_matrix,
            "red_flags": red_flags,
            "credit_ready": not any(rf["severity"] == "High" for rf in red_flags),
        },
        "investor_prospectus": investor_prospectus,
    }


def cma_to_csv_bytes(ws: dict[str, Any], pkg: dict[str, Any]) -> bytes:
    """Export 7-year CMA Form II/III & Capital Split as clean UTF-8 CSV."""
    buf = io.StringIO()
    w = csv.writer(buf)
    cma = pkg["cma_model"]
    cost = pkg["cost_of_project"]
    means = pkg["means_of_finance"]

    w.writerow(["UDYOG-OS Credit Monitoring Arrangement (CMA) & Cost of Project Export"])
    w.writerow(["Enterprise", ws.get("name"), "District", ws.get("district"), "Sector", ws.get("sector")])
    w.writerow(["Cost Bucket (INR Cr)", "Amount (Cr)"])
    w.writerow(["Land & Site Development (0% EFCI)", cost["land_cr"]])
    w.writerow(["Factory Shed & Civil Building", cost["civil_cr"]])
    w.writerow(["Plant Machinery & Installation", cost["plant_machinery_cr"]])
    w.writerow(["ETP / ZLD & Solar Power", cost["etp_solar_cr"]])
    w.writerow(["Pre-Op IDC & Contingency", cost["preop_idc_cr"]])
    w.writerow(["Working Capital NWC Margin", cost["wc_margin_cr"]])
    w.writerow(["Total Project Cost (Means = Debt + Equity)", means["total_cost_cr"]])
    w.writerow(["Term Loan / Promoter Equity", f"{means['term_loan_cr']} / {means['promoter_equity_cr']}"])
    w.writerow([])
    w.writerow([
        "Period", "Util %", "Revenue (Cr)", "EBITDA (Cr)", "Dep (Cr)",
        "TL Int (Cr)", "CC+CGTMSE (Cr)", "Tax (Cr)", "PAT (Cr)",
        "MP Subsidy (Cr)", "Principal (Cr)", "Closing Debt (Cr)",
        "CC Limit (Cr)", "DSCR", "Current Ratio", "TOL/TNW", "FACR", "BEP %",
    ])
    for r in cma["form_2_operating_7yr"]:
        w.writerow([
            r["year"], r["utilization_pct"], r["revenue_cr"], r["ebitda_cr"], r["depreciation_cr"],
            r["tl_interest_cr"], r["cc_and_agf_cr"], r["tax_cr"], r["pat_cr"],
            r["subsidy_inflow_cr"], r["principal_repaid_cr"], r["closing_debt_cr"],
            r["cc_limit_cr"], r["dscr"], r["current_ratio"], r["tol_tnw"], r["facr"], r["bep_pct"],
        ])
    return buf.getvalue().encode("utf-8")


def discover_live_schemes(ws: dict[str, Any], sector: str = "", district: str = "") -> dict[str, Any]:
    """Run strictly quarantined Tavily search across official Indian & MP MSME finance portals."""
    sec = (sector or str(ws.get("sector") or "MSME manufacturing")).strip()
    dist = (district or str(ws.get("district") or "Madhya Pradesh")).strip()
    query = (
        f'"{sec}" Madhya Pradesh MSME policy 2025 OR CGTMSE OR SIDBI OR Udyam Kranti OR PMEGP OR PMFME '
        f"subsidy interest subvention scheme circular"
    )
    res = live.safe_search_tavily(query, max_results=6, include_domains=TRUSTED_SCHEME_DOMAINS)
    raw_results = res.get("results") or []
    hits = [
        {
            **r,
            "source": str(r.get("source") or "tavily_live"),
        }
        for r in raw_results
        if isinstance(r, dict)
    ]
    live_enabled = bool(res.get("available")) and live.is_tavily_configured() and bool(hits)

    if not hits:
        hits = [
            {
                "title": "MP MSME Development Policy 2025 & Invest MP Single Window",
                "url": "https://invest.mp.gov.in",
                "snippet": "Capital assistance up to 40% (48% Women/SC-ST) on EFCI, 5% interest subsidy, and 50% ETP/ZLD capital assistance.",
                "source": "statutory_fallback",
                "published_date": "2025-02-24",
            },
            {
                "title": "CGTMSE Credit Guarantee (Rs 10 Cr Ceiling & Hybrid Security)",
                "url": "https://www.cgtmse.in",
                "snippet": "Collateral-free & partial hybrid credit guarantee coverage up to Rs 10 Cr for Micro and Small manufacturing enterprises.",
                "source": "statutory_fallback",
                "published_date": "2025-04-01",
            },
            {
                "title": "JanSamarth — National Portal for Credit-Linked Govt Schemes (PMEGP / MUDRA)",
                "url": "https://www.jansamarth.in",
                "snippet": "Digital eligibility check and direct bank routing for PMEGP (up to Rs 50L Mfg) and PMMY MUDRA Tarun Plus (up to Rs 20L).",
                "source": "statutory_fallback",
                "published_date": "2025-04-01",
            },
        ]

    circulars = [
        {
            "title": str(h.get("title") or "MSME Scheme Circular"),
            "url": str(h.get("url") or ""),
            "snippet": str(h.get("snippet") or ""),
            "source": str(h.get("source") or "tavily_live"),
            "published_date": str(h.get("published_date") or ""),
            "trust_tier": "Live Web Circular · Advisory Only" if h.get("source") == "tavily_live" else "Statutory Fallback",
            "quarantined": True,
        }
        for h in hits
    ]
    return {
        "sector": sec,
        "district": dist,
        "live_enabled": live_enabled,
        "quarantine_note": "Live web circulars are strictly advisory and never alter verified TOML subsidy or CMA formulas automatically.",
        "circulars": circulars,
    }
