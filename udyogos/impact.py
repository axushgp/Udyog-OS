"""Impact Receipt synthesis for UDYOG-OS plant workspaces.

Builds a strictly grounded, source-cited proof-of-value summary (money captured,
statutory days saved via parallel DAG routing, bankability ratios, and clearly
labelled conservative assumptions) strictly from real existing analysis fields.
Pure synchronous Python: never performs network calls and never raises on partial data.
"""

from __future__ import annotations

from typing import Any

from .agents import dpr_agent
from .data_loader import get_mp_data


def _to_float(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None
    if num != num:  # NaN guard
        return None
    return num


def _to_int(val: Any) -> int | None:
    num = _to_float(val)
    if num is None:
        return None
    return int(round(num))


def _unwrap_analysis(workspace_analysis: Any) -> dict[str, Any]:
    if not isinstance(workspace_analysis, dict):
        return {}
    snap = workspace_analysis.get("snapshot")
    if isinstance(snap, dict) and snap:
        return snap
    return workspace_analysis


def _pick_dict(root: dict[str, Any], *keys: str) -> dict[str, Any]:
    for k in keys:
        val = root.get(k)
        if isinstance(val, dict):
            return val
    return {}


def build_impact_receipt(workspace_analysis: dict[str, Any]) -> dict[str, Any]:
    """Build a verified Impact Receipt dict from an analyzed workspace or snapshot dict."""
    try:
        analysis = _unwrap_analysis(workspace_analysis)
        summaries = _pick_dict(analysis, "summaries")

        subsidy_card = _pick_dict(analysis, "subsidy_breakdown", "subsidies")
        subsidy_sum = _pick_dict(summaries, "subsidies")
        arbitrage_card = _pick_dict(analysis, "arbitrage_debate", "arbitrage")
        clearance_card = _pick_dict(analysis, "clearance_pipeline", "clearances")
        clearance_sum = _pick_dict(summaries, "clearances")
        dpr_card = _pick_dict(analysis, "dpr_ready", "dpr")
        dpr_sum = _pick_dict(summaries, "dpr")
        dpr_highlights = _pick_dict(dpr_card, "financial_highlights")
        readiness_card = _pick_dict(analysis, "future_readiness", "readiness")

        # 1. Subsidy captured (from calculate_subsidies real fields)
        subsidy_cr_raw = _to_float(
            subsidy_card.get("total_incentive_cr")
            if subsidy_card.get("total_incentive_cr") is not None
            else subsidy_sum.get("total_incentive_cr")
        )
        subsidy_cr = round(subsidy_cr_raw, 2) if subsidy_cr_raw is not None else None

        # 2. Subsidy left on the table if unoptimized across evaluated MP arbitrage candidates
        subsidy_missed: float | None = None
        candidates = arbitrage_card.get("candidates")
        if isinstance(candidates, list) and len(candidates) >= 2:
            cand_incentives = [
                inc for inc in (_to_float(c.get("incentive_5yr_cr")) for c in candidates if isinstance(c, dict))
                if inc is not None
            ]
            if len(cand_incentives) >= 2:
                max_inc = max(cand_incentives)
                min_inc = min(cand_incentives)
                ref = subsidy_cr if subsidy_cr is not None else max_inc
                if max_inc > ref:
                    subsidy_missed = round(max_inc - ref, 2)
                elif ref > min_inc:
                    subsidy_missed = round(ref - min_inc, 2)

        # 3. Statutory clearance days saved (critical path vs sequential sum from get_clearance_pipeline)
        days_parallel = _to_int(
            clearance_card.get("critical_path_days")
            if clearance_card.get("critical_path_days") is not None
            else clearance_sum.get("critical_path_days")
        )
        days_sequential = _to_int(
            clearance_card.get("total_estimated_days")
            if clearance_card.get("total_estimated_days") is not None
            else clearance_sum.get("total_estimated_days")
        )
        days_saved: int | None = None
        if days_parallel is not None and days_sequential is not None:
            days_saved = max(0, days_sequential - days_parallel)

        # 4. DPR bankability ratios (from compile_dpr_report real fields)
        irr_raw = _to_float(
            dpr_highlights.get("project_irr_pct")
            if dpr_highlights.get("project_irr_pct") is not None
            else dpr_sum.get("project_irr_pct")
        )
        irr_pct = round(irr_raw, 2) if irr_raw is not None else None

        dscr_raw = _to_float(
            dpr_highlights.get("average_dscr")
            if dpr_highlights.get("average_dscr") is not None
            else dpr_sum.get("average_dscr")
        )
        avg_dscr = round(dscr_raw, 2) if dscr_raw is not None else None

        bank_raw = _to_float(
            dpr_card.get("bankability_score")
            if dpr_card.get("bankability_score") is not None
            else dpr_highlights.get("bankability_score", dpr_sum.get("bankability_score"))
        )
        bankability_score = round(bank_raw, 1) if bank_raw is not None else None

        # 5. Readiness score (strictly optional: only populated when get_2036_readiness_score card exists)
        readiness_raw = _to_float(readiness_card.get("overall_score"))
        readiness_score = round(readiness_raw, 1) if readiness_raw is not None else None

        # 6. Clearly labelled conservative estimates (assumptions, never presented as verified facts)
        estimates: list[dict[str, Any]] = []
        if dpr_card or subsidy_cr is not None:
            estimates.append(
                {
                    "label": "External DPR & Multi-Portal CAF Prep Avoided",
                    "low": 2.5,
                    "high": 5.0,
                    "unit": "INR Lakhs",
                    "assumption": (
                        "Conservative range assuming outsourced TEV/DPR consulting and initial "
                        "Invest MP / MPPCB XGN / MPIDC application filing fees of INR 2.5-5.0 Lakh."
                    ),
                }
            )
        if days_saved is not None and days_saved > 0:
            est_low_mo = round(max(0.5, days_saved / 45.0), 1)
            est_high_mo = round(max(est_low_mo + 0.5, days_saved / 30.0), 1)
            span_str = f"{est_low_mo:g}-{est_high_mo:g}"
            estimates.append(
                {
                    "label": "Mobilization Schedule Compression",
                    "low": est_low_mo,
                    "high": est_high_mo,
                    "unit": "Months",
                    "assumption": (
                        f"Assumes parallel Track A/B/C filing within Lok Seva SLAs; "
                        f"{days_saved} days saved \u2248 {span_str} months."
                    ),
                }
            )

        # 7. Verifiable data sources mapped to TOML policy metadata (not filesystem mtime)
        analyzed_raw = str(analysis.get("analyzed_at") or "").strip()
        analyzed_date = analyzed_raw[:10] if len(analyzed_raw) >= 10 else "2025-04-01"
        try:
            mp_data = get_mp_data()
            sub_meta = (mp_data.subsidies or {}).get("meta") or {}
            zones_meta = mp_data.zones_meta or {}
            clearances_meta = mp_data.clearances_meta or {}
            schemes_meta = (mp_data.central_schemes or {}).get("meta") or {}
        except Exception:
            sub_meta, zones_meta, clearances_meta, schemes_meta = {}, {}, {}, {}

        policy_source = str(
            subsidy_card.get("policy_framework")
            or sub_meta.get("policy_name")
            or "MP MSME Development Policy 2025 & IPP 2025"
        )
        policy_as_of = str(sub_meta.get("as_of") or sub_meta.get("effective_from") or "2025-02-24")
        zones_as_of = str(zones_meta.get("as_of") or "2025-04-01")
        clearances_as_of = str(clearances_meta.get("as_of") or "2025-04-01")
        schemes_as_of = str(schemes_meta.get("as_of") or "2025-04-01")

        sources: list[dict[str, str]] = []
        if subsidy_cr is not None:
            sources.append(
                {
                    "metric": "Subsidy identified (eligible) (₹ Cr)",
                    "source": policy_source,
                    "dataset": "data/mp/subsidies.toml",
                    "as_of": policy_as_of,
                }
            )
        if subsidy_missed is not None:
            sources.append(
                {
                    "metric": "Unoptimized District Subsidy Gap (₹ Cr)",
                    "source": f"{policy_source} vs. 3-District MPIDC Comparison",
                    "dataset": "data/mp/zones.toml + data/mp/subsidies.toml",
                    "as_of": max(zones_as_of, policy_as_of),
                }
            )
        if days_saved is not None and days_parallel is not None and days_sequential is not None:
            sources.append(
                {
                    "metric": "Statutory Clearance Days Saved",
                    "source": "MP Lok Seva Guarantee Act SLA & Invest MP Parallel Track A/B/C DAG",
                    "dataset": "data/mp/clearances.toml",
                    "as_of": clearances_as_of,
                }
            )
        if isinstance(analysis.get("scheme_matches"), dict) and analysis["scheme_matches"].get("eligible_schemes"):
            sources.append(
                {
                    "metric": "Central & MP Credit / CGTMSE Scheme Fit",
                    "source": "MSME S.O. 1364(E), CGTMSE Rs 10 Cr & SIDBI / Udyam Kranti Rules",
                    "dataset": "data/mp/central_schemes.toml",
                    "as_of": schemes_as_of,
                }
            )
        if irr_pct is not None or avg_dscr is not None or bankability_score is not None:
            util_pcts = "->".join(f"{int(round(u * 100))}%" for u in dpr_agent.DEFAULT_UTILIZATION_CURVE)
            de_ratio = f"{int(dpr_agent.DEFAULT_DEBT_RATIO * 100)}:{int(round((1 - dpr_agent.DEFAULT_DEBT_RATIO) * 100))}"
            dpr_assumptions_text = (
                f"Interest {dpr_agent.DEFAULT_INTEREST_RATE_PCT:.1f}% p.a., "
                f"Tenor {dpr_agent.DEFAULT_LOAN_TENURE_YEARS} yrs ({de_ratio} D/E), "
                f"EBITDA margin {dpr_agent.DEFAULT_EBITDA_MARGIN_PCT:.0f}%, "
                f"Growth via capacity ramp {util_pcts} at {dpr_agent.DEFAULT_ASSET_TURNOVER_X:.2f}x turnover "
                f"(0% annual escalation), Dep {dpr_agent.DEFAULT_DEPRECIATION_RATE * 100:.0f}% SLM, "
                f"Tax {dpr_agent.DEFAULT_TAX_RATE * 100:.2f}%"
            )
            sources.append(
                {
                    "metric": "IRR, Average DSCR & Bankability Score",
                    "source": dpr_assumptions_text,
                    "dataset": "DPR model assumptions",
                    "as_of": analyzed_date,
                }
            )
        if readiness_score is not None:
            sources.append(
                {
                    "metric": "2036 Green & Industrial Readiness Score",
                    "source": "UDYOG-OS 2036 Decarbonization, Water & Automation Rubric",
                    "dataset": "udyogos/mp_tools.py",
                    "as_of": analyzed_date,
                }
            )

        return {
            "subsidy_cr": subsidy_cr,
            "subsidy_missed_if_unoptimized_cr": subsidy_missed,
            "days_parallel": days_parallel,
            "days_sequential": days_sequential,
            "days_saved": days_saved,
            "irr_pct": irr_pct,
            "avg_dscr": avg_dscr,
            "bankability_score": bankability_score,
            "readiness_score": readiness_score,
            "estimates": estimates,
            "sources": sources,
        }
    except Exception:
        return {
            "subsidy_cr": None,
            "subsidy_missed_if_unoptimized_cr": None,
            "days_parallel": None,
            "days_sequential": None,
            "days_saved": None,
            "irr_pct": None,
            "avg_dscr": None,
            "bankability_score": None,
            "readiness_score": None,
            "estimates": [],
            "sources": [],
        }
