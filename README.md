# UDYOG-OS

**Full-Lifecycle Agentic Operating System for Indian Manufacturers & Warehousing Operators in Madhya Pradesh**  
Built for **BUILD 2036** (11th TiE Global Summit, Indore) · **Repository:** [`github.com/axushgp/Udyog-OS`](https://github.com/axushgp/Udyog-OS)

UDYOG-OS takes founders, MSMEs, and 3PL operators from a 10-second Hinglish/English voice brief across Day-0 site arbitrage, statutory clearances, and compiled 4-PDF regulatory packets straight through Day-2 compliance, live supplier RFQs, TallyPrime XML, and TReDS working-capital optimization across Madhya Pradesh (**Pithampur Sector 1/2/3/7, Pharma SEZ, NATRAX Smart Park, Dewas Phase I–III, Sanwer Road, Mandideep, and Mohasa-Babai**).

---

## Core Architecture & OS Modules

### 1. Persistent Multi-Plant OS Workbench (`/os` + `⌘K` Spotlight)
- **Dual Database Kernel (`udyogos/db.py`):** Persists factory workspaces, analyzed snapshots, 12-month statutory schedules, RFQ quote ledgers, and shop-floor incident logs in **Supabase PostgreSQL** (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` via IPv4 PostgREST HTTPS API) with automatic local **SQLite** fallback (`supabase/migrations/20261128000001_init_udyogos_os.sql`).
- **`⌘K` OS Spotlight (`Shell.tsx`):** Instant jump across saved plant workspaces, all 4 OS Workbench tabs (`/os?tab=arbitrage|vault|procurement|ops`), all 8 MP industrial zones on `/map`, and navigation routes.

### 2. Four Execution Workbenches inside `/os`
1. **Site & Arbitrage Lab (`arbitrage_agent.py` + `osrm.py`):** Compares top 3 MP districts with a **Subsidy Strategist vs. Logistics & Compliance Critic** trace computing real 5-year Net NPV (`MPIPP CapEx/employment/interest subsidies` − `land acquisition` − `5-year OSRM highway freight`), plus zone-matched surrounding Gram Panchayat villages and anchor OEM synergy.
2. **CAF & Document Vault (`packet_agent.py`):** Compiles a **1-click 4-PDF Regulatory Submission Bundle (`.zip`)** containing:
   - `01_InvestMP_eNivesh_CAF.pdf` (Pre-filled e-Nivesh Common Application Form fields)
   - `02_MPPCB_CTE_Technical_Annexure.pdf` (NIC-2008 & CPCB Pollution Index, ETP/ZLD & TSDF controls)
   - `03_MPIDC_Land_Allotment_Letter.pdf` (Addressed plot allotment letter with utility KVA/KLD demand)
   - `04_Bankable_5Yr_DPR.pdf` (5-Year P&L, DSCR, BEP, IRR & Payback report)
   - Plus `manifest.json` and export-ready DPI JSON schemas (Invest MP CAF JSON, Udyam NIC-2008, ULIP corridor payload—transparently marked as sandbox export schemas).
3. **Live Procurement & AI Quote Desk (`procurement_agent.py`):** Searches real regional/IndiaMART/GeM suppliers via **Tavily**, saves itemized BOQ RFQs in the workspace ledger with WhatsApp (`wa.me`) and `mailto:` launchers, and parses unstructured WhatsApp/email quotes into Base INR, GST%, Total Landed INR, Lead Time, Warranty, and an editable counter-offer script.
4. **Day-2 Factory Autopilot & Finance (`ops_agent.py` + `voice.py`):**
   - **12-Month Compliance Calendar:** Checkable statutory filings tailored to CPCB tier & sector.
   - **Live Policy Radar:** Tavily-powered MPIDC / MPPCB / MSME circular scanner.
   - **Hinglish Voice Copilot:** Uses **Groq `whisper-large-v3-turbo`** to transcribe browser audio into structured factory setup fields or shop-floor maintenance severity logs.
   - **TallyPrime XML & TReDS Simulator:** Generates valid UTF-8 `<ENVELOPE>` TallyPrime Ledger & StockItem Import XML + simulates working-capital savings routing MSME receivables through **TReDS** (RXIL / M1xchange / Invoicemart) under Income Tax Sec 43B(h).

### 3. 14 Conversational Tools & Generative Cards (`chat.py` + `mp_tools.py`)
`assess_site`, `run_site_arbitrage_debate`, `calculate_subsidies`, `get_clearance_pipeline`, `get_nodal_officers`, `run_pollution_check` (`data/mp/nic_cpcb.toml`), `run_cluster_synergy_check`, `recommend_vendors`, `run_dignitary_intelligence`, `compile_dpr`, `run_supply_chain_gravity` (live OSRM routing), `run_panchayat_friction_check`, `run_warehouse_yield_model`, and `get_2036_readiness_score`.

---

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, FPDF2, Stdlib `sqlite3` / Supabase PostgREST HTTPS API, OSRM Corridor Routing, Groq LLM (`openai/gpt-oss-120b` → `qwen/qwen3.8-27b` → `openai/gpt-oss-20b`) + Mistral failover + Deterministic `_rules_fallback()`, Groq `whisper-large-v3-turbo` audio STT, Tavily Live Web Search (8s cap + 1-hr cache).
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, MapLibre GL + deck.gl (`GeoJsonLayer`), Radix UI, `cmdk`.
- **Knowledge Base (`data/mp/`):** 9 startup-cached TOML datasets (`zones.toml` + `adjacent_villages`, `subsidies.toml`, `clearances.toml`, `officers.toml`, `clusters.toml`, `dignitaries.toml`, `logistics.toml`, `vendors.toml`, `nic_cpcb.toml`).

---

## Quickstart (Local)

```bash
git clone https://github.com/axushgp/Udyog-OS.git
cd Udyog-OS

python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"

cp .env.example .env
# Add OPENAI_API_KEY (Groq), optional TAVILY_API_KEY, and optional SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY

uvicorn udyogos.web:app --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) (Ask AI & Intake), [http://127.0.0.1:8000/os](http://127.0.0.1:8000/os) (OS Desk Workbench), [http://127.0.0.1:8000/map](http://127.0.0.1:8000/map), or [http://127.0.0.1:8000/api/docs](http://127.0.0.1:8000/api/docs).

### Run End-to-End Tests
```bash
pytest -v
```

### Rebuild Frontend (Optional)
Pre-built production assets live in `udyogos/static/app/`. To rebuild after editing `frontend/src/`:

```bash
cd frontend
npm install
npm run build
```

---

## Deploy to Render + Supabase

1. Apply [supabase/migrations/20261128000001_init_udyogos_os.sql](supabase/migrations/20261128000001_init_udyogos_os.sql) in your Supabase project (`tmdpmoqxhhqgaojnoddc`).
2. Connect the GitHub repo in Render — [render.yaml](render.yaml) is pre-configured (`uvicorn udyogos.web:app --host 0.0.0.0 --port $PORT`, health check `/api/health`).
3. Set secrets in Render Environment Variables:
   - `OPENAI_API_KEY` (Groq key for chat + Whisper STT)
   - `TAVILY_API_KEY` (Live supplier, circular & dignitary search)
   - `SUPABASE_SERVICE_ROLE_KEY` (Server key from Supabase Project Settings → API Keys; pairs with pre-filled `SUPABASE_URL`)

---

## License

MIT — see [LICENSE](LICENSE).
