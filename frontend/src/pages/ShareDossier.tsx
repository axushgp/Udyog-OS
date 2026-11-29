import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Download,
  Factory,
  FileArchive,
  FileText,
  Loader2,
  MapPin,
  Printer,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Footer } from "../components/Shell";
import { Mono } from "../components/bits";
import { ImpactReceipt } from "../components/os/ImpactReceipt";
import {
  briefPdfUrl,
  formatInrCompact,
  getWorkspace,
  packetZipUrl,
  workspaceQrUrl,
  type WorkspaceDetail,
} from "../lib/os";
import { useTitle } from "../lib/useTitle";

export default function ShareDossier() {
  const { wsId } = useParams();
  const [workspace, setWorkspace] = useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useTitle(workspace ? `${workspace.name} · Investor Dossier` : "UDYOG-OS · Shareable Dossier");

  useEffect(() => {
    if (!wsId) {
      setError("Missing workspace ID.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getWorkspace(wsId)
      .then((ws) => {
        if (!cancelled) setWorkspace(ws);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || "Could not load plant dossier.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wsId]);

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <div className="surface flex items-center justify-center gap-3 rounded-[2rem] p-12 text-sm text-muted">
          <Loader2 className="size-5 animate-spin text-brand" aria-hidden /> Compiling shareable plant dossier…
        </div>
      </main>
    );
  }

  if (error || !workspace) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="surface rounded-[2rem] p-10 text-center">
          <p className="serif text-2xl text-ink">Dossier not found</p>
          <p className="mt-2 text-sm text-muted">{error || "This workspace could not be located."}</p>
          <Link
            to="/os"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Back to OS Desk
          </Link>
        </div>
      </main>
    );
  }

  const snap = workspace.snapshot ?? {};
  const arb = snap.arbitrage_debate ?? snap.arbitrage;
  const sub = snap.subsidy_breakdown;
  const clr = snap.clearance_pipeline;
  const dpr = snap.dpr_ready;
  const grav = snap.supply_chain_gravity;
  const doneCount = workspace.compliance_tasks.filter((t) => Boolean(t.done)).length;
  const quotedCount = workspace.rfq_entries.filter((r) => r.quoted_price_inr !== null).length;

  return (
    <>
      <main className="mx-auto max-w-5xl space-y-6 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            to={`/os?ws=${encodeURIComponent(workspace.id)}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-4 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Open in OS Workbench
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-4 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
            >
              <Printer className="size-3.5" aria-hidden /> Print View
            </button>
            <a
              href={briefPdfUrl(workspace.id)}
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-wash px-4 py-2 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
            >
              <FileText className="size-3.5" aria-hidden /> 1-Page Executive Brief (.pdf)
            </a>
            <a
              href={packetZipUrl(workspace.id)}
              download
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-2"
            >
              <FileArchive className="size-3.5" aria-hidden /> Regulatory Packet (.zip)
            </a>
          </div>
        </div>

        {/* First Block: Sourced impact estimate */}
        <ImpactReceipt receipt={workspace.impact_receipt} printStatic />

        {/* Verified Dossier Header with QR */}
        <section className="surface rounded-[2rem] p-6 sm:p-8 print:shadow-none">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-kept-soft px-3 py-1 text-xs font-semibold text-kept">
                <ShieldCheck className="size-3.5" aria-hidden /> UDYOG-OS Verified Banker &amp; Investor Dossier
              </p>
              <h1 className="display mt-3 text-[clamp(1.8rem,3.5vw,2.6rem)] leading-[1.06] text-ink">
                {workspace.name}
              </h1>
              <p className="mt-2 text-sm text-ink-2">
                {workspace.sector} · {workspace.plant_type} · {workspace.district} District, Madhya Pradesh
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-wash px-3 py-1 font-mono font-semibold text-brand">
                  NIC {workspace.nic_code}
                </span>
                <span className="rounded-full bg-paper-2 px-3 py-1 font-semibold text-ink">
                  CPCB {workspace.cpcb_category}
                </span>
                <span className="tnum rounded-full border border-rule bg-paper px-3 py-1 font-mono text-ink-2">
                  {workspace.acres} acres · ₹{workspace.capex_cr} Cr CapEx · {workspace.workers} workers
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-center rounded-2xl border border-rule bg-paper/60 p-3 text-center">
              <img
                src={workspaceQrUrl(workspace.id)}
                alt={`QR code for ${workspace.name} dossier`}
                className="size-28 rounded-xl border border-rule/80 bg-card p-1"
              />
              <p className="mt-1.5 font-mono text-[10.5px] font-semibold text-brand">
                Scan Live Dossier
              </p>
              <Mono className="text-[10px] text-muted">{workspace.id}</Mono>
            </div>
          </div>

          {/* Key Financial & Policy KPIs */}
          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-rule/75 pt-6 sm:grid-cols-4">
            <div className="min-w-0 rounded-2xl border border-rule/80 bg-paper/55 p-4">
              <dt className="text-[11px] font-medium text-muted">MPIPP Subsidies</dt>
              <dd className="serif tnum mt-1 text-2xl text-kept">
                ₹ {sub?.total_incentive_cr ?? dpr?.projected_subsidies_cr ?? 0} Cr
              </dd>
              <p className="mt-0.5 text-[11px] text-muted">
                {sub ? `${sub.effective_capex_reduction_pct}% CapEx offset` : "MP Industrial Policy"}
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-rule/80 bg-paper/55 p-4">
              <dt className="text-[11px] font-medium text-muted">Net Effective CapEx</dt>
              <dd className="serif tnum mt-1 text-2xl text-brand">
                ₹ {dpr?.net_effective_capex_cr ?? workspace.capex_cr} Cr
              </dd>
              <p className="mt-0.5 text-[11px] text-muted">Gross ₹ {workspace.capex_cr} Cr</p>
            </div>
            <div className="min-w-0 rounded-2xl border border-rule/80 bg-paper/55 p-4">
              <dt className="text-[11px] font-medium text-muted">Project IRR / DSCR</dt>
              <dd className="tnum mt-1 font-mono text-xl font-bold text-ink">
                {dpr?.financial_highlights ? `${dpr.financial_highlights.project_irr_pct}% · ${dpr.financial_highlights.average_dscr}x` : "—"}
              </dd>
              <p className="mt-0.5 text-[11px] text-muted">
                Bankability {dpr?.bankability_score ?? "—"}/100
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-rule/80 bg-paper/55 p-4">
              <dt className="text-[11px] font-medium text-muted">5-Yr NPV Advantage</dt>
              <dd className="serif tnum mt-1 text-2xl text-kept">
                {arb ? `+₹ ${arb.net_5yr_npv_advantage_cr.toFixed(2)} Cr` : "—"}
              </dd>
              <p className="mt-0.5 truncate text-[11px] text-muted">
                Winner: {arb?.winning_district ?? workspace.district}
              </p>
            </div>
          </dl>
        </section>

        {/* Arbitrage Summary */}
        {arb && (
          <section className="surface overflow-hidden rounded-[1.75rem] print:shadow-none">
            <header className="border-b border-rule/80 px-6 py-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <MapPin className="size-4 text-brand" aria-hidden /> Multi-District Site Arbitrage Verdict
              </h2>
              <p className="mt-1 text-xs text-ink-2">{arb.final_synthesis}</p>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-rule/70 bg-paper/60 font-semibold uppercase tracking-wider text-muted">
                    <th className="px-6 py-3">MPIDC Zone</th>
                    <th className="px-3 py-3 text-right">5-Yr Subsidies</th>
                    <th className="px-3 py-3 text-right">Land Cost</th>
                    <th className="px-3 py-3 text-right">5-Yr Freight</th>
                    <th className="px-6 py-3 text-right">Net 5-Yr Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule/70">
                  {arb.candidates.map((c) => {
                    const win = c.zone_id === arb.recommended_zone_id;
                    return (
                      <tr key={c.zone_id} className={win ? "bg-kept-soft/30 font-semibold" : "bg-card"}>
                        <td className="px-6 py-3 text-ink">
                          {c.name} <span className="text-muted">({c.district})</span>
                        </td>
                        <td className="tnum px-3 py-3 text-right font-mono text-kept">+₹ {c.incentive_5yr_cr.toFixed(2)} Cr</td>
                        <td className="tnum px-3 py-3 text-right font-mono text-ink-2">-₹ {c.land_cost_cr.toFixed(2)} Cr</td>
                        <td className="tnum px-3 py-3 text-right font-mono text-ink-2">-₹ {c.freight_5yr_cr.toFixed(2)} Cr</td>
                        <td className="tnum px-6 py-3 text-right font-mono text-ink">₹ {c.net_5yr_value_cr.toFixed(2)} Cr</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Corridor, Clearances & Execution */}
        <div className="grid gap-5 md:grid-cols-2">
          <section className="surface min-w-0 rounded-[1.5rem] p-5 print:shadow-none">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <Truck className="size-3.5 text-brand" aria-hidden /> Supply Chain &amp; Corridor
            </h2>
            {grav ? (
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Inbound ({grav.inbound_corridor.origin})</dt>
                  <dd className="tnum font-mono font-semibold text-ink">
                    {grav.inbound_corridor.distance_km} km · ₹{grav.inbound_corridor.cost_per_ton_inr}/t
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Outbound ({grav.outbound_corridor.destination})</dt>
                  <dd className="tnum font-mono font-semibold text-ink">
                    {grav.outbound_corridor.distance_km} km · ₹{grav.outbound_corridor.cost_per_ton_inr}/t
                  </dd>
                </div>
                {grav.multimodal_nodes[0] && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Nearest ICD / Rail Hub</dt>
                    <dd className="font-semibold text-ink">
                      {grav.multimodal_nodes[0].node} ({grav.multimodal_nodes[0].distance_km} km)
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-3 text-xs text-muted">Run OS analysis to compute OSRM freight gravity.</p>
            )}
          </section>

          <section className="surface min-w-0 rounded-[1.5rem] p-5 print:shadow-none">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <CalendarCheck2 className="size-3.5 text-kept" aria-hidden /> Clearances &amp; Execution Readiness
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-ink-2">
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-kept" aria-hidden /> Invest MP Critical Path
                </span>
                <Mono className="font-semibold text-ink">
                  {clr ? `${clr.critical_path_days} days (${clr.stages.length} stages)` : "—"}
                </Mono>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Factory className="size-3.5 text-brand" aria-hidden /> 12-Month Compliance Filings
                </span>
                <Mono className="font-semibold text-ink">
                  {doneCount}/{workspace.compliance_tasks.length} complete
                </Mono>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Download className="size-3.5 text-brand" aria-hidden /> Procurement RFQ Ledger
                </span>
                <Mono className="font-semibold text-ink">
                  {workspace.rfq_entries.length} vendors ({quotedCount} quoted)
                </Mono>
              </li>
              {workspace.rfq_entries[0]?.quoted_price_inr !== null && workspace.rfq_entries[0] && (
                <li className="text-[11px] text-muted">
                  Latest vendor quote: {workspace.rfq_entries[0].vendor_name} — {formatInrCompact(workspace.rfq_entries[0].quoted_price_inr)}
                </li>
              )}
            </ul>
          </section>
        </div>
      </main>
      <div className="print:hidden">
        <Footer />
      </div>
    </>
  );
}
