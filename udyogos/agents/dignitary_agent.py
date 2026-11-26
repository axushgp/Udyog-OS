"""Dignitary Intelligence sub-agent for UDYOG-OS.

Filters data/mp/dignitaries.toml, runs parallel Tavily searches via udyogos/live.py
(with static-only fallback when TAVILY_API_KEY is unset or times out at 8s),
synthesizes 3 specific strategic rationale bullets via the configured LLM, and ranks top 3.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from ..data_loader import get_mp_data
from ..live import asearch_tavily, is_tavily_configured
from ..llm import LLMError, complete_text, is_llm_configured

log = logging.getLogger("udyogos.agents.dignitary")

_FALLBACK_DIGNITARIES: list[dict[str, Any]] = [
    {
        "id": "mp-cm-industry",
        "name": "Hon. Chief Minister / Industrial Policy & Investment Promotion Chair",
        "designation": "Chief Minister & Chair, Cabinet Committee on Investment Promotion (CCIP)",
        "party": "State Government",
        "constituency": "Madhya Pradesh (State-Level)",
        "photo_url": "",
        "sector_tags": ["Auto Components", "Pharmaceuticals", "Textiles", "Food Processing", "Warehousing", "EV"],
        "key_connections": ["Invest MP", "MPIDC", "Cabinet Committee on Investment Promotion"],
        "recent_actions": ["Regional Industry Conclaves across MP corridors", "MP Industrial Promotion Policy 2025 amendments"],
        "invite_rationale": [
            "Chairs Cabinet Committee on Investment Promotion for Mega/Large custom incentive packages.",
            "Provides high-visibility state backing for Bhoomi Pujan and anchor supply-chain MoUs.",
            "Aligns state-level infrastructure commitments (power feeder, water, approach roads).",
        ],
        "relevant_districts": ["Dhar", "Indore", "Bhopal", "Raisen", "Ujjain", "Bhind", "Narmadapuram", "Jabalpur"],
    },
    {
        "id": "md-mpidc-bhopal",
        "name": "Managing Director, MPIDC",
        "designation": "Managing Director, MP Industrial Development Corporation (MPIDC)",
        "party": "IAS / Institutional",
        "constituency": "Bhopal (State-Level)",
        "photo_url": "",
        "sector_tags": ["Auto Components", "Pharmaceuticals", "Textiles", "Food Processing", "Warehousing", "Manufacturing"],
        "key_connections": ["Invest MP Single Window", "MPIDC Regional Offices", "MPPCB"],
        "recent_actions": ["Fast-track e-allotment in Pithampur Sector III & Smart Industrial Parks"],
        "invite_rationale": [
            "Nodal executive authority for MPIDC land allotment, lease deeds, and Invest MP CAF clearances.",
            "Direct escalation point for 33 kV power bay, Narmada bulk water, and CETP connectivity.",
            "Coordinates IPA subsidy disbursement schedules and Regional Industry Conclave slots.",
        ],
        "relevant_districts": ["Dhar", "Indore", "Bhopal", "Raisen", "Ujjain", "Bhind", "Gwalior", "Jabalpur"],
    },
    {
        "id": "collector-district",
        "name": "District Collector & Magistrate",
        "designation": "District Collector & Chair, District Trade & Industries Centre (DTIC)",
        "party": "IAS / District Administration",
        "constituency": "District-Level",
        "photo_url": "",
        "sector_tags": ["Auto Components", "Pharmaceuticals", "Food Processing", "Warehousing", "MSME"],
        "key_connections": ["DTIC", "Revenue Department", "Gram Panchayats", "District Police"],
        "recent_actions": ["District-level single-window facilitation & local skill-apprenticeship drives"],
        "invite_rationale": [
            "Oversees local revenue, land-use conversion (if non-MPIDC), and law-and-order coordination.",
            "Facilitates smooth community/panchayat onboarding and ITI local-employment tie-ups.",
            "Chairs district-level MSME/DTIC subsidy verification and utility right-of-way clearances.",
        ],
        "relevant_districts": ["Dhar", "Indore", "Bhopal", "Raisen", "Ujjain", "Bhind", "Narmadapuram"],
    },
    {
        "id": "pithampur-association",
        "name": "President, Pithampur Audyogik Sangathan",
        "designation": "President, Regional Industrial Association",
        "party": "Industry Body",
        "constituency": "Pithampur / Dhar-Indore",
        "photo_url": "",
        "sector_tags": ["Auto Components", "EV", "Pharmaceuticals", "Engineering"],
        "key_connections": ["NATRAX", "IGTR Indore", "MPIDC Indore", "Local OEMs"],
        "recent_actions": ["Shared CETP & effluent compliance coordination", "Workforce & ITI training MoUs"],
        "invite_rationale": [
            "Accelerates local vendor, transporter, and CETP onboarding in the Dhar-Indore belt.",
            "Provides peer benchmarking on labor norms, shift timings, and local wage standards.",
            "Connects plant leadership with anchor OEM procurement teams in Pithampur.",
        ],
        "relevant_districts": ["Dhar", "Indore", "Dewas"],
    },
]


def _score_dignitary(d: dict[str, Any], district: str, sector: str, investment_tier: str) -> float:
    score = 50.0
    d_lower = district.strip().lower()
    s_lower = sector.strip().lower()
    tier_lower = investment_tier.strip().lower()

    districts = [str(x).lower() for x in d.get("relevant_districts") or []]
    sectors = [str(x).lower() for x in d.get("sector_tags") or []]

    if d_lower and any(d_lower in dist or dist in d_lower for dist in districts):
        score += 25.0
    if any("state" in dist or "madhya pradesh" in dist for dist in districts):
        score += 10.0

    if s_lower and any(s_lower in sec or sec in s_lower for sec in sectors):
        score += 18.0
    elif not sectors:
        score += 6.0

    desig = str(d.get("designation") or "").lower()
    if tier_lower in {"mega", "large"} and any(k in desig for k in ("chief minister", "minister", "managing director", "cabinet")):
        score += 12.0
    elif tier_lower == "msme" and any(k in desig for k in ("collector", "dtic", "association", "regional")):
        score += 10.0

    return round(score, 1)


async def _gather_tavily_context(
    candidates: list[dict[str, Any]],
    district: str,
    sector: str,
) -> dict[str, list[dict[str, Any]]]:
    if not is_tavily_configured():
        return {}

    async def _fetch_one(d: dict[str, Any]) -> tuple[str, list[dict[str, Any]]]:
        did = str(d.get("id") or d.get("name") or "")
        q = f"{d.get('name', '')} {district} {sector} Madhya Pradesh industry 2025 2026".strip()
        res = await asearch_tavily(q, max_results=2, search_depth="basic", timeout=8)
        return did, res.get("results") or []

    pairs = await asyncio.gather(*(_fetch_one(c) for c in candidates), return_exceptions=True)
    out: dict[str, list[dict[str, Any]]] = {}
    for item in pairs:
        if isinstance(item, tuple):
            out[item[0]] = item[1]
    return out


def _run_async(coro: Any) -> Any:
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _synthesize_batch_llm(
    candidates: list[dict[str, Any]],
    tavily_hits: dict[str, list[dict[str, Any]]],
    district: str,
    sector: str,
    investment_tier: str,
) -> dict[str, list[str]]:
    if not is_llm_configured() or not candidates:
        return {}
    system = (
        "You are an MP industrial investment protocol advisor. "
        "For each dignitary, write EXACTLY 3 concise, specific strategic rationale bullets (each <= 20 words) "
        "explaining why to invite them for a factory/warehouse inauguration, citing portfolios, recent actions, or live news. "
        "Return ONLY valid JSON mapping each dignitary `id` to a list of 3 strings."
    )
    payload = {
        "project": {"district": district, "sector": sector, "tier": investment_tier},
        "dignitaries": [
            {
                "id": str(d.get("id") or d.get("name") or f"dig-{i}"),
                "name": d.get("name"),
                "designation": d.get("designation"),
                "key_connections": (d.get("key_connections") or [])[:3],
                "recent_actions": (d.get("recent_actions") or [])[:2],
                "live_news": [s.get("snippet", "")[:160] for s in tavily_hits.get(str(d.get("id") or d.get("name") or ""), [])[:2]],
            }
            for i, d in enumerate(candidates, 1)
        ],
    }
    try:
        raw = complete_text(system, json.dumps(payload, ensure_ascii=False), timeout=12, max_tokens=550)
        match = re.search(r"\{[\s\S]*\}", raw)
        if not match:
            return {}
        parsed = json.loads(match.group(0))
        out: dict[str, list[str]] = {}
        if isinstance(parsed, dict):
            for k, v in parsed.items():
                if isinstance(v, list):
                    bullets = [str(b).strip() for b in v if str(b).strip()][:3]
                    if len(bullets) == 3:
                        out[str(k)] = bullets
        return out
    except (LLMError, ValueError, TypeError) as exc:
        log.debug("LLM dignitary batch synthesis fallback: %s", exc)
    return {}


def analyze_dignitaries(
    district: str,
    sector: str,
    investment_tier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run the Dignitary Intelligence workflow and return (card_dict, summary_dict)."""
    cache = get_mp_data()
    pool = cache.dignitaries if cache.dignitaries else _FALLBACK_DIGNITARIES
    data_source = "data/mp/dignitaries.toml" if cache.dignitaries else "static_fallback"

    scored = sorted(
        pool,
        key=lambda d: _score_dignitary(d, district, sector, investment_tier),
        reverse=True,
    )
    top_3 = scored[:3]

    tavily_hits = _run_async(_gather_tavily_context(top_3, district, sector))
    live_enriched = any(bool(v) for v in tavily_hits.values())
    llm_bullets_map = _synthesize_batch_llm(top_3, tavily_hits, district, sector, investment_tier)

    ranked: list[dict[str, Any]] = []
    for idx, d in enumerate(top_3, start=1):
        did = str(d.get("id") or d.get("name") or f"dig-{idx}")
        snippets = tavily_hits.get(did, [])
        base_score = _score_dignitary(d, district, sector, investment_tier)
        if snippets:
            base_score = min(99.0, round(base_score + 4.0, 1))

        bullets = llm_bullets_map.get(did)
        if not bullets:
            static_bullets = [str(b).strip() for b in (d.get("invite_rationale") or []) if str(b).strip()]
            bullets = static_bullets[:3] if len(static_bullets) >= 3 else [
                f"Direct institutional alignment for {sector} investments in {district}.",
                f"Key decision-maker within {d.get('designation', 'MP industrial ecosystem')}.",
                f"Supports {investment_tier}-tier facilitation and stakeholder coordination.",
            ]

        ranked.append(
            {
                "rank": idx,
                "id": did,
                "name": str(d.get("name") or ""),
                "designation": str(d.get("designation") or ""),
                "party": str(d.get("party") or ""),
                "constituency": str(d.get("constituency") or ""),
                "relevance_score": base_score,
                "invite_rationale": bullets,
                "live_sources": [s.get("url") for s in snippets if s.get("url")][:2],
            }
        )

    key_stakeholders = [
        {
            "role": f"{r['name']} — {r['designation']}".strip(" —"),
            "relevance": r["invite_rationale"][0],
            "engagement_protocol": " | ".join(r["invite_rationale"]),
        }
        for r in ranked
    ]

    forum = (
        "MP Cabinet Committee on Investment Promotion (CCIP) / Invest MP Desk"
        if investment_tier.strip().lower() in {"mega", "large"}
        else "MP Regional Industry Conclave / DTIC-MPIDC Facilitation Desk"
    )

    card: dict[str, Any] = {
        "kind": "dignitary_protocol",
        "context": {
            "district": district,
            "sector": sector,
            "investment_tier": investment_tier,
        },
        "recommended_forum": forum,
        "key_stakeholders": key_stakeholders,
        "ranked_dignitaries": ranked,
        "protocol_checklist": [
            f"Prepare bilingual (English/Hindi) 1-page Investment Fact Sheet for {district} ({sector}).",
            "Coordinate Bhoomi Pujan / Foundation Stone dates with MPIDC Regional Office 21 days in advance.",
            "Include local CSR & MP ITI apprenticeship commitment in the investor brief.",
        ],
        "meta": {
            "data_source": data_source,
            "tavily_live_enriched": live_enriched,
            "llm_synthesized": is_llm_configured(),
        },
    }

    summary: dict[str, Any] = {
        "district": district,
        "recommended_forum": forum,
        "stakeholder_count": len(key_stakeholders),
        "top_dignitary": ranked[0]["name"] if ranked else "",
        "tavily_live_enriched": live_enriched,
    }
    return card, summary
