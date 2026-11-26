# UDYOG-OS

**End-to-End Manufacturing & Warehousing Operating System for Madhya Pradesh**  
Built for **BUILD 2036** (11th TiE Global Summit, Indore).

UDYOG-OS helps founders, industrialists, and 3PL developers go from site discovery to commercial production across Madhya Pradesh (Pithampur, Dewas, Sanwer Road, Smart Industrial Park NATRAX, Mandideep, and Mohasa-Babai) inside one unified platform.

## Capabilities (13 Specialized Workflows + Sub-Agents)

1. **MPIDC Site & Zone Assessment** (`assess_site`): Compares 8 notified SEZs, MIDCs, and greenfield parks by land rate, available acreage, CETP status, power substation distance, and highway access.
2. **MPIPP Subsidy & Arbitrage Engine** (`calculate_subsidies`): Computes capital subsidy (IPA), stamp duty waivers, HT power rebates, employment grants, and sector multipliers across district categories.
3. **Lok Seva Clearance DAG** (`get_clearance_pipeline`): Generates a parallel Track A/B/C execution Gantt using statutory MP Lok Seva Guarantee Act timelines.
4. **Nodal Officer Directory** (`get_nodal_officers`): Verified MPIDC, MPPCB, DTIC, TNCP, and collectorate desks with escalation paths.
5. **CPCB/MPPCB Pollution Sandbox** (`run_pollution_check`): Classifies White/Green/Orange/Red categories, EIA triggers, CETP eligibility, and ZLD requirements.
6. **Cluster Synergy Check** (`run_cluster_synergy_check`): Maps anchor OEMs, upstream tier-2 base, and shared infrastructure (NATRAX, IGTR).
7. **Local MP vs Pan-India Vendors** (`recommend_vendors`): Recommends vetted PEB, civil, HT, and ETP contractors with 1-click WhatsApp RFP drafts.
8. **Dignitary & VIP Protocol Sub-Agent** (`run_dignitary_intelligence`): Combines curated MP political/institutional profiles with live Tavily web enrichment to rank Bhoomi Pujan invitees and draft invitation memos.
9. **Autonomous DPR & PDF Compiler** (`compile_dpr`): Pure-Python 5-year P&L, DSCR, BEP, IRR, and payback model generating downloadable bank-ready PDFs.
10. **Supply Chain Gravity Modeler** (`run_supply_chain_gravity`): Calculates Haversine distances and freight corridors to ICD Dhannad/Tihi, NE-4 Delhi–Mumbai Expressway, NH-52/NH-47, and rail hubs.
11. **Gram Panchayat & Friction Protocol** (`run_panchayat_friction_check`): Flags Panchayat NOC exemptions/requirements and local workforce/truck-route mitigation steps.
12. **Grade-A Warehouse Yield Modeler** (`run_warehouse_yield_model`): Models ambient and cold-chain rental yield, build capex, and IRR.
13. **2036 Future Readiness Score** (`get_2036_readiness_score`): Benchmarks solar/open-access energy, water circularity, Industry 4.0 automation, and CBAM heat resilience.

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, FPDF2/WeasyPrint, SSE tool-calling orchestrator (Groq primary + multi-model failover + deterministic rules fallback), live Tavily search with 8s timeout & 1-hr cache.
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, MapLibre GL + deck.gl (`GeoJsonLayer`).
- **Data Store:** Startup-cached structured TOML datasets under `data/mp/`.

## Quickstart (Local)

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -e .
cp .env.example .env   # Add your GROQ / OpenAI-compatible API key & optional TAVILY_API_KEY
uvicorn udyogos.web:app --host 127.0.0.1 --port 8000
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000).

## Rebuild Frontend (Optional)

Pre-built static assets live in `udyogos/static/app/`. To modify and rebuild the React app:

```bash
cd frontend
pnpm install
pnpm run build
```

## Deploy to Render

`render.yaml` is pre-configured for single-service deployment (`uvicorn udyogos.web:app --host 0.0.0.0 --port $PORT`). Set `OPENAI_API_KEY` (Groq) and optionally `TAVILY_API_KEY` in Render environment variables.

## License

MIT — see [LICENSE](LICENSE).
