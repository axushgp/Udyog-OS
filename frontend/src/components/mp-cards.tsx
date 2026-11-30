// Madhya Pradesh industrial intelligence cards for UDYOG-OS.
// Each component renders structured tool output from udyogos/mp_tools.py.
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Factory,
  FileText,
  Flame,
  IndianRupee,
  Info,
  Leaf,
  MapPin,
  MessageCircle,
  Network,
  Phone,
  Scale,
  ShieldAlert,
  Sparkles,
  Star,
  Truck,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type {
  ArbitrageDebateCard as ArbitrageDebateData,
  ClearancePipelineCard as ClearancePipelineData,
  ClusterSynergyCard as ClusterSynergyData,
  DPRReadyCard as DPRReadyData,
  DignitaryProtocolCard as DignitaryProtocolData,
  FutureReadinessCard as FutureReadinessData,
  OfficerContactsCard as OfficerContactsData,
  PanchayatProtocolCard as PanchayatProtocolData,
  PollutionAssessmentCard as PollutionAssessmentData,
  SubsidyBreakdownCard as SubsidyBreakdownData,
  SupplyChainGravityCard as SupplyChainGravityData,
  VendorRecommendationCard as VendorRecommendationData,
  WarehouseYieldCard as WarehouseYieldData,
  ZoneAssessmentCard as ZoneAssessmentData,
} from "../lib/chat";
import { Link } from "react-router";
import { apiUrl } from "../lib/api";
import { cn, safeUrl } from "../lib/ui";
import { Mono } from "./bits";

const panel = "rounded-[1.5rem] border border-rule/80 bg-card shadow-[0_1px_2px_rgb(40_22_80/0.04)]";

const ease = [0.16, 1, 0.3, 1] as const;

function MPFrame({ label, title, badge, children, className }: {
  label: string; title?: string; badge?: ReactNode; children: ReactNode; className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.6, ease }}
      className={cn("my-8 sm:my-10", className)}
    >
      <header className="mb-3.5 flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-snug text-ink">{label}</h3>
          {title && <p className="mt-0.5 text-sm leading-snug text-muted">{title}</p>}
        </div>
        {badge}
      </header>
      {children}
    </motion.section>
  );
}

const MPCaveat = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("rounded-2xl bg-amber-soft/80 px-5 py-3.5 text-sm leading-relaxed text-amber", className)}>
    {children}
  </p>
);

const Pill = ({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "kept" | "amber" | "broken" }) => {
  const styles = {
    neutral: "bg-paper-2 text-ink-2",
    brand: "bg-wash text-brand",
    kept: "bg-kept-soft text-kept",
    amber: "bg-amber-soft text-amber",
    broken: "bg-broken-soft text-broken",
  }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", styles)}>
      {children}
    </span>
  );
};

// ---------------------------------------------------------------------------
// 1. ZoneAssessmentCard
// ---------------------------------------------------------------------------
export function ZoneAssessmentCard({ card }: { card: ZoneAssessmentData }) {
  const z = card.recommended_zone;
  const infra = card.infrastructure;
  return (
    <MPFrame
      label="MPIDC Site & Zone Assessment"
      title={`${card.query.sector} · ${card.query.plant_type} · ${card.query.land_area_acres} acres`}
      badge={<Pill tone="kept">Fit {z.fit_score}/100</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="border-b border-rule/70 px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Mono className="text-xs text-muted">{z.zone_id} · {z.zone_type}</Mono>
              <h4 className="serif mt-1 text-[1.35rem] leading-snug text-ink">{z.name}</h4>
              <p className="mt-0.5 text-xs text-muted">{z.district} District · {z.managing_authority}</p>
            </div>
            <div className="text-right">
              <p className="tnum text-lg font-semibold text-ink">INR {z.estimated_land_cost_cr} Cr</p>
              <p className="text-xs text-muted">INR {z.land_rate_inr_per_sqm.toLocaleString("en-IN")}/sq.m · {z.available_contiguous_acres} ac free</p>
              <Link
                to={`/map?zone=${encodeURIComponent(z.zone_id)}`}
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <MapPin className="size-3" aria-hidden /> View on map
              </Link>
            </div>
          </div>
        </div>

        <div className="grid gap-px bg-rule/70 sm:grid-cols-3">
          <div className="bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted">Power Grid</p>
            <p className="mt-1 text-sm font-medium text-ink">{infra.power_substation}</p>
            <p className="mt-0.5 font-mono text-xs text-muted">INR {infra.power_tariff_inr_per_kwh}/kWh</p>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted">Water & CETP</p>
            <p className="mt-1 text-sm font-medium text-ink">{infra.water_source}</p>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {infra.water_allocation_kld} KLD · {infra.cetp_connected ? `CETP ${infra.cetp_capacity_mld} MLD` : "No CETP"}
            </p>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted">Connectivity</p>
            <p className="mt-1 text-sm font-medium text-ink">{infra.road_connectivity}</p>
            <p className="mt-0.5 font-mono text-xs text-muted">
              ICD {infra.rail_icd_distance_km} km · Airport {infra.nearest_airport_km} km
            </p>
          </div>
        </div>

        {card.alternative_zones.length > 0 && (
          <div className="border-t border-rule/70 px-5 py-4 sm:px-7">
            <p className="text-xs font-medium text-muted">Alternative MP Zones</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {card.alternative_zones.map((alt) => (
                <div key={alt.zone_id} className="flex items-center justify-between rounded-xl border border-rule/70 bg-paper/50 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{alt.name}</p>
                    <p className="text-xs text-muted">{alt.district} · INR {alt.land_rate_inr_per_sqm.toLocaleString("en-IN")}/sq.m</p>
                  </div>
                  <span className="tnum ml-2 shrink-0 font-mono text-xs font-semibold text-brand">{alt.fit_score}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {card.risk_flags.length > 0 && (
        <div className="mt-3 space-y-2">
          {card.risk_flags.map((flag) => (
            <MPCaveat key={flag}>{flag}</MPCaveat>
          ))}
        </div>
      )}
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 2. SubsidyBreakdownCard
// ---------------------------------------------------------------------------
export function SubsidyBreakdownCard({ card }: { card: SubsidyBreakdownData }) {
  return (
    <MPFrame
      label="State Subsidy & Incentive Model"
      title={card.policy_framework}
      badge={<Pill tone="brand">{card.inputs.investment_tier} · {card.inputs.district}</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="grid gap-px bg-rule/70 sm:grid-cols-3">
          <div className="bg-card px-5 py-5 sm:px-6">
            <p className="text-xs font-medium text-muted">Total Eligible Incentives</p>
            <p className="serif tnum mt-1 text-3xl text-kept">INR {card.total_incentive_cr} Cr</p>
          </div>
          <div className="bg-card px-5 py-5 sm:px-6">
            <p className="text-xs font-medium text-muted">Effective Capex Reduction</p>
            <p className="serif tnum mt-1 text-3xl text-brand">{card.effective_capex_reduction_pct}%</p>
          </div>
          <div className="bg-card px-5 py-5 sm:px-6">
            <p className="text-xs font-medium text-muted">Project Baseline</p>
            <p className="tnum mt-1 text-lg font-semibold text-ink">INR {card.inputs.capex_cr} Cr</p>
            <p className="text-xs text-muted">{card.inputs.employment_count} direct jobs · {card.inputs.sector}</p>
          </div>
        </div>

        <ul className="divide-y divide-rule/70 border-t border-rule/70">
          {card.incentive_items.map((item) => {
            const share = card.total_incentive_cr > 0 ? Math.min(100, Math.round((item.amount_cr / card.total_incentive_cr) * 100)) : 0;
            return (
              <li key={item.id} className="px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-ink">{item.name}</p>
                  <p className="tnum font-mono text-sm font-semibold text-kept">INR {item.amount_cr} Cr</p>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper-2" aria-hidden>
                  <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
                </div>
                <p className="mt-2 text-xs text-ink-2">{item.eligibility_basis}</p>
                <p className="mt-0.5 text-xs text-muted">{item.disbursement_schedule}</p>
              </li>
            );
          })}
        </ul>

        {card.special_sector_boosters.length > 0 && (
          <div className="border-t border-rule/70 bg-wash/35 px-5 py-4 sm:px-6">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-brand">
              <Sparkles className="size-3.5" aria-hidden /> Sector Boosters
            </p>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-2">
              {card.special_sector_boosters.map((b) => (
                <li key={b}>• {b}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 3. ClearancePipelineCard (2-track CSS grid Gantt + clickable checklists)
// ---------------------------------------------------------------------------
export function ClearancePipelineCard({ card }: { card: ClearancePipelineData }) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const toggle = (order: number) => setChecked((prev) => ({ ...prev, [order]: !prev[order] }));

  const maxDays = Math.max(card.total_estimated_days, ...card.stages.map((s) => s.estimated_actual_days), 1);
  const sequentialStages = card.stages.filter((s) => !s.parallel_eligible);
  const parallelStages = card.stages.filter((s) => s.parallel_eligible);
  const completedCount = card.stages.filter((s) => checked[s.stage_order]).length;

  return (
    <MPFrame
      label="Statutory Clearance Pipeline"
      title={`${card.single_window_portal} · ${card.context.sector}`}
      badge={<Pill tone="brand">Critical path {card.critical_path_days}d (vs {card.total_estimated_days}d serial)</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        {/* 2-Track CSS Grid Gantt */}
        <div className="border-b border-rule/70 bg-paper/50 px-5 py-5 sm:px-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">2-Track Execution Gantt</p>
            <p className="tnum text-xs text-muted">{completedCount}/{card.stages.length} stages ticked</p>
          </div>
          <div className="grid gap-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[7.5rem_1fr] sm:items-center sm:gap-3">
              <span className="text-xs font-medium text-ink-2">Track 1 · Serial</span>
              <div className="flex flex-wrap gap-1.5 overflow-x-auto rounded-xl bg-paper-2/70 p-1.5 sm:grid sm:auto-cols-fr sm:grid-flow-col">
                {sequentialStages.map((s) => {
                  const pct = Math.max(18, Math.round((s.estimated_actual_days / maxDays) * 100));
                  return (
                    <div
                      key={s.stage_order}
                      style={{ minWidth: `${Math.min(pct, 60)}%` }}
                      className="min-w-fit truncate rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-medium text-white"
                      title={`${s.clearance_name} (${s.estimated_actual_days}d)`}
                    >
                      #{s.stage_order} {s.estimated_actual_days}d
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[7.5rem_1fr] sm:items-center sm:gap-3">
              <span className="text-xs font-medium text-kept">Track 2 · Parallel</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-paper-2/70 p-1.5 sm:grid-cols-4">
                {parallelStages.map((s) => (
                  <div
                    key={s.stage_order}
                    className="truncate rounded-lg bg-kept-soft px-2.5 py-1.5 text-[11px] font-medium text-kept ring-1 ring-inset ring-kept/20"
                    title={`${s.clearance_name} (${s.estimated_actual_days}d)`}
                  >
                    #{s.stage_order} {s.estimated_actual_days}d
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Clickable Step Checklists */}
        <ul className="divide-y divide-rule/70">
          {card.stages.map((stage) => {
            const isDone = !!checked[stage.stage_order];
            const statusTone = stage.status === "exempt" ? "kept" : stage.status === "conditional" ? "amber" : "neutral";
            return (
              <li key={stage.stage_order} className={cn("transition-colors", isDone && "bg-kept-soft/25")}>
                <button
                  type="button"
                  onClick={() => toggle(stage.stage_order)}
                  className="flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-wash/30 sm:px-6"
                  aria-pressed={isDone}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                      isDone ? "border-kept bg-kept text-white" : "border-rule bg-card text-transparent",
                    )}
                  >
                    <Check className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={cn("font-medium text-ink", isDone && "line-through text-muted")}>
                        {stage.stage_order}. {stage.clearance_name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {stage.parallel_eligible && <Pill tone="kept">Parallel</Pill>}
                        <Pill tone={statusTone}>{stage.status}</Pill>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-ink-2">{stage.authority} · {stage.portal}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      SLA {stage.statutory_sla_days}d · Est. {stage.estimated_actual_days}d
                      {stage.dependencies.length > 0 && ` · After: ${stage.dependencies.join(", ")}`}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 4. OfficerContactsCard (copy-to-clipboard + Panchayat amber section)
// ---------------------------------------------------------------------------
export function OfficerContactsCard({ card }: { card: OfficerContactsData }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyValue = (key: string, value: string) => {
    try {
      navigator.clipboard.writeText(value).then(
        () => {
          setCopiedKey(key);
          setTimeout(() => setCopiedKey(null), 1800);
        },
        () => setCopiedKey(null),
      );
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <MPFrame
      label="Verified Nodal Officers & Escalation"
      title={`${card.district} District · ${card.requested_clearances.join(", ")}`}
    >
      <div className={cn(panel, "divide-y divide-rule/70 overflow-hidden")}>
        {card.officers.map((officer, idx) => (
          <div key={`${officer.email}-${idx}`} className="px-5 py-5 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-brand">{officer.clearance_type}</p>
                <h4 className="mt-0.5 font-semibold text-ink">{officer.designation}</h4>
                <p className="text-sm text-ink-2">{officer.department}</p>
              </div>
              <Pill>{officer.visiting_hours}</Pill>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{officer.office_address}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copyValue(`phone-${idx}`, officer.phone)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper/60 px-3 py-1.5 font-mono text-xs text-ink-2 transition-colors hover:border-brand/50 hover:text-brand"
              >
                {copiedKey === `phone-${idx}` ? <Check className="size-3 text-kept" /> : <Phone className="size-3" />}
                {copiedKey === `phone-${idx}` ? "Copied phone" : officer.phone}
              </button>
              <button
                type="button"
                onClick={() => copyValue(`email-${idx}`, officer.email)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper/60 px-3 py-1.5 font-mono text-xs text-ink-2 transition-colors hover:border-brand/50 hover:text-brand"
              >
                {copiedKey === `email-${idx}` ? <Check className="size-3 text-kept" /> : <Copy className="size-3" />}
                {copiedKey === `email-${idx}` ? "Copied email" : officer.email}
              </button>
            </div>
            <p className="mt-2.5 text-xs text-muted">Escalation: {officer.escalation_officer}</p>
          </div>
        ))}
      </div>

      {/* Panchayat Amber Section */}
      <MPCaveat className="mt-3 flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <strong>Gram Panchayat & Local Liaison:</strong> For plots outside notified MPIDC boundaries, coordinate Gram
          Panchayat NOC and approach-road right-of-way with the {card.district} Collectorate & DTIC GM before civil mobilization.
        </span>
      </MPCaveat>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 5. PollutionAssessmentCard
// ---------------------------------------------------------------------------
export function PollutionAssessmentCard({ card }: { card: PollutionAssessmentData }) {
  const catTone =
    card.cpcb_category === "White" || card.cpcb_category === "Green"
      ? "kept"
      : card.cpcb_category === "Orange"
        ? "amber"
        : "broken";

  return (
    <MPFrame
      label="CPCB / MPPCB Pollution Assessment"
      title={`${card.inputs.sector} · ${card.inputs.effluent_type}`}
      badge={<Pill tone={catTone}>{card.cpcb_category} Category</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="grid gap-px bg-rule/70 sm:grid-cols-4">
          <div className="bg-card px-4 py-4">
            <p className="text-xs text-muted">EIA Notification</p>
            <p className="mt-1 font-semibold text-ink">{card.eia_notification_required ? "Required" : "Exempt"}</p>
          </div>
          <div className="bg-card px-4 py-4">
            <p className="text-xs text-muted">ZLD Mandate</p>
            <p className="mt-1 font-semibold text-ink">{card.zld_mandated ? "Mandated" : "Not Mandated"}</p>
          </div>
          <div className="bg-card px-4 py-4">
            <p className="text-xs text-muted">CETP Eligible</p>
            <p className="mt-1 font-semibold text-kept">{card.cetp_connection_eligible ? "Yes" : "No"}</p>
          </div>
          <div className="bg-card px-4 py-4">
            <p className="text-xs text-muted">Est. Consent Fee</p>
            <p className="tnum mt-1 font-mono text-sm font-semibold text-ink">
              INR {card.consent_fees_estimate_inr.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className="border-t border-rule/70 px-5 py-4 sm:px-6">
          <p className="text-xs font-medium text-muted">CETP Facility</p>
          <p className="mt-0.5 text-sm font-medium text-ink">{card.cetp_facility}</p>
          <p className="mt-3 text-xs font-medium text-muted">Required Mitigation Controls</p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
            {card.required_mitigation_controls.map((ctrl) => (
              <li key={ctrl} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-kept" aria-hidden />
                <span>{ctrl}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {card.compliance_risks.map((risk) => (
        <MPCaveat key={risk} className="mt-3">{risk}</MPCaveat>
      ))}
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 6. ClusterSynergyCard
// ---------------------------------------------------------------------------
export function ClusterSynergyCard({ card }: { card: ClusterSynergyData }) {
  return (
    <MPFrame
      label="Industrial Cluster Synergy"
      title={`${card.zone} · ${card.sector}`}
      badge={<Pill tone="kept">Maturity {card.cluster_maturity_score}/100</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="grid gap-px bg-rule/70 md:grid-cols-2">
          <div className="bg-card px-5 py-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Factory className="size-3.5 text-brand" aria-hidden /> Anchor OEMs
            </p>
            <ul className="mt-3 space-y-2.5">
              {card.anchor_oems.map((oem) => (
                <li key={oem.name} className="flex items-baseline justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium text-ink">{oem.name}</p>
                    <p className="text-xs text-muted">{oem.relationship}</p>
                  </div>
                  <Mono className="shrink-0 text-xs text-brand">{oem.distance_km} km</Mono>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-card px-5 py-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Network className="size-3.5 text-brand" aria-hidden /> Upstream Suppliers
            </p>
            <ul className="mt-3 space-y-2.5">
              {card.upstream_suppliers.map((sup) => (
                <li key={sup.name} className="flex items-baseline justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium text-ink">{sup.name}</p>
                    <p className="text-xs text-muted">{sup.category}</p>
                  </div>
                  <Pill tone="neutral">{sup.count_in_cluster} units</Pill>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-rule/70 px-5 py-4 sm:px-6">
          <p className="text-xs font-medium text-muted">Shared Ecosystem Assets</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {card.shared_ecosystem_assets.map((asset) => (
              <Pill key={asset} tone="brand">{asset}</Pill>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-xs leading-relaxed text-ink-2">
            {card.synergy_benefits.map((b) => (
              <li key={b}>• {b}</li>
            ))}
          </ul>
        </div>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 7. VendorRecommendationCard (Local vs Pan-India + WhatsApp RFP deep link)
// ---------------------------------------------------------------------------
export function VendorRecommendationCard({ card }: { card: VendorRecommendationData }) {
  const [scope, setScope] = useState<"local" | "pan_india">("local");

  const whatsappUrl = (vendorName: string, category: string) => {
    const text = `Namaste ${vendorName}, we are setting up a ${card.query.plant_type} (${card.query.sector}) in ${card.query.district}, MP and would like an RFP quote for ${category} (${card.query.construction_scope}).`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <MPFrame
      label="Vetted EPC & Utility Vendors"
      title={`${card.query.construction_scope} · ${card.query.district}`}
      badge={
        <div className="inline-flex rounded-full border border-rule bg-paper p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setScope("local")}
            className={cn("rounded-full px-3 py-1 font-medium transition-colors", scope === "local" ? "bg-brand text-white" : "text-muted hover:text-ink")}
          >
            Local MP ({card.vendors.length})
          </button>
          <button
            type="button"
            onClick={() => setScope("pan_india")}
            className={cn("rounded-full px-3 py-1 font-medium transition-colors", scope === "pan_india" ? "bg-brand text-white" : "text-muted hover:text-ink")}
          >
            Pan-India Benchmark
          </button>
        </div>
      }
    >
      <div className={cn(panel, "overflow-hidden")}>
        {scope === "pan_india" && (
          <div className="border-b border-rule/70 bg-wash/40 px-5 py-3 text-xs text-ink-2 sm:px-6">
            Showing MP-local vetted vendors alongside Pan-India EPC mobilization benchmarks (+3–5 weeks mobilization, +8–12% logistics).
          </div>
        )}
        <ul className="divide-y divide-rule/70">
          {card.vendors.map((v) => (
            <li key={v.name} className="px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-brand">{v.category}</p>
                  <h4 className="mt-0.5 font-semibold text-ink">{v.name}</h4>
                  <p className="text-xs text-muted">{v.location} · Lead time {scope === "local" ? v.lead_time_weeks : v.lead_time_weeks + 4} weeks</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-pop-soft px-2.5 py-0.5 text-xs font-semibold text-ink">
                    <Star className="size-3 fill-pop text-pop" aria-hidden /> {v.rating}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-xs text-ink-2">{v.mp_track_record}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Mono className="text-xs font-semibold text-ink">{v.indicative_cost_range}</Mono>
                <a
                  href={safeUrl(whatsappUrl(v.name, v.category))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-kept px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
                >
                  <MessageCircle className="size-3.5" aria-hidden /> WhatsApp RFP
                </a>
              </div>
            </li>
          ))}
        </ul>
        {card.procurement_notes.length > 0 && (
          <div className="border-t border-rule/70 bg-paper/50 px-5 py-3.5 text-xs text-muted sm:px-6">
            {card.procurement_notes.map((n) => (
              <p key={n}>• {n}</p>
            ))}
          </div>
        )}
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 8. DignitaryProtocolCard (ranked 3 + 3 rationale bullets + Draft Invitation Memo modal)
// ---------------------------------------------------------------------------
export function DignitaryProtocolCard({ card }: { card: DignitaryProtocolData }) {
  const [memoOpen, setMemoOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const ranked = card.ranked_dignitaries?.slice(0, 3);
  const dignitaries = card.key_stakeholders.slice(0, 3);
  const rationale = card.protocol_checklist.slice(0, 3);
  const liveEnriched = card.meta?.tavily_live_enriched;

  const memoText = `INVITATION MEMORANDUM — GROUNDBREAKING & INVESTOR BRIEFING
Forum: ${card.recommended_forum}
Project Context: ${card.context.sector} (${card.context.investment_tier} Tier) — ${card.context.district}, Madhya Pradesh

Distinguished Invitees (Protocol Priority):
${ranked && ranked.length > 0
  ? ranked.map((d, i) => `${i + 1}. ${d.name} (${d.designation})\n   • ${d.invite_rationale.join("\n   • ")}`).join("\n")
  : dignitaries.map((d, i) => `${i + 1}. ${d.role} — ${d.relevance}`).join("\n")}

Key Commitments & Protocol Notes:
${rationale.map((r) => `- ${r}`).join("\n")}

We respectfully request a 20-minute briefing slot and your gracious presence for the Bhoomi Pujan ceremony.`;

  const copyMemo = () => {
    try {
      navigator.clipboard.writeText(memoText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      });
    } catch {
      /* ignore */
    }
  };

  return (
    <MPFrame
      label="Institutional Dignitary & Protocol Map"
      title={`${card.recommended_forum} · ${card.context.district}`}
      badge={
        <div className="flex flex-wrap items-center gap-1.5">
          {liveEnriched === true && <Pill tone="kept">Live Tavily Enriched</Pill>}
          {liveEnriched === false && <Pill tone="amber">Curated Static Profile</Pill>}
          <Pill tone="brand">{card.context.investment_tier}</Pill>
        </div>
      }
    >
      <div className={cn(panel, "overflow-hidden")}>
        {liveEnriched === false && (
          <div className="border-b border-rule/70 bg-amber-soft/50 px-5 py-2.5 text-xs text-amber sm:px-6">
            Live news search unavailable — showing curated MP Vidhan Sabha &amp; portfolio intelligence profile.
          </div>
        )}
        <ol className="divide-y divide-rule/70">
          {ranked && ranked.length > 0
            ? ranked.map((d, i) => (
                <li key={d.id || d.name} className="flex items-start gap-3.5 px-5 py-4 sm:px-6">
                  <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-wash font-mono text-xs font-bold text-brand">
                    #{d.rank || i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold text-ink">{d.name}</p>
                      <span className="tnum rounded-full bg-paper-2 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand">
                        Match {d.relevance_score}/100
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-ink-2">
                      {d.designation}{d.constituency ? ` · ${d.constituency}` : ""}
                    </p>
                    <ul className="mt-2 space-y-1 text-xs leading-relaxed text-ink-2">
                      {d.invite_rationale.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-1.5">
                          <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand" aria-hidden />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                    {d.live_sources && d.live_sources.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {d.live_sources.map((src, idx) => (
                          <a
                            key={src}
                            href={safeUrl(src)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline"
                          >
                            Live source {idx + 1} <ArrowUpRight className="size-3" aria-hidden />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))
            : dignitaries.map((d, i) => (
                <li key={d.role} className="flex items-start gap-3.5 px-5 py-4 sm:px-6">
                  <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-wash font-mono text-xs font-bold text-brand">
                    #{i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{d.role}</p>
                    <p className="mt-0.5 text-xs text-ink-2">{d.relevance}</p>
                    <p className="mt-1 text-xs text-muted">Protocol: {d.engagement_protocol}</p>
                  </div>
                </li>
              ))}
        </ol>

        <div className="border-t border-rule/70 bg-paper/50 px-5 py-4 sm:px-6">
          <p className="text-xs font-semibold text-muted">Protocol Rationale &amp; Checklist</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-2">
            {rationale.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setMemoOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-2"
          >
            <FileText className="size-3.5" aria-hidden /> Draft Invitation Memo
          </button>
        </div>
      </div>

      {memoOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Draft Invitation Memo">
          <div className="w-full max-w-lg overflow-hidden rounded-[1.5rem] border border-rule bg-card shadow-[var(--shadow-float)]">
            <header className="flex items-center justify-between border-b border-rule/70 px-5 py-4">
              <h4 className="font-semibold text-ink">Draft Invitation Memo</h4>
              <button type="button" onClick={() => setMemoOpen(false)} aria-label="Close modal" className="rounded-full p-1 text-muted hover:bg-paper-2 hover:text-ink">
                <X className="size-4" />
              </button>
            </header>
            <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap px-5 py-4 font-sans text-sm leading-relaxed text-ink-2">{memoText}</pre>
            <footer className="flex justify-end gap-2 border-t border-rule/70 px-5 py-3.5">
              <button type="button" onClick={copyMemo} className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper px-4 py-1.5 text-xs font-medium text-ink hover:border-brand/50">
                {copied ? <Check className="size-3.5 text-kept" /> : <Copy className="size-3.5" />}
                {copied ? "Copied" : "Copy Memo"}
              </button>
              <button type="button" onClick={() => setMemoOpen(false)} className="rounded-full bg-brand px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-2">
                Done
              </button>
            </footer>
          </div>
        </div>
      )}
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 9. DPRReadyCard (shimmer compiling state + metrics row + download button)
// ---------------------------------------------------------------------------
export function DPRReadyCard({ card }: { card: DPRReadyData }) {
  const reduce = useReducedMotion();
  const [compiling, setCompiling] = useState(!reduce);
  const fin = card.financial_highlights;

  useEffect(() => {
    if (!compiling || reduce) return;
    const t = setTimeout(() => setCompiling(false), 650);
    return () => clearTimeout(t);
  }, [compiling, reduce]);

  return (
    <MPFrame
      label="Bankable Detailed Project Report (DPR)"
      title={`${card.dpr_id} · ${card.target_location}`}
      badge={<Pill tone="kept">Bankability {card.bankability_score}/100</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        {compiling ? (
          <div className="space-y-3 p-6" aria-busy="true" aria-label="Compiling DPR">
            <div className="h-5 w-2/3 animate-pulse rounded-lg bg-paper-2" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-14 animate-pulse rounded-xl bg-paper-2" />
              <div className="h-14 animate-pulse rounded-xl bg-paper-2" />
              <div className="h-14 animate-pulse rounded-xl bg-paper-2" />
            </div>
            <div className="h-24 animate-pulse rounded-xl bg-paper-2" />
          </div>
        ) : (
          <>
            <div className="border-b border-rule/70 px-5 py-5 sm:px-6">
              <h4 className="serif text-[1.35rem] leading-snug text-ink">{card.project_name}</h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {card.export_formats.map((fmt) => (
                  <Pill key={fmt}>{fmt}</Pill>
                ))}
              </div>
            </div>

            {/* Capex & Bankability Row */}
            <div className="grid gap-px bg-rule/70 sm:grid-cols-4">
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted">Gross Capex</p>
                <p className="tnum mt-1 font-semibold text-ink">INR {card.capex_cr} Cr</p>
              </div>
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted">MP Subsidies</p>
                <p className="tnum mt-1 font-semibold text-kept">- INR {card.projected_subsidies_cr} Cr</p>
              </div>
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted">Net Effective Capex</p>
                <p className="tnum mt-1 font-semibold text-brand">INR {card.net_effective_capex_cr} Cr</p>
              </div>
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted">Bankability</p>
                <p className="tnum mt-1 font-semibold text-ink">{card.bankability_score}/100</p>
              </div>
            </div>

            {/* Financial Ratios Row (IRR, DSCR, BEP, Payback) */}
            {fin && (
              <div className="grid gap-px border-t border-rule/70 bg-rule/70 sm:grid-cols-4">
                <div className="bg-paper/40 px-5 py-3.5">
                  <p className="text-[11px] text-muted">Project IRR</p>
                  <p className="tnum mt-0.5 font-mono text-sm font-semibold text-kept">{fin.project_irr_pct}%</p>
                </div>
                <div className="bg-paper/40 px-5 py-3.5">
                  <p className="text-[11px] text-muted">Average DSCR</p>
                  <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">{fin.average_dscr}x</p>
                </div>
                <div className="bg-paper/40 px-5 py-3.5">
                  <p className="text-[11px] text-muted">Avg. Break-Even</p>
                  <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">{fin.average_bep_pct}%</p>
                </div>
                <div className="bg-paper/40 px-5 py-3.5">
                  <p className="text-[11px] text-muted">Payback Period</p>
                  <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">{fin.payback_period_years} yrs</p>
                </div>
              </div>
            )}

            <div className="border-t border-rule/70 px-5 py-4 sm:px-6">
              <p className="text-xs font-medium text-muted">Sections Included</p>
              <ul className="mt-2 grid gap-1.5 text-xs text-ink-2 sm:grid-cols-2">
                {card.sections_included.map((sec) => (
                  <li key={sec} className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 shrink-0 text-kept" aria-hidden />
                    <span>{sec}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={apiUrl(card.download_url)}
                  download
                  className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.5)] transition-colors hover:bg-brand-2"
                >
                  <Download className="size-4" aria-hidden /> Download DPR ({card.primary_format ?? "PDF"})
                </a>
                <button
                  type="button"
                  onClick={() => setCompiling(true)}
                  className="text-xs font-medium text-muted hover:text-brand"
                >
                  Re-verify sections
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 10. FutureReadinessCard (pure SVG 5-axis radar chart + 2036 badge)
// ---------------------------------------------------------------------------
export function FutureReadinessCard({ card }: { card: FutureReadinessData }) {
  // Ensure 5 axes for the pentagon radar chart
  const axes = [
    ...card.dimensions.slice(0, 4).map((d) => ({ label: d.name.split(" ")[0], score: d.score })),
    card.dimensions[4]
      ? { label: card.dimensions[4].name.split(" ")[0], score: card.dimensions[4].score }
      : { label: "2036 ESG", score: card.overall_score },
  ];

  const cx = 110;
  const cy = 110;
  const maxR = 72;
  const angleAt = (i: number) => ((Math.PI * 2) / 5) * i - Math.PI / 2;
  const pt = (i: number, ratio: number) => {
    const a = angleAt(i);
    return `${(cx + Math.cos(a) * maxR * ratio).toFixed(1)},${(cy + Math.sin(a) * maxR * ratio).toFixed(1)}`;
  };
  const polygonPoints = axes.map((ax, i) => pt(i, Math.max(0.1, Math.min(1, ax.score / 100)))).join(" ");

  return (
    <MPFrame
      label="2036 Future Readiness Score"
      title={`${card.sector} · ${card.readiness_tier}`}
      badge={<Pill tone="brand">2036 Horizon · {card.overall_score}/100</Pill>}
    >
      <div className={cn(panel, "grid gap-6 p-5 sm:grid-cols-[220px_1fr] sm:items-center sm:p-6")}>
        {/* Pure SVG 5-Axis Radar Chart */}
        <svg viewBox="0 0 220 220" className="mx-auto size-52" role="img" aria-label="5-axis 2036 readiness radar chart">
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <polygon
              key={r}
              points={[0, 1, 2, 3, 4].map((i) => pt(i, r)).join(" ")}
              fill="none"
              stroke="var(--color-rule)"
              strokeWidth="1"
            />
          ))}
          {[0, 1, 2, 3, 4].map((i) => {
            const [x, y] = pt(i, 1).split(",");
            return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--color-rule)" strokeWidth="1" />;
          })}
          <polygon
            points={polygonPoints}
            fill="color-mix(in srgb, var(--color-brand) 22%, transparent)"
            stroke="var(--color-brand)"
            strokeWidth="2"
          />
          {axes.map((ax, i) => {
            const [lx, ly] = pt(i, 1.24).split(",");
            return (
              <text key={ax.label} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-ink-2 text-[10px] font-medium">
                {ax.label}
              </text>
            );
          })}
        </svg>

        <ul className="space-y-3">
          {card.dimensions.map((dim) => (
            <li key={dim.name} className="rounded-xl border border-rule/70 bg-paper/40 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{dim.name}</p>
                <span className="tnum font-mono text-xs font-semibold text-brand">{dim.score}/100 · {dim.status}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-2">{dim.recommendation}</p>
            </li>
          ))}
        </ul>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 11. SupplyChainGravityCard
// ---------------------------------------------------------------------------
export function SupplyChainGravityCard({ card }: { card: SupplyChainGravityData }) {
  return (
    <MPFrame
      label="Supply Chain Gravity & Multimodal Freight"
      title={`${card.inputs.zone_id} · ${card.inputs.product_type}`}
      badge={<Pill tone="kept">Gravity {card.gravity_score}/100 · +{card.logistics_advantage_pct}% adv.</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="grid gap-px bg-rule/70 sm:grid-cols-2">
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Truck className="size-3.5 text-brand" aria-hidden /> Inbound Corridor
            </p>
            <p className="mt-1 font-semibold text-ink">{card.inbound_corridor.origin}</p>
            <p className="mt-0.5 text-xs text-ink-2">{card.inbound_corridor.mode}</p>
            <p className="tnum mt-2 font-mono text-xs text-muted">
              {card.inbound_corridor.distance_km} km · {card.inbound_corridor.transit_hours} hrs · INR {card.inbound_corridor.cost_per_ton_inr}/t
            </p>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <ArrowRight className="size-3.5 text-kept" aria-hidden /> Outbound Corridor
            </p>
            <p className="mt-1 font-semibold text-ink">{card.outbound_corridor.destination}</p>
            <p className="mt-0.5 text-xs text-ink-2">{card.outbound_corridor.mode}</p>
            <p className="tnum mt-2 font-mono text-xs text-muted">
              {card.outbound_corridor.distance_km} km · {card.outbound_corridor.transit_hours} hrs · INR {card.outbound_corridor.cost_per_ton_inr}/t
            </p>
          </div>
        </div>

        <div className="border-t border-rule/70 px-5 py-4 sm:px-6">
          <p className="text-xs font-medium text-muted">Multimodal Nodes</p>
          <ul className="mt-2 space-y-2">
            {card.multimodal_nodes.map((n) => (
              <li key={n.node} className="flex items-baseline justify-between gap-2 text-sm">
                <div>
                  <span className="font-medium text-ink">{n.node}</span>
                  <span className="ml-2 text-xs text-muted">{n.capability}</span>
                </div>
                <Mono className="shrink-0 text-xs text-brand">{n.distance_km} km</Mono>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 12. PanchayatProtocolCard
// ---------------------------------------------------------------------------
export function PanchayatProtocolCard({ card }: { card: PanchayatProtocolData }) {
  const riskTone = card.friction_risk_level === "Low" ? "kept" : card.friction_risk_level === "Medium" ? "amber" : "broken";
  return (
    <MPFrame
      label="Gram Panchayat & Community Protocol"
      title={`${card.zone_id} · ${card.plant_type}`}
      badge={<Pill tone={riskTone}>{card.friction_risk_level} Friction Risk</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="border-b border-rule/70 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="size-4 text-brand" aria-hidden />
            <span className="text-sm font-semibold text-ink">
              Panchayat NOC: {card.panchayat_noc_required ? "Required" : "Waived (Notified MPIDC Area)"}
            </span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{card.reason}</p>
        </div>

        <div className="grid gap-px bg-rule/70 sm:grid-cols-2">
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Users className="size-3.5" aria-hidden /> Adjacent Villages
            </p>
            <ul className="mt-2 space-y-2">
              {card.adjacent_villages.map((v) => (
                <li key={v.name} className="text-xs">
                  <span className="font-semibold text-ink">{v.name}</span> ({v.distance_km} km) — <span className="text-muted">{v.sensitivity}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Leaf className="size-3.5 text-kept" aria-hidden /> Community Mitigation
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-ink-2">
              {card.community_mitigation_steps.map((step) => (
                <li key={step}>• {step}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 13. WarehouseYieldCard
// ---------------------------------------------------------------------------
export function WarehouseYieldCard({ card }: { card: WarehouseYieldData }) {
  return (
    <MPFrame
      label="Grade-A Warehouse Yield & IRR"
      title={`${card.inputs.zone_id} · ${card.inputs.area_sqft.toLocaleString("en-IN")} sq.ft · ${card.inputs.storage_type}`}
      badge={<Pill tone="kept">IRR {card.projected_irr_pct}%</Pill>}
    >
      <div className={cn(panel, "overflow-hidden")}>
        <div className="grid gap-px bg-rule/70 sm:grid-cols-3">
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1 text-xs text-muted"><IndianRupee className="size-3" /> Market Rent</p>
            <p className="tnum mt-1 text-xl font-semibold text-ink">INR {card.market_rent_inr_per_sqft_month}/sq.ft</p>
            <p className="text-xs text-muted">Annual gross: INR {card.annual_gross_rent_cr} Cr</p>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1 text-xs text-muted"><Warehouse className="size-3" /> Build Capex</p>
            <p className="tnum mt-1 text-xl font-semibold text-ink">INR {card.estimated_build_capex_cr} Cr</p>
            <p className="text-xs text-muted">Target: {card.inputs.target_tenant_type}</p>
          </div>
          <div className="bg-card px-5 py-4">
            <p className="flex items-center gap-1 text-xs text-muted"><Flame className="size-3 text-brand" /> Gross Yield</p>
            <p className="tnum mt-1 text-xl font-semibold text-kept">{card.gross_rental_yield_pct}%</p>
            <p className="text-xs text-muted">Occupancy benchmark: {card.occupancy_benchmark_pct}%</p>
          </div>
        </div>

        <div className="border-t border-rule/70 px-5 py-4 sm:px-6">
          <p className="text-xs font-medium text-muted">Corridor Demand Drivers</p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-2">
            {card.demand_drivers.map((d) => (
              <li key={d} className="flex items-start gap-1.5">
                <Building2 className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </MPFrame>
  );
}

// ---------------------------------------------------------------------------
// 14. ArbitrageDebateCard (3-Zone NPV Comparison + Adversarial Agent Trace)
// ---------------------------------------------------------------------------
const fmtCr = (v: number) => `${v >= 0 ? "" : "-"}₹ ${Math.abs(v).toFixed(2)} Cr`;

type ArbitrageCandidate = ArbitrageDebateData["candidates"][number];

function SubsidyPopupContent({
  candidate,
  onClose,
}: {
  candidate: ArbitrageCandidate;
  onClose: () => void;
}) {
  const bd = candidate.subsidy_breakdown;
  const items = bd?.items ?? [];
  return (
    <div className="space-y-2.5 text-left">
      <div className="flex items-start justify-between gap-2 border-b border-rule/75 pb-2">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kept">
            {candidate.district} · {candidate.tier}
          </p>
          <p className="truncate text-xs font-semibold text-ink">{candidate.name}</p>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {bd?.policy_framework ?? "MP MSME Development Policy 2025 & IPP 2025"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close subsidy breakdown"
          className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      {bd && (
        <div className="flex flex-wrap gap-1.5 text-[10.5px]">
          <span className="rounded-full bg-paper-2 px-2 py-0.5 font-mono text-ink-2">
            EFCI Base: ₹{bd.efci_eligible_cr.toFixed(2)} Cr
          </span>
          <span className="rounded-full bg-wash px-2 py-0.5 font-mono text-brand">
            Multiplier: {bd.sector_multiplier.toFixed(2)}x
          </span>
          <span className="rounded-full bg-kept-soft px-2 py-0.5 font-mono text-kept">
            Net CapEx: ₹{bd.net_capex_cr.toFixed(2)} Cr
          </span>
        </div>
      )}

      {items.length > 0 ? (
        <ul className="max-h-60 divide-y divide-rule/60 overflow-y-auto pr-0.5 text-[11px]">
          {items.map((it) => (
            <li key={it.id || it.name} className="flex items-start justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{it.name}</p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-muted">
                  {it.basis ? `Applied on: ${it.basis}` : ""}
                  {it.basis && it.formula ? " · " : ""}
                  {it.formula}
                </p>
              </div>
              <Mono className="tnum shrink-0 font-semibold text-kept">
                +₹ {it.amount_cr.toFixed(2)} Cr
              </Mono>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted">
          Total eligible 5-year relief is ₹{Math.abs(candidate.incentive_5yr_cr).toFixed(2)} Cr (Capital IPA + Power + Stamp Duty + Interest Subvention). Click &ldquo;Run Arbitrage Agents&rdquo; to refresh itemized lines.
        </p>
      )}

      <div className="flex items-center justify-between border-t border-rule/75 pt-2 text-xs font-semibold">
        <span className="text-ink-2">Total 5-Yr Subsidies Applied</span>
        <Mono className="tnum text-kept">+₹ {Math.abs(candidate.incentive_5yr_cr).toFixed(2)} Cr</Mono>
      </div>
    </div>
  );
}

export function ArbitrageDebateCard({ card, className }: { card: ArbitrageDebateData; className?: string }) {
  const adv = Number(card.net_5yr_npv_advantage_cr ?? 0);
  const [popupState, setPopupState] = useState<{
    candidate: ArbitrageCandidate;
    top: number;
    left: number;
    pinned: boolean;
  } | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setPopupState((prev) => (prev && !prev.pinned ? null : prev));
    }, 180);
  };

  const openPopupForTrigger = (el: HTMLElement, candidate: ArbitrageCandidate, pinned: boolean) => {
    clearCloseTimer();
    const rect = el.getBoundingClientRect();
    const boxW = Math.min(370, window.innerWidth - 24);
    const estH = 310;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - boxW / 2), window.innerWidth - boxW - 12);
    const showAbove = rect.bottom + estH + 14 > window.innerHeight && rect.top > estH;
    const top = showAbove ? Math.max(12, rect.top - estH - 8) : Math.min(window.innerHeight - 16, rect.bottom + 8);
    setPopupState({ candidate, top, left, pinned });
  };

  useEffect(() => {
    if (!popupState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopupState(null);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (popupRef.current && e.target instanceof Node && !popupRef.current.contains(e.target)) {
        setPopupState(null);
      }
    };
    const onScroll = () => setPopupState(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [popupState]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <MPFrame
      label="Multi-Agent Site & Subsidy Arbitrage"
      title={`${card.inputs.sector} · ${card.inputs.acres} ac · ₹${card.inputs.capex_cr} Cr · ${card.inputs.raw_material_origin} → ${card.inputs.customer_region}`}
      badge={<Pill tone="kept">+₹ {adv.toFixed(2)} Cr vs runner-up</Pill>}
      className={className}
    >
      <div className={cn(panel, "overflow-hidden")}>
        {/* Winning Zone Header */}
        <div className="border-b border-rule/70 px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone="kept">Winning Zone</Pill>
                {card.meta?.route_source && <Pill tone="brand">{card.meta.route_source}</Pill>}
                {card.meta?.llm_synthesized && <Pill tone="neutral">LLM Arbitrated</Pill>}
              </div>
              <h4 className="serif mt-2 text-[1.4rem] leading-snug text-ink">{card.recommended_zone_name}</h4>
              <p className="mt-0.5 text-xs text-muted">
                {card.winning_district} District · <Mono>{card.recommended_zone_id}</Mono> · {card.inputs.workers} workers
              </p>
              <Link
                to={`/map?zone=${encodeURIComponent(card.recommended_zone_id)}`}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <MapPin className="size-3" aria-hidden /> Inspect on MP zone map
              </Link>
            </div>
            <div className="rounded-2xl border border-kept/25 bg-kept-soft/50 px-4 py-3 text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-kept">5-Yr Net NPV Advantage</p>
              <p className="serif tnum mt-0.5 text-2xl font-semibold text-kept sm:text-3xl">+₹ {adv.toFixed(2)} Cr</p>
              <p className="text-[11px] text-ink-2">after land &amp; OSRM freight</p>
            </div>
          </div>
        </div>

        {/* 3-Zone Comparison Grid / Table */}
        <div className="overflow-x-auto border-b border-rule/70">
          <table className="w-full min-w-[660px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-rule/70 bg-paper/60 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <th scope="col" className="px-5 py-3 sm:px-6">Zone &amp; Tier</th>
                <th scope="col" className="px-3 py-3 text-right">5-Yr Subsidies</th>
                <th scope="col" className="px-3 py-3 text-right">Land Cost</th>
                <th scope="col" className="px-3 py-3 text-right">5-Yr OSRM Freight</th>
                <th scope="col" className="px-3 py-3 text-right">Net 5-Yr Value</th>
                <th scope="col" className="px-5 py-3 text-right sm:px-6">ZLD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {card.candidates.map((c) => {
                const winner = c.zone_id === card.recommended_zone_id;
                return (
                  <tr key={c.zone_id} className={cn("transition-colors", winner ? "bg-kept-soft/25" : "bg-card hover:bg-paper/40")}>
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-ink">{c.name}</span>
                        {winner && <Pill tone="kept">Winner</Pill>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {c.district} · {c.tier}
                        {c.verdict ? ` · ${c.verdict}` : ""}
                      </p>
                    </td>
                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs font-semibold text-kept">
                      <button
                        type="button"
                        onMouseEnter={(e) => {
                          if (!popupState?.pinned) openPopupForTrigger(e.currentTarget, c, false);
                        }}
                        onMouseLeave={scheduleClose}
                        onFocus={(e) => {
                          if (!popupState?.pinned) openPopupForTrigger(e.currentTarget, c, false);
                        }}
                        onBlur={scheduleClose}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (popupState?.pinned && popupState.candidate.zone_id === c.zone_id) {
                            setPopupState(null);
                          } else {
                            openPopupForTrigger(e.currentTarget, c, true);
                          }
                        }}
                        aria-label={`View subsidy breakdown for ${c.district}`}
                        aria-expanded={popupState?.candidate.zone_id === c.zone_id}
                        className="inline-flex items-center gap-1 rounded-full border border-kept/35 bg-kept-soft/70 px-2.5 py-1 font-mono text-xs font-semibold text-kept underline-offset-2 transition hover:bg-kept hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kept"
                      >
                        <span>+₹ {Math.abs(c.incentive_5yr_cr).toFixed(2)} Cr</span>
                        <Info className="size-3 shrink-0" aria-hidden />
                      </button>
                    </td>
                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs text-ink-2">
                      -₹ {Math.abs(c.land_cost_cr).toFixed(2)} Cr
                    </td>
                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right">
                      <span className="block font-mono text-xs text-ink-2">-₹ {Math.abs(c.freight_5yr_cr).toFixed(2)} Cr</span>
                      <span className="block font-mono text-[10.5px] text-muted">₹{c.annual_freight_cr.toFixed(2)} Cr/yr</span>
                    </td>
                    <td className={cn("tnum whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm font-semibold", winner ? "text-kept" : "text-ink")}>
                      {fmtCr(c.net_5yr_value_cr)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right sm:px-6">
                      <Pill tone={c.zld_required ? "amber" : "kept"}>
                        {c.zld_required ? "ZLD Req." : "CETP Ready"}
                      </Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Adversarial Agent Trace */}
        <div className="bg-paper/35 px-5 py-5 sm:px-7">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <Scale className="size-3.5 text-brand" aria-hidden /> Adversarial Agent Trace
            </p>
            <span className="text-[11px] text-muted">Strategist vs Critic · Verified Arbitrage Ledger</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-brand/20 bg-wash/45 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand">
                <Sparkles className="size-3.5" aria-hidden /> Subsidy Strategist
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{card.strategist_claim}</p>
            </div>
            <div className="rounded-2xl border border-amber/25 bg-amber-soft/50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber">
                <ShieldAlert className="size-3.5" aria-hidden /> Logistics &amp; Compliance Critic
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{card.critic_rebuttal}</p>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-kept/25 bg-kept-soft/45 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-kept">
              <CheckCircle2 className="size-3.5" aria-hidden /> Arbitrage Arbiter · Final Synthesis
            </p>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink">{card.final_synthesis}</p>
          </div>

          {card.debate_trace.length > 0 && (
            <ol className="mt-4 divide-y divide-rule/60 rounded-2xl border border-rule/80 bg-card">
              {card.debate_trace.map((step, idx) => (
                <li key={`${step.agent}-${idx}`} className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-ink">{step.agent}</span>
                    <span className="mx-1.5 text-muted" aria-hidden>·</span>
                    <span className="text-ink-2">{step.point}</span>
                  </div>
                  {typeof step.delta_cr === "number" && (
                    <Mono
                      className={cn(
                        "tnum shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        step.delta_cr >= 0 ? "bg-kept-soft text-kept" : "bg-broken-soft text-broken",
                      )}
                    >
                      {step.delta_cr >= 0 ? "+" : "-"}₹ {Math.abs(step.delta_cr).toFixed(2)} Cr
                    </Mono>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {popupState &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            role="dialog"
            aria-label={`Subsidy breakdown for ${popupState.candidate.district}`}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: popupState.top,
              left: popupState.left,
              width: "min(370px, calc(100vw - 24px))",
              zIndex: 80,
            }}
            className="rounded-2xl border border-kept/35 bg-card p-4 shadow-[var(--shadow-float)] ring-1 ring-ink/5 backdrop-blur-md"
          >
            <SubsidyPopupContent candidate={popupState.candidate} onClose={() => setPopupState(null)} />
          </div>,
          document.body,
        )}
    </MPFrame>
  );
}

export { ArrowUpRight };
