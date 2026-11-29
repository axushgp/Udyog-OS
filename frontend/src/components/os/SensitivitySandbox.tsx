import { ArrowRight, Check, Loader2, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  runArbitrage,
  type ArbitrageDebateData,
  type WorkspaceAnalysisOverrides,
  type WorkspaceDetail,
} from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";

function tierOf(capexCr: number): { label: string; tone: string } {
  if (capexCr >= 100) return { label: "Mega (>= ₹100 Cr)", tone: "bg-kept-soft text-kept" };
  if (capexCr >= 50) return { label: "Large (₹50–99 Cr)", tone: "bg-wash text-brand" };
  return { label: "MSME (< ₹50 Cr)", tone: "bg-paper-2 text-ink-2" };
}

export function SensitivitySandbox({
  workspace,
  origin,
  destination,
  analyzing,
  onApply,
}: {
  workspace: WorkspaceDetail;
  origin: string;
  destination: string;
  analyzing: boolean;
  onApply: (overrides: WorkspaceAnalysisOverrides) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [capex, setCapex] = useState(() => Math.min(150, Math.max(1, Math.round(workspace.capex_cr))));
  const [acres, setAcres] = useState(() => Math.min(30, Math.max(0.5, Number(workspace.acres) || 3)));
  const [workers, setWorkers] = useState(() => Math.min(500, Math.max(10, Math.round(workspace.workers))));
  const [simResult, setSimResult] = useState<ArbitrageDebateData | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    setCapex(Math.min(150, Math.max(1, Math.round(workspace.capex_cr))));
    setAcres(Math.min(30, Math.max(0.5, Number(workspace.acres) || 3)));
    setWorkers(Math.min(500, Math.max(10, Math.round(workspace.workers))));
    setSimResult(null);
    setSimError(null);
  }, [workspace.id, workspace.capex_cr, workspace.acres, workspace.workers]);

  useEffect(() => {
    if (!open) return;
    const seq = ++seqRef.current;
    const timer = setTimeout(() => {
      setSimLoading(true);
      setSimError(null);
      runArbitrage({
        sector: workspace.sector,
        acres,
        capex_cr: capex,
        workers,
        raw_material_origin: origin.trim() || workspace.raw_material_origin,
        customer_region: destination.trim() || workspace.customer_region,
        preferred_district: workspace.district,
        district: workspace.district,
      })
        .then((card) => {
          if (seq === seqRef.current) setSimResult(card);
        })
        .catch((err: Error) => {
          if (seq === seqRef.current) setSimError(err.message || "Simulation failed.");
        })
        .finally(() => {
          if (seq === seqRef.current) setSimLoading(false);
        });
    }, 220);
    return () => clearTimeout(timer);
  }, [open, capex, acres, workers, origin, destination, workspace.sector, workspace.district, workspace.raw_material_origin, workspace.customer_region]);

  const baseline = workspace.snapshot?.arbitrage_debate ?? workspace.snapshot?.arbitrage;
  const activeCard = simResult ?? baseline ?? null;
  const topCandidate = activeCard?.candidates?.[0];
  const tier = tierOf(capex);
  const dirty =
    Math.abs(capex - workspace.capex_cr) >= 0.5 ||
    Math.abs(acres - workspace.acres) >= 0.25 ||
    workers !== workspace.workers;

  return (
    <section className="surface overflow-hidden rounded-[1.5rem]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
            <SlidersHorizontal className="size-3.5" aria-hidden /> Policy &amp; CapEx What-If Simulator
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Test how CapEx tier jumps (MSME → Large → Mega), acreage, and headcount shift MPIPP incentives and winning district NPV.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
            open
              ? "border-brand bg-brand text-white"
              : "border-brand/35 bg-wash text-brand hover:bg-brand hover:text-white",
          )}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden />
          {open ? "Hide Sliders" : "Open What-If Sliders"}
        </button>
      </div>

      {open && (
        <div className="border-t border-rule/75 bg-paper/45 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", tier.tone)}>
                {tier.label}
              </span>
              {acres > 10 && (
                <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber">
                  &gt;10 ac: MPIDC e-Bidding Triggered
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "MSME (₹10 Cr)", c: 10, a: 3, w: 60 },
                { label: "Large (₹55 Cr)", c: 55, a: 10, w: 180 },
                { label: "Mega (₹120 Cr)", c: 120, a: 20, w: 350 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setCapex(p.c);
                    setAcres(p.a);
                    setWorkers(p.w);
                  }}
                  className="rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-brand hover:text-brand"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <label className="block rounded-2xl border border-rule/80 bg-card p-3.5 text-xs">
              <span className="flex items-center justify-between font-medium text-ink-2">
                <span>Fixed CapEx</span>
                <Mono className="tnum font-semibold text-brand">₹ {capex} Cr</Mono>
              </span>
              <input
                type="range"
                aria-label="What-If Fixed CapEx in Cr"
                min={1}
                max={150}
                step={1}
                value={capex}
                onChange={(e) => setCapex(Number(e.target.value))}
                className="mt-2.5 w-full accent-[var(--color-brand)]"
              />
            </label>

            <label className="block rounded-2xl border border-rule/80 bg-card p-3.5 text-xs">
              <span className="flex items-center justify-between font-medium text-ink-2">
                <span>Land Parcel</span>
                <Mono className="tnum font-semibold text-brand">{acres} acres</Mono>
              </span>
              <input
                type="range"
                aria-label="What-If Land Area in Acres"
                min={0.5}
                max={30}
                step={0.5}
                value={acres}
                onChange={(e) => setAcres(Number(e.target.value))}
                className="mt-2.5 w-full accent-[var(--color-brand)]"
              />
            </label>

            <label className="block rounded-2xl border border-rule/80 bg-card p-3.5 text-xs">
              <span className="flex items-center justify-between font-medium text-ink-2">
                <span>Direct Workers</span>
                <Mono className="tnum font-semibold text-brand">{workers} staff</Mono>
              </span>
              <input
                type="range"
                aria-label="What-If Direct Workers"
                min={10}
                max={500}
                step={10}
                value={workers}
                onChange={(e) => setWorkers(Number(e.target.value))}
                className="mt-2.5 w-full accent-[var(--color-brand)]"
              />
            </label>
          </div>

          {simError && (
            <p className="mt-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs text-broken">{simError}</p>
          )}

          {activeCard && topCandidate && (
            <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-rule/80 bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
              <dl className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="min-w-0">
                  <dt className="text-[11px] text-muted">Simulated Winner</dt>
                  <dd className="mt-0.5 truncate text-xs font-semibold text-ink">
                    {activeCard.winning_district} ({topCandidate.tier})
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-muted">5-Yr Net NPV Edge</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-semibold text-kept">
                    +₹ {activeCard.net_5yr_npv_advantage_cr.toFixed(2)} Cr
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-muted">5-Yr Subsidies</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-semibold text-brand">
                    ₹ {topCandidate.incentive_5yr_cr.toFixed(2)} Cr
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-muted">Land / 5-Yr Freight</dt>
                  <dd className="tnum mt-0.5 font-mono text-xs font-medium text-ink-2">
                    ₹{topCandidate.land_cost_cr.toFixed(2)} / ₹{topCandidate.freight_5yr_cr.toFixed(2)} Cr
                  </dd>
                </div>
              </dl>

              <div className="flex shrink-0 items-center gap-2">
                {simLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <Loader2 className="size-3.5 animate-spin text-brand" aria-hidden /> Recalculating…
                  </span>
                )}
                {dirty && (
                  <button
                    type="button"
                    disabled={analyzing || simLoading}
                    onClick={() =>
                      void onApply({
                        capex_cr: capex,
                        acres,
                        workers,
                        raw_material_origin: origin.trim() || workspace.raw_material_origin,
                        customer_region: destination.trim() || workspace.customer_region,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-kept px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    <Check className="size-3.5" aria-hidden /> Apply &amp; Save to Plant <ArrowRight className="size-3" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
