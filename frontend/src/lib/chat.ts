// The chat's client side: sends the conversation to /api/chat and reads the reply as server-sent events.
// The conversation lives only in this browser tab (sessionStorage); the server keeps no record of it.
import { apiUrl } from "./api";

export interface ReviewIssue {
  category: string; label: string; polarity: "problem" | "positive"; count: number; of: number;
  quotes: { text: string; date: string; rating: number | null; link: string; evidence: string }[];
}

export interface ZoneAssessmentCard {
  kind: "zone_assessment";
  query: { location: string; sector: string; plant_type: string; land_area_acres: number };
  recommended_zone: {
    zone_id: string; name: string; district: string; managing_authority: string; zone_type: string;
    fit_score: number; land_rate_inr_per_sqm: number; estimated_land_cost_cr: number; available_contiguous_acres: number;
  };
  infrastructure: {
    power_substation: string; power_tariff_inr_per_kwh: number; water_source: string; water_allocation_kld: number;
    cetp_connected: boolean; cetp_capacity_mld: number; road_connectivity: string; rail_icd_distance_km: number; nearest_airport_km: number;
  };
  alternative_zones: { zone_id: string; name: string; district: string; fit_score: number; land_rate_inr_per_sqm: number }[];
  risk_flags: string[];
}

export interface SubsidyBreakdownCard {
  kind: "subsidy_breakdown";
  inputs: { district: string; sector: string; capex_cr: number; employment_count: number; investment_tier: string };
  policy_framework: string;
  total_incentive_cr: number;
  effective_capex_reduction_pct: number;
  incentive_items: { id: string; name: string; amount_cr: number; disbursement_schedule: string; eligibility_basis: string }[];
  special_sector_boosters: string[];
}

export interface ClearancePipelineCard {
  kind: "clearance_pipeline";
  context: { sector: string; zone_type: string; investment_tier: string };
  single_window_portal: string;
  total_estimated_days: number;
  critical_path_days: number;
  stages: {
    stage_order: number; clearance_name: string; authority: string; portal: string;
    statutory_sla_days: number; estimated_actual_days: number; parallel_eligible: boolean;
    dependencies: string[]; status: string;
  }[];
}

export interface OfficerContactsCard {
  kind: "officer_contacts";
  district: string;
  requested_clearances: string[];
  officers: {
    department: string; clearance_type: string; designation: string; office_address: string;
    phone: string; email: string; escalation_officer: string; visiting_hours: string;
  }[];
}

export interface PollutionAssessmentCard {
  kind: "pollution_assessment";
  inputs: { sector: string; process_description: string; effluent_type: string };
  cpcb_category: string;
  eia_notification_required: boolean;
  zld_mandated: boolean;
  cetp_connection_eligible: boolean;
  cetp_facility: string;
  consent_fees_estimate_inr: number;
  required_mitigation_controls: string[];
  compliance_risks: string[];
}

export interface ClusterSynergyCard {
  kind: "cluster_synergy";
  sector: string;
  zone: string;
  cluster_maturity_score: number;
  anchor_oems: { name: string; distance_km: number; relationship: string }[];
  upstream_suppliers: { name: string; category: string; count_in_cluster: number }[];
  shared_ecosystem_assets: string[];
  synergy_benefits: string[];
}

export interface VendorRecommendationCard {
  kind: "vendor_recommendation";
  query: { plant_type: string; construction_scope: string; sector: string; district: string };
  vendors: {
    name: string; category: string; location: string; indicative_cost_range: string;
    lead_time_weeks: number; mp_track_record: string; rating: number;
  }[];
  procurement_notes: string[];
}

export interface DignitaryProtocolCard {
  kind: "dignitary_protocol";
  context: { district: string; sector: string; investment_tier: string };
  recommended_forum: string;
  key_stakeholders: { role: string; relevance: string; engagement_protocol: string }[];
  ranked_dignitaries?: {
    rank: number;
    id: string;
    name: string;
    designation: string;
    party: string;
    constituency: string;
    relevance_score: number;
    invite_rationale: string[];
    live_sources?: string[];
  }[];
  protocol_checklist: string[];
  meta?: { data_source?: string; tavily_live_enriched?: boolean; llm_synthesized?: boolean };
}

export interface DPRReadyCard {
  kind: "dpr_ready";
  dpr_id: string;
  project_name: string;
  target_location: string;
  capex_cr: number;
  projected_subsidies_cr: number;
  net_effective_capex_cr: number;
  sections_included: string[];
  export_formats: string[];
  download_url: string;
  bankability_score: number;
  primary_format?: string;
  financial_highlights?: {
    project_irr_pct: number;
    average_dscr: number;
    minimum_dscr: number;
    average_bep_pct: number;
    payback_period_years: number;
    bankability_score: number;
  };
}

export interface FutureReadinessCard {
  kind: "future_readiness";
  sector: string;
  overall_score: number;
  readiness_tier: string;
  dimensions: { name: string; score: number; status: string; recommendation: string }[];
  inputs_evaluated: { construction_specs: Record<string, unknown>; energy_plan: Record<string, unknown> };
}

export interface SupplyChainGravityCard {
  kind: "supply_chain_gravity";
  inputs: { zone_id: string; raw_material_origin: string; customer_region: string; product_type: string };
  gravity_score: number;
  inbound_corridor: { origin: string; distance_km: number; transit_hours: number; cost_per_ton_inr: number; mode: string };
  outbound_corridor: { destination: string; distance_km: number; transit_hours: number; cost_per_ton_inr: number; mode: string };
  multimodal_nodes: { node: string; distance_km: number; capability: string }[];
  logistics_advantage_pct: number;
}

export interface PanchayatProtocolCard {
  kind: "panchayat_protocol";
  zone_id: string;
  plant_type: string;
  friction_risk_level: string;
  panchayat_noc_required: boolean;
  reason: string;
  adjacent_villages: { name: string; distance_km: number; sensitivity: string }[];
  community_mitigation_steps: string[];
}

export interface WarehouseYieldCard {
  kind: "warehouse_yield";
  inputs: { zone_id: string; area_sqft: number; storage_type: string; target_tenant_type: string };
  market_rent_inr_per_sqft_month: number;
  estimated_build_capex_cr: number;
  annual_gross_rent_cr: number;
  gross_rental_yield_pct: number;
  projected_irr_pct: number;
  occupancy_benchmark_pct: number;
  demand_drivers: string[];
}

export interface SubsidyBreakdownItem {
  id: string;
  name: string;
  basis: string;
  formula: string;
  amount_cr: number;
  category?: string;
}

export interface CandidateSubsidyBreakdown {
  policy_framework: string;
  investment_tier: string;
  efci_eligible_cr: number;
  sector_multiplier: number;
  net_capex_cr: number;
  items: SubsidyBreakdownItem[];
}

export interface ArbitrageDebateCard {
  kind: "arbitrage_debate";
  inputs: {
    sector: string;
    acres: number;
    capex_cr: number;
    workers: number;
    raw_material_origin: string;
    customer_region: string;
    plant_type?: string;
  };
  recommended_zone_id: string;
  recommended_zone_name: string;
  winning_district: string;
  net_5yr_npv_advantage_cr: number;
  candidates: {
    zone_id: string;
    name: string;
    district: string;
    tier: string;
    incentive_5yr_cr: number;
    subsidy_breakdown?: CandidateSubsidyBreakdown;
    land_cost_cr: number;
    annual_freight_cr: number;
    freight_5yr_cr: number;
    net_5yr_value_cr: number;
    zld_required: boolean;
    cetp_connected?: boolean;
    verdict: string;
  }[];
  strategist_claim: string;
  critic_rebuttal: string;
  final_synthesis: string;
  debate_trace: { agent: string; point: string; delta_cr?: number }[];
  meta?: { llm_synthesized?: boolean; route_source?: string };
}

export type ChatCard =
  | { kind: "letter"; office_id: string; to: { label: string; email: string; address: string }; subject: string | null; letter: string | null;
      problem: string | null; overdue: boolean | null; uncertain: boolean | null; caveats: string[] }
  | { kind: "choose"; query: string; options: { id: string; label: string; type: string }[] }
  | { kind: "portals"; office_type: string; links: { label: string; url: string }[] }
  | { kind: "busy"; office_id: string; label: string; as_of: string;
      busy: { title: string; engine: string; search_id: string; days: Record<string, [number, number][]> } }
  | { kind: "search"; query: string; official_only: boolean; no_official: boolean; search_id: string; searched_at: string; fresh: boolean;
      results: { title: string; link: string; domain: string; official: boolean; snippet: string; date: string }[] }
  | { kind: "news"; query: string; search_id: string; searched_at: string; fresh: boolean;
      results: { title: string; link: string; domain: string; source: string; date: string; official: boolean }[] }
  | ZoneAssessmentCard
  | SubsidyBreakdownCard
  | ClearancePipelineCard
  | OfficerContactsCard
  | PollutionAssessmentCard
  | ClusterSynergyCard
  | VendorRecommendationCard
  | DignitaryProtocolCard
  | DPRReadyCard
  | FutureReadinessCard
  | SupplyChainGravityCard
  | PanchayatProtocolCard
  | WarehouseYieldCard
  | ArbitrageDebateCard;

export type Part = { type: "text"; text: string } | { type: "card"; card: ChatCard };
export interface Reply { parts: Part[]; status: string | null; by: string | null; note: string; error: string | null; memory: string; done: boolean }
export type Message = { role: "user"; text: string } | ({ role: "assistant" } & Reply);
export type ChatEvent =
  | { type: "status"; text: string } | { type: "text"; text: string } | { type: "card"; card: ChatCard }
  | { type: "error"; text: string } | { type: "done"; by: string; note?: string; memory: string; withheld?: number };

export const emptyReply = (): Reply => ({ parts: [], status: "Reading your question", by: null, note: "", error: null, memory: "", done: false });

/** One reply to `messages`, applying each event to the reply through `onEvent` as it arrives. */
export async function streamReply(messages: Message[], onEvent: (e: ChatEvent) => void, signal: AbortSignal): Promise<void> {
  // Only the last few turns are read; an earlier reply is sent as its card note first, then its words.
  const body = {
    messages: messages.slice(-12).map((m) => m.role === "user" ? { role: "user", content: m.text }
      : { role: "assistant", content: [m.memory, m.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("")].join("\n").trim() || "(cards only)" }),
  };
  const post = () => fetch(apiUrl("/api/chat"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  let r: Response;
  try {
    r = await post();
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    // A blip (the server restarting, a dropped connection): wait a moment and try once more before giving up.
    await new Promise((ok) => setTimeout(ok, 1500));
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    try { r = await post(); } catch (again) {
      if ((again as Error).name === "AbortError") throw again;
      throw new Error("Couldn't reach UDYOG-OS just now. Check your connection and try again.");
    }
  }
  if (r.status === 429) throw new Error("Too many questions for now. Try again in a few minutes.");
  if (!r.ok || !r.body) throw new Error("UDYOG-OS couldn't answer just now. Try again.");
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try { chunk = await reader.read(); } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      throw new Error("The connection dropped while UDYOG-OS was answering. Try again.");
    }
    const { value, done } = chunk;
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let cut;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      if (chunk.startsWith("data: ")) onEvent(JSON.parse(chunk.slice(6)) as ChatEvent);
    }
  }
}

export function applyEvent(reply: Reply, e: ChatEvent): Reply {
  switch (e.type) {
    case "status": return { ...reply, status: e.text };
    case "text": {
      const last = reply.parts[reply.parts.length - 1];
      const parts = last?.type === "text" ? [...reply.parts.slice(0, -1), { type: "text" as const, text: last.text + e.text }] : [...reply.parts, { type: "text" as const, text: e.text }];
      return { ...reply, parts };
    }
    case "card": return { ...reply, parts: [...reply.parts, { type: "card", card: e.card }], status: null };
    case "error": return { ...reply, error: e.text };
    case "done": return { ...reply, by: e.by, note: e.note ?? "", memory: e.memory, status: null, done: true };
  }
}

const KEY = "udyogos-chat-v1";  // bump when the shape changes, so an old tab's conversation is dropped, not misread
const valid = (m: unknown): m is Message => {
  const x = m as Message;
  return !!x && (x.role === "user" ? typeof x.text === "string" : x.role === "assistant" && Array.isArray(x.parts) && x.done === true);
};
export function loadConversation(): Message[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) && saved.every(valid) ? saved : [];
  } catch { return []; }
}
export function saveConversation(messages: Message[]): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(messages.filter((m) => m.role === "user" || m.done))); } catch { /* storage blocked */ }
}

/** Who answered: an OpenAI-compatible LLM agent (Groq/Mistral) or deterministic MP engine. */
export const readerLabel = (by: string | null) => !by || by === "none" ? "" : by.startsWith("rules") ? "Answered from UDYOG-OS MP policy data (deterministic engine)"
  : / \((?:cloud, Claude|OpenAI-compatible(?: API)?)\)$/.test(by) ? `Powered by ${by}` : `Answered by ${by}`;

/** The zone or district a card is about, if it is about one. */
export function cardOffice(card: ChatCard): string | null {
  switch (card.kind) {
    case "busy": return card.label;
    case "letter": return card.to.label;
    case "zone_assessment": return card.recommended_zone.name;
    case "arbitrage_debate": return card.recommended_zone_name;
    case "officer_contacts": return card.district;
    case "cluster_synergy": return card.zone;
    case "panchayat_protocol": return card.zone_id;
    default: return null;
  }
}
