# UDYOG-OS

**Full-Lifecycle Agentic Operating System for Indian Manufacturers & 3PL Warehousing Operators in Madhya Pradesh**

[![Built for BUILD 2036](https://img.shields.io/badge/BUILD%202036-11th%20TiE%20Global%20Summit%2C%20Indore-ff6b1a?style=flat-square)](https://github.com/axushgp/Udyog-OS)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi&logoColor=white)](udyogos/web.py)
[![React 19](https://img.shields.io/badge/React%2019-Vite%206%20%2B%20TypeScript-61DAFB?style=flat-square&logo=react&logoColor=black)](frontend/package.json)
[![MapLibre + deck.gl](https://img.shields.io/badge/Geospatial-MapLibre%20GL%20%2B%20deck.gl-2563eb?style=flat-square)](frontend/src/pages/MapPage.tsx)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

> **From a 10-second Hinglish or English voice brief to Day-0 district arbitrage, 4-PDF regulatory packets, bankable CMA appraisals, a 2D/3D plant twin, live supplier RFQs, and Day-2 TallyPrime & TReDS execution — unified in one industrial operating system.**

---

## Table of Contents

- [The Problem](#the-problem)
- [The Solution](#the-solution)
- [End-to-End Lifecycle (Day-0 to Day-2)](#end-to-end-lifecycle-day-0-to-day-2)
- [System Architecture](#system-architecture)
- [Core Modules & Capabilities](#core-modules--capabilities)
  - [1. Voice-First Intake & Streaming AI Copilot (`/`)](#1-voice-first-intake--streaming-ai-copilot-)
  - [2. Persistent Multi-Plant OS Workbench (`/os` & `⌘K` Spotlight)](#2-persistent-multi-plant-os-workbench-os--k-spotlight)
  - [3. Geospatial & 3D Factory Twin (`/map` & `/zones`)](#3-geospatial--3d-factory-twin-map--zones)
  - [4. Shareable Banker & Investor Dossier (`/share/:wsId`)](#4-shareable-banker--investor-dossier-sharewsid)
- [14 Conversational Agent Tools](#14-conversational-agent-tools)
- [7 Specialist Sub-Agents](#7-specialist-sub-agents)
- [Madhya Pradesh Ground-Truth Knowledge Base (`data/mp/`)](#madhya-pradesh-ground-truth-knowledge-base-datamp)
- [API Reference](#api-reference)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quickstart (Local Development)](#quickstart-local-development)
- [Running Tests](#running-tests)
- [Environment Configuration](#environment-configuration)
- [Production Deployment](#production-deployment)
- [Transparency & Guardrails](#transparency--guardrails)
- [License](#license)

---

## The Problem

Setting up and operating a manufacturing unit or Grade-A warehouse in Madhya Pradesh forces founders, MSMEs, and 3PL operators to stitch together fragmented, high-friction workflows:

1. **Opaque Site & Subsidy Trade-offs:** Comparing land rates across Pithampur, Dewas, Mandideep, Sanwer Road, and Mohasa-Babai against MP Industrial Promotion Policy (MPIPP) incentives, EFCI rules, and multi-year highway freight costs requires weeks of manual spreadsheet modeling.
2. **Sequential Clearance Bottlenecks:** Invest MP e-Nivesh, MPIDC plot allotment, MPPCB Consent to Establish (CTE), CPCB Red/Orange/Green/White tiering, Factory Act licensing, and Gram Panchayat NOCs are frequently approached sequentially instead of along a parallel critical-path DAG.
3. **Expensive DPR & Bank Appraisal Prep:** Founders spend lakhs on outsourced TEV/DPR consultants to translate equipment quotes into Indian Bank CMA Forms I–VI, Nayak/MPBF working-capital schedules, and CGTMSE/scheme applications.
4. **Disconnected Procurement & Day-2 Compliance:** Sourcing vetted MP PEB/ETP/electrical contractors, normalizing unstructured WhatsApp quotes, tracking 12-month statutory filings, generating TallyPrime XML vouchers, and managing MSME receivables under Income Tax Sec 43B(h) happen across disconnected tools.

---

## The Solution

**UDYOG-OS** (`github.com/axushgp/Udyog-OS`) is an agentic, full-lifecycle Industrial Operating System built for **BUILD 2036 (11th TiE Global Summit, Indore)**. It combines **10 startup-cached Madhya Pradesh regulatory & industrial datasets**, **14 conversational tools**, **7 specialized execution agents**, **live OSRM road corridor routing**, **Tavily web intelligence**, **Hinglish/English voice STT**, and a **dual Supabase PostgreSQL / SQLite persistence kernel** behind an interactive React 19 + MapLibre/deck.gl interface.

Every workspace can run **with live LLM + web + cloud keys** or **100% deterministically offline/zero-key** via curated MP policy rules and SQLite fallback — ensuring reliable demos and verifiable math at all times.

---

## End-to-End Lifecycle (Day-0 to Day-2)

1. **Brief (10 seconds):** Speak in Hinglish/English (*"Bhaiya Dewas mein 3 acre par 5 crore ka corrugated box plant lagana hai, 60 workers"*) or use the 5-step Guided Project Intake (`Location → Sector → Plant Type → CapEx → Employment`).
2. **Analyze & Debate (Day-0):** Run the 14-tool streaming AI advisor and the **Subsidy Strategist vs. Logistics & Compliance Critic** to compare top 3 MP districts on 5-year Net NPV (`MPIPP subsidies − land cost − 5-year OSRM highway freight`), CPCB/NIC-2008 tiering, cluster OEM synergy, and Gram Panchayat proximity.
3. **Design & Price (Pre-Construction):** Lay out production sheds, solar arrays, ETP/ZLD, substations, and loading docks inside the **2D CAD Factory Blueprint Studio** (with 9m fire loop & 33% greenbelt compliance checks) and discover real regional/IndiaMART/GeM vendors to build an itemized RFQ ledger.
4. **Capitalize & Submit (Financial Closure & Clearances):** Feed quoted RFQs into the **Capital & Bankability Engine** for 5-bucket CapEx, April 2025 MSME classification, Central + MP 2025 scheme matching, CMA Forms I–VI, and a **1-click 4-PDF Regulatory Submission Bundle (`.zip`)** + shareable QR Investor/Banker Dossier.
5. **Operate (Day-2 Autopilot):** Track the 12-month CPCB-calibrated compliance calendar, scan live MPIDC/MPPCB policy circulars, log Hinglish shop-floor maintenance issues by voice, export valid **TallyPrime `<ENVELOPE>` XML**, and simulate **TReDS** invoice discounting cashflow savings.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 · Vite 6 · Tailwind v4)"]
        Home["Ask AI & Voice Intake (/)<br/>WebGL2 Hero · 5-Step Flow · SSE Cards"]
        OS["Multi-Plant OS Workbench (/os)<br/>Arbitrage · Procurement · Capital · Vault · Ops"]
        Geo["Geospatial & 3D Twin (/map · /zones)<br/>MapLibre GL · deck.gl · 2D/3D Blueprint"]
        Share["Shareable Dossier (/share/:wsId)<br/>Debt / Investor Mode · QR · Impact Receipt"]
    end

    subgraph API["FastAPI Backend (udyogos/web.py)"]
        Chat["Streaming ReAct Agent (chat.py)<br/>14 MP Tools · SSE Events"]
        Agents["7 Specialist Agents (udyogos/agents/)<br/>Arbitrage · Finance · Packet · DPR · Procurement · Ops · Dignitary"]
        Voice["Voice & Impact & QR<br/>voice.py · impact.py · qr.py"]
    end

    subgraph Intelligence["Models, Routing & Live Search"]
        LLM["LLM Cascade (llm.py)<br/>Groq -> Mistral -> Deterministic Fallback"]
        STT["Speech-to-Text (voice.py)<br/>ElevenLabs Scribe -> Groq Whisper -> Regex"]
        Ext["External APIs<br/>OSRM Highway Routing · Tavily 1h-Cached Search"]
    end

    subgraph Storage["Ground Truth & Persistence"]
        TOML["10 Cached TOML Datasets (data/mp/)<br/>Zones · Subsidies · Schemes · NIC/CPCB · Clearances"]
        DB["Dual Persistence Kernel (db.py)<br/>Supabase PostgreSQL (PostgREST) / SQLite Fallback"]
    end

    Home --> Chat
    OS --> Agents
    Geo --> API
    Share --> API
    Chat --> LLM
    Chat --> TOML
    Agents --> Ext
    Agents --> TOML
    Agents --> DB
    Voice --> STT
    Chat --> Agents
```

---

## Core Modules & Capabilities

### 1. Voice-First Intake & Streaming AI Copilot (`/`)

- **Hinglish/English Voice Copilot (`udyogos/voice.py`, `frontend/src/components/home/Composer.tsx`):**
  - Captures browser audio and transcribes via **ElevenLabs Scribe (`scribe_v2` / `scribe_v1`)** primary or **Groq Whisper (`whisper-large-v3-turbo` / `whisper-large-v3`)** fallback.
  - Deterministically extracts `sector`, `district`, `zone_id`, `acres`, `capex_cr`, and `workers` from colloquial Hinglish/English phrases (supporting *crore/karod*, *lakh/lac*, *ekad/hectare*, and worker counts).
- **Guided 5-Step Project Intake (`QuestionnaireFlow.tsx`):** Interactive step-by-step configurator covering MP locations (*Pithampur, Mandideep, Bagroda, Vikram Udyogpuri, Malanpur, Mohasa-Babai*), sectors, plant archetypes, CapEx tier (`MSME < ₹50 Cr`, `Large ₹50–99 Cr`, `Mega ≥ ₹100 Cr`), and direct headcount.
- **10-Step Streaming ReAct Engine (`udyogos/chat.py`):**
  - Streams Server-Sent Events (`status`, `delta`, `card`, `done`) into rich interactive generative cards (`mp-cards.tsx`).
  - **Multi-Provider LLM Failover (`udyogos/llm.py`):** Cascading failover across `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` → `openai/gpt-oss-20b` (via Groq/OpenAI-compatible endpoint) → `mistral-small-latest` (Mistral) → deterministic `_rules_fallback()` when no API keys are set.
  - **One-Click Promotion:** *"Open / Save in OS Desk"* converts any chat turn directly into a persisted plant workspace in `/os`.

### 2. Persistent Multi-Plant OS Workbench (`/os` & `⌘K` Spotlight)

- **Dual Database Kernel (`udyogos/db.py`):**
  - Persists plant `workspaces`, `compliance_tasks`, `rfq_entries`, and `shop_floor_logs` in **Supabase PostgreSQL** (over IPv4 HTTPS PostgREST API with RLS policies defined in [`supabase/migrations/20261128000001_init_udyogos_os.sql`](supabase/migrations/20261128000001_init_udyogos_os.sql)).
  - Automatically falls back to local **SQLite** when `SUPABASE_SERVICE_ROLE_KEY` is unset (or when `UDYOGOS_DB_PATH` is specified), pre-seeded with two realistic MP plant workspaces (`ws-pharma-pithampur` and `ws-auto-dewas`).
- **`⌘K` Command Spotlight (`Shell.tsx`):** Built on `cmdk` + Radix Dialog for instant navigation across saved plant workspaces, all 5 OS Workbench tabs, all 8 MP industrial zones, and app routes.

Inside `/os`, five integrated workbenches execute the entire project lifecycle:

| Tab | Module | Key Capabilities |
| :--- | :--- | :--- |
| **1. Site & Arbitrage** | [`ArbitrageLabTab.tsx`](frontend/src/components/os/ArbitrageLabTab.tsx)<br>[`arbitrage_agent.py`](udyogos/agents/arbitrage_agent.py)<br>[`FactoryBlueprint.tsx`](frontend/src/components/os/FactoryBlueprint.tsx)<br>[`SensitivitySandbox.tsx`](frontend/src/components/os/SensitivitySandbox.tsx) | • **Subsidy Strategist vs. Logistics & Compliance Critic** 3-district NPV debate (`MPIPP subsidies − land cost − 5-yr OSRM highway freight`)<br>• **Policy & CapEx What-If Simulator** testing MSME → Large → Mega jumps live<br>• **2D CAD Factory Blueprint Studio**: drag/resize 7 block types (`shed`, `solar`, `warehouse`, `etp`, `substation`, `docks`, `admin`) inside a 9m fire loop & 33% greenbelt perimeter with grid snap, undo/redo, layer filters, compliance warnings, and persisted JSON synced to the `/map` 3D twin<br>• Zone-matched Gram Panchayat NOC radius & anchor OEM synergy |
| **2. Procurement & BOQ** | [`ProcurementTab.tsx`](frontend/src/components/os/ProcurementTab.tsx)<br>[`procurement_agent.py`](udyogos/agents/procurement_agent.py) | • Live supplier search via **Tavily** (IndiaMART / GeM / MP regional) merged with the vetted MP vendor catalog (`vendors.toml`)<br>• Itemized BOQ RFQ ledger with one-click **WhatsApp (`wa.me`)** and **`mailto:`** launchers + status tracking (`Draft → RFQ Sent → Quote Received → Negotiating`)<br>• **AI / Regex Quote Parser** extracting Base INR, GST%, Total Landed INR, Lead Time (weeks), and Warranty (months) from raw WhatsApp/email text, plus an editable counter-offer script |
| **3. Capital & Bankability** | [`CapitalTab.tsx`](frontend/src/components/os/CapitalTab.tsx)<br>[`finance_agent.py`](udyogos/agents/finance_agent.py) | • **5-Bucket CapEx Breakdown** (Land, Civil/PEB, Plant & Machinery, Utilities/ETP/Solar, Pre-Op/IDC + NWC) linked directly to zone land rates and quoted RFQs<br>• **April 2025 MSME `S.O. 1364(E)` Classification** & **MP 2025 EFCI** compliance checks<br>• **Central + MP 2025 Scheme Matcher** (11 schemes incl. CGTMSE CGS-I & Hybrid Security, MP MSME Dev Policy 2025, MP IPP 2025 BIPA, MP Udyam Kranti, PMEGP, PMFME, SIDBI EXPRESS/SPEED, MUDRA Tarun Plus, RAMP MSE-SPICE, MP ETP/ZLD Grant)<br>• **Indian Bank CMA Forms I–VI** (JSON & CSV export), Construction Moratorium, **Nayak 20%/5% vs. MPBF Method II** working capital with TReDS offset, 4-scenario Stress Matrix, Credit Officer Red-Flag Linter, and Dual Debt vs. Investor Prospectus PDF<br>• Quarantined `.gov.in` / institutional **Live Scheme Radar** (advisory-only; never mutates model math) |
| **4. CAF & Document Vault** | [`VaultTab.tsx`](frontend/src/components/os/VaultTab.tsx)<br>[`packet_agent.py`](udyogos/agents/packet_agent.py)<br>[`impact.py`](udyogos/impact.py) | • **1-Click 4-PDF Regulatory Submission Bundle (`.zip`)**:<br>  1. `01_InvestMP_eNivesh_CAF.pdf`<br>  2. `02_MPPCB_CTE_Technical_Annexure.pdf`<br>  3. `03_MPIDC_Land_Allotment_Letter.pdf`<br>  4. `04_Bankable_5Yr_DPR.pdf`<br>  + `manifest.json`<br>• **DPI-Aligned JSON Schemas** (Invest MP e-Nivesh CAF, Udyam NIC-2008, ULIP logistics corridor payload — labelled as sandbox export schemas)<br>• **Sourced Impact Receipt** summarizing verified subsidy capture, statutory days saved via parallel DAG routing, IRR/DSCR/bankability, and clearly labelled conservative consulting/schedule assumptions |
| **5. Day-2 Ops & Tally** | [`OpsTab.tsx`](frontend/src/components/os/OpsTab.tsx)<br>[`ops_agent.py`](udyogos/agents/ops_agent.py) | • **12-Month Statutory Compliance Calendar** tailored to sector & CPCB Pollution Index tier (`Red / Orange / Green / White`)<br>• **Live Regulatory Policy Radar** scanning MPIDC / MPPCB / MSME circulars via Tavily<br>• **Hinglish Voice Shop-Floor Log** transcribing operator audio into severity-tagged maintenance action items<br>• **TallyPrime `<ENVELOPE>` XML Export** (valid UTF-8 Ledger & StockItem import XML + JSON preview)<br>• **TReDS Working-Capital Simulator** (RXIL / M1xchange / Invoicemart under Income Tax Sec 43B(h)) |

### 3. Geospatial & 3D Factory Twin (`/map` & `/zones`)

- **Interactive MapLibre GL + deck.gl Atlas ([`MapPage.tsx`](frontend/src/pages/MapPage.tsx)):**
  - Plots all **8 MPIDC / SEZ zones**, **12 MP logistics nodes** (CONCOR ICDs, airports, rail junctions, freight hubs), **MP highway spines** (AB Road/NH-52, Indore–Bhopal NH-47/86, DMIC Pithampur–Ujjain–Ratlam, Bhopal–Mandideep–Itarsi NH-46), and **National Freight Corridor arcs** (`ArcLayer`).
  - Renders a **3D Extruded Factory Twin (`PolygonLayer`)** synced directly with the user's saved 2D Blueprint Studio layout, with automatic CSS/SVG fallback if WebGL or remote tiles are unavailable.
- **Industrial Zones Explorer (`/zones` — [`ZonesPage.tsx`](frontend/src/pages/ZonesPage.tsx)):** Filterable directory across *SEZ*, *Established MIDC*, and *Upcoming* clusters with land rates, available acreage, CETP status, and one-click handoff to AI assessment or map inspection.

### 4. Shareable Banker & Investor Dossier (`/share/:wsId`)

- Clean, print-ready dossier view ([`ShareDossier.tsx`](frontend/src/pages/ShareDossier.tsx)) with **Debt vs. Investor** mode toggle, **Sourced Impact Receipt**, **Executive Brief PDF** (`/brief.pdf`), **Investor Prospectus PDF** (`/prospectus.pdf`), **CMA CSV** (`/cma.csv`), **4-PDF ZIP**, and an inline **pure-Python ISO/IEC 18004 QR code SVG** (`/qr.svg` via [`udyogos/qr.py`](udyogos/qr.py)) for instant mobile sharing.

---

## 14 Conversational Agent Tools

Defined in [`udyogos/chat.py`](udyogos/chat.py) and implemented in [`udyogos/mp_tools.py`](udyogos/mp_tools.py):

| # | Tool Name | Purpose |
| :-: | :--- | :--- |
| 1 | `assess_site` | Evaluates MPIDC zones for sector fit, land rates (INR/sqm), power/water utilities, and CETP readiness |
| 2 | `run_site_arbitrage_debate` | Runs 3-district site arbitrage comparing MPIPP subsidies, land CapEx, and 5-year OSRM freight NPV |
| 3 | `calculate_subsidies` | Computes MPIPP capital, interest, power, stamp-duty, employment, and sector-multiplier incentives |
| 4 | `get_clearance_pipeline` | Builds parallel Track A/B/C Invest MP clearance DAG with Lok Seva SLAs and critical-path days |
| 5 | `get_nodal_officers` | Retrieves MPIDC, MPPCB, and DTIC nodal officer directories for the target district |
| 6 | `run_pollution_check` | Maps process to NIC-2008 & CPCB Red/Orange/Green/White tier, EIA applicability, ZLD, and CETP eligibility |
| 7 | `run_cluster_synergy_check` | Identifies anchor OEMs, tier-1 suppliers, and shared industrial infrastructure in MP clusters |
| 8 | `recommend_vendors` | Matches vetted MP local vs. Pan-India EPC, PEB, ETP, and utility contractors |
| 9 | `run_dignitary_intelligence` | Ranks top 3 MP dignitaries for Bhoomi Pujan / inauguration with Tavily-enriched protocol rationale |
| 10 | `compile_dpr` | Computes 5-year P&L, cash flow, DSCR, BEP, IRR, payback, and generates a downloadable DPR PDF |
| 11 | `run_supply_chain_gravity` | Models inbound/outbound road freight via OSRM, truck transit hours, INR/ton cost, and ICD rail access |
| 12 | `run_panchayat_friction_check` | Evaluates adjacent Gram Panchayat NOC norms and local community interface requirements |
| 13 | `run_warehouse_yield_model` | Models Grade-A warehousing rental yield, occupancy ramp, and 3PL IRR |
| 14 | `get_2036_readiness_score` | Scores plant readiness for 2036 decarbonization, solar rooftop, ZLD, and climate resilience |

---

## 7 Specialist Sub-Agents

Located in [`udyogos/agents/`](udyogos/agents):

- **`arbitrage_agent.py`** — Multi-district 5-year Net NPV arbitrage engine pairing a Subsidy Strategist and Logistics/Compliance Critic with OSRM highway routing (`udyogos/osrm.py`).
- **`finance_agent.py`** — Quote-to-CMA engine: 5-bucket CapEx, April 2025 MSME `S.O. 1364(E)` classification, EFCI checks, 11-scheme matcher, CGTMSE slabs, CMA Forms I–VI, Stress Matrix, Credit Red-Flag Linter, and Live Scheme Radar.
- **`packet_agent.py`** — In-memory FPDF2 compiler for the 4-PDF Regulatory `.zip` bundle, Executive Brief PDF (with embedded QR matrix), Investor Prospectus PDF, and DPI JSON schemas.
- **`dpr_agent.py`** — Pure-Python 5-year financial modeler (bisection IRR, DSCR, BEP, payback) and HTML/PDF DPR report generator.
- **`procurement_agent.py`** — Tavily-powered supplier discovery (IndiaMART/GeM/MP), BOQ template builder, LLM/regex unstructured quote parser, and optional Telegram alert hook.
- **`ops_agent.py`** — Valid UTF-8 TallyPrime `<ENVELOPE>` XML generator, TReDS working-capital simulator (Sec 43B(h)), Tavily regulatory policy radar, and Hinglish shop-floor severity parser.
- **`dignitary_agent.py`** — Dignitary scoring and parallel 8-second Tavily context enrichment for inauguration and stakeholder protocol.

---

## Madhya Pradesh Ground-Truth Knowledge Base (`data/mp/`)

All **10 TOML datasets** are warmed into an in-memory cache at FastAPI startup (`udyogos/data_loader.py`):

| Dataset | Records | Contents |
| :--- | :---: | :--- |
| [`zones.toml`](data/mp/zones.toml) | **8 zones** + **8 adjacent village groups** | Pithampur Sectors 1–3, Pithampur Sector 7, Pithampur Pharma SEZ, Dewas Phase I–III, Sanwer Road Indore, NATRAX Smart Park, Mandideep, Mohasa-Babai Bulk Drug/Renewable Park |
| [`subsidies.toml`](data/mp/subsidies.toml) | **13 EFCI rules**, 4 district categories, 4 incentives, 10 sector multipliers, 5 mega-project slabs | MPIPP 2023–28 & MP 2025 industrial promotion policy incentive formulas |
| [`central_schemes.toml`](data/mp/central_schemes.toml) | **11 schemes**, 7 MSME slabs, 7 CGTMSE slabs | April 2025 MSME classification, CGTMSE CGS-I/Hybrid AGF, Udyam Kranti, PMEGP, PMFME, SIDBI EXPRESS/SPEED, MUDRA Tarun Plus, RAMP MSE-SPICE, MP ETP/ZLD |
| [`clearances.toml`](data/mp/clearances.toml) | **12 clearances** | Track A/B/C Invest MP e-Nivesh, MPPCB CTE/CTO, Factory Act, Fire NOC, Power/Water, and Lok Seva SLA days |
| [`officers.toml`](data/mp/officers.toml) | **17 officers** | MPIDC, MPPCB, and DTIC nodal officer directory by district |
| [`clusters.toml`](data/mp/clusters.toml) | **8 clusters** | Anchor OEMs, tier-1 ecosystems, and shared utilities per MP cluster |
| [`dignitaries.toml`](data/mp/dignitaries.toml) | **16 dignitaries** | Protocol profiles for Bhoomi Pujan / plant inauguration intelligence |
| [`logistics.toml`](data/mp/logistics.toml) | **12 nodes** | ICD Tihi, ICD Mandideep, Indore/Bhopal cargo hubs, rail junctions, highway interchanges |
| [`vendors.toml`](data/mp/vendors.toml) | **13 vendors** | Vetted MP & national PEB, ETP/ZLD, cleanroom HVAC, electrical, and solar contractors |
| [`nic_cpcb.toml`](data/mp/nic_cpcb.toml) | **11 sectors** | NIC-2008 codes mapped to CPCB Red/Orange/Green/White tiers and pollution controls |

---

## API Reference

Interactive OpenAPI/Swagger documentation is served at `/api/docs` when the backend is running.

<details>
<summary><strong>Complete Endpoint Directory (41 API routes in <code>udyogos/web.py</code>)</strong></summary>

#### Health & Ground-Truth Reference
- `GET /api/health` — Backend status, active DB backend (`supabase` / `sqlite`), LLM & Tavily readiness
- `GET /api/overview` — Platform counts (zones, tools, clearances, sectors)
- `GET /api/zones` — All 8 MPIDC/SEZ zones + adjacent Gram Panchayats
- `GET /api/logistics` — 12 MP logistics & ICD nodes

#### Plant Workspaces & Lifecycle Analysis
- `GET /api/workspaces` — List persisted plant workspaces
- `POST /api/workspaces` — Create a new plant workspace (seeds 12-month compliance tasks)
- `GET /api/workspaces/{ws_id}` — Fetch full workspace detail, snapshot, tasks, RFQs, and shop-floor logs
- `DELETE /api/workspaces/{ws_id}` — Delete a plant workspace
- `POST /api/workspaces/{ws_id}/run` / `POST /api/workspaces/{ws_id}/analyze` — Run full multi-agent analysis & update workspace snapshot
- `GET /api/workspaces/{ws_id}/impact` — Generate grounded Impact Receipt

#### Site Arbitrage & 2D/3D Factory Blueprint
- `POST /api/arbitrage` — Run 3-district NPV arbitrage simulation (powers Sensitivity Sandbox)
- `PUT /api/workspaces/{ws_id}/blueprint` / `PATCH /api/workspaces/{ws_id}/blueprint` — Persist custom 2D/3D factory blueprint blocks & grid snap

#### Capital Stack, Schemes, CMA & Investor Exports
- `PUT /api/workspaces/{ws_id}/capital` / `PATCH /api/workspaces/{ws_id}/capital` — Update capital profile & recompute CapEx/CMA/schemes
- `POST /api/workspaces/{ws_id}/schemes/discover` — Run quarantined gov-domain Live Scheme Radar
- `GET /api/workspaces/{ws_id}/cma.json` — Export Indian Bank CMA Forms I–VI JSON
- `GET /api/workspaces/{ws_id}/cma.csv` — Download CMA financial tables as CSV
- `GET /api/workspaces/{ws_id}/prospectus.pdf` — Download Debt / Investor Prospectus PDF
- `GET /api/workspaces/{ws_id}/brief.pdf` — Download Executive Brief PDF with embedded QR
- `GET /api/workspaces/{ws_id}/qr.svg` — Generate pure-Python ISO/IEC 18004 QR code SVG

#### Procurement & RFQ Ledger
- `POST /api/procurement/search` — Search live Tavily + MP catalog suppliers & generate BOQ template
- `POST /api/workspaces/{ws_id}/rfq` / `POST /api/workspaces/{ws_id}/rfqs` — Save RFQ entry to workspace ledger
- `PATCH /api/rfq/{rfq_id}` / `PATCH /api/rfqs/{rfq_id}` — Update RFQ status or attach parsed quote financials
- `POST /api/procurement/parse-quote` — Parse raw WhatsApp/email vendor quote into structured INR/GST/lead-time/warranty + counter-offer script

#### Regulatory Vault & DPI Schemas
- `GET /api/workspaces/{ws_id}/packet.zip` — Compile & download 4-PDF Regulatory Submission Bundle + `manifest.json`
- `GET /api/workspaces/{ws_id}/dpi-schemas` — Generate sandbox Invest MP CAF, Udyam NIC-2008 & ULIP JSON payloads

#### Day-2 Operations, TallyPrime & TReDS
- `PATCH /api/workspaces/{ws_id}/compliance/{task_id}` — Toggle 12-month statutory filing completion
- `POST /api/workspaces/{ws_id}/radar` — Scan live MPIDC/MPPCB/MSME policy circulars via Tavily
- `POST /api/workspaces/{ws_id}/shopfloor` — Log shop-floor issue / voice transcript with severity & action item
- `GET /api/workspaces/{ws_id}/tally.xml` — Download valid UTF-8 TallyPrime `<ENVELOPE>` XML
- `GET /api/workspaces/{ws_id}/tally-preview` — Preview TallyPrime ledger & stock voucher summary
- `POST /api/workspaces/{ws_id}/treds-simulate` / `POST /api/workspaces/{ws_id}/treds` — Simulate TReDS Sec 43B(h) cashflow savings

#### Voice, Streaming Chat & DPR Artifacts
- `POST /api/voice/transcribe` — Transcribe Hinglish/English audio (ElevenLabs Scribe / Groq Whisper) & extract structured fields
- `POST /api/chat` — Streaming SSE conversational agent over all 14 MP tools
- `POST /api/dpr/{session_id}` / `GET /api/dpr/{session_id}` — Compile or retrieve 5-year DPR PDF/HTML artifact

</details>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, FPDF2, Pure-Python QR (`qr.py`), OSRM Road Routing (`osrm.py`) |
| **AI & Voice** | OpenAI-compatible SSE Client (`llm.py` — Groq `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` → `openai/gpt-oss-20b` + Mistral `mistral-small-latest` + deterministic fallback), ElevenLabs Scribe v2/v1 + Groq Whisper `whisper-large-v3-turbo` STT (`voice.py`), Tavily Web Search with 8s timeout & 1-hr disk cache (`live.py`) |
| **Database** | Dual Kernel (`db.py`): Supabase PostgreSQL via IPv4 PostgREST HTTPS API (with RLS) + automatic local SQLite fallback |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, React Router, MapLibre GL + deck.gl + `react-map-gl`, Radix UI, `cmdk`, Lucide Icons |
| **Packaging & Hosting** | Hatchling (`pyproject.toml`), Render (`render.yaml`), Vercel (`vercel.json`), Cloudflare Workers (`frontend/wrangler.jsonc`), Pre-built SPA embedded in `udyogos/static/app/` |

---

## Project Structure

```text
Udyog-OS/
├── data/mp/                        # 10 curated Madhya Pradesh TOML ground-truth datasets
├── frontend/                       # React 19 + Vite 6 + TypeScript + Tailwind v4 SPA
│   ├── src/
│   │   ├── components/
│   │   │   ├── home/               # WebGL2 Hero, Voice Composer, 5-Step Guided Intake
│   │   │   ├── os/                 # 5 Workbench Tabs, FactoryBlueprint, SensitivitySandbox, ImpactReceipt
│   │   │   ├── Shell.tsx           # App shell + Cmd/Ctrl+K OS Spotlight
│   │   │   ├── cards.tsx           # Chat generative UI card dispatcher
│   │   │   └── mp-cards.tsx        # Specialized MP advisory cards
│   │   ├── lib/                    # Blueprint CAD math, chat SSE client, OS API client, sectors, zones
│   │   └── pages/                  # Chat (/), OSWorkspace (/os), MapPage (/map), ZonesPage (/zones), Method, ShareDossier
│   ├── vite.config.ts              # Builds into ../udyogos/static/app by default (or VITE_OUT_DIR=dist)
│   └── wrangler.jsonc              # Cloudflare Workers static asset config
├── supabase/migrations/            # PostgreSQL 17 schema + RLS policies for Supabase
├── tests/
│   └── test_udyogos_e2e.py         # 12 end-to-end API, agent, PDF, QR, voice & DB tests
├── udyogos/
│   ├── agents/                     # 7 specialist sub-agents (arbitrage, finance, packet, dpr, procurement, ops, dignitary)
│   ├── static/app/                 # Pre-built production frontend served directly by FastAPI
│   ├── chat.py                     # 10-step streaming ReAct orchestrator over 14 tools
│   ├── data_loader.py              # Startup-cached TOML loader
│   ├── db.py                       # Supabase PostgREST + SQLite dual persistence kernel
│   ├── impact.py                   # Sourced Impact Receipt synthesizer
│   ├── live.py                     # Tavily client with 1h on-disk cache
│   ├── llm.py                      # Multi-provider streaming LLM client & failover
│   ├── mp_tools.py                 # Implementation of all 14 MP domain tools
│   ├── osrm.py                     # Cached OSRM highway corridor & freight cost estimator
│   ├── qr.py                       # Pure-Python ISO/IEC 18004 QR SVG & matrix generator
│   ├── voice.py                    # ElevenLabs Scribe + Groq Whisper + Hinglish intent parser
│   └── web.py                      # FastAPI application, 41 API routes & SPA serving
├── .env.example                    # Environment configuration template
├── pyproject.toml                  # Python package & pytest config
├── render.yaml                     # Render deployment blueprint
└── vercel.json                     # Vercel frontend deployment config
```

---

## Quickstart (Local Development)

Because the compiled frontend is bundled inside `udyogos/static/app/`, **running UDYOG-OS locally requires only Python 3.11+** (no Node.js needed unless editing frontend code).

```bash
git clone https://github.com/axushgp/Udyog-OS.git
cd Udyog-OS

python -m venv .venv
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -e ".[dev]"

# Optional: configure LLM, Voice, Tavily, and Supabase keys
cp .env.example .env

uvicorn udyogos.web:app --host 127.0.0.1 --port 8000
```

> **Zero-Key Mode:** If you skip adding API keys to `.env`, UDYOG-OS runs seamlessly using its local SQLite database (pre-seeded with 2 MP plant workspaces), deterministic MP policy advisory engine, OSRM/Haversine freight fallbacks, and full PDF/ZIP/XML/QR generation.

Open in your browser:
- **Ask AI & Voice Intake:** [http://127.0.0.1:8000](http://127.0.0.1:8000)
- **Multi-Plant OS Workbench:** [http://127.0.0.1:8000/os](http://127.0.0.1:8000/os)
- **3D Geospatial & Factory Twin:** [http://127.0.0.1:8000/map](http://127.0.0.1:8000/map)
- **Industrial Zones Explorer:** [http://127.0.0.1:8000/zones](http://127.0.0.1:8000/zones)
- **API Docs (Swagger):** [http://127.0.0.1:8000/api/docs](http://127.0.0.1:8000/api/docs)

### Frontend Development & Rebuild (Optional)

To run Vite HMR against the FastAPI backend (`:8000`), or rebuild production assets into `udyogos/static/app/`:

```bash
cd frontend
pnpm install
pnpm dev      # Starts Vite dev server with /api proxy to http://127.0.0.1:8000
pnpm build    # Type-checks and outputs bundle to ../udyogos/static/app
```

---

## Running Tests

The end-to-end suite in [`tests/test_udyogos_e2e.py`](tests/test_udyogos_e2e.py) covers all 14 tools, SSE streaming journeys, multi-plant workspaces, Supabase/SQLite dual adapter behavior, 4-PDF ZIP & Brief PDF generation, blueprint persistence, Impact Receipt synthesis, Phase 9 EFCI/CMA/Prospectus/QR endpoints, and voice STT guardrails:

```bash
pytest -v
```

---

## Environment Configuration

See [`.env.example`](.env.example) for all options:

| Variable | Purpose | Default / Fallback |
| :--- | :--- | :--- |
| `OPENAI_BASE_URL` | OpenAI-compatible chat & Whisper base URL | `https://api.groq.com/openai/v1` |
| `OPENAI_API_KEY` | Primary LLM & Whisper fallback key | Deterministic rule engine if unset |
| `UDYOGOS_MODEL` | Primary chat model | `openai/gpt-oss-120b` |
| `UDYOGOS_FALLBACK_MODEL` | Comma-separated fallback models | `qwen/qwen3.8-27b,openai/gpt-oss-20b` |
| `MISTRAL_API_KEY` | Secondary LLM failover provider | Optional |
| `ELEVENLABS_API_KEY` | Primary Hinglish/English STT (`scribe_v2` / `scribe_v1`) | Falls back to Groq Whisper if unset |
| `TAVILY_API_KEY` | Live supplier discovery, policy radar & dignitary enrichment | Curated MP catalog fallback if unset |
| `SUPABASE_URL` | Supabase project URL (PostgREST HTTPS) | Local SQLite if key unset |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase service role key | Local SQLite if unset |
| `UDYOGOS_DB_PATH` | Explicit SQLite file path override | Auto-managed app data / temp path |
| `UDYOGOS_CORS` | Comma-separated allowed CORS origins | `*` |

---

## Production Deployment

### Backend on Render + Supabase

1. Apply [`supabase/migrations/20261128000001_init_udyogos_os.sql`](supabase/migrations/20261128000001_init_udyogos_os.sql) to your Supabase PostgreSQL instance.
2. Connect the repository in **Render** — [`render.yaml`](render.yaml) is pre-configured with `uvicorn udyogos.web:app --host 0.0.0.0 --port $PORT` and health check `/api/health`.
3. Configure secrets in Render Environment Variables: `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, `TAVILY_API_KEY`, `MISTRAL_API_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` (paired with `SUPABASE_URL`).

### Standalone Frontend (Vercel / Cloudflare Workers)

- **Vercel:** Pre-configured in [`vercel.json`](vercel.json) (`VITE_OUT_DIR=dist pnpm run build`, SPA rewrites).
- **Cloudflare Workers:** Pre-configured in [`frontend/wrangler.jsonc`](frontend/wrangler.jsonc) serving `./dist` with `single-page-application` routing.

---

## Transparency & Guardrails

- **Sandbox DPI Payloads:** Exported Invest MP e-Nivesh CAF, Udyam NIC-2008, and ULIP JSON payloads (`/api/workspaces/{ws_id}/dpi-schemas`) are structured sandbox schemas ready for portal integration and are explicitly marked as such.
- **Advisory-Only Live Radar:** Live Tavily scheme and policy circular scans are domain-restricted to trusted institutional domains (e.g., `invest.mp.gov.in`, `mpmsme.gov.in`, `sidbi.in`, `cgtmse.in`, `rbi.org.in`) and never silently mutate deterministic CapEx, CMA, or subsidy math.
- **Grounded Impact Receipts:** Verified metrics (subsidy capture, parallel DAG days saved, IRR, DSCR) are distinguished clearly from clearly labelled conservative consulting/mobilization assumptions.

---

## License

MIT License — see [`LICENSE`](LICENSE).
