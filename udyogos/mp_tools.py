"""UDYOG-OS Madhya Pradesh industrial intelligence tool stubs.

Each public tool function returns a ``(card_dict, summary_dict)`` tuple:
- ``card_dict``: Structured payload consumed directly by frontend card components.
- ``summary_dict``: Compact machine-readable summary for agent reasoning and DPR synthesis.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any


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
    """Evaluate industrial zones in Madhya Pradesh for site suitability.

    Args:
        location: Target city, corridor, or district (e.g., ``"Pithampur"``).
        sector: Industry sector (e.g., ``"Auto Components"``, ``"Pharmaceuticals"``).
        plant_type: Facility archetype (e.g., ``"CNC Machining & Assembly"``).
        land_area_acres: Required plot area in acres.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "zone_assessment",              # str (literal)
            "query": {
                "location": str,
                "sector": str,
                "plant_type": str,
                "land_area_acres": float,
            },
            "recommended_zone": {
                "zone_id": str,
                "name": str,
                "district": str,
                "managing_authority": str,
                "zone_type": str,
                "fit_score": float,                 # 0-100
                "land_rate_inr_per_sqm": float,
                "estimated_land_cost_cr": float,
                "available_contiguous_acres": float,
            },
            "infrastructure": {
                "power_substation": str,
                "power_tariff_inr_per_kwh": float,
                "water_source": str,
                "water_allocation_kld": float,
                "cetp_connected": bool,
                "cetp_capacity_mld": float,
                "road_connectivity": str,
                "rail_icd_distance_km": float,
                "nearest_airport_km": float,
            },
            "alternative_zones": [
                {
                    "zone_id": str,
                    "name": str,
                    "district": str,
                    "fit_score": float,
                    "land_rate_inr_per_sqm": float,
                }
            ],
            "risk_flags": list[str],
        }
    """
    return _mock_assess_site(location, sector, plant_type, land_area_acres)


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
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Calculate eligible Madhya Pradesh state industrial subsidies and incentives.

    Args:
        district: MP district name (e.g., ``"Dhar"`` for Pithampur).
        sector: Target manufacturing or logistics sector.
        capex_cr: Eligible fixed capital expenditure in INR Crores.
        employment_count: Projected direct employment headcount.
        investment_tier: Tier classification (e.g., ``"MSME"``, ``"Large"``, ``"Mega"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "subsidy_breakdown",            # str (literal)
            "inputs": {
                "district": str,
                "sector": str,
                "capex_cr": float,
                "employment_count": int,
                "investment_tier": str,
            },
            "policy_framework": str,
            "total_incentive_cr": float,
            "effective_capex_reduction_pct": float,
            "incentive_items": [
                {
                    "id": str,
                    "name": str,
                    "amount_cr": float,
                    "disbursement_schedule": str,
                    "eligibility_basis": str,
                }
            ],
            "special_sector_boosters": list[str],
        }
    """
    return _mock_calculate_subsidies(
        district, sector, capex_cr, employment_count, investment_tier
    )


# ---------------------------------------------------------------------------
# 3. get_clearance_pipeline -> "clearance_pipeline"
# ---------------------------------------------------------------------------


def _mock_get_clearance_pipeline(
    sector: str,
    zone_type: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "clearance_pipeline",
        "context": {
            "sector": sector,
            "zone_type": zone_type,
            "investment_tier": investment_tier,
        },
        "single_window_portal": "Invest MP (invest.mp.gov.in) - Centralised CAF",
        "total_estimated_days": 68,
        "critical_path_days": 45,
        "stages": [
            {
                "stage_order": 1,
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
                "clearance_name": "Fire NOC (Provisional)",
                "authority": "MP Urban Administration / MPIDC Fire Cell",
                "portal": "Invest MP Single Window",
                "statutory_sla_days": 15,
                "estimated_actual_days": 12,
                "parallel_eligible": True,
                "dependencies": ["Building Plan & Factory Layout Approval"],
                "status": "required",
            },
        ],
    }
    summary = {
        "total_stages": len(card["stages"]),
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
    """Return the statutory approval and clearance pipeline for an MP industrial project.

    Args:
        sector: Industry sector (e.g., ``"Auto Components"``).
        zone_type: Industrial zone classification (e.g., ``"MPIDC Notified Industrial Area"``).
        investment_tier: Investment scale (e.g., ``"MSME"``, ``"Large"``, ``"Mega"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "clearance_pipeline",           # str (literal)
            "context": {
                "sector": str,
                "zone_type": str,
                "investment_tier": str,
            },
            "single_window_portal": str,
            "total_estimated_days": int,
            "critical_path_days": int,
            "stages": [
                {
                    "stage_order": int,
                    "clearance_name": str,
                    "authority": str,
                    "portal": str,
                    "statutory_sla_days": int,
                    "estimated_actual_days": int,
                    "parallel_eligible": bool,
                    "dependencies": list[str],
                    "status": str,                  # "required" | "exempt" | "conditional"
                }
            ],
        }
    """
    return _mock_get_clearance_pipeline(sector, zone_type, investment_tier)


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
    """Fetch verified nodal officer contacts and escalation paths for MP clearances.

    Args:
        district: MP district (e.g., ``"Dhar"``).
        clearance_types: List of clearance categories (e.g., ``["Land", "CTE", "Power"]``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "officer_contacts",             # str (literal)
            "district": str,
            "requested_clearances": list[str],
            "officers": [
                {
                    "department": str,
                    "clearance_type": str,
                    "designation": str,
                    "office_address": str,
                    "phone": str,
                    "email": str,
                    "escalation_officer": str,
                    "visiting_hours": str,
                }
            ],
        }
    """
    return _mock_get_nodal_officers(district, clearance_types)


# ---------------------------------------------------------------------------
# 5. run_pollution_check -> "pollution_assessment"
# ---------------------------------------------------------------------------


def _mock_run_pollution_check(
    sector: str,
    process_description: str,
    effluent_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "pollution_assessment",
        "inputs": {
            "sector": sector,
            "process_description": process_description,
            "effluent_type": effluent_type,
        },
        "cpcb_category": "Orange",
        "eia_notification_required": False,
        "zld_mandated": False,
        "cetp_connection_eligible": True,
        "cetp_facility": "Pithampur CETP (10 MLD) - Sector III",
        "consent_fees_estimate_inr": 75000.0,
        "required_mitigation_controls": [
            "Oil & Grease Trap + Primary Settling Tank prior to CETP discharge",
            "Online Continuous Effluent Monitoring System (OCEMS) if discharge > 25 KLD",
            "Acoustic enclosure for DG sets (> 125 kVA) per CPCB norms",
            "Hazardous waste authorization for spent coolant/cutting oil via MP Waste Management Project (Pithampur TSDF)",
        ],
        "compliance_risks": [
            "Ensure coolant emulsions are pre-treated before CETP inlet to meet COD < 250 mg/L norm.",
        ],
    }
    summary = {
        "cpcb_category": card["cpcb_category"],
        "eia_notification_required": card["eia_notification_required"],
        "zld_mandated": card["zld_mandated"],
        "cetp_connection_eligible": card["cetp_connection_eligible"],
    }
    return card, summary


def run_pollution_check(
    sector: str,
    process_description: str,
    effluent_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Classify CPCB/MPPCB pollution category and effluent compliance requirements.

    Args:
        sector: Industry sector.
        process_description: Brief summary of manufacturing processes.
        effluent_type: Expected effluent/emission profile (e.g., ``"Coolant & Wash Water"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "pollution_assessment",         # str (literal)
            "inputs": {
                "sector": str,
                "process_description": str,
                "effluent_type": str,
            },
            "cpcb_category": str,                   # "White" | "Green" | "Orange" | "Red"
            "eia_notification_required": bool,
            "zld_mandated": bool,
            "cetp_connection_eligible": bool,
            "cetp_facility": str,
            "consent_fees_estimate_inr": float,
            "required_mitigation_controls": list[str],
            "compliance_risks": list[str],
        }
    """
    return _mock_run_pollution_check(sector, process_description, effluent_type)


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
    """Analyze industrial cluster ecosystem, anchor OEMs, and shared facilities.

    Args:
        sector: Target industry sector.
        zone: Industrial zone name or ID (e.g., ``"Pithampur Sector III"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "cluster_synergy",              # str (literal)
            "sector": str,
            "zone": str,
            "cluster_maturity_score": float,        # 0-100
            "anchor_oems": [
                {
                    "name": str,
                    "distance_km": float,
                    "relationship": str,
                }
            ],
            "upstream_suppliers": [
                {
                    "name": str,
                    "category": str,
                    "count_in_cluster": int,
                }
            ],
            "shared_ecosystem_assets": list[str],
            "synergy_benefits": list[str],
        }
    """
    return _mock_run_cluster_synergy_check(sector, zone)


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
    """Recommend vetted local EPC, PEB, utility, and environmental vendors in MP.

    Args:
        plant_type: Plant archetype.
        construction_scope: Scope (e.g., ``"Turnkey PEB + ETP + 33kV Yard"``).
        sector: Industry sector.
        district: Target MP district.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "vendor_recommendation",        # str (literal)
            "query": {
                "plant_type": str,
                "construction_scope": str,
                "sector": str,
                "district": str,
            },
            "vendors": [
                {
                    "name": str,
                    "category": str,
                    "location": str,
                    "indicative_cost_range": str,
                    "lead_time_weeks": int,
                    "mp_track_record": str,
                    "rating": float,
                }
            ],
            "procurement_notes": list[str],
        }
    """
    return _mock_recommend_vendors(plant_type, construction_scope, sector, district)


# ---------------------------------------------------------------------------
# 8. run_dignitary_intelligence -> "dignitary_protocol"
# ---------------------------------------------------------------------------


def _mock_run_dignitary_intelligence(
    district: str,
    sector: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "dignitary_protocol",
        "context": {
            "district": district,
            "sector": sector,
            "investment_tier": investment_tier,
        },
        "recommended_forum": "MP Regional Industry Conclave / Invest MP Facilitation Desk",
        "key_stakeholders": [
            {
                "role": "District Collector & Magistrate, Dhar",
                "relevance": "Land revenue, law & order, and local panchayat coordination",
                "engagement_protocol": "Submit 1-page Project Brief via DTIC GM prior to Bhoomi Pujan",
            },
            {
                "role": "Managing Director, MPIDC (Bhopal)",
                "relevance": "Customized mega/large package & fast-track Cabinet Committee clearance",
                "engagement_protocol": "Request 20-minute Invest MP review slot with DPR executive summary",
            },
            {
                "role": "Pithampur Audyogik Sangathan President",
                "relevance": "Local industry association onboarding, labor & CETP coordination",
                "engagement_protocol": "Introductory courtesy visit during site inspection",
            },
        ],
        "protocol_checklist": [
            "Prepare bilingual (English/Hindi) 1-page Investment Fact Sheet highlighting local MP employment.",
            "Coordinate Bhoomi Pujan / Foundation Stone dates with MPIDC Regional Office 21 days in advance.",
            "Include local CSR commitment (e.g., ITI apprenticeship tie-up) in investor brief.",
        ],
    }
    summary = {
        "district": district,
        "recommended_forum": card["recommended_forum"],
        "stakeholder_count": len(card["key_stakeholders"]),
    }
    return card, summary


def run_dignitary_intelligence(
    district: str,
    sector: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Provide institutional stakeholder mapping and investor protocol guidance for MP.

    Args:
        district: MP district name.
        sector: Industry sector.
        investment_tier: Investment scale (e.g., ``"Large"``, ``"Mega"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "dignitary_protocol",           # str (literal)
            "context": {
                "district": str,
                "sector": str,
                "investment_tier": str,
            },
            "recommended_forum": str,
            "key_stakeholders": [
                {
                    "role": str,
                    "relevance": str,
                    "engagement_protocol": str,
                }
            ],
            "protocol_checklist": list[str],
        }
    """
    return _mock_run_dignitary_intelligence(district, sector, investment_tier)


# ---------------------------------------------------------------------------
# 9. compile_dpr -> "dpr_ready"
# ---------------------------------------------------------------------------


def _mock_compile_dpr(session_context: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    project_name = str(
        session_context.get("project_name", "Pithampur Precision Auto Components Unit")
    )
    capex_cr = float(session_context.get("capex_cr", 45.0))
    subsidy_cr = float(session_context.get("total_incentive_cr", 13.8))

    card = {
        "kind": "dpr_ready",
        "dpr_id": "UDYOG-DPR-2026-PTH-0042",
        "project_name": project_name,
        "target_location": str(session_context.get("location", "Pithampur Sector III, Dhar, MP")),
        "capex_cr": capex_cr,
        "projected_subsidies_cr": subsidy_cr,
        "net_effective_capex_cr": round(max(capex_cr - subsidy_cr, 0.0), 2),
        "sections_included": [
            "1. Executive Summary & Promoter Profile",
            "2. Site Assessment & MPIDC Zone Utilities",
            "3. Manufacturing Process & Pollution Control (MPPCB)",
            "4. Capex Phasing & MP Industrial Policy 2021 Subsidy Model",
            "5. Clearance Pipeline & Nodal Officer Directory",
            "6. Supply Chain Gravity & 2036 Future Readiness",
        ],
        "export_formats": ["PDF", "DOCX", "JSON"],
        "download_url": "/api/dpr/UDYOG-DPR-2026-PTH-0042/download",
        "bankability_score": 89.0,
    }
    summary = {
        "dpr_id": card["dpr_id"],
        "project_name": project_name,
        "net_effective_capex_cr": card["net_effective_capex_cr"],
        "bankability_score": card["bankability_score"],
    }
    return card, summary


def compile_dpr(session_context: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compile a bankable Detailed Project Report (DPR) from accumulated session findings.

    Args:
        session_context: Aggregated dictionary of site, subsidy, clearance, and technical outputs.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "dpr_ready",                    # str (literal)
            "dpr_id": str,
            "project_name": str,
            "target_location": str,
            "capex_cr": float,
            "projected_subsidies_cr": float,
            "net_effective_capex_cr": float,
            "sections_included": list[str],
            "export_formats": list[str],
            "download_url": str,
            "bankability_score": float,             # 0-100
        }
    """
    return _mock_compile_dpr(session_context)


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
    """Model inbound/outbound freight gravity and multimodal connectivity for a zone.

    Args:
        zone_id: MPIDC zone identifier (e.g., ``"MPIDC-PTH-SEC3"``).
        raw_material_origin: Primary input sourcing hub (e.g., ``"Pune / Raipur"``).
        customer_region: Primary demand market (e.g., ``"NCR / Western India"``).
        product_type: Finished goods category.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "supply_chain_gravity",         # str (literal)
            "inputs": {
                "zone_id": str,
                "raw_material_origin": str,
                "customer_region": str,
                "product_type": str,
            },
            "gravity_score": float,                 # 0-100
            "inbound_corridor": {
                "origin": str,
                "distance_km": float,
                "transit_hours": float,
                "cost_per_ton_inr": float,
                "mode": str,
            },
            "outbound_corridor": {
                "destination": str,
                "distance_km": float,
                "transit_hours": float,
                "cost_per_ton_inr": float,
                "mode": str,
            },
            "multimodal_nodes": [
                {
                    "node": str,
                    "distance_km": float,
                    "capability": str,
                }
            ],
            "logistics_advantage_pct": float,
        }
    """
    return _mock_run_supply_chain_gravity(
        zone_id, raw_material_origin, customer_region, product_type
    )


# ---------------------------------------------------------------------------
# 11. run_panchayat_friction_check -> "panchayat_protocol"
# ---------------------------------------------------------------------------


def _mock_run_panchayat_friction_check(
    zone_id: str,
    plant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "panchayat_protocol",
        "zone_id": zone_id,
        "plant_type": plant_type,
        "friction_risk_level": "Low",
        "panchayat_noc_required": False,
        "reason": "Site falls inside MPIDC notified industrial area; Gram Panchayat NOC is waived under MP Industrial Facilitation norms.",
        "adjacent_villages": [
            {"name": "Sagore", "distance_km": 2.6, "sensitivity": "Low - industrial workforce hub"},
            {"name": "Kheda", "distance_km": 3.8, "sensitivity": "Low - agricultural buffer"},
        ],
        "community_mitigation_steps": [
            "Prioritize local youth from Sagore/Pithampur villages for semi-skilled roles.",
            "Route heavy truck movement strictly via MPIDC Sector III arterial road, avoiding village lanes.",
        ],
    }
    summary = {
        "zone_id": zone_id,
        "friction_risk_level": card["friction_risk_level"],
        "panchayat_noc_required": card["panchayat_noc_required"],
    }
    return card, summary


def run_panchayat_friction_check(
    zone_id: str,
    plant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Assess local Gram Panchayat NOC requirements and community friction risks.

    Args:
        zone_id: Industrial zone identifier.
        plant_type: Facility archetype.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "panchayat_protocol",           # str (literal)
            "zone_id": str,
            "plant_type": str,
            "friction_risk_level": str,             # "Low" | "Medium" | "High"
            "panchayat_noc_required": bool,
            "reason": str,
            "adjacent_villages": [
                {
                    "name": str,
                    "distance_km": float,
                    "sensitivity": str,
                }
            ],
            "community_mitigation_steps": list[str],
        }
    """
    return _mock_run_panchayat_friction_check(zone_id, plant_type)


# ---------------------------------------------------------------------------
# 12. run_warehouse_yield_model -> "warehouse_yield"
# ---------------------------------------------------------------------------


def _mock_run_warehouse_yield_model(
    zone_id: str,
    area_sqft: float,
    storage_type: str,
    target_tenant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    rent_per_sqft = 22.5 if "cold" not in storage_type.lower() else 38.0
    annual_gross_rent_cr = round((area_sqft * rent_per_sqft * 12) / 1e7, 2)
    capex_cr = round((area_sqft * 1650.0) / 1e7, 2)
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
            "Indore-Pithampur FMCG, e-commerce, and auto-spare regional distribution hub",
            "Proximity to AB Road (NH-52) and CONCOR ICD Tihi",
        ],
    }
    summary = {
        "zone_id": zone_id,
        "market_rent_inr_per_sqft_month": rent_per_sqft,
        "gross_rental_yield_pct": gross_yield_pct,
        "projected_irr_pct": card["projected_irr_pct"],
    }
    return card, summary


def run_warehouse_yield_model(
    zone_id: str,
    area_sqft: float,
    storage_type: str,
    target_tenant_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Model Grade-A industrial warehousing rental yield and IRR in MP corridors.

    Args:
        zone_id: Industrial zone identifier.
        area_sqft: Built-up warehouse area in square feet.
        storage_type: Storage specification (e.g., ``"Grade-A Ambient"``, ``"Cold Chain"``).
        target_tenant_type: Target lessee profile (e.g., ``"3PL / Auto OEM"``).

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "warehouse_yield",              # str (literal)
            "inputs": {
                "zone_id": str,
                "area_sqft": float,
                "storage_type": str,
                "target_tenant_type": str,
            },
            "market_rent_inr_per_sqft_month": float,
            "estimated_build_capex_cr": float,
            "annual_gross_rent_cr": float,
            "gross_rental_yield_pct": float,
            "projected_irr_pct": float,
            "occupancy_benchmark_pct": float,
            "demand_drivers": list[str],
        }
    """
    return _mock_run_warehouse_yield_model(
        zone_id, area_sqft, storage_type, target_tenant_type
    )


# ---------------------------------------------------------------------------
# 13. get_2036_readiness_score -> "future_readiness"
# ---------------------------------------------------------------------------


def _mock_get_2036_readiness_score(
    sector: str,
    construction_specs: dict[str, Any],
    energy_plan: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    card = {
        "kind": "future_readiness",
        "sector": sector,
        "overall_score": 84.0,
        "readiness_tier": "A - Future Resilient",
        "dimensions": [
            {
                "name": "Renewable & Open-Access Energy",
                "score": 86.0,
                "status": "Strong",
                "recommendation": "Add 30% rooftop solar + MP Green Energy Open Access wheeling to hedge 2030+ CBAM carbon tariffs.",
            },
            {
                "name": "Water Circularity & Rainwater Harvesting",
                "score": 82.0,
                "status": "Compliant",
                "recommendation": "Incorporate 100% roof rainwater recharge pit + greywater recycling for landscaping.",
            },
            {
                "name": "Automation & Industry 4.0 Readiness",
                "score": 85.0,
                "status": "Strong",
                "recommendation": "Provision 12m clear height PEB and fiber-ready OT/IT conduit trenches.",
            },
            {
                "name": "Climate & Heat-Stress Resilience (2036)",
                "score": 83.0,
                "status": "Compliant",
                "recommendation": "Specify cool-roof high-SRI coating for Dhar/Malwa summer peak (>45°C).",
            },
        ],
        "inputs_evaluated": {
            "construction_specs": construction_specs,
            "energy_plan": energy_plan,
        },
    }
    summary = {
        "sector": sector,
        "overall_score": card["overall_score"],
        "readiness_tier": card["readiness_tier"],
    }
    return card, summary


def get_2036_readiness_score(
    sector: str,
    construction_specs: dict[str, Any],
    energy_plan: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Score a proposed industrial facility on 2036 decarbonization, water, and tech readiness.

    Args:
        sector: Industry sector.
        construction_specs: Building and structural specs dictionary.
        energy_plan: Planned power mix, solar, and backup energy dictionary.

    Returns:
        Tuple ``(card_dict, summary_dict)``.

    ``card_dict`` schema:
        {
            "kind": "future_readiness",             # str (literal)
            "sector": str,
            "overall_score": float,                 # 0-100
            "readiness_tier": str,
            "dimensions": [
                {
                    "name": str,
                    "score": float,
                    "status": str,
                    "recommendation": str,
                }
            ],
            "inputs_evaluated": {
                "construction_specs": dict[str, Any],
                "energy_plan": dict[str, Any],
            },
        }
    """
    return _mock_get_2036_readiness_score(sector, construction_specs, energy_plan)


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
]
