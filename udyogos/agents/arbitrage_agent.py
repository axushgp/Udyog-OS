"""Multi-agent Site Arbitrage Debate sub-agent for UDYOG-OS.

Evaluates top 3 diverse MP industrial districts across 5-year policy incentives,
MPIDC land acquisition costs, and OSRM/corridor freight costs, then orchestrates
a Strategist vs. Logistics/Compliance Critic vs. Arbitrage Arbiter debate.
"""

from __future__ import annotations

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Final

from ..data_loader import get_mp_data
from ..llm import LLMError, complete_text, is_llm_configured
from ..osrm import compute_corridor_route

log = logging.getLogger("udyogos.agents.arbitrage")

SQM_PER_ACRE: Final = 4046.86
INR_PER_CR: Final = 1e7

_FALLBACK_ZONES: Final[list[dict[str, Any]]] = [
    {
        "id": "pithampur-sector-1-2-3",
        "name": "Pithampur Industrial Area (Sector 1, 2 & 3)",
        "district": "Dhar",
        "lat": 22.6126,
        "lng": 75.6768,
        "zone_type": "midc",
        "sector_dominant": "Auto & Engineering",
        "available_area_ha": 42.5,
        "land_rate_min": 1850.0,
        "land_rate_max": 3200.0,
        "cetp": True,
        "nearest_icd_km": 12.5,
        "nearest_icd_name": "ICD Pithampur (Dhannad / Tihi)",
    },
    {
        "id": "dewas-industrial-area",
        "name": "Dewas Industrial Area (Phase I, II & III)",
        "district": "Dewas",
        "lat": 22.9676,
        "lng": 76.0534,
        "zone_type": "midc",
        "sector_dominant": "Auto Components, Textiles & Pharma",
        "available_area_ha": 85.0,
        "land_rate_min": 950.0,
        "land_rate_max": 2100.0,
        "cetp": True,
        "nearest_icd_km": 48.0,
        "nearest_icd_name": "ICD Pithampur (Dhannad)",
    },
    {
        "id": "mandideep-industrial-area",
        "name": "Mandideep Industrial Area (Phase I, II & New Area)",
        "district": "Raisen",
        "lat": 23.0956,
        "lng": 77.5150,
        "zone_type": "midc",
        "sector_dominant": "Engineering, Electricals & Pharmaceuticals",
        "available_area_ha": 110.0,
        "land_rate_min": 1150.0,
        "land_rate_max": 2450.0,
        "cetp": True,
        "nearest_icd_km": 18.0,
        "nearest_icd_name": "ICD Mandideep (CONCOR)",
    },
]


def _score_candidate(
    zone: dict[str, Any],
    preferred_district: str,
    sector: str,
    acres: float,
) -> float:
    score = 60.0
    pref_l = preferred_district.strip().lower()
    sec_l = sector.strip().lower()
    name = str(zone.get("name") or "").lower()
    dist = str(zone.get("district") or "").lower()
    dom = str(zone.get("sector_dominant") or "").lower()

    if pref_l and (pref_l in name or pref_l in dist or dist in pref_l):
        score += 22.0
    if sec_l and (sec_l in dom or any(tok in dom for tok in sec_l.split() if len(tok) > 3)):
        score += 10.0

    req_ha = max(acres, 0.1) * 0.404686
    avail_ha = float(zone.get("available_area_ha") or 0.0)
    if avail_ha >= req_ha:
        score += 6.0
    elif avail_ha > 0:
        score -= 8.0

    if zone.get("cetp"):
        score += 4.0
    if float(zone.get("nearest_icd_km") or 50.0) <= 20.0:
        score += 3.0
    return round(score, 2)


def _select_diverse_zones(
    zones: list[dict[str, Any]],
    preferred_district: str,
    sector: str,
    acres: float,
) -> list[dict[str, Any]]:
    ranked = sorted(
        zones,
        key=lambda z: _score_candidate(z, preferred_district, sector, acres),
        reverse=True,
    )
    selected: list[dict[str, Any]] = []
    seen_districts: set[str] = set()
    seen_ids: set[str] = set()

    for z in ranked:
        dist_key = str(z.get("district") or "").strip().lower()
        zid = str(z.get("id") or z.get("name") or "")
        if dist_key not in seen_districts:
            selected.append(z)
            seen_districts.add(dist_key)
            seen_ids.add(zid)
        if len(selected) == 3:
            break

    if len(selected) < 3:
        for z in ranked:
            zid = str(z.get("id") or z.get("name") or "")
            if zid not in seen_ids:
                selected.append(z)
                seen_ids.add(zid)
            if len(selected) == 3:
                break

    return selected


def _district_tier_label(district: str, zone_type: str, subsidies_data: dict[str, Any]) -> str:
    dist_l = district.strip().lower()
    cats = subsidies_data.get("district_categories") or {}
    cat_label = "A"
    for bucket, label in (("backward", "Backward"), ("c", "C"), ("b", "B"), ("a", "A")):
        if any(dist_l == str(d).strip().lower() for d in (cats.get(bucket) or [])):
            cat_label = label
            break
    z_label = "SEZ" if str(zone_type).lower() == "sez" else ("Upcoming" if str(zone_type).lower() == "upcoming" else "MPIDC")
    return f"Cat-{cat_label} ({z_label})"


def _compute_candidate_routes(
    zone: dict[str, Any],
    raw_material_origin: str,
    customer_region: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    z_lat = float(zone.get("lat") or 22.61)
    z_lng = float(zone.get("lng") or 75.68)
    inbound = compute_corridor_route(z_lat, z_lng, raw_material_origin, direction="inbound")
    outbound = compute_corridor_route(z_lat, z_lng, customer_region, direction="outbound")
    return inbound, outbound


def _synthesize_debate_llm(
    context: dict[str, Any],
    candidates: list[dict[str, Any]],
) -> tuple[str, str, str, bool]:
    if not is_llm_configured() or len(candidates) < 2:
        return "", "", "", False

    system = (
        "You are orchestrating a 3-agent Madhya Pradesh industrial site arbitrage debate.\n"
        "Return ONLY valid JSON with keys: strategist_claim, critic_rebuttal, final_synthesis.\n"
        "Each value must be 1-2 crisp sentences grounded strictly in the provided numbers:\n"
        "- strategist_claim: champions the #1 zone's 5-year subsidy + land arbitrage.\n"
        "- critic_rebuttal: challenges logistics/extra km and ZLD/CETP compliance risks.\n"
        "- final_synthesis: Arbiter verdict confirming net 5-year NPV advantage and execution condition."
    )
    compact = {
        "project": context,
        "candidates": [
            {
                "name": c["name"],
                "district": c["district"],
                "tier": c["tier"],
                "incentive_5yr_cr": c["incentive_5yr_cr"],
                "land_cost_cr": c["land_cost_cr"],
                "freight_5yr_cr": c["freight_5yr_cr"],
                "net_5yr_value_cr": c["net_5yr_value_cr"],
                "zld_required": c["zld_required"],
                "cetp_connected": c["cetp_connected"],
                "total_corridor_km": round(c["inbound_km"] + c["outbound_km"], 1),
            }
            for c in candidates
        ],
    }
    try:
        raw = complete_text(system, json.dumps(compact, ensure_ascii=False), timeout=12, max_tokens=360)
        match = re.search(r"\{[\s\S]*\}", raw)
        if match:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, dict):
                s = str(parsed.get("strategist_claim") or "").strip()
                c = str(parsed.get("critic_rebuttal") or "").strip()
                f = str(parsed.get("final_synthesis") or "").strip()
                if s and c and f:
                    return s, c, f, True
    except (LLMError, ValueError, TypeError) as exc:
        log.debug("Arbitrage LLM debate fallback: %s", exc)
    return "", "", "", False


def _deterministic_debate(
    candidates: list[dict[str, Any]],
    advantage_cr: float,
    sector: str,
    raw_material_origin: str,
    customer_region: str,
) -> tuple[str, str, str]:
    top1 = candidates[0]
    top2 = candidates[1] if len(candidates) > 1 else candidates[0]

    sub_land_delta = round(
        (top1["incentive_5yr_cr"] - top1["land_cost_cr"])
        - (top2["incentive_5yr_cr"] - top2["land_cost_cr"]),
        2,
    )
    top1_km = round(top1["inbound_km"] + top1["outbound_km"], 1)
    top2_km = round(top2["inbound_km"] + top2["outbound_km"], 1)
    extra_km = round(top1_km - top2_km, 1)
    freight_delta = round(top1["freight_5yr_cr"] - top2["freight_5yr_cr"], 2)

    strategist_claim = (
        f"{top1['name']} ({top1['district']}, {top1['tier']}) unlocks INR {top1['incentive_5yr_cr']:.2f} Cr in 5-year MPIPP incentives "
        f"against INR {top1['land_cost_cr']:.2f} Cr land cost, delivering a INR {sub_land_delta:+.2f} Cr subsidy-land edge over {top2['district']}."
    )

    zld_note = (
        "standalone ZLD capex is mandatory under CPCB norms or due to absent CETP"
        if top1["zld_required"]
        else "existing CETP connectivity avoids heavy standalone ZLD capex"
    )
    km_phrase = (
        f"adds {abs(extra_km):.1f} km round-corridor haul ({freight_delta:+.2f} Cr 5-yr freight)"
        if extra_km > 0
        else f"saves {abs(extra_km):.1f} km round-corridor haul ({freight_delta:+.2f} Cr 5-yr freight)"
    )
    critic_rebuttal = (
        f"On the {raw_material_origin} -> {customer_region} corridor, {top1['district']} {km_phrase} versus {top2['district']}; "
        f"furthermore, for {sector}, {zld_note}."
    )

    final_synthesis = (
        f"Arbiter Ruling: {top1['name']} wins with a net 5-year NPV advantage of INR {advantage_cr:.2f} Cr "
        f"(net 5-yr score INR {top1['net_5yr_value_cr']:.2f} Cr vs INR {top2['net_5yr_value_cr']:.2f} Cr in {top2['district']}). "
        f"Proceed with MPIDC e-Allotment in {top1['district']} while locking CETP/ZLD and ICD rail tie-ups upfront."
    )
    return strategist_claim, critic_rebuttal, final_synthesis


def evaluate_site_arbitrage(
    sector: str,
    acres: float,
    capex_cr: float,
    workers: int,
    preferred_district: str = "",
    raw_material_origin: str = "Mumbai",
    customer_region: str = "Delhi NCR",
    plant_type: str = "Manufacturing Unit",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run 3-district site arbitrage economics & Strategist/Critic/Arbiter debate."""
    # Lazy imports prevent circular initialization when mp_tools imports arbitrage_agent.
    from ..mp_tools import calculate_subsidies, run_pollution_check

    data = get_mp_data()
    zones = data.zones if data.zones else list(_FALLBACK_ZONES)
    selected_zones = _select_diverse_zones(zones, preferred_district, sector, acres)

    acres_val = max(float(acres), 0.1)
    capex_val = max(float(capex_cr), 0.1)
    workers_val = max(int(workers), 1)
    tier = "Mega" if capex_val >= 100.0 else ("Large" if capex_val >= 50.0 else "MSME")

    _, poll_summary = run_pollution_check(sector, plant_type, "Industrial process effluent")
    annual_tons = max(400.0, capex_val * 180.0)

    with ThreadPoolExecutor(max_workers=min(3, max(1, len(selected_zones)))) as pool:
        routes_list = list(
            pool.map(
                lambda z: _compute_candidate_routes(z, raw_material_origin, customer_region),
                selected_zones,
            )
        )

    candidates: list[dict[str, Any]] = []
    route_sources: list[str] = []

    for zone, (inbound, outbound) in zip(selected_zones, routes_list):
        z_id = str(zone.get("id") or "")
        z_name = str(zone.get("name") or z_id)
        z_dist = str(zone.get("district") or "Dhar")
        z_type = str(zone.get("zone_type") or "midc")
        cetp_ok = bool(zone.get("cetp", False))

        sub_card, sub_summary = calculate_subsidies(z_dist, sector, capex_val, workers_val, tier)
        incentive_5yr_cr = round(float(sub_summary.get("total_incentive_cr") or 0.0), 2)
        efci_val = float(sub_summary.get("efci_cr") or sub_card.get("efci_cr") or 0.0)
        mult_map = (data.subsidies or {}).get("sector_multipliers") or {}
        sec_slug = sector.strip().lower().replace(" ", "_")
        sec_mult = 1.0
        for mk, mv in mult_map.items():
            if str(mk).lower() in sec_slug or sec_slug in str(mk).lower():
                sec_mult = float(mv)
                break

        rate_min = float(zone.get("land_rate_min") or 2000.0)
        rate_max = float(zone.get("land_rate_max") or rate_min)
        land_cost_cr = round(((rate_min + rate_max) / 2.0) * acres_val * SQM_PER_ACRE / INR_PER_CR, 2)

        combined_cost_per_ton = float(inbound["cost_per_ton_inr"]) + float(outbound["cost_per_ton_inr"])
        annual_freight_cr = round((annual_tons * combined_cost_per_ton) / INR_PER_CR, 2)
        freight_5yr_cr = round((annual_tons * combined_cost_per_ton * 5.0) / INR_PER_CR, 2)

        net_5yr_value_cr = round(incentive_5yr_cr - land_cost_cr - freight_5yr_cr, 2)
        zld_required = bool(poll_summary.get("zld_mandated")) or (
            not cetp_ok and poll_summary.get("cpcb_category") in {"Red", "Orange"}
        )

        route_sources.append(str(inbound.get("route_source") or "haversine_winding"))
        candidates.append(
            {
                "zone_id": z_id,
                "name": z_name,
                "district": z_dist,
                "tier": _district_tier_label(z_dist, z_type, data.subsidies),
                "incentive_5yr_cr": incentive_5yr_cr,
                "subsidy_breakdown": {
                    "policy_framework": str(sub_summary.get("policy_framework") or sub_card.get("policy_framework") or "MP MSME Development Policy 2025 & IPP 2025"),
                    "investment_tier": str(tier),
                    "efci_eligible_cr": round(efci_val, 2),
                    "sector_multiplier": round(sec_mult, 2),
                    "net_capex_cr": round(max(0.0, capex_val - incentive_5yr_cr), 2),
                    "items": [
                        {
                            "id": str(it.get("id") or ""),
                            "name": str(it.get("name") or ""),
                            "basis": str(it.get("eligibility_basis") or it.get("basis") or ""),
                            "formula": str(it.get("disbursement_schedule") or it.get("formula") or ""),
                            "amount_cr": round(float(it.get("amount_cr") or 0.0), 2),
                            "category": str(it.get("category") or it.get("id") or ""),
                        }
                        for it in (sub_card.get("incentive_items") or [])
                    ],
                },
                "land_cost_cr": land_cost_cr,
                "annual_freight_cr": annual_freight_cr,
                "freight_5yr_cr": freight_5yr_cr,
                "net_5yr_value_cr": net_5yr_value_cr,
                "zld_required": zld_required,
                "cetp_connected": cetp_ok,
                "inbound_km": float(inbound["distance_km"]),
                "outbound_km": float(outbound["distance_km"]),
                "verdict": "",
            }
        )

    candidates.sort(key=lambda c: c["net_5yr_value_cr"], reverse=True)
    top1 = candidates[0]
    top2 = candidates[1] if len(candidates) > 1 else candidates[0]
    advantage_cr = round(top1["net_5yr_value_cr"] - top2["net_5yr_value_cr"], 2) if len(candidates) > 1 else 0.0

    for idx, c in enumerate(candidates):
        gap = round(top1["net_5yr_value_cr"] - c["net_5yr_value_cr"], 2)
        if idx == 0:
            c["verdict"] = f"Winner (+INR {advantage_cr:.2f} Cr 5-yr advantage)"
        else:
            c["verdict"] = f"Option #{idx + 1} (-INR {gap:.2f} Cr vs #1)"

    inputs = {
        "sector": sector,
        "acres": acres_val,
        "capex_cr": capex_val,
        "workers": workers_val,
        "preferred_district": preferred_district,
        "raw_material_origin": raw_material_origin,
        "customer_region": customer_region,
        "plant_type": plant_type,
        "annual_freight_tons_proxy": round(annual_tons, 1),
    }

    s_llm, c_llm, f_llm, llm_synthesized = _synthesize_debate_llm(inputs, candidates)
    if not llm_synthesized:
        strategist_claim, critic_rebuttal, final_synthesis = _deterministic_debate(
            candidates, advantage_cr, sector, raw_material_origin, customer_region
        )
    else:
        strategist_claim, critic_rebuttal, final_synthesis = s_llm, c_llm, f_llm

    sub_land_delta = round(
        (top1["incentive_5yr_cr"] - top1["land_cost_cr"])
        - (top2["incentive_5yr_cr"] - top2["land_cost_cr"]),
        2,
    )
    freight_edge = round(top2["freight_5yr_cr"] - top1["freight_5yr_cr"], 2)
    debate_trace = [
        {
            "agent": "Incentive & Land Strategist",
            "point": strategist_claim,
            "delta_cr": sub_land_delta,
        },
        {
            "agent": "Logistics & Compliance Critic",
            "point": critic_rebuttal,
            "delta_cr": freight_edge,
        },
        {
            "agent": "Arbitrage Arbiter",
            "point": final_synthesis,
            "delta_cr": advantage_cr,
        },
    ]

    route_source = "osrm_live" if any(rs == "osrm_live" for rs in route_sources) else "haversine_winding"
    card: dict[str, Any] = {
        "kind": "arbitrage_debate",
        "inputs": inputs,
        "recommended_zone_id": top1["zone_id"],
        "recommended_zone_name": top1["name"],
        "winning_district": top1["district"],
        "net_5yr_npv_advantage_cr": advantage_cr,
        "candidates": candidates,
        "strategist_claim": strategist_claim,
        "critic_rebuttal": critic_rebuttal,
        "final_synthesis": final_synthesis,
        "debate_trace": debate_trace,
        "meta": {
            "llm_synthesized": llm_synthesized,
            "route_source": route_source,
        },
    }
    summary: dict[str, Any] = {
        "recommended_zone_id": top1["zone_id"],
        "recommended_zone_name": top1["name"],
        "winning_district": top1["district"],
        "net_5yr_npv_advantage_cr": advantage_cr,
        "winner_net_5yr_value_cr": top1["net_5yr_value_cr"],
        "candidates_compared": [c["zone_id"] for c in candidates],
    }
    return card, summary
