"""UDYOG-OS Madhya Pradesh industrial intelligence tools.

Each public tool function reads from the startup-cached ``data/mp/*.toml`` datasets
with clean fallback to built-in MP industrial mock data when any TOML table is empty.
Each returns a ``(card_dict, summary_dict)`` tuple:
- ``card_dict``: Structured payload consumed directly by frontend card components.
- ``summary_dict``: Compact machine-readable summary for agent reasoning and DPR synthesis.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from typing import Any

from .agents.arbitrage_agent import evaluate_site_arbitrage
from .agents.dignitary_agent import analyze_dignitaries
from .agents.dpr_agent import compile_dpr_report
from .data_loader import get_mp_data
from .osrm import compute_corridor_route

_ZONE_TYPE_LABELS: dict[str, str] = {
    "sez": "Special Economic Zone (SEZ)",
    "midc": "MPIDC Notified Industrial Area",
    "upcoming": "Upcoming Greenfield Industrial Corridor",
}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 1)


# ---------------------------------------------------------------------------
# 1. assess_site -> "zone_assessment"
# ---------------------------------------------------------------------------


def _mock_assess_site(
    location: str,
    sector: str,
    plant_type: str,
    land_area_acres: float,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "zone_assessment",
        "query": {
            "location": location,
            "sector": sector,
            "plant_type": plant_type,
            "land_area_acres": land_area_acres,
        },
        "recommended_zone": {
            "zone_id": "MPIDC-PTH-SEC3",
            "name": "Pithampur Industrial Area Sector III (Smart Industrial Park)",
            "district": "Dhar",
            "managing_authority": "MPIDC Regional Office, Indore",
            "zone_type": "MPIDC Notified Industrial Area",
            "fit_score": 91.5,
            "land_rate_inr_per_sqm": 2850.0,
            "estimated_land_cost_cr": round(land_area_acres * 4046.86 * 2850.0 / 1e7, 2),
            "available_contiguous_acres": 42.0,
        },
        "infrastructure": {
            "power_substation": "132/33 kV MPPTCL Pithampur Grid (1.8 km)",
            "power_tariff_inr_per_kwh": 6.45,
            "water_source": "Narmada-Kshipra Bulk Industrial Pipeline (MPIDC)",
            "water_allocation_kld": 250.0,
            "cetp_connected": True,
            "cetp_capacity_mld": 10.0,
            "road_connectivity": "AB Road (NH-52) 4.2 km; Rau-Pithampur 4-lane corridor",
            "rail_icd_distance_km": 9.5,
            "nearest_airport_km": 34.0,
        },
        "alternative_zones": [
            {
                "zone_id": "MPIDC-PTH-SEZ",
                "name": "Pithampur Special Economic Zone (Phase II)",
                "district": "Dhar",
                "fit_score": 86.0,
                "land_rate_inr_per_sqm": 3400.0,
            },
            {
                "zone_id": "MPIDC-BGD-IND",
                "name": "Bagroda Industrial Area",
                "district": "Bhopal",
                "fit_score": 78.5,
                "land_rate_inr_per_sqm": 2200.0,
            },
        ],
        "risk_flags": [
            "Plot allocation requires MPIDC online e-bidding if parcel exceeds 10 acres.",
            "Groundwater extraction restricted; rely on MPIDC bulk Narmada supply.",
        ],
    }
    summary = {
        "zone_id": "MPIDC-PTH-SEC3",
        "zone_name": "Pithampur Industrial Area Sector III (Smart Industrial Park)",
        "district": "Dhar",
        "fit_score": 91.5,
        "estimated_land_cost_cr": card["recommended_zone"]["estimated_land_cost_cr"],
        "cetp_connected": True,
    }
    return card, summary


def assess_site(
    location: str,
    sector: str,
    plant_type: str,
    land_area_acres: float,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Evaluate industrial zones in Madhya Pradesh for site suitability."""
    zones = get_mp_data().zones
    if not zones:
        return _mock_assess_site(location, sector, plant_type, land_area_acres)

    req_ha = max(land_area_acres, 0.1) * 0.404686
    loc_l = location.strip().lower()
    sec_l = sector.strip().lower()

    def _score_zone(z: dict[str, Any]) -> float:
        score = 60.0
        name = str(z.get("name") or "").lower()
        dist = str(z.get("district") or "").lower()
        dom = str(z.get("sector_dominant") or "").lower()
        if loc_l and (loc_l in name or loc_l in dist or dist in loc_l):
            score += 22.0
        if sec_l and (sec_l in dom or any(tok in dom for tok in sec_l.split() if len(tok) > 3)):
            score += 10.0
        avail_ha = float(z.get("available_area_ha") or 0.0)
        if avail_ha >= req_ha:
            score += 6.0
        elif avail_ha > 0:
            score -= 8.0
        if z.get("cetp"):
            score += 4.0
        icd_km = float(z.get("nearest_icd_km") or 50.0)
        if icd_km <= 20.0:
            score += 3.0
        return round(min(max(score, 35.0), 98.5), 1)

    ranked = sorted(zones, key=_score_zone, reverse=True)
    top = ranked[0]
    top_score = _score_zone(top)

    rate_min = float(top.get("land_rate_min") or 2400.0)
    rate_max = float(top.get("land_rate_max") or rate_min)
    avg_rate = round((rate_min + rate_max) / 2.0, 2)
    est_cost_cr = round(land_area_acres * 4046.86 * avg_rate / 1e7, 2)
    avail_acres = round(float(top.get("available_area_ha") or 20.0) * 2.47105, 1)
    ztype_raw = str(top.get("zone_type") or "midc").lower()
    ztype_label = _ZONE_TYPE_LABELS.get(ztype_raw, "MPIDC Notified Industrial Area")
    district = str(top.get("district") or "Dhar")
    zone_id = str(top.get("id") or "MPIDC-ZONE-1")

    risk_flags: list[str] = []
    if land_area_acres > 10.0:
        risk_flags.append("Plot allocation requires MPIDC online e-bidding if parcel exceeds 10 acres.")
    if avail_acres < land_area_acres:
        risk_flags.append(f"Available contiguous land ({avail_acres} acres) is below requested {land_area_acres} acres; check adjacent phase.")
    if not top.get("cetp"):
        risk_flags.append("No CETP in zone; standalone ETP / ZLD system required for wet-process units.")
    if not risk_flags:
        risk_flags.append("Verify latest MPIDC e-Allotment parcel availability before CAF submission.")

    alts = []
    for alt in ranked[1:3]:
        a_min = float(alt.get("land_rate_min") or 2200.0)
        a_max = float(alt.get("land_rate_max") or a_min)
        alts.append(
            {
                "zone_id": str(alt.get("id") or ""),
                "name": str(alt.get("name") or ""),
                "district": str(alt.get("district") or ""),
                "fit_score": _score_zone(alt),
                "land_rate_inr_per_sqm": round((a_min + a_max) / 2.0, 2),
            }
        )

    sub_km = float(top.get("power_substation_km") or 2.5)
    icd_km = float(top.get("nearest_icd_km") or 15.0)
    icd_name = str(top.get("nearest_icd_name") or "Nearest Regional ICD")
    nh_access = str(top.get("nh_access") or "National Highway Corridor")

    card = {
        "kind": "zone_assessment",
        "query": {
            "location": location,
            "sector": sector,
            "plant_type": plant_type,
            "land_area_acres": land_area_acres,
        },
        "recommended_zone": {
            "zone_id": zone_id,
            "name": str(top.get("name") or ""),
            "district": district,
            "managing_authority": f"MPIDC Regional Office ({district})",
            "zone_type": ztype_label,
            "fit_score": top_score,
            "land_rate_inr_per_sqm": avg_rate,
            "estimated_land_cost_cr": est_cost_cr,
            "available_contiguous_acres": avail_acres,
        },
        "infrastructure": {
            "power_substation": f"132/33 kV MPPTCL Grid ({sub_km:.1f} km)",
            "power_tariff_inr_per_kwh": 6.45,
            "water_source": "MPIDC Bulk Industrial Water Supply",
            "water_allocation_kld": 250.0,
            "cetp_connected": bool(top.get("cetp", False)),
            "cetp_capacity_mld": 10.0 if top.get("cetp") else 0.0,
            "road_connectivity": nh_access,
            "rail_icd_distance_km": icd_km,
            "nearest_airport_km": 35.0,
            "nearest_icd_name": icd_name,
        },
        "alternative_zones": alts,
        "risk_flags": risk_flags,
    }
    summary = {
        "zone_id": zone_id,
        "zone_name": card["recommended_zone"]["name"],
        "district": district,
        "fit_score": top_score,
        "estimated_land_cost_cr": est_cost_cr,
        "cetp_connected": bool(top.get("cetp", False)),
    }
    return card, summary


# ---------------------------------------------------------------------------
# 2. calculate_subsidies -> "subsidy_breakdown"
# ---------------------------------------------------------------------------


def _mock_calculate_subsidies(
    district: str,
    sector: str,
    capex_cr: float,
    employment_count: int,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    ipa_rate_pct = 28.0 if investment_tier.lower() in {"mega", "large"} else 25.0
    ipa_total_cr = round(capex_cr * (ipa_rate_pct / 100.0), 2)
    stamp_duty_reimbursement_cr = round(capex_cr * 0.012, 2)
    power_tariff_rebate_cr = round(min(capex_cr * 0.045, 3.2), 2)
    employment_grant_cr = round((employment_count * 15000.0 * 3) / 1e7, 2)
    total_incentive_cr = round(
        ipa_total_cr
        + stamp_duty_reimbursement_cr
        + power_tariff_rebate_cr
        + employment_grant_cr,
        2,
    )

    card = {
        "kind": "subsidy_breakdown",
        "inputs": {
            "district": district,
            "sector": sector,
            "capex_cr": capex_cr,
            "employment_count": employment_count,
            "investment_tier": investment_tier,
        },
        "policy_framework": "MP Industrial Promotion Policy 2021 (Amended 2025)",
        "total_incentive_cr": total_incentive_cr,
        "effective_capex_reduction_pct": round((total_incentive_cr / max(capex_cr, 0.01)) * 100.0, 1),
        "incentive_items": [
            {
                "id": "ipa",
                "name": "Investment Promotion Assistance (IPA)",
                "amount_cr": ipa_total_cr,
                "disbursement_schedule": "7 equal annual installments post-commercial production",
                "eligibility_basis": f"{ipa_rate_pct}% of eligible fixed capital investment",
            },
            {
                "id": "stamp_duty",
                "name": "100% Stamp Duty & Registration Reimbursement",
                "amount_cr": stamp_duty_reimbursement_cr,
                "disbursement_schedule": "One-time post land allotment & lease deed execution",
                "eligibility_basis": "MPIDC Industrial Area lease/sale deed exemption",
            },
            {
                "id": "power_rebate",
                "name": "HT Power Tariff Rebate (INR 1.00/unit for 5 years)",
                "amount_cr": power_tariff_rebate_cr,
                "disbursement_schedule": "Monthly energy bill adjustment via MPMKVVCL/MPPKVVCL",
                "eligibility_basis": "New HT industrial connection in notified zone",
            },
            {
                "id": "employment_grant",
                "name": "MP Domicile Employment & Skill Training Grant",
                "amount_cr": employment_grant_cr,
                "disbursement_schedule": "Annual reimbursement over 3 years",
                "eligibility_basis": f"INR 15,000/worker/year for {employment_count} MP-domicile staff",
            },
        ],
        "special_sector_boosters": [
            f"Priority sector multiplier (+5% IPA cap) applicable for {sector} in {district}.",
            "50% reimbursement on ZLD / ETP capital equipment up to INR 50 Lakh.",
        ],
    }
    summary = {
        "policy_framework": card["policy_framework"],
        "total_incentive_cr": total_incentive_cr,
        "effective_capex_reduction_pct": card["effective_capex_reduction_pct"],
        "capex_cr": capex_cr,
    }
    return card, summary


def calculate_subsidies(
    district: str,
    sector: str,
    capex_cr: float,
    employment_count: int,
    investment_tier: str,
    *,
    efci_cr: float | None = None,
    land_cost_cr: float | None = None,
    plant_machinery_cr: float | None = None,
    building_cr: float | None = None,
    promoter_category: str = "General",
    term_loan_cr: float | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Calculate eligible Madhya Pradesh 2025 policy subsidies using verified EFCI rules."""
    sub = get_mp_data().subsidies
    meta = sub.get("meta") or {}
    efci_rules = sub.get("efci_rules") or {}
    dist_cats = sub.get("district_categories") or {}
    incentives_map = sub.get("incentives") or {}

    has_populated_data = bool(meta.get("policy_name")) or any(
        bool(dist_cats.get(k)) for k in ("a", "b", "c", "backward")
    )
    if not has_populated_data:
        return _mock_calculate_subsidies(district, sector, capex_cr, employment_count, investment_tier)

    dist_l = district.strip().lower()
    cat_key = "category_a"
    for bucket, key in (("backward", "backward"), ("c", "category_c"), ("b", "category_b"), ("a", "category_a")):
        if any(dist_l == str(d).strip().lower() for d in (dist_cats.get(bucket) or [])):
            cat_key = key
            break

    sched = incentives_map.get(cat_key) or incentives_map.get("category_a") or {}
    base_pct = float(sched.get("capex_subsidy_pct") or 25.0)
    cap_cr = float(sched.get("capex_subsidy_cap_cr") or 0.0)

    multipliers = sub.get("sector_multipliers") or {}
    sec_slug = sector.strip().lower().replace(" ", "_")
    multiplier = 1.0
    for k, v in multipliers.items():
        if str(k).lower() in sec_slug or sec_slug in str(k).lower():
            multiplier = float(v)
            break

    capex_val = max(float(capex_cr), 0.1)
    est_land_cr = round(float(land_cost_cr) if land_cost_cr is not None else min(capex_val * 0.25, capex_val * 0.45), 2)
    est_pm_cr = float(plant_machinery_cr) if plant_machinery_cr is not None else round(capex_val * 0.50, 2)
    est_bldg_cr = float(building_cr) if building_cr is not None else round(capex_val * 0.22, 2)

    is_pharma = "pharma" in sec_slug or "med" in sec_slug
    bldg_cap_pct = float(
        efci_rules.get("pharma_building_cap_pct_of_pm", 200.0)
        if is_pharma
        else efci_rules.get("building_cap_pct_of_pm", 100.0)
    )
    eligible_bldg_cr = min(est_bldg_cr, est_pm_cr * (bldg_cap_pct / 100.0))
    computed_efci_cr = (
        round(float(efci_cr), 2)
        if efci_cr is not None
        else round(max(capex_val * 0.40, est_pm_cr + eligible_bldg_cr), 2)
    )

    tier_l = investment_tier.strip().lower()
    msme_pm_limit = float(efci_rules.get("msme_pm_max_cr", 50.0))
    is_msme_policy = tier_l == "msme" and est_pm_cr <= msme_pm_limit
    women_scst = any(tok in promoter_category.strip().lower() for tok in ("women", "sc", "st", "female"))

    if is_msme_policy:
        eff_ipa_pct = min(40.0, base_pct * multiplier)
        if women_scst:
            eff_ipa_pct = min(
                float(efci_rules.get("msme_max_ipa_pct", 48.0)),
                eff_ipa_pct + float(efci_rules.get("msme_women_scst_extra_pct", 8.0)),
            )
        ipa_total_cr = round(computed_efci_cr * (eff_ipa_pct / 100.0), 2)
        if cap_cr > 0:
            ipa_total_cr = min(ipa_total_cr, cap_cr)
        policy_track = "MP MSME Development Policy 2025 (EFCI Assistance)"
    else:
        # MP IPP 2025 Large/Mega tapering BIPA: 40% down to 10% capped at Rs 200 Cr
        taper = max(10.0, min(40.0, base_pct * multiplier - max(0.0, computed_efci_cr - 50.0) * 0.06))
        eff_ipa_pct = round(taper, 1)
        bipa_cap = float(efci_rules.get("large_bipa_cap_cr", 200.0))
        ipa_total_cr = round(min(computed_efci_cr * (eff_ipa_pct / 100.0), bipa_cap), 2)
        policy_track = "MP Industrial Promotion Policy 2025 (Tapering BIPA)"

    stamp_pct = float(sched.get("stamp_duty_exempt_pct") or 100.0)
    stamp_base_pct = float(efci_rules.get("stamp_duty_base_pct_of_land", 7.5)) / 100.0
    stamp_duty_cr = round(est_land_cr * stamp_base_pct * (stamp_pct / 100.0), 2)

    duty_years = int(sched.get("electricity_duty_exempt_years") or 5)
    elec_pct = float(sched.get("electricity_tariff_reimburse_pct") or 50.0)
    power_cap_pct = float(efci_rules.get("power_rebate_cap_pct_of_efci", 12.0)) / 100.0
    # Model realistic industrial electricity duty exemption (~0.8% EFCI/yr * duty share) capped realistically.
    raw_power_cr = computed_efci_cr * 0.008 * duty_years * (elec_pct / 100.0)
    power_rebate_cr = round(min(raw_power_cr, computed_efci_cr * power_cap_pct, 4.0), 2)

    emp_per_worker = float(sched.get("employment_subsidy_per_worker") or 36000.0)
    emp_years = int(sched.get("employment_subsidy_duration_years") or 5)
    emp_cap_pct = float(efci_rules.get("employment_grant_cap_pct_of_efci", 12.0)) / 100.0
    raw_emp_cr = (max(int(employment_count), 1) * emp_per_worker * emp_years) / 1e7
    emp_grant_cr = round(min(raw_emp_cr, computed_efci_cr * emp_cap_pct), 2)

    int_sub_pct = float(sched.get("interest_subsidy_pct") or 5.0)
    int_years = int(sched.get("interest_subsidy_years") or 5)
    tl_basis_cr = float(term_loan_cr) if term_loan_cr is not None else round(computed_efci_cr * 0.70, 2)
    interest_sub_cr = (
        round(min(tl_basis_cr * 0.55 * (int_sub_pct / 100.0) * int_years, computed_efci_cr * 0.10, 5.0), 2)
        if tier_l != "mega"
        else 0.0
    )

    total_incentive_cr = round(ipa_total_cr + stamp_duty_cr + power_rebate_cr + emp_grant_cr + interest_sub_cr, 2)
    policy_name = str(meta.get("policy_name") or "MP MSME Development Policy 2025 & Industrial Promotion Policy (IPP) 2025")

    mega = sub.get("mega_project") or {}
    boosters = [
        f"District tier: {cat_key.replace('_', ' ').title()} · EFCI ₹{computed_efci_cr:.2f} Cr (Land excluded, Civil capped at {bldg_cap_pct:.0f}% P&M).",
        f"Sector multiplier {multiplier:.2f}x ({policy_track}).",
    ]
    if women_scst and is_msme_policy:
        boosters.append("Includes +8% Women / SC-ST MSME Capital Assistance booster (up to 48% EFCI cap).")
    if capex_val >= float(mega.get("min_investment_cr") or 100.0) or tier_l == "mega":
        if mega.get("custom_package_eligible"):
            boosters.append(
                f"Eligible for bespoke Cabinet-approved Mega Project package (land rebate {mega.get('land_rebate_pct', 0)}%)."
            )

    incentive_items = [
        {
            "id": "ipa",
            "name": "Investment Promotion Assistance (IPA / BIPA on EFCI)",
            "amount_cr": ipa_total_cr,
            "disbursement_schedule": "7 equal annual installments post-commercial production",
            "eligibility_basis": f"{eff_ipa_pct:.1f}% of Eligible Fixed Capital Investment (₹{computed_efci_cr:.2f} Cr EFCI)",
        },
        {
            "id": "stamp_duty",
            "name": f"{stamp_pct:.0f}% Stamp Duty & Registration Reimbursement",
            "amount_cr": stamp_duty_cr,
            "disbursement_schedule": "One-time post land allotment & lease deed execution",
            "eligibility_basis": f"Computed on ₹{est_land_cr:.2f} Cr land allotment (7.5% base MP stamp/reg)",
        },
        {
            "id": "power_rebate",
            "name": "Electricity Duty Exemption & HT Rebate",
            "amount_cr": power_rebate_cr,
            "disbursement_schedule": f"Monthly energy bill adjustment ({duty_years} yrs)",
            "eligibility_basis": f"{elec_pct:.0f}% duty exemption for {duty_years} yrs (capped at 12% EFCI)",
        },
        {
            "id": "employment_grant",
            "name": "MP Domicile Employment & Skill Training Grant",
            "amount_cr": emp_grant_cr,
            "disbursement_schedule": f"Annual reimbursement over {emp_years} years",
            "eligibility_basis": f"INR {emp_per_worker:,.0f}/worker/yr for {employment_count} staff (capped at 12% EFCI)",
        },
    ]
    if interest_sub_cr > 0:
        incentive_items.append(
            {
                "id": "interest_subvention",
                "name": f"{int_sub_pct:.0f}% Term Loan Interest Subvention",
                "amount_cr": interest_sub_cr,
                "disbursement_schedule": f"Annual bank interest reimbursement over {int_years} years",
                "eligibility_basis": f"{int_sub_pct:.0f}% p.a. on reducing term-loan balance (capped at 10% EFCI / ₹5 Cr)",
            }
        )

    card = {
        "kind": "subsidy_breakdown",
        "inputs": {
            "district": district,
            "sector": sector,
            "capex_cr": capex_val,
            "employment_count": employment_count,
            "investment_tier": investment_tier,
            "promoter_category": promoter_category,
        },
        "policy_framework": policy_name,
        "policy_track": policy_track,
        "efci_cr": computed_efci_cr,
        "total_incentive_cr": total_incentive_cr,
        "effective_capex_reduction_pct": round((total_incentive_cr / max(capex_val, 0.01)) * 100.0, 1),
        "incentive_items": incentive_items,
        "special_sector_boosters": boosters,
    }
    summary = {
        "policy_framework": policy_name,
        "policy_track": policy_track,
        "efci_cr": computed_efci_cr,
        "total_incentive_cr": total_incentive_cr,
        "effective_capex_reduction_pct": card["effective_capex_reduction_pct"],
        "capex_cr": capex_val,
    }
    return card, summary


# ---------------------------------------------------------------------------
# 3. get_clearance_pipeline -> "clearance_pipeline" (DAG Track A / B / C)
# ---------------------------------------------------------------------------


def _mock_get_clearance_pipeline(
    sector: str,
    zone_type: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    stages = [
        {
            "stage_order": 1,
            "track": "A",
            "clearance_name": "MPIDC Land Allotment & Lease Deed",
            "authority": "MPIDC Regional Office, Indore",
            "portal": "Invest MP / MPIDC e-Allotment",
            "statutory_sla_days": 15,
            "estimated_actual_days": 18,
            "parallel_eligible": False,
            "dependencies": [],
            "status": "required",
        },
        {
            "stage_order": 2,
            "track": "B",
            "clearance_name": "MPPCB Consent to Establish (CTE)",
            "authority": "Madhya Pradesh Pollution Control Board (MPPCB)",
            "portal": "MPPCB XGN Portal",
            "statutory_sla_days": 30,
            "estimated_actual_days": 38,
            "parallel_eligible": True,
            "dependencies": ["MPIDC Land Allotment & Lease Deed"],
            "status": "required",
        },
        {
            "stage_order": 3,
            "track": "B",
            "clearance_name": "Building Plan & Factory Layout Approval",
            "authority": "Directorate of Industrial Health & Safety (DIHS) / MPIDC",
            "portal": "Invest MP Single Window",
            "statutory_sla_days": 15,
            "estimated_actual_days": 14,
            "parallel_eligible": True,
            "dependencies": ["MPIDC Land Allotment & Lease Deed"],
            "status": "required",
        },
        {
            "stage_order": 4,
            "track": "B",
            "clearance_name": "HT Power Sanction & Feasibility (33 kV)",
            "authority": "MPPKVVCL (Paschim Kshetra)",
            "portal": "MPPKVVCL New Connection Portal",
            "statutory_sla_days": 20,
            "estimated_actual_days": 22,
            "parallel_eligible": True,
            "dependencies": ["MPIDC Land Allotment & Lease Deed"],
            "status": "required",
        },
        {
            "stage_order": 5,
            "track": "C",
            "clearance_name": "Fire NOC (Provisional)",
            "authority": "MP Urban Administration / MPIDC Fire Cell",
            "portal": "Invest MP Single Window",
            "statutory_sla_days": 15,
            "estimated_actual_days": 12,
            "parallel_eligible": True,
            "dependencies": ["Building Plan & Factory Layout Approval"],
            "status": "required",
        },
    ]
    card = {
        "kind": "clearance_pipeline",
        "context": {
            "sector": sector,
            "zone_type": zone_type,
            "investment_tier": investment_tier,
        },
        "single_window_portal": "Invest MP (invest.mp.gov.in) - Centralised CAF",
        "total_estimated_days": 68,
        "critical_path_days": 56,
        "tracks": {"A": "Land & Foundation", "B": "Parallel Statutory & Utility", "C": "Safety & Commissioning"},
        "stages": stages,
    }
    summary = {
        "total_stages": len(stages),
        "total_estimated_days": card["total_estimated_days"],
        "critical_path_days": card["critical_path_days"],
        "single_window_portal": card["single_window_portal"],
    }
    return card, summary


def get_clearance_pipeline(
    sector: str,
    zone_type: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return the statutory approval and clearance DAG pipeline (Track A/B/C) for MP."""
    raw_clearances = get_mp_data().clearances
    if not raw_clearances:
        return _mock_get_clearance_pipeline(sector, zone_type, investment_tier)

    sec_l = sector.strip().lower()
    applicable = [
        c
        for c in raw_clearances
        if not c.get("sectors")
        or any(sec_l in str(s).lower() or str(s).lower() in sec_l for s in (c.get("sectors") or []))
    ]
    if not applicable:
        applicable = raw_clearances

    by_id: dict[str, dict[str, Any]] = {str(c.get("id") or i): c for i, c in enumerate(applicable)}
    track_rank = {"A": 0, "B": 1, "C": 2}
    ordered = sorted(
        applicable,
        key=lambda c: (track_rank.get(str(c.get("track") or "B").upper(), 1), len(c.get("prerequisites") or [])),
    )

    # Longest-path DAG calculation for critical_path_days
    memo_days: dict[str, int] = {}

    def _longest_path(cid: str, visiting: set[str]) -> int:
        if cid in memo_days:
            return memo_days[cid]
        if cid in visiting:
            return 0
        visiting.add(cid)
        node = by_id.get(cid)
        if not node:
            return 0
        own = int(node.get("lok_seva_days") or 15)
        preds = [str(p) for p in (node.get("prerequisites") or []) if str(p) in by_id]
        best_pred = max((_longest_path(p, visiting) for p in preds), default=0)
        visiting.remove(cid)
        memo_days[cid] = own + best_pred
        return memo_days[cid]

    critical_path_days = max((_longest_path(str(c.get("id") or i), set()) for i, c in enumerate(ordered)), default=45)
    total_sla_days = sum(int(c.get("lok_seva_days") or 15) for c in ordered)

    stages: list[dict[str, Any]] = []
    for idx, c in enumerate(ordered, start=1):
        sla = int(c.get("lok_seva_days") or 15)
        track = str(c.get("track") or "B").upper()
        prereq_names = [
            str(by_id[p].get("short_name") or by_id[p].get("name") or p)
            for p in (c.get("prerequisites") or [])
            if p in by_id
        ]
        stages.append(
            {
                "stage_order": idx,
                "track": track,
                "clearance_name": str(c.get("name") or c.get("short_name") or f"Clearance {idx}"),
                "authority": str(c.get("authority_designation") or "Invest MP Nodal Authority"),
                "portal": str(c.get("portal_url") or "https://invest.mp.gov.in"),
                "statutory_sla_days": sla,
                "estimated_actual_days": sla,
                "parallel_eligible": track in {"B", "C"},
                "dependencies": prereq_names,
                "status": "required",
            }
        )

    card = {
        "kind": "clearance_pipeline",
        "context": {
            "sector": sector,
            "zone_type": zone_type,
            "investment_tier": investment_tier,
        },
        "single_window_portal": "Invest MP (invest.mp.gov.in) - Centralised CAF",
        "total_estimated_days": total_sla_days,
        "critical_path_days": critical_path_days,
        "tracks": {"A": "Land & Foundation", "B": "Parallel Statutory & Utility", "C": "Safety & Commissioning"},
        "stages": stages,
    }
    summary = {
        "total_stages": len(stages),
        "total_estimated_days": total_sla_days,
        "critical_path_days": critical_path_days,
        "single_window_portal": card["single_window_portal"],
    }
    return card, summary


# ---------------------------------------------------------------------------
# 4. get_nodal_officers -> "officer_contacts"
# ---------------------------------------------------------------------------


def _mock_get_nodal_officers(
    district: str,
    clearance_types: list[str],
) -> tuple[dict[str, Any], dict[str, Any]]:
    officers = [
        {
            "department": "MPIDC Regional Office, Indore (Pithampur Jurisdiction)",
            "clearance_type": "Land Allotment & Single Window",
            "designation": "Executive Director, MPIDC Indore",
            "office_address": "1st Floor, Atulya IT Park, Khandwa Road, Indore, MP 452001",
            "phone": "+91-731-2434055",
            "email": "ed.indore@mpidc.co.in",
            "escalation_officer": "Managing Director, MPIDC Bhopal (md@mpidc.co.in)",
            "visiting_hours": "Mon-Fri 10:30 AM - 5:30 PM",
        },
        {
            "department": "MP Pollution Control Board (MPPCB) Regional Office, Pithampur",
            "clearance_type": "CTE / CTO Environmental Clearance",
            "designation": "Regional Officer, MPPCB Pithampur",
            "office_address": "Plot No. 23, Sector I, Pithampur, Dist. Dhar, MP 454775",
            "phone": "+91-7292-253118",
            "email": "ro.pithampur@mppcb.mp.gov.in",
            "escalation_officer": "Member Secretary, MPPCB Bhopal (ms-mppcb@mp.gov.in)",
            "visiting_hours": "Mon-Fri 11:00 AM - 4:00 PM",
        },
        {
            "department": "District Trade & Industries Centre (DTIC), Dhar",
            "clearance_type": "MSME / IPA Subsidy Nodal Verification",
            "designation": "General Manager, DTIC Dhar",
            "office_address": "Collectorate Campus, Dhar, MP 454001",
            "phone": "+91-7292-232410",
            "email": "gm.dticdhar@mp.gov.in",
            "escalation_officer": "Industries Commissioner, Bhopal",
            "visiting_hours": "Mon-Fri 10:30 AM - 5:00 PM",
        },
    ]
    card = {
        "kind": "officer_contacts",
        "district": district,
        "requested_clearances": clearance_types,
        "officers": officers,
    }
    summary = {
        "district": district,
        "officer_count": len(officers),
        "primary_nodal_office": officers[0]["department"],
    }
    return card, summary


def get_nodal_officers(
    district: str,
    clearance_types: list[str],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch verified nodal officer contacts and escalation paths for MP clearances."""
    raw_officers = get_mp_data().officers
    if not raw_officers:
        return _mock_get_nodal_officers(district, clearance_types)

    dist_l = district.strip().lower()
    matched = [
        o
        for o in raw_officers
        if dist_l in str(o.get("district") or "").lower()
        or "state" in str(o.get("district") or "").lower()
    ]
    if not matched:
        matched = raw_officers[:3]

    officers = [
        {
            "department": str(o.get("office_name") or "MP Industrial Facilitation Office"),
            "clearance_type": ", ".join(clearance_types) if clearance_types else "Single Window & Facilitation",
            "designation": str(o.get("designation") or "Nodal Officer"),
            "office_address": str(o.get("office_address") or f"{district}, Madhya Pradesh"),
            "phone": str(o.get("phone") or "Via Invest MP Helpline"),
            "email": str(o.get("email") or "investmp@mpidc.co.in"),
            "escalation_officer": "Managing Director, MPIDC Bhopal (md@mpidc.co.in)",
            "visiting_hours": "Mon-Fri 10:30 AM - 5:30 PM",
        }
        for o in matched[:6]
    ]
    card = {
        "kind": "officer_contacts",
        "district": district,
        "requested_clearances": clearance_types,
        "officers": officers,
    }
    summary = {
        "district": district,
        "officer_count": len(officers),
        "primary_nodal_office": officers[0]["department"],
    }
    return card, summary


# ---------------------------------------------------------------------------
# 5. run_pollution_check -> "pollution_assessment"
# ---------------------------------------------------------------------------


def run_pollution_check(
    sector: str,
    process_description: str,
    effluent_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Classify CPCB/MPPCB pollution category via NIC-2008 & Pollution Index table."""
    blob = f"{sector} {process_description} {effluent_type}".lower()
    data = get_mp_data()

    best_entry: dict[str, Any] | None = None
    best_score = 0
    for entry in data.nic_cpcb:
        score = 0
        for kw in entry.get("keywords") or []:
            kw_l = str(kw).lower()
            if kw_l and kw_l in blob:
                score += 2 if kw_l in (sector or "").lower() else 1
        # Escalate pharma-api over formulation when liquid chemical / bulk drug / synthesis is present
        if entry.get("id") == "pharma-api" and any(t in blob for t in ("api", "bulk drug", "liquid chemical", "synthe")):
            score += 3
        if score > best_score:
            best_score = score
            best_entry = entry

    if best_entry is not None:
        category = str(best_entry.get("cpcb_category") or "Orange")
        eia_required = bool(best_entry.get("eia_required", False))
        zld = bool(best_entry.get("zld_mandated", False))
        cetp_eligible = bool(best_entry.get("cetp_eligible", True))
        fees = float(best_entry.get("consent_fee_inr") or 75000.0)
        controls = [str(c) for c in (best_entry.get("controls") or [])]
        risks = [str(r) for r in (best_entry.get("risks") or [])]
        nic_code = str(best_entry.get("nic_code") or "29301")
        nic_label = str(best_entry.get("nic_label") or sector)
        pi_score = int(best_entry.get("pollution_index") or 50)
        zld_threshold = int(best_entry.get("zld_threshold_kld") or 25)
    elif any(k in blob for k in ("pharma", "api", "chemical", "dye", "electroplat", "tannery", "distiller", "pulp", "smelt")):
        category, eia_required, zld, cetp_eligible, fees = "Red", True, True, False, 150000.0
        nic_code, nic_label, pi_score, zld_threshold = "21001", sector, 80, 0
        controls = [
            "Dedicated Zero Liquid Discharge (ZLD) MEE + RO plant",
            "Online Continuous Effluent Monitoring System (OCEMS) linked to CPCB/MPPCB",
            "Hazardous waste authorization via MP Waste Management Project (Pithampur TSDF)",
        ]
        risks = ["Red category units require strict ZLD; groundwater discharge is prohibited."]
    elif any(k in blob for k in ("warehous", "dry", "it", "logistics")):
        category, eia_required, zld, cetp_eligible, fees = "White", False, False, True, 0.0
        nic_code, nic_label, pi_score, zld_threshold = "52109", sector, 14, 200
        controls = ["Online XGN portal intimation (CTE/CTO exempt)", "Rainwater harvesting & DG acoustic compliance"]
        risks = ["White category units only require online intimation to MPPCB."]
    else:
        category, eia_required, zld, cetp_eligible, fees = "Orange", False, False, True, 75000.0
        nic_code, nic_label, pi_score, zld_threshold = "29301", sector, 49, 25
        controls = [
            "Oil & Grease Trap + Primary Settling Tank prior to CETP discharge",
            "Online Continuous Effluent Monitoring System (OCEMS) if discharge > 25 KLD",
            "Hazardous waste authorization for spent coolant/cutting oil via Pithampur TSDF",
        ]
        risks = ["Ensure effluent meets CETP inlet norms (COD < 250 mg/L)."]

    zones = data.zones
    cetp_zone = next((z for z in zones if z.get("cetp")), None)
    cetp_name = f"{cetp_zone['name']} CETP" if cetp_zone else "Pithampur CETP (10 MLD) - Sector III"

    card = {
        "kind": "pollution_assessment",
        "inputs": {
            "sector": sector,
            "process_description": process_description,
            "effluent_type": effluent_type,
        },
        "nic_code": nic_code,
        "nic_label": nic_label,
        "pollution_index_score": pi_score,
        "zld_threshold_kld": zld_threshold,
        "cpcb_category": category,
        "eia_notification_required": eia_required,
        "zld_mandated": zld,
        "cetp_connection_eligible": cetp_eligible,
        "cetp_facility": cetp_name,
        "consent_fees_estimate_inr": fees,
        "required_mitigation_controls": controls,
        "compliance_risks": risks,
    }
    summary = {
        "nic_code": nic_code,
        "pollution_index_score": pi_score,
        "cpcb_category": category,
        "eia_notification_required": eia_required,
        "zld_mandated": zld,
        "cetp_connection_eligible": cetp_eligible,
    }
    return card, summary


# ---------------------------------------------------------------------------
# 6. run_cluster_synergy_check -> "cluster_synergy"
# ---------------------------------------------------------------------------


def _mock_run_cluster_synergy_check(
    sector: str,
    zone: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "cluster_synergy",
        "sector": sector,
        "zone": zone,
        "cluster_maturity_score": 88.0,
        "anchor_oems": [
            {"name": "Eicher Motors (VE Commercial Vehicles)", "distance_km": 3.4, "relationship": "Tier-1/2 OEM"},
            {"name": "Force Motors Ltd.", "distance_km": 4.1, "relationship": "Powertrain & LCV OEM"},
            {"name": "Mahindra Two Wheelers / Bridgestone India", "distance_km": 5.8, "relationship": "Auto Anchor"},
        ],
        "upstream_suppliers": [
            {"name": "Pithampur Heat Treatment & Surface Finishers", "category": "Heat Treatment / Plating", "count_in_cluster": 14},
            {"name": "Indore-Pithampur Forging & Casting Units", "category": "Raw Castings & Forgings", "count_in_cluster": 22},
        ],
        "shared_ecosystem_assets": [
            "NATRAX (National Automotive Test Tracks) - 11.2 km",
            "Indo-German Tool Room (IGTR), Indore - 28 km (tooling & skilled CNC operators)",
            "Pithampur Audyogik Sangathan (Industry Association)",
        ],
        "synergy_benefits": [
            "12-18% lower inbound logistics cost via local forging/casting sourcing.",
            "Immediate access to NABL-calibrated metrology & NATRAX homologation labs.",
        ],
    }
    summary = {
        "zone": zone,
        "cluster_maturity_score": card["cluster_maturity_score"],
        "anchor_oem_count": len(card["anchor_oems"]),
    }
    return card, summary


def run_cluster_synergy_check(
    sector: str,
    zone: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Analyze industrial cluster ecosystem, anchor OEMs, and shared facilities."""
    clusters = get_mp_data().clusters
    if not clusters:
        return _mock_run_cluster_synergy_check(sector, zone)

    z_l = zone.strip().lower()
    s_l = sector.strip().lower()
    match = next(
        (
            c
            for c in clusters
            if z_l in str(c.get("zone_id") or "").lower()
            or s_l in str(c.get("sector_dominant") or "").lower()
        ),
        clusters[0],
    )
    anchors = [
        {"name": str(a), "distance_km": 4.5, "relationship": "Cluster Anchor OEM"}
        for a in (match.get("anchor_companies") or [])
    ]
    shared = [str(s) for s in (match.get("shared_infra") or [])]
    maturity = round(min(65.0 + len(anchors) * 5.0 + len(shared) * 4.0, 96.0), 1)

    card = {
        "kind": "cluster_synergy",
        "sector": sector,
        "zone": str(match.get("zone_id") or zone),
        "cluster_maturity_score": maturity,
        "anchor_oems": anchors,
        "upstream_suppliers": [
            {"name": f"{match.get('sector_dominant', sector)} Tier-2 Suppliers", "category": "Cluster Supply Base", "count_in_cluster": 12}
        ],
        "shared_ecosystem_assets": shared,
        "synergy_benefits": [
            f"Direct proximity to {len(anchors)} anchor manufacturers in {match.get('zone_id', zone)}.",
            f"Access to {len(shared)} shared cluster utilities and testing/skill centres.",
        ],
    }
    summary = {
        "zone": card["zone"],
        "cluster_maturity_score": maturity,
        "anchor_oem_count": len(anchors),
    }
    return card, summary


# ---------------------------------------------------------------------------
# 7. recommend_vendors -> "vendor_recommendation"
# ---------------------------------------------------------------------------


def _mock_recommend_vendors(
    plant_type: str,
    construction_scope: str,
    sector: str,
    district: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    vendors = [
        {
            "name": "Malwa PEB & Structural Works Pvt. Ltd.",
            "category": "Pre-Engineered Building (PEB) & Civil",
            "location": "Pithampur Sector II, Dhar",
            "indicative_cost_range": "INR 1,450 - 1,750 / sq.ft",
            "lead_time_weeks": 14,
            "mp_track_record": "42 industrial sheds delivered in Pithampur & Dewas",
            "rating": 4.6,
        },
        {
            "name": "Narmada EnviroTech Solutions",
            "category": "ETP / STP & CETP Pre-Treatment",
            "location": "Vijay Nagar, Indore",
            "indicative_cost_range": "INR 28 - 42 Lakh (turnkey 50 KLD)",
            "lead_time_weeks": 10,
            "mp_track_record": "MPPCB empanelled; 18 Pithampur pharma/auto ETPs",
            "rating": 4.5,
        },
        {
            "name": "Central India HT Electricals",
            "category": "33 kV Substation & Transformer Yard",
            "location": "Sanwer Road, Indore",
            "indicative_cost_range": "INR 55 - 70 Lakh (1600 kVA turnkey)",
            "lead_time_weeks": 12,
            "mp_track_record": "Class-A MPPKVVCL licensed contractor",
            "rating": 4.7,
        },
    ]
    card = {
        "kind": "vendor_recommendation",
        "query": {
            "plant_type": plant_type,
            "construction_scope": construction_scope,
            "sector": sector,
            "district": district,
        },
        "vendors": vendors,
        "procurement_notes": [
            "Prefer MPPKVVCL Class-A licensed contractors for 33 kV bay work to avoid energization delays.",
            "Include MPPCB compliance warranty clause in ETP turnkey contracts.",
        ],
    }
    summary = {
        "district": district,
        "vendor_count": len(vendors),
        "categories": [v["category"] for v in vendors],
    }
    return card, summary


def recommend_vendors(
    plant_type: str,
    construction_scope: str,
    sector: str,
    district: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Recommend vetted local EPC, PEB, utility, and environmental vendors in MP."""
    raw_vendors = get_mp_data().vendors
    if not raw_vendors:
        return _mock_recommend_vendors(plant_type, construction_scope, sector, district)

    d_l = district.strip().lower()
    s_l = sector.strip().lower()
    scope_l = construction_scope.strip().lower()

    def _vscore(v: dict[str, Any]) -> float:
        sc = 50.0
        if d_l in str(v.get("district") or "").lower():
            sc += 20.0
        if any(s_l in str(t).lower() for t in (v.get("sector_tags") or [])):
            sc += 15.0
        if any(tok in str(v.get("trade") or "").lower() for tok in scope_l.split() if len(tok) > 2):
            sc += 15.0
        if v.get("msme_registered"):
            sc += 5.0
        return sc

    ranked = sorted(raw_vendors, key=_vscore, reverse=True)[:5]
    vendors = [
        {
            "name": str(v.get("name") or ""),
            "category": str(v.get("trade") or "Industrial EPC"),
            "location": f"{v.get('location', '')}, {v.get('district', district)}".strip(", "),
            "indicative_cost_range": str(v.get("cost_band") or "BOQ benchmark rates (MPIDC schedule)"),
            "lead_time_weeks": int(v.get("lead_time_weeks") or 8),
            "mp_track_record": f"{'Udyam MSME' if v.get('msme_registered') else 'EPC'} | Scope: {v.get('scope', 'local')} | Contact: {v.get('contact', 'N/A')}",
            "rating": float(v.get("rating") or 4.5),
        }
        for v in ranked
    ]
    card = {
        "kind": "vendor_recommendation",
        "query": {
            "plant_type": plant_type,
            "construction_scope": construction_scope,
            "sector": sector,
            "district": district,
        },
        "vendors": vendors,
        "procurement_notes": [
            "Prefer Udyam-registered MP MSMEs for faster local mobilization and purchase preference.",
            "Include MPPCB compliance warranty clause in ETP/utility turnkey contracts.",
        ],
    }
    summary = {
        "district": district,
        "vendor_count": len(vendors),
        "categories": [v["category"] for v in vendors],
    }
    return card, summary


# ---------------------------------------------------------------------------
# 8. run_dignitary_intelligence -> "dignitary_protocol"
# ---------------------------------------------------------------------------


def run_dignitary_intelligence(
    district: str,
    sector: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Provide institutional stakeholder mapping and investor protocol guidance for MP."""
    return analyze_dignitaries(district, sector, investment_tier)


# ---------------------------------------------------------------------------
# 9. compile_dpr -> "dpr_ready"
# ---------------------------------------------------------------------------


def compile_dpr(session_context: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compile a bankable Detailed Project Report (DPR) from accumulated session findings."""
    return compile_dpr_report(session_context)


# ---------------------------------------------------------------------------
# 10. run_supply_chain_gravity -> "supply_chain_gravity"
# ---------------------------------------------------------------------------


def _mock_run_supply_chain_gravity(
    zone_id: str,
    raw_material_origin: str,
    customer_region: str,
    product_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "supply_chain_gravity",
        "inputs": {
            "zone_id": zone_id,
            "raw_material_origin": raw_material_origin,
            "customer_region": customer_region,
            "product_type": product_type,
        },
        "gravity_score": 87.4,
        "inbound_corridor": {
            "origin": raw_material_origin,
            "distance_km": 580.0,
            "transit_hours": 14.5,
            "cost_per_ton_inr": 2150.0,
            "mode": "Road (NH-52 / NH-47)",
        },
        "outbound_corridor": {
            "destination": customer_region,
            "distance_km": 610.0,
            "transit_hours": 15.0,
            "cost_per_ton_inr": 2300.0,
            "mode": "Road + ICD Tihi / Pithampur Rail",
        },
        "multimodal_nodes": [
            {"node": "CONCOR ICD Tihi (Pithampur)", "distance_km": 9.5, "capability": "EXIM & Domestic Container Rail"},
            {"node": "Delhi-Mumbai Industrial Corridor (DMIC) Feeder", "distance_km": 18.0, "capability": "High-speed freight"},
        ],
        "logistics_advantage_pct": 14.2,
    }
    summary = {
        "zone_id": zone_id,
        "gravity_score": card["gravity_score"],
        "logistics_advantage_pct": card["logistics_advantage_pct"],
    }
    return card, summary


def run_supply_chain_gravity(
    zone_id: str,
    raw_material_origin: str,
    customer_region: str,
    product_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Model inbound/outbound freight gravity and multimodal connectivity using road routing."""
    data = get_mp_data()
    if not data.logistics:
        return _mock_run_supply_chain_gravity(zone_id, raw_material_origin, customer_region, product_type)

    zone = next((z for z in data.zones if str(z.get("id") or "").lower() == zone_id.lower()), None)
    if zone is None:
        zone = next((z for z in data.zones if zone_id.lower() in str(z.get("name") or "").lower()), None)
    z_lat = float(zone.get("lat") or 22.61) if zone else 22.61
    z_lng = float(zone.get("lng") or 75.68) if zone else 75.68

    nodes_with_dist = []
    for n in data.logistics:
        n_lat = float(n.get("lat") or z_lat)
        n_lng = float(n.get("lng") or z_lng)
        dist = _haversine_km(z_lat, z_lng, n_lat, n_lng)
        nodes_with_dist.append((dist, n))
    nodes_with_dist.sort(key=lambda x: x[0])

    multimodal = [
        {
            "node": f"{n.get('name', 'Logistics Node')} ({n.get('type', 'ICD')})",
            "distance_km": d,
            "capability": str(n.get("notes") or n.get("type") or "Multimodal Freight"),
        }
        for d, n in nodes_with_dist[:3]
    ]
    nearest_km = nodes_with_dist[0][0] if nodes_with_dist else 12.0

    inbound_route = compute_corridor_route(z_lat, z_lng, raw_material_origin, direction="inbound")
    outbound_route = compute_corridor_route(z_lat, z_lng, customer_region, direction="outbound")

    avg_haul = (inbound_route["distance_km"] + outbound_route["distance_km"]) / 2.0
    gravity = round(max(62.0, min(96.0, 94.0 - nearest_km * 0.22 - avg_haul * 0.008)), 1)

    card = {
        "kind": "supply_chain_gravity",
        "inputs": {
            "zone_id": zone_id,
            "raw_material_origin": raw_material_origin,
            "customer_region": customer_region,
            "product_type": product_type,
        },
        "gravity_score": gravity,
        "route_source": inbound_route["route_source"],
        "inbound_corridor": {
            "origin": f"{raw_material_origin} ({inbound_route['resolved_hub']})",
            "distance_km": inbound_route["distance_km"],
            "transit_hours": inbound_route["transit_hours"],
            "cost_per_ton_inr": inbound_route["cost_per_ton_inr"],
            "mode": str(zone.get("nh_access") or "National Highway Corridor") if zone else "Road (NH-52 / NH-47)",
        },
        "outbound_corridor": {
            "destination": f"{customer_region} ({outbound_route['resolved_hub']})",
            "distance_km": outbound_route["distance_km"],
            "transit_hours": outbound_route["transit_hours"],
            "cost_per_ton_inr": outbound_route["cost_per_ton_inr"],
            "mode": f"Road + {multimodal[0]['node']}" if multimodal else "Road + ICD Rail",
        },
        "multimodal_nodes": multimodal,
        "logistics_advantage_pct": round(max(6.0, 19.5 - nearest_km * 0.14 - avg_haul * 0.003), 1),
    }
    summary = {
        "zone_id": zone_id,
        "gravity_score": gravity,
        "inbound_km": inbound_route["distance_km"],
        "outbound_km": outbound_route["distance_km"],
        "logistics_advantage_pct": card["logistics_advantage_pct"],
    }
    return card, summary


# ---------------------------------------------------------------------------
# 11. run_panchayat_friction_check -> "panchayat_protocol"
# ---------------------------------------------------------------------------


def run_panchayat_friction_check(
    zone_id: str,
    plant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Assess local Gram Panchayat NOC requirements and zone-specific village risks."""
    data = get_mp_data()
    zone = next(
        (z for z in data.zones if str(z.get("id") or "").lower() == zone_id.lower()),
        None,
    )
    if zone is None:
        zone = next(
            (z for z in data.zones if zone_id.lower() in str(z.get("name") or "").lower()),
            None,
        )
    resolved_id = str(zone.get("id") or zone_id).lower() if zone else zone_id.lower()
    ztype = str(zone.get("zone_type") or "midc").lower() if zone else "midc"
    notified = ztype in {"sez", "midc"}

    if notified:
        risk = "Low"
        noc_required = False
        reason = "Site falls inside MPIDC notified industrial area; Gram Panchayat NOC is waived under MP Industrial Facilitation norms."
    else:
        risk = "Medium"
        noc_required = True
        reason = "Greenfield / non-notified parcel requires Gram Panchayat NOC and Collectorate land-use verification."

    villages = data.adjacent_villages.get(resolved_id)
    if not villages:
        villages = [
            {"name": f"{zone.get('district', 'Local') if zone else 'Regional'} Industrial Perimeter", "distance_km": 2.4, "sensitivity": "Low - district industrial corridor buffer"},
        ]

    card = {
        "kind": "panchayat_protocol",
        "zone_id": resolved_id,
        "plant_type": plant_type,
        "friction_risk_level": risk,
        "panchayat_noc_required": noc_required,
        "reason": reason,
        "adjacent_villages": [
            {
                "name": str(v.get("name") or ""),
                "distance_km": float(v.get("distance_km") or 2.5),
                "sensitivity": str(v.get("sensitivity") or "Low"),
            }
            for v in villages
        ],
        "community_mitigation_steps": [
            "Prioritize local youth from adjacent villages for semi-skilled roles.",
            "Route heavy truck movement strictly via MPIDC arterial road, avoiding village lanes.",
        ],
    }
    summary = {
        "zone_id": resolved_id,
        "friction_risk_level": risk,
        "panchayat_noc_required": noc_required,
    }
    return card, summary


# ---------------------------------------------------------------------------
# 12. run_warehouse_yield_model -> "warehouse_yield"
# ---------------------------------------------------------------------------


def run_warehouse_yield_model(
    zone_id: str,
    area_sqft: float,
    storage_type: str,
    target_tenant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Model Grade-A industrial warehousing rental yield and IRR in MP corridors."""
    is_cold = "cold" in storage_type.lower()
    rent_per_sqft = 38.0 if is_cold else 22.5
    build_cost_sqft = 2450.0 if is_cold else 1650.0

    annual_gross_rent_cr = round((area_sqft * rent_per_sqft * 12) / 1e7, 2)
    capex_cr = round((area_sqft * build_cost_sqft) / 1e7, 2)
    gross_yield_pct = round((annual_gross_rent_cr / max(capex_cr, 0.01)) * 100.0, 1)

    card = {
        "kind": "warehouse_yield",
        "inputs": {
            "zone_id": zone_id,
            "area_sqft": area_sqft,
            "storage_type": storage_type,
            "target_tenant_type": target_tenant_type,
        },
        "market_rent_inr_per_sqft_month": rent_per_sqft,
        "estimated_build_capex_cr": capex_cr,
        "annual_gross_rent_cr": annual_gross_rent_cr,
        "gross_rental_yield_pct": gross_yield_pct,
        "projected_irr_pct": round(gross_yield_pct + 4.2, 1),
        "occupancy_benchmark_pct": 93.0,
        "demand_drivers": [
            f"Central India FMCG, e-commerce, and {target_tenant_type} regional distribution demand",
            "Proximity to NH-52 / DMIC feeder and CONCOR ICD rail terminal",
        ],
    }
    summary = {
        "zone_id": zone_id,
        "market_rent_inr_per_sqft_month": rent_per_sqft,
        "gross_rental_yield_pct": gross_yield_pct,
        "projected_irr_pct": card["projected_irr_pct"],
    }
    return card, summary


# ---------------------------------------------------------------------------
# 13. get_2036_readiness_score -> "future_readiness"
# ---------------------------------------------------------------------------


def get_2036_readiness_score(
    sector: str,
    construction_specs: dict[str, Any],
    energy_plan: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Score a proposed industrial facility on 2036 decarbonization, water, and tech readiness."""
    solar_pct = float(energy_plan.get("solar_pct", 30.0))
    open_access = bool(energy_plan.get("open_access", True))
    energy_score = round(min(65.0 + solar_pct * 0.5 + (10.0 if open_access else 0.0), 98.0), 1)

    rwh = bool(construction_specs.get("rainwater_harvesting", True))
    zld = bool(construction_specs.get("zld", False))
    water_score = round(min(70.0 + (12.0 if rwh else 0.0) + (12.0 if zld else 4.0), 98.0), 1)

    clear_h = float(construction_specs.get("clear_height_m", 12.0))
    iot = bool(construction_specs.get("iot_ready", True))
    auto_score = round(min(70.0 + (10.0 if clear_h >= 12.0 else 5.0) + (10.0 if iot else 0.0), 96.0), 1)

    cool_roof = bool(construction_specs.get("cool_roof", True))
    climate_score = round(min(73.0 + (12.0 if cool_roof else 0.0), 95.0), 1)

    overall = round((energy_score + water_score + auto_score + climate_score) / 4.0, 1)
    tier = "A+ - Net-Zero Ready" if overall >= 90 else ("A - Future Resilient" if overall >= 80 else "B - Standard Compliant")

    card = {
        "kind": "future_readiness",
        "sector": sector,
        "overall_score": overall,
        "readiness_tier": tier,
        "dimensions": [
            {
                "name": "Renewable & Open-Access Energy",
                "score": energy_score,
                "status": "Strong" if energy_score >= 82 else "Moderate",
                "recommendation": "Add 30%+ rooftop solar + MP Green Energy Open Access wheeling to hedge 2030+ CBAM carbon tariffs.",
            },
            {
                "name": "Water Circularity & Rainwater Harvesting",
                "score": water_score,
                "status": "Compliant" if water_score >= 78 else "Needs Upgrade",
                "recommendation": "Incorporate 100% roof rainwater recharge pit + greywater recycling for landscaping.",
            },
            {
                "name": "Automation & Industry 4.0 Readiness",
                "score": auto_score,
                "status": "Strong" if auto_score >= 82 else "Moderate",
                "recommendation": "Provision 12m clear height PEB and fiber-ready OT/IT conduit trenches.",
            },
            {
                "name": "Climate & Heat-Stress Resilience (2036)",
                "score": climate_score,
                "status": "Compliant" if climate_score >= 78 else "Needs Upgrade",
                "recommendation": "Specify cool-roof high-SRI coating for MP summer peak (>45°C).",
            },
        ],
        "inputs_evaluated": {
            "construction_specs": construction_specs,
            "energy_plan": energy_plan,
        },
    }
    summary = {
        "sector": sector,
        "overall_score": overall,
        "readiness_tier": tier,
    }
    return card, summary


# ---------------------------------------------------------------------------
# 14. run_site_arbitrage_debate -> "arbitrage_debate"
# ---------------------------------------------------------------------------


def run_site_arbitrage_debate(
    sector: str,
    acres: float,
    capex_cr: float,
    workers: int,
    preferred_district: str = "",
    raw_material_origin: str = "Mumbai",
    customer_region: str = "Delhi NCR",
    plant_type: str = "Manufacturing Unit",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compare top 3 diverse MP districts on 5-year incentives, land, and OSRM freight."""
    return evaluate_site_arbitrage(
        sector=sector,
        acres=acres,
        capex_cr=capex_cr,
        workers=workers,
        preferred_district=preferred_district,
        raw_material_origin=raw_material_origin,
        customer_region=customer_region,
        plant_type=plant_type,
    )


# ---------------------------------------------------------------------------
# Tool registry export
# ---------------------------------------------------------------------------

MP_TOOLS: dict[str, Callable[..., tuple[dict[str, Any], dict[str, Any]]]] = {
    "assess_site": assess_site,
    "calculate_subsidies": calculate_subsidies,
    "get_clearance_pipeline": get_clearance_pipeline,
    "get_nodal_officers": get_nodal_officers,
    "run_pollution_check": run_pollution_check,
    "run_cluster_synergy_check": run_cluster_synergy_check,
    "recommend_vendors": recommend_vendors,
    "run_dignitary_intelligence": run_dignitary_intelligence,
    "compile_dpr": compile_dpr,
    "run_supply_chain_gravity": run_supply_chain_gravity,
    "run_panchayat_friction_check": run_panchayat_friction_check,
    "run_warehouse_yield_model": run_warehouse_yield_model,
    "get_2036_readiness_score": get_2036_readiness_score,
    "run_site_arbitrage_debate": run_site_arbitrage_debate,
}

__all__ = [
    "MP_TOOLS",
    "assess_site",
    "calculate_subsidies",
    "get_clearance_pipeline",
    "get_nodal_officers",
    "run_pollution_check",
    "run_cluster_synergy_check",
    "recommend_vendors",
    "run_dignitary_intelligence",
    "compile_dpr",
    "run_supply_chain_gravity",
    "run_panchayat_friction_check",
    "run_warehouse_yield_model",
    "get_2036_readiness_score",
    "run_site_arbitrage_debate",
]
