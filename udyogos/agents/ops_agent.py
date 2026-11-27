"""Operations & Finance sub-agent for UDYOG-OS.

Provides TallyPrime XML master export, TReDS vs. CC/OD working capital simulation,
live MP regulatory radar scanning, and Hinglish/English shop-floor voice triage.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Final
from xml.sax.saxutils import escape, quoteattr

from ..live import is_tavily_configured, safe_search_tavily

_HIGH_KEYWORDS: Final[tuple[str, ...]] = (
    "garam",
    "overheat",
    "motor",
    "boiler",
    "leak",
    "reject",
    "break",
    "breakdown",
    "shutdown",
    "trip",
    "smoke",
    "fire",
    "spark",
    "aag",
    "fault",
    "band",
)

_MEDIUM_KEYWORDS: Final[tuple[str, ...]] = (
    "slow",
    "delay",
    "drop",
    "check",
    "noise",
    "awaz",
    "vibrat",
    "flush",
    "filter",
    "temp",
    "jam",
    "calibrat",
    "dheema",
)

_EQUIPMENT_PATTERNS: Final[tuple[tuple[str, str], ...]] = (
    (r"\bblister\b", "Blister Packaging"),
    (r"\bcnc\b", "CNC Machining"),
    (r"\bboiler\b", "Boiler"),
    (r"\betp\b", "ETP / Effluent"),
    (r"\bahu\b", "Cleanroom AHU"),
    (r"\bcompressor\b", "Air Compressor"),
    (r"\bmotor\b", "Drive Motor"),
    (r"\bchiller\b", "Process Chiller"),
    (r"\bpress\b", "Press Shop"),
)


def _xml_text(val: Any) -> str:
    return escape(str(val if val is not None else ""))


def build_tally_xml(ws: dict[str, Any]) -> str:
    """Build valid UTF-8 TallyPrime Import XML with Ledger Masters and StockItem."""
    company_name = _xml_text(ws.get("name") or "UDYOG-OS Industrial Unit")
    sector = str(ws.get("sector") or "Manufacturing").strip()
    district = _xml_text(ws.get("district") or "Dhar")
    zone_id = _xml_text(ws.get("zone_id") or "pithampur-sector-1-2-3")
    capex_cr = float(ws.get("capex_cr") or 10.0)
    acres = float(ws.get("acres") or 3.0)
    nic_code = _xml_text(ws.get("nic_code") or "29301")

    stock_item_name = f"Finished Product - {sector}"
    base_unit = "Kg" if any(k in sector.lower() for k in ("chemical", "food", "api", "pharma", "textile")) else "Nos"

    ledgers = [
        {
            "name": "Plant & Machinery CapEx",
            "parent": "Fixed Assets",
            "note": f"Authorized CapEx INR {capex_cr:.2f} Cr | NIC {nic_code}",
            "gst_applicable": "Applicable",
        },
        {
            "name": "MPIDC Leasehold Land",
            "parent": "Fixed Assets",
            "note": f"Zone {zone_id} ({district}) | {acres:.2f} Acres",
            "gst_applicable": "Not Applicable",
        },
        {
            "name": "Input CGST/SGST Capital Goods",
            "parent": "Duties & Taxes",
            "note": "GST Input Tax Credit on Capital Goods",
            "gst_applicable": "Applicable",
        },
    ]

    ledger_blocks = []
    for lgr in ledgers:
        l_name_attr = quoteattr(lgr["name"])
        l_name_txt = _xml_text(lgr["name"])
        l_parent = _xml_text(lgr["parent"])
        l_note = _xml_text(lgr["note"])
        l_gst = _xml_text(lgr["gst_applicable"])
        ledger_blocks.append(
            f"""        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME={l_name_attr} ACTION="Create">
            <NAME.LIST>
              <NAME>{l_name_txt}</NAME>
            </NAME.LIST>
            <PARENT>{l_parent}</PARENT>
            <ISBILLWISEON>No</ISBILLWISEON>
            <AFFECTSSTOCK>No</AFFECTSSTOCK>
            <GSTAPPLICABLE>{l_gst}</GSTAPPLICABLE>
            <NARRATION>{l_note}</NARRATION>
          </LEDGER>
        </TALLYMESSAGE>"""
        )

    stock_attr = quoteattr(stock_item_name)
    stock_txt = _xml_text(stock_item_name)
    unit_txt = _xml_text(base_unit)

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>{company_name}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <UNIT NAME={quoteattr(base_unit)} ACTION="Create">
            <NAME>{unit_txt}</NAME>
            <ISSIMPLEUNIT>Yes</ISSIMPLEUNIT>
          </UNIT>
        </TALLYMESSAGE>
{chr(10).join(ledger_blocks)}
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <STOCKITEM NAME={stock_attr} ACTION="Create">
            <NAME.LIST>
              <NAME>{stock_txt}</NAME>
            </NAME.LIST>
            <PARENT>Primary</PARENT>
            <BASEUNITS>{unit_txt}</BASEUNITS>
            <GSTAPPLICABLE>Applicable</GSTAPPLICABLE>
          </STOCKITEM>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>
"""


def tally_preview_payload(ws: dict[str, Any]) -> dict[str, Any]:
    """Return Tally XML preview plus desktop import and localhost:9000 push instructions."""
    xml_str = build_tally_xml(ws)
    sector = str(ws.get("sector") or "Manufacturing")
    return {
        "workspace_id": str(ws.get("id") or ""),
        "xml_preview": xml_str,
        "localhost_endpoint": "http://localhost:9000",
        "instructions": [
            "Desktop XML Import: Download tally.xml and import in TallyPrime via Gateway of Tally -> Import -> Masters (XML).",
            "Localhost Push: With TallyPrime XML Server enabled on port 9000, POST this UTF-8 XML payload to http://localhost:9000 from your local bridge.",
        ],
        "masters_included": [
            "Ledger: Plant & Machinery CapEx (Fixed Assets)",
            "Ledger: MPIDC Leasehold Land (Fixed Assets)",
            "Ledger: Input CGST/SGST Capital Goods (Duties & Taxes)",
            f"StockItem: Finished Product - {sector}",
        ],
    }


def simulate_treds_cashflow(
    capex_cr: float,
    annual_revenue_cr: float,
    receivable_days: int = 60,
    msme_share_pct: float = 70.0,
    cc_rate_pct: float = 11.5,
    treds_rate_pct: float = 8.2,
) -> dict[str, Any]:
    """Simulate working capital freed and interest saved via TReDS T+1 vs bank CC/OD."""
    capex = max(float(capex_cr), 0.1)
    revenue = max(float(annual_revenue_cr), 0.1)
    days = max(int(receivable_days), 1)
    msme_share = min(max(float(msme_share_pct), 0.0), 100.0)
    cc_rate = max(float(cc_rate_pct), 0.0)
    treds_rate = max(float(treds_rate_pct), 0.0)

    total_portfolio_cr = round(revenue * (days / 365.0), 3)
    eligible_annual_sales_cr = round(revenue * (msme_share / 100.0), 2)
    eligible_receivables_cr = round(total_portfolio_cr * (msme_share / 100.0), 3)

    # TReDS settles at T+1 day vs waiting full receivable_days.
    freed_days = max(days - 1, 0)
    wc_freed_cr = round(eligible_receivables_cr * (freed_days / days), 3)
    wc_freed_lakhs = round(wc_freed_cr * 100.0, 2)

    cc_interest_lakhs = round(eligible_receivables_cr * (cc_rate / 100.0) * 100.0, 2)
    treds_cost_lakhs = round((eligible_annual_sales_cr * (freed_days / 365.0)) * (treds_rate / 100.0) * 100.0, 2)
    net_saved_lakhs = round(cc_interest_lakhs - treds_cost_lakhs, 2)
    spread_bps = round((cc_rate - treds_rate) * 100)
    sec_note = (
        f"Income Tax Sec 43B(h) disallows overdue Micro/Small supplier payables beyond 45 days. "
        f"Routing {msme_share:.0f}% MSME invoices via TReDS T+1 keeps 45-day cycle 100% compliant "
        f"while unlocking INR {wc_freed_lakhs:.1f} L working capital and saving INR {net_saved_lakhs:.1f} L/yr."
    )

    return {
        "capex_cr": round(capex, 2),
        "annual_revenue_cr": round(revenue, 2),
        "receivable_days": days,
        "msme_share_pct": round(msme_share, 1),
        "cc_rate_pct": round(cc_rate, 2),
        "bank_cc_rate_pct": round(cc_rate, 2),
        "treds_rate_pct": round(treds_rate, 2),
        "total_receivables_portfolio_cr": total_portfolio_cr,
        "working_capital_locked_cr": total_portfolio_cr,
        "eligible_annual_sales_cr": eligible_annual_sales_cr,
        "treds_eligible_receivables_cr": eligible_receivables_cr,
        "working_capital_freed_cr": wc_freed_cr,
        "cash_freed_cr": wc_freed_cr,
        "working_capital_freed_lakhs": wc_freed_lakhs,
        "cc_interest_cost_lakhs": cc_interest_lakhs,
        "annual_interest_cc_lakhs": cc_interest_lakhs,
        "treds_discounting_cost_lakhs": treds_cost_lakhs,
        "annual_interest_treds_lakhs": treds_cost_lakhs,
        "net_annual_interest_saved_lakhs": net_saved_lakhs,
        "annual_interest_saved_lakhs": net_saved_lakhs,
        "rate_spread_pct": round(cc_rate - treds_rate, 2),
        "rate_spread_bps": spread_bps,
        "settlement_cycle": "T+1 Working Day (RBI-regulated RXIL / M1xchange / Invoicemart)",
        "sec_43bh_note": sec_note,
        "platforms": ["RXIL", "M1xchange", "Invoicemart"],
        "eligible_platforms": ["RXIL", "M1xchange", "Invoicemart"],
        "notes": [sec_note],
    }


def scan_regulatory_radar(sector: str, district: str, nic_code: str) -> dict[str, Any]:
    """Scan live MP policy/circular news via Tavily with static regulatory reminders."""
    alerts: list[dict[str, Any]] = []
    live_enabled = False
    live_cached = False

    if is_tavily_configured():
        query = f"MPIDC Invest MP MPPCB circular subsidy {sector} Madhya Pradesh 2025 2026".strip()
        res = safe_search_tavily(query, max_results=4)
        live_enabled = bool(res.get("available"))
        live_cached = bool(res.get("cached"))
        for hit in res.get("results") or []:
            title = str(hit.get("title") or "MP Policy Update")
            url = str(hit.get("url") or "")
            snip = str(hit.get("snippet") or "")[:240]
            alerts.append(
                {
                    "title": title,
                    "authority": "Live Web / Invest MP / MPPCB",
                    "source": "Live Web (Tavily)",
                    "severity": "Info",
                    "summary": snip,
                    "snippet": snip,
                    "source_url": url,
                    "url": url,
                    "is_live": True,
                }
            )

    static_reminders = [
        {
            "title": f"MPIPP 2023-28 Capital & Sector Subsidy Claim Window ({district})",
            "authority": "MPIDC / Invest MP",
            "source": "MPIDC Policy Schedule",
            "severity": "Action",
            "summary": f"Track annual Investment Promotion Assistance (IPA) claim filing post-commercial production for {sector} (NIC {nic_code or '29301'}).",
            "snippet": f"Track annual Investment Promotion Assistance (IPA) claim filing post-commercial production for {sector} (NIC {nic_code or '29301'}).",
            "source_url": "https://invest.mp.gov.in",
            "url": "https://invest.mp.gov.in",
            "is_live": False,
        },
        {
            "title": "MPPCB XGN Annual Environment Statement (Form V) & Hazardous Manifest",
            "authority": "MPPCB",
            "source": "MPPCB XGN Calendar",
            "severity": "Compliance",
            "summary": "File Form V before Sep 30 and Form 4 hazardous/e-waste manifest before Jun 30 on MPPCB XGN portal.",
            "snippet": "File Form V before Sep 30 and Form 4 hazardous/e-waste manifest before Jun 30 on MPPCB XGN portal.",
            "source_url": "https://mppcb.mp.gov.in",
            "url": "https://mppcb.mp.gov.in",
            "is_live": False,
        },
        {
            "title": "Income Tax Sec 43B(h) 45-Day MSME Vendor Settlement Audit",
            "authority": "Ministry of MSME / Income Tax",
            "source": "MSME Samadhaan",
            "severity": "Finance",
            "summary": "Verify Udyam Micro/Small creditor aging stays under 45 days (use TReDS discounting to avoid tax disallowance).",
            "snippet": "Verify Udyam Micro/Small creditor aging stays under 45 days (use TReDS discounting to avoid tax disallowance).",
            "source_url": "https://samadhaan.msme.gov.in",
            "url": "https://samadhaan.msme.gov.in",
            "is_live": False,
        },
        {
            "title": "MP Green Energy Open Access & Rooftop Net-Metering Tariff Check",
            "authority": "MPERC / MPPKVVCL",
            "source": "MPERC Tariff Order",
            "severity": "Advisory",
            "summary": "Review contracted demand >= 100 kW solar open-access wheeling eligibility to cut HT energy cost and CBAM exposure.",
            "snippet": "Review contracted demand >= 100 kW solar open-access wheeling eligibility to cut HT energy cost and CBAM exposure.",
            "source_url": "https://mperc.in",
            "url": "https://mperc.in",
            "is_live": False,
        },
    ]
    alerts.extend(static_reminders)

    return {
        "sector": sector,
        "district": district,
        "nic_code": nic_code,
        "live_enabled": live_enabled,
        "tavily_live": live_enabled,
        "live_cached": live_cached,
        "count": len(alerts),
        "updates": alerts,
        "alerts": alerts,
        "summary": (
            f"Scanned MPIDC, MPPCB XGN & MSME circulars for {sector} in {district} "
            f"({'live web results included' if live_enabled else 'policy digest'})."
        ),
        "scanned_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
    }


def parse_shop_floor_log(transcript: str, sector: str) -> dict[str, Any]:
    """Deterministic Hinglish/English triage for shop-floor shift logs and incidents."""
    raw = (transcript or "").strip()
    low = raw.lower()

    high_hits = [kw for kw in _HIGH_KEYWORDS if kw in low]
    med_hits = [kw for kw in _MEDIUM_KEYWORDS if kw in low]

    if high_hits:
        severity = "High"
    elif med_hits:
        severity = "Medium"
    else:
        severity = "Low"

    equip_label = ""
    for pattern, label in _EQUIPMENT_PATTERNS:
        if re.search(pattern, low):
            equip_label = label
            break

    line_m = re.search(r"\bline\s*[-#]?\s*([1-9])\b", low)
    if equip_label and line_m:
        line_name = f"{equip_label} Line {line_m.group(1)}"
    elif line_m:
        line_name = f"Line {line_m.group(1)}"
    elif equip_label:
        line_name = f"{equip_label} Unit"
    else:
        line_name = "General Line"

    if "boiler" in low:
        action_item = "Inspect steam pressure gauge, low-water cutoff, and safety relief valve; escalate to IBR boiler supervisor."
    elif "etp" in low or "leak" in low:
        action_item = "Isolate affected valve, divert flow to equalization tank, and log OCEMS reading for MPPCB compliance."
    elif "ahu" in low or "chiller" in low or "filter" in low:
        action_item = "Flush chilled-water strainer, inspect AHU belt/HEPA delta-P, and verify cleanroom temperature hold."
    elif "motor" in low or "garam" in low or "overheat" in low:
        action_item = "Check motor current draw, bearing temperature, and cooling fan clearance; schedule thermal scan before next shift."
    elif "cnc" in low or "reject" in low:
        action_item = "Pause batch for first-article dimensional check, inspect tool wear offset, and quarantine suspect lot."
    elif severity == "High":
        action_item = f"Immediate maintenance lockout-tagout check on {line_name} and notify {sector} shift engineer."
    elif severity == "Medium":
        action_item = f"Inspect {line_name} during scheduled changeover and log calibration/pressure parameters."
    else:
        action_item = f"Log routine shift observation for {line_name}; continue standard preventive maintenance."

    return {
        "line_name": line_name,
        "severity": severity,
        "transcript": raw,
        "action_item": action_item,
        "sector": sector,
        "keywords_matched": high_hits or med_hits,
    }
