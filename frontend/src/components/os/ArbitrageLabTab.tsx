import { ArrowRight, CheckCircle2, IndianRupee, Loader2, MapPin, PencilRuler, Play, RefreshCw, Scale, Truck, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  type WorkspaceAnalysisOverrides,
  type WorkspaceDetail,
} from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";
import { ArbitrageDebateCard } from "../mp-cards";
import { FactoryBlueprint } from "./FactoryBlueprint";
import { SensitivitySandbox } from "./SensitivitySandbox";

const ORIGIN_PRESETS = ["Ankleshwar", "Pune", "Mumbai", "Ahmedabad", "Nagpur"];
const DEST_PRESETS = ["JNPT Mumbai", "Delhi NCR", "Central India", "Bengaluru"];

export function ArbitrageLabTab({
  workspace,
  analyzing,
  onRunFullAnalysis,
  onWorkspaceUpdated,
}: {
  workspace: WorkspaceDetail;
  analyzing: boolean;
  onRunFullAnalysis: (overrides?: WorkspaceAnalysisOverrides) => Promise<void>;
  onWorkspaceUpdated?: (updated: WorkspaceDetail) => void;
}) {
  const [origin, setOrigin] = useState(workspace.raw_material_origin || "Mumbai");
  const [destination, setDestination] = useState(workspace.customer_region || "Delhi NCR");
  const [runningArb, setRunningArb] = useState(false);
  const [arbError, setArbError] = useState<string | null>(null);
  const [arbNotice, setArbNotice] = useState<string | null>(null);
  const [arbRunSeq, setArbRunSeq] = useState(0);
  const [showStudio, setShowStudio] = useState(false);

  useEffect(() => {
    setOrigin(workspace.raw_material_origin || "Mumbai");
    setDestination(workspace.customer_region || "Delhi NCR");
  }, [workspace.id, workspace.raw_material_origin, workspace.customer_region]);

  const snapshot = workspace.snapshot ?? {};
  const arbitrage = snapshot.arbitrage_debate ?? snapshot.arbitrage ?? null;
  const zone = snapshot.zone_assessment;
  const subsidy = snapshot.subsidy_breakdown;
  const gravity = snapshot.supply_chain_gravity;
  const panchayat = snapshot.panchayat_protocol;

  const handleRunArbitrage = async (e: FormEvent) => {
    e.preventDefault();
    if (runningArb || analyzing) return;
    const cleanOrigin = origin.trim() || "Mumbai";
    const cleanDestination = destination.trim() || "Delhi NCR";
    setRunningArb(true);
    setArbError(null);
    setArbNotice(null);
    try {
      await onRunFullAnalysis({
        raw_material_origin: cleanOrigin,
        customer_region: cleanDestination,
      });
      setArbRunSeq((s) => s + 1);
      setArbNotice(`Arbitrage & OSRM corridor agents updated for ${cleanOrigin} → ${cleanDestination}.`);
    } catch (err) {
      setArbError(err instanceof Error ? err.message : "Could not run arbitrage debate.");
    } finally {
      setRunningArb(false);
    }
  };

  const corridorDirty =
    origin.trim() !== workspace.raw_material_origin || destination.trim() !== workspace.customer_region;

  return (
    <div className="space-y-6">
      {/* Corridor & Arbitrage Control Bar */}
      <form onSubmit={handleRunArbitrage} className="surface rounded-[1.5rem] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <Scale className="size-3.5" aria-hidden /> Multi-Agent Arbitrage &amp; OSRM Freight Lab
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Test how raw-material inbound and finished-goods outbound corridors shift 5-year net NPV across MPIDC zones.
            </p>
          </div>
          {corridorDirty && (
            <button
              type="button"
              disabled={analyzing}
              onClick={() =>
                void onRunFullAnalysis({
                  raw_material_origin: origin.trim() || workspace.raw_material_origin,
                  customer_region: destination.trim() || workspace.customer_region,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-wash px-3.5 py-2 text-xs font-semibold text-brand transition-colors hover:bg-brand hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={cn("size-3.5", analyzing && "animate-spin")} aria-hidden />
              Save Corridor &amp; Re-Run Full Plant
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <label className="block text-xs font-medium text-ink-2">
              Inbound Raw Material Origin
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="e.g. Ankleshwar, Pune, Mumbai"
                className="mt-1 h-10 w-full rounded-xl border border-rule bg-paper/50 px-3 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ORIGIN_PRESETS.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setOrigin(city)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    origin === city ? "bg-brand text-white" : "bg-paper-2 text-ink-2 hover:text-ink",
                  )}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-2">
              Customer Destination Region
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. JNPT Mumbai, Delhi NCR"
                className="mt-1 h-10 w-full rounded-xl border border-rule bg-paper/50 px-3 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DEST_PRESETS.map((hub) => (
                <button
                  key={hub}
                  type="button"
                  onClick={() => setDestination(hub)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    destination === hub ? "bg-brand text-white" : "bg-paper-2 text-ink-2 hover:text-ink",
                  )}
                >
                  {hub}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={runningArb || analyzing}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand px-5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2 disabled:opacity-60"
          >
            {runningArb || analyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {runningArb || analyzing ? "Debating Zones…" : "Run Arbitrage Agents"}
          </button>
        </div>

        {arbNotice && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-kept-soft/75 px-3.5 py-2 text-xs font-medium text-kept" role="status">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
            {arbNotice}
          </p>
        )}

        {arbError && (
          <p className="mt-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs font-medium text-broken" role="alert">
            {arbError}
          </p>
        )}
      </form>

      {/* Live Policy & CapEx What-If Simulator */}
      <SensitivitySandbox
        key={workspace.id}
        workspace={workspace}
        origin={origin}
        destination={destination}
        analyzing={analyzing}
        onApply={onRunFullAnalysis}
      />

      {/* Arbitrage Debate Card */}
      {arbitrage ? (
        <ArbitrageDebateCard
          key={`${arbitrage.recommended_zone_id}-${arbitrage.inputs.raw_material_origin}-${arbitrage.inputs.customer_region}-${arbRunSeq}`}
          card={arbitrage}
          className="my-0 sm:my-0"
        />
      ) : (
        <div className="surface rounded-[1.5rem] p-6 text-center sm:p-8">
          <p className="serif text-2xl text-ink">Ready to debate MPIDC zones for {workspace.name}.</p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            Click &ldquo;Run Arbitrage Agents&rdquo; above or &ldquo;Re-Run Agents&rdquo; in the OS header to compute 3-zone NPV, OSRM road freight, MPIPP subsidies, and Panchayat protocol.
          </p>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => void onRunFullAnalysis()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-2 disabled:opacity-60"
          >
            {analyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
            Run Full OS Analysis
          </button>
        </div>
      )}

      {/* Collapsible 2D Factory Design Studio (keeps financial arbitrage uncluttered by default) */}
      <section className="surface overflow-hidden rounded-[1.5rem]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <PencilRuler className="size-3.5" aria-hidden /> Interactive 2D Factory Layout Studio &amp; 3D Map Sync
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {workspace.acres} acres ·{" "}
              {workspace.snapshot?.custom_blueprint?.blocks?.length
                ? `Custom layout (${workspace.snapshot.custom_blueprint.blocks.length} blocks synced to 3D Twin)`
                : "Customize sheds, solar PV, ETP/ZLD & docks against MPPCB >=33% green belt rules"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {zone && (
              <Link
                to={`/map?zone=${encodeURIComponent(zone.recommended_zone.zone_id)}&ws=${encodeURIComponent(workspace.id)}&twin=1`}
                className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-3 py-1.5 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
              >
                Inspect 3D Twin <ArrowRight className="size-3" aria-hidden />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setShowStudio((v) => !v)}
              aria-expanded={showStudio}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition",
                showStudio ? "bg-brand text-white" : "bg-ink text-paper hover:bg-brand",
              )}
            >
              <PencilRuler className="size-3.5" aria-hidden />
              {showStudio ? "Hide Layout Studio" : "Open 2D Design Studio"}
            </button>
          </div>
        </div>
        {showStudio && (
          <div className="border-t border-rule/75 p-4 sm:p-5">
            <FactoryBlueprint workspace={workspace} onWorkspaceUpdated={onWorkspaceUpdated} />
          </div>
        )}
      </section>

      <section aria-label="Plant site intelligence summary" className="grid gap-4 md:grid-cols-2">
        {/* 1. Zone Fit */}
        <article className="surface min-w-0 rounded-[1.5rem] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <MapPin className="size-3.5 text-brand" aria-hidden /> Zone Fit
            </h3>
            {zone && (
              <span className="tnum rounded-full bg-kept-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-kept">
                Fit {zone.recommended_zone.fit_score}/100
              </span>
            )}
          </div>
          {zone ? (
            <div className="mt-3 space-y-2.5">
              <div>
                <h4 className="serif text-xl text-ink">{zone.recommended_zone.name}</h4>
                <p className="text-xs text-muted">
                  {zone.recommended_zone.district} · {zone.recommended_zone.zone_type}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-3 rounded-xl bg-paper/60 p-3 text-xs">
                <div>
                  <dt className="text-muted">Estimated Land Cost</dt>
                  <dd className="tnum mt-0.5 font-mono font-semibold text-ink">
                    ₹ {zone.recommended_zone.estimated_land_cost_cr} Cr
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">MPIDC Rate</dt>
                  <dd className="tnum mt-0.5 font-mono font-semibold text-ink">
                    ₹ {zone.recommended_zone.land_rate_inr_per_sqm.toLocaleString("en-IN")}/sq.m
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">CETP Status</dt>
                  <dd className="mt-0.5 font-medium text-ink-2">
                    {zone.infrastructure.cetp_connected ? `Connected (${zone.infrastructure.cetp_capacity_mld} MLD)` : "Standalone ETP"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Power &amp; Water</dt>
                  <dd className="tnum mt-0.5 font-medium text-ink-2">
                    ₹{zone.infrastructure.power_tariff_inr_per_kwh}/kWh · {zone.infrastructure.water_allocation_kld} KLD
                  </dd>
                </div>
              </dl>
              <Link
                to={`/map?zone=${encodeURIComponent(zone.recommended_zone.zone_id)}&ws=${encodeURIComponent(workspace.id)}&twin=1`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                Inspect 3D twin on MP map <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Run OS agents to evaluate MPIDC zone fit and infrastructure.</p>
          )}
        </article>

        {/* 2. Subsidies (MPIPP) */}
        <article className="surface min-w-0 rounded-[1.5rem] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <IndianRupee className="size-3.5 text-kept" aria-hidden /> Subsidies (MPIPP)
            </h3>
            {subsidy && (
              <span className="rounded-full bg-wash px-2.5 py-0.5 text-xs font-semibold text-brand">
                {subsidy.inputs.investment_tier} Tier
              </span>
            )}
          </div>
          {subsidy ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="serif tnum text-2xl text-kept">₹ {subsidy.total_incentive_cr} Cr</p>
                  <p className="text-xs text-muted">{subsidy.policy_framework}</p>
                </div>
                <div className="text-right">
                  <p className="tnum font-mono text-lg font-semibold text-brand">{subsidy.effective_capex_reduction_pct}%</p>
                  <p className="text-[11px] text-muted">Effective Capex Offset</p>
                </div>
              </div>
              <ul className="min-w-0 divide-y divide-rule/60 rounded-xl border border-rule/70 bg-paper/45">
                {subsidy.incentive_items.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-medium text-ink-2">{item.name}</span>
                    <Mono className="tnum shrink-0 font-semibold text-kept">₹ {item.amount_cr} Cr</Mono>
                  </li>
                ))}
              </ul>
              <Link
                to={`/os?ws=${encodeURIComponent(workspace.id)}&tab=capital`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                Model 5-Bucket CapEx, EFCI &amp; Central+MP Schemes <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Run OS agents to model MPIPP 2021/2025 capital &amp; power incentives.</p>
          )}
        </article>

        {/* 3. Gravity (OSRM Road km & INR/ton) */}
        <article className="surface min-w-0 rounded-[1.5rem] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <Truck className="size-3.5 text-brand" aria-hidden /> Supply Chain Gravity (OSRM)
            </h3>
            {gravity && (
              <span className="tnum rounded-full bg-kept-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-kept">
                Gravity {gravity.gravity_score}/100
              </span>
            )}
          </div>
          {gravity ? (
            <div className="mt-3 space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-rule/70 bg-paper/55 p-3">
                  <p className="text-[11px] font-medium text-muted">Inbound · {gravity.inbound_corridor.origin}</p>
                  <p className="tnum mt-1 font-mono text-sm font-semibold text-ink">
                    {gravity.inbound_corridor.distance_km} km · ₹{gravity.inbound_corridor.cost_per_ton_inr}/t
                  </p>
                  <p className="tnum text-[11px] text-muted">{gravity.inbound_corridor.transit_hours} hrs transit</p>
                </div>
                <div className="rounded-xl border border-rule/70 bg-paper/55 p-3">
                  <p className="text-[11px] font-medium text-muted">Outbound · {gravity.outbound_corridor.destination}</p>
                  <p className="tnum mt-1 font-mono text-sm font-semibold text-ink">
                    {gravity.outbound_corridor.distance_km} km · ₹{gravity.outbound_corridor.cost_per_ton_inr}/t
                  </p>
                  <p className="tnum text-[11px] text-muted">{gravity.outbound_corridor.transit_hours} hrs transit</p>
                </div>
              </div>
              {gravity.multimodal_nodes.length > 0 && (
                <p className="text-xs text-ink-2">
                  Nearest multimodal hub: <span className="font-semibold text-ink">{gravity.multimodal_nodes[0].node}</span>{" "}
                  (<Mono className="tnum">{gravity.multimodal_nodes[0].distance_km} km</Mono>)
                </p>
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Run OS agents to measure OSRM road km and freight per ton.</p>
          )}
        </article>

        {/* 4. Panchayat Villages & Community Protocol */}
        <article className="surface min-w-0 rounded-[1.5rem] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <Users className="size-3.5 text-brand" aria-hidden /> Panchayat &amp; Adjacent Villages
            </h3>
            {panchayat && (
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  panchayat.friction_risk_level === "Low"
                    ? "bg-kept-soft text-kept"
                    : panchayat.friction_risk_level === "Medium"
                      ? "bg-amber-soft text-amber"
                      : "bg-broken-soft text-broken",
                )}
              >
                {panchayat.friction_risk_level} Friction
              </span>
            )}
          </div>
          {panchayat ? (
            <div className="mt-3 space-y-2.5">
              <p className="text-xs font-semibold text-ink">
                Panchayat NOC:{" "}
                <span className={panchayat.panchayat_noc_required ? "text-amber" : "text-kept"}>
                  {panchayat.panchayat_noc_required ? "Required" : "Waived (Notified MPIDC Estate)"}
                </span>
              </p>
              <p className="text-xs leading-relaxed text-ink-2">{panchayat.reason}</p>
              <ul className="divide-y divide-rule/60 rounded-xl border border-rule/70 bg-paper/45">
                {panchayat.adjacent_villages.slice(0, 4).map((v) => (
                  <li key={v.name} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="font-medium text-ink">{v.name}</span>
                    <span className="text-muted">
                      <Mono className="tnum">{v.distance_km} km</Mono> · {v.sensitivity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Run OS agents to inspect adjacent villages and NOC rules.</p>
          )}
        </article>
      </section>
    </div>
  );
}
