import { Check, ChevronDown, ChevronRight, Code2, Copy, Download, FileArchive, FileText, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { apiUrl } from "../../lib/api";
import { fetchDpiSchemas, packetZipUrl, type DPISchemasResult, type WorkspaceDetail } from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";
import { ClearancePipelineCard, PollutionAssessmentCard } from "../mp-cards";

const BUNDLE_DOCUMENTS = [
  {
    file: "01_InvestMP_eNivesh_CAF.pdf",
    title: "Invest MP e-Nivesh Common Application Form",
    desc: "Enterprise particulars, NIC code, capex/employment summary & MPIPP incentive schedule.",
  },
  {
    file: "02_MPPCB_CTE_Technical_Annexure.pdf",
    title: "MPPCB Consent to Establish (CTE) Technical Annexure",
    desc: "CPCB Red/Orange/Green/White classification, water/effluent balance & CETP/ZLD controls.",
  },
  {
    file: "03_MPIDC_Land_Allotment_Letter.pdf",
    title: "MPIDC Industrial Plot Allotment Request & Undertaking",
    desc: "Zone parcel specs, power/water KLD demand & infrastructure commitment schedule.",
  },
  {
    file: "04_Bankable_5Yr_DPR.pdf",
    title: "Bankable 5-Year Detailed Project Report",
    desc: "5-year P&L, cash flow, DSCR, BEP, IRR, payback & subsidy-adjusted term-loan dossier.",
  },
  {
    file: "manifest.json",
    title: "Machine-Readable Dossier Manifest",
    desc: "Structured metadata, NIC/CPCB tags, timestamps, and PDF file index.",
  },
];

export function VaultTab({
  workspace,
  analyzing,
  onRunAgents,
}: {
  workspace: WorkspaceDetail;
  analyzing: boolean;
  onRunAgents: () => Promise<void>;
}) {
  const [dpiOpen, setDpiOpen] = useState(false);
  const [dpiData, setDpiData] = useState<DPISchemasResult | null>(null);
  const [dpiLoading, setDpiLoading] = useState(false);
  const [dpiError, setDpiError] = useState<string | null>(null);
  const [activeSchemaKey, setActiveSchemaKey] = useState<string | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);

  const dpr = workspace.snapshot?.dpr_ready;
  const clearance = workspace.snapshot?.clearance_pipeline;
  const pollution = workspace.snapshot?.pollution_assessment;

  const toggleDpi = async () => {
    const next = !dpiOpen;
    setDpiOpen(next);
    if (next && !dpiData && !dpiLoading) {
      setDpiLoading(true);
      setDpiError(null);
      try {
        const res = await fetchDpiSchemas(workspace.id);
        setDpiData(res);
        const keys = Object.keys(res.schemas ?? {});
        if (keys.length > 0) setActiveSchemaKey(keys[0]);
      } catch (err) {
        setDpiError(err instanceof Error ? err.message : "Could not load DPI schemas.");
      } finally {
        setDpiLoading(false);
      }
    }
  };

  const schemaKeys = Object.keys(dpiData?.schemas ?? {});
  const selectedKey = activeSchemaKey && schemaKeys.includes(activeSchemaKey) ? activeSchemaKey : schemaKeys[0] ?? null;
  const selectedPayload = selectedKey ? dpiData?.schemas?.[selectedKey] : dpiData?.schemas;

  const copySchemaJson = () => {
    if (!selectedPayload) return;
    try {
      navigator.clipboard.writeText(JSON.stringify(selectedPayload, null, 2)).then(() => {
        setCopiedSchema(true);
        setTimeout(() => setCopiedSchema(false), 1800);
      });
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary CTA Card: 1-Click Regulatory Submission Bundle (.zip) */}
      <section className="surface overflow-hidden rounded-[1.75rem]">
        <div className="border-b border-rule/80 bg-gradient-to-br from-wash/60 via-card to-pop-soft/35 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-card/90 px-3 py-1 text-xs font-semibold text-brand ring-1 ring-rule">
                <FileArchive className="size-3.5" aria-hidden /> 1-Click Regulatory Submission Bundle (.zip)
              </p>
              <h3 className="serif mt-3 text-2xl text-ink sm:text-[1.75rem]">
                Compiled MP Regulatory &amp; Bankable DPR Packet
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Pre-filled with {workspace.name} specs (<Mono>{workspace.nic_code}</Mono> · {workspace.cpcb_category} Category · {workspace.district} District). Ready for Invest MP e-Nivesh, MPPCB XGN, MPIDC land desk, and bank appraisal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={packetZipUrl(workspace.id)}
                download
                className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2"
              >
                <Download className="size-4" aria-hidden /> Download Bundle (.zip)
              </a>
              {dpr?.download_url ? (
                <a
                  href={apiUrl(dpr.download_url)}
                  download
                  className="inline-flex items-center gap-2 rounded-full border border-rule bg-card px-4 py-3 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
                >
                  <FileText className="size-4 text-brand" aria-hidden /> Standalone Bankable DPR ({dpr.primary_format ?? "PDF"})
                </a>
              ) : (
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void onRunAgents()}
                  className="inline-flex items-center gap-2 rounded-full border border-rule bg-card px-4 py-3 text-xs font-semibold text-ink-2 transition hover:border-brand hover:text-brand disabled:opacity-50"
                >
                  <RefreshCw className={cn("size-3.5", analyzing && "animate-spin")} aria-hidden />
                  Compile Standalone DPR Link
                </button>
              )}
            </div>
          </div>

          {dpr?.financial_highlights && (
            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-rule/80 bg-card/85 p-4 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-muted">Project IRR</dt>
                <dd className="tnum mt-0.5 font-mono text-base font-semibold text-kept">{dpr.financial_highlights.project_irr_pct}%</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Average DSCR</dt>
                <dd className="tnum mt-0.5 font-mono text-base font-semibold text-ink">{dpr.financial_highlights.average_dscr}x</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Net Effective Capex</dt>
                <dd className="tnum mt-0.5 font-mono text-base font-semibold text-brand">₹ {dpr.net_effective_capex_cr} Cr</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Bankability Score</dt>
                <dd className="tnum mt-0.5 font-mono text-base font-semibold text-ink">{dpr.bankability_score}/100</dd>
              </div>
            </dl>
          )}
        </div>

        {/* 4 Compiled PDFs + manifest.json */}
        <ul className="divide-y divide-rule/70">
          {BUNDLE_DOCUMENTS.map((doc, idx) => (
            <li key={doc.file} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7">
              <div className="flex min-w-0 items-start gap-3">
                <span className="tnum grid size-7 shrink-0 place-items-center rounded-lg bg-paper-2 font-mono text-xs font-semibold text-ink-2">
                  0{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-brand">{doc.file}</p>
                  <p className="mt-0.5 text-sm font-medium text-ink">{doc.title}</p>
                  <p className="text-xs text-muted">{doc.desc}</p>
                </div>
              </div>
              <span className="rounded-full bg-kept-soft px-2.5 py-0.5 text-[11px] font-semibold text-kept">
                Included in .zip
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Clearance Pipeline Stages & Pollution Preview */}
      {clearance ? (
        <div className="space-y-6">
          <ClearancePipelineCard card={clearance} />
          {pollution && <PollutionAssessmentCard card={pollution} />}
        </div>
      ) : (
        <div className="surface rounded-[1.5rem] p-6 text-center">
          <p className="serif text-xl text-ink">Clearance Pipeline &amp; CPCB Consent Stages</p>
          <p className="mt-1.5 text-sm text-muted">
            Run OS agents to compute Track A/B parallel Invest MP clearances, Lok Seva SLAs, and MPPCB CTE prerequisites.
          </p>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => void onRunAgents()}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-2 disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
            Generate Clearance Timeline
          </button>
        </div>
      )}

      {/* Collapsible India Stack / DPI Export Schemas Viewer */}
      <section className="surface overflow-hidden rounded-[1.5rem]">
        <button
          type="button"
          onClick={() => void toggleDpi()}
          aria-expanded={dpiOpen}
          className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-paper/60 sm:px-7"
        >
          <div className="flex items-center gap-2.5">
            {dpiOpen ? <ChevronDown className="size-4 text-brand" aria-hidden /> : <ChevronRight className="size-4 text-brand" aria-hidden />}
            <Code2 className="size-4 text-brand" aria-hidden />
            <div>
              <h3 className="text-sm font-semibold text-ink">India Stack / DPI Export Schemas</h3>
              <p className="text-xs text-muted">Machine-readable JSON payloads for Invest MP e-Nivesh, MPPCB XGN, Udyam, GSTN &amp; TReDS.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1 text-[11px] font-semibold text-amber">
            <ShieldCheck className="size-3.5" aria-hidden />
            Export-ready schemas (sandbox onboarding required for live gov submission)
          </span>
        </button>

        {dpiOpen && (
          <div className="border-t border-rule/80 bg-paper/45 p-5 sm:p-7">
            <p className="mb-3 rounded-xl border border-amber/25 bg-amber-soft/70 px-3.5 py-2.5 text-xs font-medium text-amber">
              {dpiData?.disclaimer || "Export-ready schemas (sandbox onboarding required for live gov submission)"}
            </p>

            {dpiLoading && (
              <div className="flex items-center gap-2 py-6 text-xs text-muted">
                <Loader2 className="size-4 animate-spin text-brand" aria-hidden /> Loading India Stack DPI schemas…
              </div>
            )}

            {dpiError && (
              <p className="rounded-xl bg-broken-soft px-3.5 py-2.5 text-xs text-broken">{dpiError}</p>
            )}

            {!dpiLoading && !dpiError && dpiData && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {schemaKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveSchemaKey(key)}
                        className={cn(
                          "rounded-full px-3 py-1 font-mono text-xs font-medium transition-colors",
                          selectedKey === key ? "bg-brand text-white" : "border border-rule bg-card text-ink-2 hover:text-ink",
                        )}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={copySchemaJson}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-3 py-1 text-xs font-medium text-ink-2 hover:border-brand hover:text-brand"
                  >
                    {copiedSchema ? <Check className="size-3 text-kept" /> : <Copy className="size-3" />}
                    {copiedSchema ? "Copied JSON" : "Copy JSON"}
                  </button>
                </div>

                <pre className="mt-3 max-h-96 overflow-auto rounded-2xl border border-rule bg-card p-4 font-mono text-xs leading-relaxed text-ink">
                  {JSON.stringify(selectedPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
