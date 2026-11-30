"""Dual-backend OS persistence kernel for UDYOG-OS (Supabase PostgreSQL primary, SQLite fallback).

Selects Supabase PostgREST (HTTPS port 443, IPv4-compatible across Render/cloud containers)
automatically when ``SUPABASE_URL`` and a server key (``SUPABASE_SERVICE_ROLE_KEY`` or
``SUPABASE_SECRET_KEY``) are configured and ``UDYOGOS_DB_PATH`` is not explicitly forcing
a local SQLite test file.
"""

from __future__ import annotations

import http.client
import json
import logging
import os
import sqlite3
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .llm import tls_context
from .paths import TAVILY_CACHE_DIR

log = logging.getLogger("udyogos.db")

_DB_LOCK = threading.Lock()
_INITIALIZED_PATH: str | None = None
_SUPABASE_SEEDED_URL: str | None = None


def _supabase_credentials() -> tuple[str, str]:
    """Return (supabase_url, service_role_or_secret_key) if configured and not overridden."""
    if os.getenv("UDYOGOS_DB_PATH", "").strip():
        return "", ""
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_SECRET_KEY", "").strip()
    )
    if url and key:
        return url, key
    return "", ""


def is_supabase_configured() -> bool:
    url, key = _supabase_credentials()
    return bool(url and key)


def db_backend() -> str:
    return "supabase" if is_supabase_configured() else "sqlite"


def db_path() -> Path:
    override = os.getenv("UDYOGOS_DB_PATH", "").strip()
    if override:
        return Path(override)
    candidate = TAVILY_CACHE_DIR.parent / "udyogos_os.sqlite"
    try:
        candidate.parent.mkdir(parents=True, exist_ok=True)
        return candidate
    except OSError:
        fallback = Path(tempfile.gettempdir()) / "udyogos_os" / "udyogos_os.sqlite"
        fallback.parent.mkdir(parents=True, exist_ok=True)
        return fallback


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False, timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        yield conn
        conn.commit()
    finally:
        conn.close()


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def default_compliance_schedule(cpcb_category: str, sector: str) -> list[dict[str, Any]]:
    cat = (cpcb_category or "Orange").strip().title()
    s_low = (sector or "").lower()
    items = [
        {"month_index": 1, "title": "MPPCB XGN Portal Annual Return / Environment Statement (Form V)", "authority": "MPPCB", "category": "Environment", "due_label": "Month 1 · Yearly Sep 30", "frequency": "Annual"},
        {"month_index": 2, "title": "Factory License Renewal & Form 22 Annual Return", "authority": "Directorate of Industrial Health & Safety (MP)", "category": "Labor & Safety", "due_label": "Month 2 · Yearly Jan 31", "frequency": "Annual"},
        {"month_index": 3, "title": "MPIDC Lease Ground Rent & Maintenance Fee Installment", "authority": "MPIDC Regional Office", "category": "Land & Lease", "due_label": "Month 3 · Quarterly", "frequency": "Quarterly"},
        {"month_index": 4, "title": "HT Electrical Safety Inspection & DG Stack Acoustic Test", "authority": "CEIG Bhopal / MPPCB Lab", "category": "Utilities", "due_label": "Month 4 · Half-Yearly", "frequency": "Half-Yearly"},
        {"month_index": 5, "title": "Fire NOC Drill & Hydrant Pressure Certification", "authority": "Urban Dev & Fire Authority", "category": "Safety", "due_label": "Month 5 · Annual", "frequency": "Annual"},
        {"month_index": 6, "title": "MPIPP Capital Subsidy Disbursement Claim Milestone Audit", "authority": "MPIDC / Invest MP", "category": "Subsidies", "due_label": "Month 6 · Annual Window", "frequency": "Annual"},
        {"month_index": 7, "title": "GST ITC Reconciliation (GSTR-2B / E-Way Bill Capital Goods)", "authority": "GSTN / Commercial Tax MP", "category": "Tax & Finance", "due_label": "Month 7 · Monthly 20th", "frequency": "Monthly"},
        {"month_index": 8, "title": "EPFO & ESIC Monthly ECR Compliance Filing", "authority": "EPFO / ESIC Indore", "category": "Labor & Safety", "due_label": "Month 8 · Monthly 15th", "frequency": "Monthly"},
        {"month_index": 9, "title": "Hazardous & E-Waste Form 4 Annual Manifest (TSDF Pithampur)", "authority": "MPPCB / TSDF", "category": "Environment", "due_label": "Month 9 · June 30", "frequency": "Annual"},
        {"month_index": 10, "title": "MSME Udyam & Samadhaan Receivable Aging Check (Sec 43B(h))", "authority": "Ministry of MSME / TReDS", "category": "Finance", "due_label": "Month 10 · Continuous 45-Day", "frequency": "Monthly"},
    ]
    if cat == "Red":
        items.append({"month_index": 11, "title": "OCEMS 24x7 Real-Time ZLD / Stack Calibration Verification", "authority": "CPCB / MPPCB", "category": "Environment", "due_label": "Month 11 · Quarterly", "frequency": "Quarterly"})
    if "pharma" in s_low or "food" in s_low:
        items.append({"month_index": 12, "title": "CDSCO Schedule-M / FSSAI Hygiene Stability Audit", "authority": "MP FDA / FSSAI", "category": "Sector License", "due_label": "Month 12 · Half-Yearly", "frequency": "Half-Yearly"})
    elif "warehouse" in s_low or "logistics" in s_low:
        items.append({"month_index": 12, "title": "WDRA / Cold-Chain Racking Load Audit & Forklift Safety", "authority": "WDRA / DISH", "category": "Warehouse Ops", "due_label": "Month 12 · Annual", "frequency": "Annual"})
    else:
        items.append({"month_index": 12, "title": "Boiler & Pressure Vessel Hydraulic Certificate Check (IBR)", "authority": "Chief Inspector of Boilers MP", "category": "Safety", "due_label": "Month 12 · Annual", "frequency": "Annual"})
    return items


# ---------------------------------------------------------------------------
# Supabase PostgREST transport (HTTPS port 443)
# ---------------------------------------------------------------------------


def _sb_request(
    method: str,
    table: str,
    *,
    query: str = "",
    body: Any = None,
    prefer: str = "return=representation",
) -> Any:
    url_base, key = _supabase_credentials()
    endpoint = f"{url_base}/rest/v1/{table}"
    if query:
        endpoint = f"{endpoint}?{query}"

    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Connection": "close",
        "User-Agent": "UDYOG-OS/0.2",
    }
    if prefer:
        headers["Prefer"] = prefer

    max_attempts = 3 if method.upper() in ("GET", "HEAD", "PATCH", "PUT") else 2
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        req = urllib.request.Request(endpoint, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=12, context=tls_context()) as resp:
                raw = resp.read().decode("utf-8").strip()
                return json.loads(raw) if raw else []
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:300]
            if exc.code in (502, 503, 504) and attempt + 1 < max_attempts:
                log.warning("Transient Supabase HTTP %s on %s %s (retry %s)", exc.code, method, table, attempt + 1)
                time.sleep(0.2 * (attempt + 1))
                last_exc = exc
                continue
            log.error("Supabase HTTP %s on %s %s: %s", exc.code, method, table, detail)
            raise RuntimeError(f"Supabase error HTTP {exc.code}: {detail}") from None
        except (urllib.error.URLError, http.client.HTTPException, OSError) as exc:
            last_exc = exc
            if attempt + 1 < max_attempts:
                log.warning("Transient Supabase socket error on %s %s (retry %s): %s", method, table, attempt + 1, exc)
                time.sleep(0.2 * (attempt + 1))
                continue
            log.error("Supabase transport error on %s %s: %s", method, table, exc)
            raise RuntimeError(f"Supabase network error: {exc}") from None
    raise RuntimeError(f"Supabase request failed: {last_exc}")


def _seed_payloads(now: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    workspaces = [
        {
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
            "plant_type": "Export Formulation & Blister Packaging Plant",
            "nic_code": "21002",
            "cpcb_category": "Orange",
            "status": "Clearances & DPR Ready",
        },
        {
            "id": "ws-auto-dewas",
            "name": "Deccan Auto Stamping & EV Brackets",
            "sector": "Auto Components",
            "district": "Dewas",
            "zone_id": "dewas-industrial-area",
            "acres": 3.0,
            "capex_cr": 8.0,
            "workers": 80,
            "raw_material_origin": "Pune",
            "customer_region": "Delhi NCR",
            "plant_type": "CNC & Press-Shop Tier-1 Auto Unit",
            "nic_code": "29301",
            "cpcb_category": "Orange",
            "status": "Site Arbitrage Active",
        },
    ]
    compliance: list[dict[str, Any]] = []
    for w in workspaces:
        for idx, t in enumerate(default_compliance_schedule(w["cpcb_category"], w["sector"])):
            compliance.append(
                {
                    "id": f"{w['id']}-comp-{idx+1}",
                    "workspace_id": w["id"],
                    "month_index": t["month_index"],
                    "title": t["title"],
                    "authority": t["authority"],
                    "category": t["category"],
                    "due_label": t["due_label"],
                    "frequency": t["frequency"],
                    "done": idx < 2,
                    "notes": "",
                }
            )
    rfqs = [
        {
            "id": "rfq-seed-1",
            "workspace_id": "ws-pharma-pithampur",
            "vendor_name": "Fabtech Technologies Cleanrooms Pvt. Ltd.",
            "category": "Cleanroom & Pharma HVAC",
            "source": "mp_catalog",
            "location": "Pithampur SEZ / Mumbai",
            "contact": "https://www.fabtechcleanrooms.com",
            "source_url": "https://www.fabtechcleanrooms.com",
            "cost_band": "INR 1.8 - 2.6 Cr (WHO-GMP Class C/D modular)",
            "lead_time_weeks": 14,
            "boq_summary": "ISO Class 8 modular cleanroom panels, AHU chillers & terminal HEPA (18,000 sq.ft)",
            "status": "Quote Received",
            "quoted_price_inr": 21500000.0,
            "quoted_gst_pct": 18.0,
            "quoted_lead_weeks": 13,
            "warranty_months": 24,
            "quote_raw": "Fabtech Offer: Rs 2.15 Cr ex-works + 18% GST, 13 weeks delivery, 24 months HVAC compressor warranty.",
            "created_at": now,
        },
        {
            "id": "rfq-seed-2",
            "workspace_id": "ws-pharma-pithampur",
            "vendor_name": "Kshipra Enviro-Tech Systems",
            "category": "ETP / STP / ZLD",
            "source": "mp_catalog",
            "location": "Dewas Phase-II, Dewas",
            "contact": "+91-7272-254890 | sales@kshipraenviro.in",
            "source_url": "",
            "cost_band": "INR 48 - 75 L (25 KLD ETP + RO)",
            "lead_time_weeks": 9,
            "boq_summary": "25 KLD Pharma formulation ETP + RO tertiary recovery + OCEMS transmitter",
            "status": "Shortlisted",
            "quoted_price_inr": None,
            "quoted_gst_pct": None,
            "quoted_lead_weeks": None,
            "warranty_months": None,
            "quote_raw": "",
            "created_at": now,
        },
    ]
    logs = [
        {
            "id": "log-seed-1",
            "workspace_id": "ws-pharma-pithampur",
            "line_name": "Blister Packaging Line 1",
            "severity": "Medium",
            "transcript": "AHU chilled water coil pressure drop 15 percent dikh raha hai, sealing temp 142C pe hold karne ko check karna hai.",
            "action_item": "Schedule filter clean + chilled-water strainer flush before night batch.",
            "created_at": now,
        }
    ]
    return workspaces, compliance, rfqs, logs


def _init_supabase(force_seed: bool = False) -> None:
    global _SUPABASE_SEEDED_URL
    url, _ = _supabase_credentials()
    if _SUPABASE_SEEDED_URL == url and not force_seed:
        return
    with _DB_LOCK:
        if _SUPABASE_SEEDED_URL == url and not force_seed:
            return
        rows = _sb_request("GET", "workspaces", query="select=id&limit=1", prefer="")
        if not rows:
            ws_rows, comp_rows, rfq_rows, log_rows = _seed_payloads(_now_iso())
            for w in ws_rows:
                w_copy = {**w, "snapshot": {}}
                _sb_request("POST", "workspaces", query="on_conflict=id", body=w_copy, prefer="resolution=ignore-duplicates,return=minimal")
            _sb_request("POST", "compliance_tasks", query="on_conflict=id", body=comp_rows, prefer="resolution=ignore-duplicates,return=minimal")
            _sb_request("POST", "rfq_entries", query="on_conflict=id", body=rfq_rows, prefer="resolution=ignore-duplicates,return=minimal")
            _sb_request("POST", "shop_floor_logs", query="on_conflict=id", body=log_rows, prefer="resolution=ignore-duplicates,return=minimal")
        _SUPABASE_SEEDED_URL = url


def init_db(force_seed: bool = False) -> None:
    if is_supabase_configured():
        _init_supabase(force_seed=force_seed)
        return

    global _INITIALIZED_PATH
    current = str(db_path())
    with _DB_LOCK:
        if _INITIALIZED_PATH == current and not force_seed:
            return
        with get_conn() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS workspaces (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    sector TEXT NOT NULL,
                    district TEXT NOT NULL,
                    zone_id TEXT NOT NULL,
                    acres REAL NOT NULL,
                    capex_cr REAL NOT NULL,
                    workers INTEGER NOT NULL,
                    raw_material_origin TEXT NOT NULL DEFAULT 'Mumbai',
                    customer_region TEXT NOT NULL DEFAULT 'Delhi NCR',
                    plant_type TEXT NOT NULL DEFAULT 'Manufacturing Unit',
                    nic_code TEXT NOT NULL DEFAULT '29301',
                    cpcb_category TEXT NOT NULL DEFAULT 'Orange',
                    status TEXT NOT NULL DEFAULT 'Active Planning',
                    snapshot_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS compliance_tasks (
                    id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
                    month_index INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    authority TEXT NOT NULL,
                    category TEXT NOT NULL,
                    due_label TEXT NOT NULL,
                    frequency TEXT NOT NULL,
                    done INTEGER NOT NULL DEFAULT 0,
                    notes TEXT NOT NULL DEFAULT ''
                );
                CREATE TABLE IF NOT EXISTS rfq_entries (
                    id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
                    vendor_name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    source TEXT NOT NULL DEFAULT 'mp_catalog',
                    location TEXT NOT NULL DEFAULT '',
                    contact TEXT NOT NULL DEFAULT '',
                    source_url TEXT NOT NULL DEFAULT '',
                    cost_band TEXT NOT NULL DEFAULT '',
                    lead_time_weeks INTEGER NOT NULL DEFAULT 8,
                    boq_summary TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'Draft',
                    quoted_price_inr REAL,
                    quoted_gst_pct REAL,
                    quoted_lead_weeks INTEGER,
                    warranty_months INTEGER,
                    quote_raw TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS shop_floor_logs (
                    id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
                    line_name TEXT NOT NULL DEFAULT 'General Line',
                    severity TEXT NOT NULL DEFAULT 'Medium',
                    transcript TEXT NOT NULL,
                    action_item TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );
                """
            )
            cnt = conn.execute("SELECT COUNT(*) FROM workspaces").fetchone()[0]
            if cnt == 0:
                _seed_sqlite_workspaces(conn)
        _INITIALIZED_PATH = current


def _seed_sqlite_workspaces(conn: sqlite3.Connection) -> None:
    now = _now_iso()
    ws_rows, comp_rows, rfq_rows, log_rows = _seed_payloads(now)
    for w in ws_rows:
        conn.execute(
            """
            INSERT INTO workspaces (
                id, name, sector, district, zone_id, acres, capex_cr, workers,
                raw_material_origin, customer_region, plant_type, nic_code, cpcb_category,
                status, snapshot_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
            """,
            (
                w["id"], w["name"], w["sector"], w["district"], w["zone_id"],
                w["acres"], w["capex_cr"], w["workers"],
                w["raw_material_origin"], w["customer_region"], w["plant_type"],
                w["nic_code"], w["cpcb_category"], w["status"], now, now,
            ),
        )
    for c in comp_rows:
        conn.execute(
            """
            INSERT INTO compliance_tasks (id, workspace_id, month_index, title, authority, category, due_label, frequency, done, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (c["id"], c["workspace_id"], c["month_index"], c["title"], c["authority"], c["category"], c["due_label"], c["frequency"], 1 if c["done"] else 0, c["notes"]),
        )
    for r in rfq_rows:
        conn.execute(
            """
            INSERT INTO rfq_entries (
                id, workspace_id, vendor_name, category, source, location, contact, source_url,
                cost_band, lead_time_weeks, boq_summary, status, quoted_price_inr,
                quoted_gst_pct, quoted_lead_weeks, warranty_months, quote_raw, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                r["id"], r["workspace_id"], r["vendor_name"], r["category"], r["source"],
                r["location"], r["contact"], r["source_url"], r["cost_band"],
                r["lead_time_weeks"], r["boq_summary"], r["status"], r["quoted_price_inr"],
                r["quoted_gst_pct"], r["quoted_lead_weeks"], r["warranty_months"], r["quote_raw"], r["created_at"],
            ),
        )
    for lg in log_rows:
        conn.execute(
            """
            INSERT INTO shop_floor_logs (id, workspace_id, line_name, severity, transcript, action_item, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (lg["id"], lg["workspace_id"], lg["line_name"], lg["severity"], lg["transcript"], lg["action_item"], lg["created_at"]),
        )


def _normalize_sb_ws(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    snap = out.get("snapshot")
    if isinstance(snap, str):
        try:
            snap = json.loads(snap or "{}")
        except ValueError:
            snap = {}
    out["snapshot"] = snap if isinstance(snap, dict) else {}
    return out


def list_workspaces() -> list[dict[str, Any]]:
    init_db()
    if is_supabase_configured():
        rows = _sb_request("GET", "workspaces", query="select=*&order=updated_at.desc,created_at.desc", prefer="")
        return [_normalize_sb_ws(r) for r in (rows or [])]
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM workspaces ORDER BY updated_at DESC, created_at DESC").fetchall()
        return [_row_to_ws(r) for r in rows]


def get_workspace(workspace_id: str) -> dict[str, Any] | None:
    init_db()
    if is_supabase_configured():
        q_id = urllib.parse.quote(workspace_id, safe="")
        rows = _sb_request("GET", "workspaces", query=f"id=eq.{q_id}&select=*", prefer="")
        if not rows:
            return None
        ws = _normalize_sb_ws(rows[0])
        ws["compliance_tasks"] = _sb_request("GET", "compliance_tasks", query=f"workspace_id=eq.{q_id}&select=*&order=month_index.asc", prefer="") or []
        ws["rfq_entries"] = _sb_request("GET", "rfq_entries", query=f"workspace_id=eq.{q_id}&select=*&order=created_at.desc", prefer="") or []
        ws["shop_floor_logs"] = _sb_request("GET", "shop_floor_logs", query=f"workspace_id=eq.{q_id}&select=*&order=created_at.desc", prefer="") or []
        return ws

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM workspaces WHERE id = ?", (workspace_id,)).fetchone()
        if not row:
            return None
        ws = _row_to_ws(row)
        ws["compliance_tasks"] = [
            dict(r) for r in conn.execute(
                "SELECT * FROM compliance_tasks WHERE workspace_id = ? ORDER BY month_index ASC",
                (workspace_id,),
            ).fetchall()
        ]
        ws["rfq_entries"] = [
            dict(r) for r in conn.execute(
                "SELECT * FROM rfq_entries WHERE workspace_id = ? ORDER BY created_at DESC",
                (workspace_id,),
            ).fetchall()
        ]
        ws["shop_floor_logs"] = [
            dict(r) for r in conn.execute(
                "SELECT * FROM shop_floor_logs WHERE workspace_id = ? ORDER BY created_at DESC",
                (workspace_id,),
            ).fetchall()
        ]
        return ws


def create_workspace(data: dict[str, Any]) -> dict[str, Any]:
    init_db()
    ws_id = str(data.get("id") or f"ws-{uuid.uuid4().hex[:8]}")
    now = _now_iso()
    cpcb = str(data.get("cpcb_category") or "Orange")
    sector = str(data.get("sector") or "General Manufacturing")
    snapshot = data.get("snapshot") or {}
    payload = {
        "id": ws_id,
        "name": str(data.get("name") or f"{sector} Unit ({data.get('district', 'Dhar')})"),
        "sector": sector,
        "district": str(data.get("district") or "Dhar"),
        "zone_id": str(data.get("zone_id") or "pithampur-sector-1-2-3"),
        "acres": float(data.get("acres") or 3.0),
        "capex_cr": float(data.get("capex_cr") or 10.0),
        "workers": int(data.get("workers") or 60),
        "raw_material_origin": str(data.get("raw_material_origin") or "Mumbai"),
        "customer_region": str(data.get("customer_region") or "Delhi NCR"),
        "plant_type": str(data.get("plant_type") or "Manufacturing Unit"),
        "nic_code": str(data.get("nic_code") or "29301"),
        "cpcb_category": cpcb,
        "status": str(data.get("status") or "Active Planning"),
        "created_at": now,
        "updated_at": now,
    }
    comp_items = [
        {
            "id": f"{ws_id}-comp-{idx+1}",
            "workspace_id": ws_id,
            "month_index": t["month_index"],
            "title": t["title"],
            "authority": t["authority"],
            "category": t["category"],
            "due_label": t["due_label"],
            "frequency": t["frequency"],
            "done": False,
            "notes": "",
        }
        for idx, t in enumerate(default_compliance_schedule(cpcb, sector))
    ]

    if is_supabase_configured():
        _sb_request("POST", "workspaces", body={**payload, "snapshot": snapshot})
        _sb_request("POST", "compliance_tasks", body=comp_items, prefer="return=minimal")
        return get_workspace(ws_id) or {}

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO workspaces (
                id, name, sector, district, zone_id, acres, capex_cr, workers,
                raw_material_origin, customer_region, plant_type, nic_code, cpcb_category,
                status, snapshot_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["id"], payload["name"], payload["sector"], payload["district"],
                payload["zone_id"], payload["acres"], payload["capex_cr"], payload["workers"],
                payload["raw_material_origin"], payload["customer_region"], payload["plant_type"],
                payload["nic_code"], payload["cpcb_category"], payload["status"],
                json.dumps(snapshot), now, now,
            ),
        )
        for c in comp_items:
            conn.execute(
                """
                INSERT INTO compliance_tasks (id, workspace_id, month_index, title, authority, category, due_label, frequency, done, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '')
                """,
                (c["id"], ws_id, c["month_index"], c["title"], c["authority"], c["category"], c["due_label"], c["frequency"]),
            )
    return get_workspace(ws_id) or {}


def delete_workspace(workspace_id: str) -> bool:
    init_db()
    if is_supabase_configured():
        q_id = urllib.parse.quote(workspace_id, safe="")
        rows = _sb_request("DELETE", "workspaces", query=f"id=eq.{q_id}")
        return bool(rows)
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM workspaces WHERE id = ?", (workspace_id,))
        return cur.rowcount > 0


def update_workspace_fields(workspace_id: str, fields: dict[str, Any]) -> dict[str, Any] | None:
    init_db()
    allowed = {
        "name", "sector", "district", "zone_id", "acres", "capex_cr",
        "workers", "raw_material_origin", "customer_region", "plant_type",
        "nic_code", "cpcb_category", "status",
    }
    patch = {k: v for k, v in fields.items() if k in allowed}
    if not patch:
        return get_workspace(workspace_id)
    now = _now_iso()
    patch["updated_at"] = now

    if is_supabase_configured():
        q_id = urllib.parse.quote(workspace_id, safe="")
        rows = _sb_request("PATCH", "workspaces", query=f"id=eq.{q_id}", body=patch)
        return get_workspace(workspace_id) if rows else None

    set_sql = ", ".join(f"{k} = ?" for k in patch)
    vals = list(patch.values()) + [workspace_id]
    with get_conn() as conn:
        cur = conn.execute(f"UPDATE workspaces SET {set_sql} WHERE id = ?", vals)
        if cur.rowcount == 0:
            return None
    return get_workspace(workspace_id)


def update_workspace_snapshot(workspace_id: str, snapshot: dict[str, Any], updates: dict[str, Any] | None = None) -> dict[str, Any] | None:
    init_db()
    now = _now_iso()
    updates = updates or {}
    if is_supabase_configured():
        q_id = urllib.parse.quote(workspace_id, safe="")
        patch: dict[str, Any] = {"snapshot": snapshot, "updated_at": now}
        for k in ("zone_id", "district", "nic_code", "cpcb_category", "status"):
            if updates.get(k):
                patch[k] = str(updates[k])
        rows = _sb_request("PATCH", "workspaces", query=f"id=eq.{q_id}", body=patch)
        return get_workspace(workspace_id) if rows else None

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM workspaces WHERE id = ?", (workspace_id,)).fetchone()
        if not row:
            return None
        conn.execute(
            """
            UPDATE workspaces
            SET zone_id = ?, district = ?, nic_code = ?, cpcb_category = ?,
                status = ?, snapshot_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                str(updates.get("zone_id") or row["zone_id"]),
                str(updates.get("district") or row["district"]),
                str(updates.get("nic_code") or row["nic_code"]),
                str(updates.get("cpcb_category") or row["cpcb_category"]),
                str(updates.get("status") or row["status"]),
                json.dumps(snapshot),
                now,
                workspace_id,
            ),
        )
    return get_workspace(workspace_id)


def toggle_compliance_task(workspace_id: str, task_id: str, done: bool, notes: str | None = None) -> dict[str, Any] | None:
    init_db()
    if is_supabase_configured():
        q_ws = urllib.parse.quote(workspace_id, safe="")
        q_id = urllib.parse.quote(task_id, safe="")
        body: dict[str, Any] = {"done": bool(done)}
        if notes is not None:
            body["notes"] = notes[:300]
        rows = _sb_request("PATCH", "compliance_tasks", query=f"id=eq.{q_id}&workspace_id=eq.{q_ws}", body=body)
        return rows[0] if rows else None

    with get_conn() as conn:
        if notes is None:
            conn.execute(
                "UPDATE compliance_tasks SET done = ? WHERE id = ? AND workspace_id = ?",
                (1 if done else 0, task_id, workspace_id),
            )
        else:
            conn.execute(
                "UPDATE compliance_tasks SET done = ?, notes = ? WHERE id = ? AND workspace_id = ?",
                (1 if done else 0, notes[:300], task_id, workspace_id),
            )
        row = conn.execute("SELECT * FROM compliance_tasks WHERE id = ? AND workspace_id = ?", (task_id, workspace_id)).fetchone()
        return dict(row) if row else None


def get_rfq_entry(rfq_id: str) -> dict[str, Any] | None:
    init_db()
    if is_supabase_configured():
        q_id = urllib.parse.quote(rfq_id, safe="")
        rows = _sb_request("GET", "rfq_entries", query=f"id=eq.{q_id}&select=*", prefer="")
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM rfq_entries WHERE id = ?", (rfq_id,)).fetchone()
        return dict(row) if row else None


def add_rfq_entry(workspace_id: str, entry: dict[str, Any]) -> dict[str, Any]:
    init_db()
    rfq_id = f"rfq-{uuid.uuid4().hex[:8]}"
    now = _now_iso()
    record = {
        "id": rfq_id,
        "workspace_id": workspace_id,
        "vendor_name": str(entry.get("vendor_name") or "Vendor"),
        "category": str(entry.get("category") or "Industrial EPC"),
        "source": str(entry.get("source") or "tavily_live"),
        "location": str(entry.get("location") or "Madhya Pradesh"),
        "contact": str(entry.get("contact") or ""),
        "source_url": str(entry.get("source_url") or ""),
        "cost_band": str(entry.get("cost_band") or "BOQ Request"),
        "lead_time_weeks": int(entry.get("lead_time_weeks") or 8),
        "boq_summary": str(entry.get("boq_summary") or ""),
        "status": str(entry.get("status") or "Draft"),
        "quoted_price_inr": entry.get("quoted_price_inr"),
        "quoted_gst_pct": entry.get("quoted_gst_pct"),
        "quoted_lead_weeks": entry.get("quoted_lead_weeks"),
        "warranty_months": entry.get("warranty_months"),
        "quote_raw": str(entry.get("quote_raw") or ""),
        "created_at": now,
    }
    if is_supabase_configured():
        rows = _sb_request("POST", "rfq_entries", body=record)
        return rows[0] if rows else record

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO rfq_entries (
                id, workspace_id, vendor_name, category, source, location, contact,
                source_url, cost_band, lead_time_weeks, boq_summary, status,
                quoted_price_inr, quoted_gst_pct, quoted_lead_weeks, warranty_months, quote_raw, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            tuple(record.values()),
        )
        row = conn.execute("SELECT * FROM rfq_entries WHERE id = ?", (rfq_id,)).fetchone()
        return dict(row)


def update_rfq_entry(rfq_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    init_db()
    allowed = {"status", "quoted_price_inr", "quoted_gst_pct", "quoted_lead_weeks", "warranty_months", "quote_raw", "boq_summary"}
    cols = {k: v for k, v in patch.items() if k in allowed}
    if not cols:
        return None
    if is_supabase_configured():
        q_id = urllib.parse.quote(rfq_id, safe="")
        rows = _sb_request("PATCH", "rfq_entries", query=f"id=eq.{q_id}", body=cols)
        return rows[0] if rows else None

    set_sql = ", ".join(f"{k} = ?" for k in cols)
    vals = list(cols.values()) + [rfq_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE rfq_entries SET {set_sql} WHERE id = ?", vals)
        row = conn.execute("SELECT * FROM rfq_entries WHERE id = ?", (rfq_id,)).fetchone()
        return dict(row) if row else None


def add_shop_floor_log(workspace_id: str, line_name: str, severity: str, transcript: str, action_item: str) -> dict[str, Any]:
    init_db()
    log_id = f"log-{uuid.uuid4().hex[:8]}"
    now = _now_iso()
    record = {
        "id": log_id,
        "workspace_id": workspace_id,
        "line_name": line_name,
        "severity": severity,
        "transcript": transcript,
        "action_item": action_item,
        "created_at": now,
    }
    if is_supabase_configured():
        rows = _sb_request("POST", "shop_floor_logs", body=record)
        return rows[0] if rows else record

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO shop_floor_logs (id, workspace_id, line_name, severity, transcript, action_item, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (log_id, workspace_id, line_name, severity, transcript, action_item, now),
        )
        row = conn.execute("SELECT * FROM shop_floor_logs WHERE id = ?", (log_id,)).fetchone()
        return dict(row)


def _row_to_ws(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    try:
        d["snapshot"] = json.loads(d.pop("snapshot_json") or "{}")
    except ValueError:
        d["snapshot"] = {}
    return d
