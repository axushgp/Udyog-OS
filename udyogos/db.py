"""Thread-safe SQLite persistence kernel for UDYOG-OS (workspaces, compliance, RFQs, shop-floor logs)."""

from __future__ import annotations

import json
import logging
import os
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

import tempfile
from .paths import TAVILY_CACHE_DIR

log = logging.getLogger("udyogos.db")

_DB_LOCK = threading.Lock()
_INITIALIZED_PATH: str | None = None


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


def init_db(force_seed: bool = False) -> None:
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
                _seed_demo_workspaces(conn)
        _INITIALIZED_PATH = current


def _seed_demo_workspaces(conn: sqlite3.Connection) -> None:
    now = _now_iso()
    seeds = [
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
    for w in seeds:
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
        for idx, t in enumerate(default_compliance_schedule(w["cpcb_category"], w["sector"])):
            conn.execute(
                """
                INSERT INTO compliance_tasks (id, workspace_id, month_index, title, authority, category, due_label, frequency, done, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')
                """,
                (f"{w['id']}-comp-{idx+1}", w["id"], t["month_index"], t["title"], t["authority"], t["category"], t["due_label"], t["frequency"], 1 if idx < 2 else 0),
            )

    conn.execute(
        """
        INSERT INTO rfq_entries (
            id, workspace_id, vendor_name, category, source, location, contact,
            cost_band, lead_time_weeks, boq_summary, status, quoted_price_inr,
            quoted_gst_pct, quoted_lead_weeks, warranty_months, quote_raw, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "rfq-seed-1", "ws-pharma-pithampur", "Fabtech Technologies Cleanrooms Pvt. Ltd.",
            "Cleanroom & Pharma HVAC", "mp_catalog", "Pithampur SEZ / Mumbai",
            "https://www.fabtechcleanrooms.com", "INR 1.8 - 2.6 Cr (WHO-GMP Class C/D modular)",
            14, "ISO Class 8 modular cleanroom panels, AHU chillers & terminal HEPA (18,000 sq.ft)",
            "Quote Received", 21500000.0, 18.0, 13, 24,
            "Fabtech Offer: Rs 2.15 Cr ex-works + 18% GST, 13 weeks delivery, 24 months HVAC compressor warranty.",
            now,
        ),
    )
    conn.execute(
        """
        INSERT INTO rfq_entries (
            id, workspace_id, vendor_name, category, source, location, contact,
            cost_band, lead_time_weeks, boq_summary, status, quoted_price_inr,
            quoted_gst_pct, quoted_lead_weeks, warranty_months, quote_raw, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "rfq-seed-2", "ws-pharma-pithampur", "Kshipra Enviro-Tech Systems",
            "ETP / STP / ZLD", "mp_catalog", "Dewas Phase-II, Dewas",
            "+91-7272-254890 | sales@kshipraenviro.in", "INR 48 - 75 L (25 KLD ETP + RO)",
            9, "25 KLD Pharma formulation ETP + RO tertiary recovery + OCEMS transmitter",
            "Shortlisted", None, None, None, None, "", now,
        ),
    )
    conn.execute(
        """
        INSERT INTO shop_floor_logs (id, workspace_id, line_name, severity, transcript, action_item, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "log-seed-1",
            "ws-pharma-pithampur",
            "Blister Packaging Line 1",
            "Medium",
            "AHU chilled water coil pressure drop 15 percent dikh raha hai, sealing temp 142C pe hold karne ko check karna hai.",
            "Schedule filter clean + chilled-water strainer flush before night batch.",
            now,
        ),
    )


def list_workspaces() -> list[dict[str, Any]]:
    init_db()
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM workspaces ORDER BY updated_at DESC, created_at DESC").fetchall()
        return [_row_to_ws(r) for r in rows]


def get_workspace(workspace_id: str) -> dict[str, Any] | None:
    init_db()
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
                ws_id,
                str(data.get("name") or f"{sector} Unit ({data.get('district', 'Dhar')})"),
                sector,
                str(data.get("district") or "Dhar"),
                str(data.get("zone_id") or "pithampur-sector-1-2-3"),
                float(data.get("acres") or 3.0),
                float(data.get("capex_cr") or 10.0),
                int(data.get("workers") or 60),
                str(data.get("raw_material_origin") or "Mumbai"),
                str(data.get("customer_region") or "Delhi NCR"),
                str(data.get("plant_type") or "Manufacturing Unit"),
                str(data.get("nic_code") or "29301"),
                cpcb,
                str(data.get("status") or "Active Planning"),
                json.dumps(snapshot),
                now,
                now,
            ),
        )
        for idx, t in enumerate(default_compliance_schedule(cpcb, sector)):
            conn.execute(
                """
                INSERT INTO compliance_tasks (id, workspace_id, month_index, title, authority, category, due_label, frequency, done, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '')
                """,
                (f"{ws_id}-comp-{idx+1}", ws_id, t["month_index"], t["title"], t["authority"], t["category"], t["due_label"], t["frequency"]),
            )
    return get_workspace(ws_id) or {}


def update_workspace_snapshot(workspace_id: str, snapshot: dict[str, Any], updates: dict[str, Any] | None = None) -> dict[str, Any] | None:
    init_db()
    now = _now_iso()
    updates = updates or {}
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


def add_rfq_entry(workspace_id: str, entry: dict[str, Any]) -> dict[str, Any]:
    init_db()
    rfq_id = f"rfq-{uuid.uuid4().hex[:8]}"
    now = _now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO rfq_entries (
                id, workspace_id, vendor_name, category, source, location, contact,
                source_url, cost_band, lead_time_weeks, boq_summary, status,
                quoted_price_inr, quoted_gst_pct, quoted_lead_weeks, warranty_months, quote_raw, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rfq_id, workspace_id,
                str(entry.get("vendor_name") or "Vendor"),
                str(entry.get("category") or "Industrial EPC"),
                str(entry.get("source") or "tavily_live"),
                str(entry.get("location") or "Madhya Pradesh"),
                str(entry.get("contact") or ""),
                str(entry.get("source_url") or ""),
                str(entry.get("cost_band") or "BOQ Request"),
                int(entry.get("lead_time_weeks") or 8),
                str(entry.get("boq_summary") or ""),
                str(entry.get("status") or "Draft"),
                entry.get("quoted_price_inr"),
                entry.get("quoted_gst_pct"),
                entry.get("quoted_lead_weeks"),
                entry.get("warranty_months"),
                str(entry.get("quote_raw") or ""),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM rfq_entries WHERE id = ?", (rfq_id,)).fetchone()
        return dict(row)


def update_rfq_entry(rfq_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    init_db()
    allowed = {"status", "quoted_price_inr", "quoted_gst_pct", "quoted_lead_weeks", "warranty_months", "quote_raw", "boq_summary"}
    cols = [(k, v) for k, v in patch.items() if k in allowed]
    if not cols:
        return None
    set_sql = ", ".join(f"{k} = ?" for k, _ in cols)
    vals = [v for _, v in cols] + [rfq_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE rfq_entries SET {set_sql} WHERE id = ?", vals)
        row = conn.execute("SELECT * FROM rfq_entries WHERE id = ?", (rfq_id,)).fetchone()
        return dict(row) if row else None


def add_shop_floor_log(workspace_id: str, line_name: str, severity: str, transcript: str, action_item: str) -> dict[str, Any]:
    init_db()
    log_id = f"log-{uuid.uuid4().hex[:8]}"
    now = _now_iso()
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
