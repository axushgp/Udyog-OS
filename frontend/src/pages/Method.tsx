import { motion, useReducedMotion } from "motion/react";
import { Building2, Cpu, Database, FileSpreadsheet, Globe, Landmark, Layers, Mic, Scale, ShieldCheck, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { CountUp, Mono, Reveal } from "../components/bits";
import { Footer } from "../components/Shell";
import { apiUrl, useJSON, type Overview } from "../lib/api";
import { cn } from "../lib/ui";
import { useTitle } from "../lib/useTitle";

const EASE = [0.16, 1, 0.3, 1] as const;

const SECTIONS = [
  ["data", "MP ground truth"],
  ["agents", "Specialist agents"],
  ["tools", "14 operational workflows"],
  ["persistence", "Supabase & OS state"],
  ["api", "JSON API & deployment"],
] as const;

const AGENT_LAYERS: { id: string; label: string; icon: LucideIcon; what: string; detail: string }[] = [
  {
    id: "mp_toml",
    label: "MP Policy, NIC-2008 & Zone Store",
    icon: Landmark,
    what: "9 curated TOML datasets loaded into RAM at startup: 8 MPIDC zones + adjacent villages, MPIPP 2023–28 slabs, NIC-2008/CPCB Pollution Index, 12 approvals, nodal officers & calibrated vendors.",
    detail: "data/mp/*.toml",
  },
  {
    id: "orchestrator",
    label: "Groq / Mistral Orchestrator",
    icon: Cpu,
    what: "Streaming OpenAI-compatible 10-step ReAct loop with multi-model failover, deterministic fallback, and Groq Whisper Hinglish audio transcription.",
    detail: "chat.py + voice.py",
  },
  {
    id: "arbitrage_dignitary",
    label: "Arbitrage & Dignitary Sub-Agents",
    icon: Scale,
    what: "Strategist vs. OSRM Freight/ZLD Critic compares top 3 MP districts on 5-year Net NPV, alongside 8s parallel Tavily web enrichment for Bhoomi Pujan protocol.",
    detail: "arbitrage + dignitary",
  },
  {
    id: "execution_ops",
    label: "CAF ZIP, Procurement & Day-2 Ops",
    icon: FileSpreadsheet,
    what: "Compiles 4-PDF submission bundles (.zip), parses vendor quotes, exports TallyPrime <ENVELOPE> XML, simulates TReDS cashflow, and builds 5-year DPR PDFs.",
    detail: "packet + ops + dpr",
  },
];

const WORKFLOW_GROUPS: { title: string; items: string[] }[] = [
  {
    title: "Site, Arbitrage & Logistics",
    items: ["assess_site", "run_site_arbitrage_debate", "run_cluster_synergy_check", "run_supply_chain_gravity", "run_warehouse_yield_model"],
  },
  {
    title: "Subsidies, NIC-2008 & Clearances",
    items: ["calculate_subsidies", "get_clearance_pipeline", "run_pollution_check", "get_2036_readiness_score"],
  },
  {
    title: "Ground Execution & Finance",
    items: ["get_nodal_officers", "run_panchayat_friction_check", "recommend_vendors", "run_dignitary_intelligence", "compile_dpr"],
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} data-section className="scroll-mt-24 border-t border-rule py-16 first:border-t-0 first:pt-0 sm:py-20">
      <Reveal>
        <h2 className="headline text-[clamp(2rem,4.2vw,3.25rem)]">{title}</h2>
      </Reveal>
      <Reveal delay={0.06} className="mt-7">{children}</Reveal>
    </section>
  );
}

const prose = "max-w-[66ch] text-[1.05rem] leading-[1.7] text-ink-2";

function PipelineDiagram({ zoneCount, toolCount }: { zoneCount: number; toolCount: number }) {
  const reduce = useReducedMotion();
  const cards = [
    { step: "01", title: "9 MP TOML Datasets", sub: `${zoneCount} zones · NIC-2008 · MPIPP` },
    { step: "02", title: "Orchestrator + Voice", sub: "Groq LLM/Whisper + OSRM" },
    { step: "03", title: `${toolCount} Tool Engines`, sub: "Arbitrage, ZLD, Yield, Vendors" },
    { step: "04", title: "OS Desk & Persistence", sub: "CAF .zip · Tally · Supabase" },
  ];
  return (
    <figure className="surface overflow-hidden rounded-[var(--radius-panel)] bg-[radial-gradient(120%_80%_at_0%_0%,var(--color-wash),transparent_60%)] p-6 sm:p-10">
      <div className="grid gap-4 md:grid-cols-4">
        {cards.map((c, idx) => (
          <motion.div
            key={c.step}
            initial={reduce ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: idx * 0.08, ease: EASE }}
            className={cn(
              "rounded-[1.5rem] border p-5",
              idx === 2 ? "border-brand bg-brand text-white" : "border-rule bg-card text-ink",
            )}
          >
            <span className={cn("font-mono text-xs font-semibold", idx === 2 ? "text-pop" : "text-brand")}>STEP {c.step}</span>
            <p className="serif mt-2 text-xl leading-tight">{c.title}</p>
            <p className={cn("mt-1.5 text-xs leading-relaxed", idx === 2 ? "text-white/85" : "text-muted")}>{c.sub}</p>
          </motion.div>
        ))}
      </div>
      <figcaption className="mt-6 border-t border-rule pt-4 text-[13px] text-muted">
        Every UI card renders deterministic JSON from verified tools and startup-cached MP datasets — never ungrounded numbers from model text.
      </figcaption>
    </figure>
  );
}

function useActiveSection(ready: boolean) {
  const [active, setActive] = useState<string>(SECTIONS[0][0]);
  useEffect(() => {
    if (!ready) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (seen) setActive(seen.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    document.querySelectorAll("[data-section]").forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [ready]);
  return active;
}

export default function Method() {
  useTitle("How UDYOG-OS Works");
  const { data: overview } = useJSON<Overview>("/api/overview");
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const active = useActiveSection(true);

  const totals = overview?.totals ?? { zones: 8, districts: 5, tools: 14, clearances: 12, vendors: 13 };

  return (
    <main>
      <header className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 sm:pt-20">
        <Reveal>
          <h1 className="headline max-w-[14ch] text-[clamp(3rem,9vw,7.2rem)] leading-[0.95] tracking-[-0.04em]">
            How UDYOG-OS works.
          </h1>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="serif mt-8 max-w-[40ch] text-[1.45rem] leading-snug text-ink-2 sm:text-[1.75rem]">
            An end-to-end Industrial Operating System for Madhya Pradesh — combining statutory policy precision with agentic execution.
          </p>
        </Reveal>
        <dl className="mt-12 grid max-w-4xl grid-cols-2 gap-y-6 border-y border-rule py-6 sm:grid-cols-4">
          {[
            [totals.zones, "MP industrial zones"],
            [totals.tools, "agentic workflows"],
            [totals.clearances, "Lok Seva & statutory clearances"],
            [totals.vendors, "vetted MP & OEM vendors"],
          ].map(([v, l]) => (
            <div key={String(l)} className="pr-4">
              <dt className="sr-only">{l}</dt>
              <dd>
                <p className="serif text-[2.6rem] leading-none tracking-[-0.03em]">
                  <CountUp value={Number(v)} />
                </p>
                <p className="mt-2 text-[13px] text-muted" aria-hidden>{l}</p>
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <section className="mx-auto mt-14 max-w-7xl px-4 sm:mt-20 sm:px-6" aria-label="UDYOG-OS pipeline">
        <Reveal>
          <PipelineDiagram zoneCount={totals.zones} toolCount={totals.tools} />
        </Reveal>
      </section>

      <div className="mx-auto mt-20 grid max-w-7xl gap-12 px-4 sm:px-6 lg:mt-28 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-20">
        <nav aria-label="On this page" className="hidden lg:block">
          <ol className="sticky top-28 space-y-0.5 border-l border-rule text-[13px]">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className={cn(
                    "relative -ml-px block border-l-2 py-1.5 pl-4 transition-colors",
                    active === id ? "border-brand font-semibold text-ink" : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0">
          <Section id="data" title="MP ground truth">
            <p className={prose}>
              Instead of relying on generic LLM recall, UDYOG-OS caches structured Madhya Pradesh industrial datasets at boot:
              MPIDC notified areas (Pithampur, Dewas, Sanwer Road, Mandideep, Mohasa-Babai), MPIPP 2023–28 subsidy categories,
              MP Lok Seva Guarantee Act timelines, nodal officer desks, and anchor OEM clusters.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <div className="surface rounded-[1.5rem] p-6">
                <span className="grid size-11 place-items-center rounded-full bg-kept-soft text-kept">
                  <Building2 className="size-5" aria-hidden />
                </span>
                <p className="mt-4 text-lg font-semibold">Policy &amp; Zone Fidelity</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
                  District category subsidies (Category A/B/C), CETP/ZLD norms, and ICD rail distances come from structured TOML schedules.
                </p>
              </div>
              <div className="surface rounded-[1.5rem] p-6">
                <span className="grid size-11 place-items-center rounded-full bg-wash text-brand">
                  <ShieldCheck className="size-5" aria-hidden />
                </span>
                <p className="mt-4 text-lg font-semibold">Unwritten Ground Reality</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
                  Includes Gram Panchayat friction indices, SDM/SHO protocol steps, and strategic Bhoomi Pujan dignitary dossiers.
                </p>
              </div>
            </div>
          </Section>

          <Section id="agents" title="Specialist agents">
            <p className={prose}>
              The main SSE orchestrator delegates heavy synthesis and financial modeling to specialized sub-agents,
              streaming structured interactive cards back to your browser.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {AGENT_LAYERS.map((layer) => (
                <div key={layer.id} className="surface rounded-[1.5rem] p-6">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid size-11 place-items-center rounded-full bg-wash text-brand">
                      <layer.icon className="size-5" aria-hidden />
                    </span>
                    <Mono className="rounded-md bg-paper-2 px-2 py-0.5 text-[11px] text-muted">{layer.detail}</Mono>
                  </div>
                  <p className="mt-4 text-lg font-semibold">{layer.label}</p>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2">{layer.what}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="tools" title="14 operational workflows">
            <p className={prose}>
              All 14 tools share a unified `(card_dict, summary_dict)` contract across the Python backend and React card renderer:
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {WORKFLOW_GROUPS.map((grp) => (
                <div key={grp.title} className="surface rounded-[1.5rem] p-5">
                  <p className="flex items-center gap-2 font-semibold text-ink">
                    <Layers className="size-4 text-brand" aria-hidden /> {grp.title}
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {grp.items.map((fn) => (
                      <li key={fn}>
                        <Mono className="rounded-md bg-wash px-2 py-0.5 text-[11.5px] text-brand">{fn}</Mono>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          <Section id="persistence" title="Supabase & OS state">
            <div className="flex max-w-3xl gap-5 rounded-[1.5rem] bg-wash p-6">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-brand">
                <Database className="size-5" aria-hidden />
              </span>
              <div className="space-y-3 text-[1.02rem] leading-relaxed text-ink-2">
                <p>
                  Ad-hoc chat turns on the Ask page stay scoped to your browser tab&apos;s <Mono>sessionStorage</Mono>. When you save
                  a plant or open <Link className="font-semibold text-brand underline underline-offset-4" to="/os">OS Desk</Link>,
                  workspaces, compliance checklists, RFQ quotes, and shop-floor logs persist cleanly in <Mono>Supabase PostgreSQL</Mono>{" "}
                  (with automatic local <Mono>SQLite</Mono> fallback offline).
                </p>
                <p>
                  Exported 4-PDF regulatory bundles (<Mono>.zip</Mono>), TallyPrime <Mono>&lt;ENVELOPE&gt;</Mono> XML masters, and
                  Detailed Project Report (DPR) PDFs are compiled on demand from your verified workspace record—and DPI/government
                  connectors clearly expose export-ready schemas rather than simulating live government portal credentials.
                </p>
                <p className="flex items-center gap-2 text-xs text-muted">
                  <Mic className="size-3.5 text-brand" aria-hidden />
                  Voice recordings sent via the Hinglish microphone are transcribed statelessly via Groq Whisper and never retained as raw audio files.
                </p>
              </div>
            </div>
          </Section>

          <Section id="api" title="JSON API & deployment">
            <p className={prose}>
              Served from a single FastAPI + Vite application (<Mono>udyogos.web:app</Mono>), exposing structured JSON endpoints for
              workspaces, arbitrage debates, procurement/quotes, regulatory ZIP packets, Tally XML, voice extraction, streaming chat, and DPR PDFs.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-sm">
              <a className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 font-semibold text-paper transition hover:brightness-110" href={apiUrl("/api/docs")}>
                <Globe className="size-4" aria-hidden /> OpenAPI Docs
              </a>
              <Link className="inline-flex items-center rounded-full border border-rule bg-card px-5 py-2.5 font-semibold text-ink transition hover:border-brand" to="/os">
                Open OS Desk
              </Link>
              <Link className="inline-flex items-center rounded-full border border-rule bg-card px-5 py-2.5 font-semibold text-ink transition hover:border-brand" to="/zones">
                Explore MP Zones
              </Link>
              <Link className="inline-flex items-center rounded-full border border-rule bg-card px-5 py-2.5 font-semibold text-ink transition hover:border-brand" to="/">
                Launch Intake
              </Link>
            </div>
          </Section>
        </div>
      </div>
      <Footer />
    </main>
  );
}
