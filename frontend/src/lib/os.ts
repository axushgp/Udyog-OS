// Typed client & domain models for the UDYOG-OS Lifecycle Manufacturing Operating System API.
import type { CustomBlueprintState } from "./blueprint";
import { apiUrl } from "./api";
import type {
  ArbitrageDebateCard,
  ClearancePipelineCard,
  ClusterSynergyCard,
  DPRReadyCard,
  FutureReadinessCard,
  PanchayatProtocolCard,
  PollutionAssessmentCard,
  Reply,
  SubsidyBreakdownCard,
  SupplyChainGravityCard,
  VendorRecommendationCard,
  ZoneAssessmentCard,
} from "./chat";

export type ArbitrageDebateData = ArbitrageDebateCard;

export interface WorkspaceSnapshot {
  arbitrage_debate?: ArbitrageDebateData;
  arbitrage?: ArbitrageDebateData;
  zone_assessment?: ZoneAssessmentCard;
  subsidy_breakdown?: SubsidyBreakdownCard;
  clearance_pipeline?: ClearancePipelineCard;
  pollution_assessment?: PollutionAssessmentCard;
  supply_chain_gravity?: SupplyChainGravityCard;
  panchayat_protocol?: PanchayatProtocolCard;
  cluster_synergy?: ClusterSynergyCard;
  vendor_recommendation?: VendorRecommendationCard;
  dpr_ready?: DPRReadyCard;
  future_readiness?: FutureReadinessCard;
  custom_blueprint?: CustomBlueprintState;
  packet_files?: string[];
  analyzed_at?: string;
  [key: string]: unknown;
}

export interface ComplianceTask {
  id: string;
  workspace_id: string;
  month_index: number;
  title: string;
  authority: string;
  category: string;
  due_label: string;
  frequency: string;
  done: number | boolean;
  notes: string;
}

export interface RFQEntry {
  id: string;
  workspace_id: string;
  vendor_name: string;
  category: string;
  source: string;
  location: string;
  contact: string;
  source_url: string;
  cost_band: string;
  lead_time_weeks: number;
  boq_summary: string;
  status: string;
  quoted_price_inr: number | null;
  quoted_gst_pct: number | null;
  quoted_lead_weeks: number | null;
  warranty_months: number | null;
  quote_raw: string;
  created_at: string;
}

export interface ShopFloorLog {
  id: string;
  workspace_id: string;
  line_name: string;
  severity: string;
  transcript: string;
  action_item: string;
  created_at: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  sector: string;
  district: string;
  zone_id: string;
  acres: number;
  capex_cr: number;
  workers: number;
  raw_material_origin: string;
  customer_region: string;
  plant_type: string;
  nic_code: string;
  cpcb_category: string;
  status: string;
  snapshot?: WorkspaceSnapshot;
  created_at: string;
  updated_at: string;
}

export interface ImpactReceiptEstimate {
  label: string;
  low: number;
  high: number;
  unit: string;
  assumption: string;
}

export interface ImpactReceiptSource {
  metric: string;
  source: string;
  dataset: string;
  as_of: string;
}

export interface ImpactReceiptData {
  subsidy_cr: number | null;
  subsidy_missed_if_unoptimized_cr: number | null;
  days_parallel: number | null;
  days_sequential: number | null;
  days_saved: number | null;
  irr_pct: number | null;
  avg_dscr: number | null;
  bankability_score: number | null;
  readiness_score: number | null;
  estimates: ImpactReceiptEstimate[];
  sources: ImpactReceiptSource[];
}

export interface WorkspaceDetail extends WorkspaceSummary {
  snapshot: WorkspaceSnapshot;
  impact_receipt?: ImpactReceiptData;
  compliance_tasks: ComplianceTask[];
  rfq_entries: RFQEntry[];
  shop_floor_logs: ShopFloorLog[];
}

export interface CreateWorkspacePayload {
  name?: string;
  sector: string;
  district?: string;
  zone_id?: string;
  acres?: number;
  capex_cr?: number;
  workers?: number;
  raw_material_origin?: string;
  customer_region?: string;
  plant_type?: string;
}

export interface WorkspaceAnalysisOverrides {
  raw_material_origin?: string;
  customer_region?: string;
  acres?: number;
  capex_cr?: number;
  workers?: number;
  district?: string;
  sector?: string;
  zone_id?: string;
}

export interface ArbitragePayload {
  sector: string;
  acres: number;
  capex_cr: number;
  workers: number;
  raw_material_origin: string;
  customer_region: string;
  preferred_district?: string;
  district?: string;
  workspace_id?: string;
}

export interface DiscoveredSupplier {
  vendor_name?: string;
  name?: string;
  category?: string;
  trade?: string;
  source?: string;
  location?: string;
  contact?: string;
  source_url?: string;
  url?: string;
  cost_band?: string;
  indicative_cost_range?: string;
  lead_time_weeks?: number;
  boq_summary?: string;
  snippet?: string;
  track_record?: string;
  rating?: number;
  msme_registered?: boolean;
}

export interface SupplierSearchPayload {
  category: string;
  district?: string;
  sector?: string;
  workspace_id?: string;
}

export interface SupplierSearchResult {
  query?: string;
  category: string;
  district?: string;
  source?: string;
  tavily_live?: boolean;
  suppliers: DiscoveredSupplier[];
  notes?: string[];
}

export interface CreateRFQPayload {
  vendor_name: string;
  category: string;
  source?: string;
  location?: string;
  contact?: string;
  source_url?: string;
  cost_band?: string;
  lead_time_weeks?: number;
  boq_summary?: string;
  status?: string;
}

export interface UpdateRFQPayload {
  status?: string;
  quoted_price_inr?: number | null;
  quoted_gst_pct?: number | null;
  quoted_lead_weeks?: number | null;
  warranty_months?: number | null;
  quote_raw?: string;
  boq_summary?: string;
}

export interface ParseQuotePayload {
  quote_text: string;
  vendor_name?: string;
  rfq_id?: string;
  workspace_id?: string;
  category?: string;
  target_discount_pct?: number;
}

export interface ParsedQuoteResult {
  vendor_name?: string;
  base_price_inr: number | null;
  gst_pct: number | null;
  gst_amount_inr?: number | null;
  total_landed_inr: number | null;
  lead_time_weeks: number | null;
  warranty_months: number | null;
  payment_terms?: string;
  benchmark_assessment?: string;
  savings_potential_inr?: number | null;
  counter_offer_script: string;
  rfq_updated?: RFQEntry | null;
  llm_synthesized?: boolean;
}

export interface TReDSPayload {
  annual_revenue_cr: number;
  receivable_days: number;
  bank_cc_rate_pct: number;
  treds_rate_pct: number;
}

export interface TReDSResult {
  annual_revenue_cr: number;
  receivable_days: number;
  bank_cc_rate_pct: number;
  treds_rate_pct: number;
  working_capital_locked_cr: number;
  cash_freed_cr: number;
  annual_interest_cc_lakhs: number;
  annual_interest_treds_lakhs: number;
  annual_interest_saved_lakhs: number;
  rate_spread_bps: number;
  eligible_platforms?: string[];
  notes?: string[];
}

export interface RadarUpdateItem {
  title: string;
  url: string;
  source?: string;
  domain?: string;
  published_date?: string;
  date?: string;
  snippet?: string;
  authority?: string;
  impact?: string;
}

export interface RadarResult {
  workspace_id: string;
  query?: string;
  scanned_at?: string;
  tavily_live?: boolean;
  updates: RadarUpdateItem[];
  summary?: string;
}

export interface VoiceExtractedSetup {
  clean_prompt?: string;
  name?: string;
  sector?: string;
  district?: string;
  acres?: number;
  capex_cr?: number;
  workers?: number;
  raw_material_origin?: string;
  customer_region?: string;
  plant_type?: string;
}

export interface VoiceExtractedShopfloor {
  clean_prompt?: string;
  line_name?: string;
  severity?: string;
  action_item?: string;
  issue_summary?: string;
}

export interface VoiceTranscribeResult {
  transcript: string;
  mode: "setup" | "shopfloor";
  source?: string;
  stt_provider?: string;
  extracted: VoiceExtractedSetup & VoiceExtractedShopfloor;
}

export interface DPISchemasResult {
  workspace_id?: string;
  disclaimer?: string;
  schemas: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AddShopFloorLogPayload {
  transcript: string;
  line_name?: string;
  severity?: string;
}

async function readErrorMessage(res: Response, path: string): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown; message?: unknown; error?: unknown };
    const msg = data.detail ?? data.message ?? data.error;
    if (typeof msg === "string" && msg.trim()) return msg;
  } catch {
    /* non-JSON error body */
  }
  return `${res.status} ${path}`;
}

async function requestJSON<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), init);
  if (!res.ok) throw new Error(await readErrorMessage(res, path));
  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

async function requestJSONWithFallback<T>(paths: string[], init?: RequestInit): Promise<T> {
  let lastErr: Error | null = null;
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    const res = await fetch(apiUrl(path), init);
    if (res.ok) {
      if (res.status === 204) return {} as T;
      return (await res.json()) as T;
    }
    const msg = await readErrorMessage(res, path);
    lastErr = new Error(msg);
    if ((res.status === 404 || res.status === 405) && i < paths.length - 1) continue;
    throw lastErr;
  }
  throw lastErr ?? new Error("Request failed");
}

function normalizeDetail(raw: WorkspaceDetail | { workspace: WorkspaceDetail }): WorkspaceDetail {
  const ws = "workspace" in raw && raw.workspace ? raw.workspace : (raw as WorkspaceDetail);
  return {
    ...ws,
    snapshot: ws.snapshot ?? {},
    compliance_tasks: Array.isArray(ws.compliance_tasks) ? ws.compliance_tasks : [],
    rfq_entries: Array.isArray(ws.rfq_entries) ? ws.rfq_entries : [],
    shop_floor_logs: Array.isArray(ws.shop_floor_logs) ? ws.shop_floor_logs : [],
  };
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  const raw = await requestJSON<WorkspaceSummary[] | { workspaces?: WorkspaceSummary[] }>("/api/workspaces");
  if (Array.isArray(raw)) return raw;
  return Array.isArray(raw.workspaces) ? raw.workspaces : [];
}

export async function getWorkspace(id: string): Promise<WorkspaceDetail> {
  const raw = await requestJSON<WorkspaceDetail | { workspace: WorkspaceDetail }>(`/api/workspaces/${encodeURIComponent(id)}`);
  return normalizeDetail(raw);
}

export async function getWorkspaceImpact(id: string): Promise<ImpactReceiptData> {
  return requestJSON<ImpactReceiptData>(`/api/workspaces/${encodeURIComponent(id)}/impact`);
}

export async function createWorkspace(payload: CreateWorkspacePayload): Promise<WorkspaceDetail> {
  const raw = await requestJSON<WorkspaceDetail | { workspace: WorkspaceDetail }>("/api/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return normalizeDetail(raw);
}

export async function deleteWorkspace(id: string): Promise<void> {
  await requestJSON<unknown>(`/api/workspaces/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function runWorkspaceAnalysis(id: string, overrides?: WorkspaceAnalysisOverrides): Promise<WorkspaceDetail> {
  const enc = encodeURIComponent(id);
  const raw = await requestJSONWithFallback<WorkspaceDetail | { workspace: WorkspaceDetail }>(
    [`/api/workspaces/${enc}/analyze`, `/api/workspaces/${enc}/run`],
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(overrides ?? {}),
    },
  );
  return normalizeDetail(raw);
}

export async function saveWorkspaceBlueprint(id: string, blueprint: CustomBlueprintState): Promise<WorkspaceDetail> {
  const raw = await requestJSON<WorkspaceDetail | { workspace: WorkspaceDetail }>(
    `/api/workspaces/${encodeURIComponent(id)}/blueprint`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(blueprint),
    },
  );
  return normalizeDetail(raw);
}

export async function runArbitrage(payload: ArbitragePayload): Promise<ArbitrageDebateData> {
  const raw = await requestJSON<ArbitrageDebateData | { card?: ArbitrageDebateData; arbitrage?: ArbitrageDebateData }>("/api/arbitrage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if ("card" in raw && raw.card) return raw.card;
  if ("arbitrage" in raw && raw.arbitrage) return raw.arbitrage;
  return raw as ArbitrageDebateData;
}

export const packetZipUrl = (id: string): string => apiUrl(`/api/workspaces/${encodeURIComponent(id)}/packet.zip`);
export const briefPdfUrl = (id: string): string => apiUrl(`/api/workspaces/${encodeURIComponent(id)}/brief.pdf`);
export const workspaceQrUrl = (id: string): string => apiUrl(`/api/workspaces/${encodeURIComponent(id)}/qr.svg`);
export const shareDossierPath = (id: string): string => `/share/${encodeURIComponent(id)}`;

export async function fetchDpiSchemas(id: string): Promise<DPISchemasResult> {
  const raw = await requestJSON<DPISchemasResult>(`/api/workspaces/${encodeURIComponent(id)}/dpi-schemas`);
  if (raw.schemas && typeof raw.schemas === "object" && !Array.isArray(raw.schemas)) return raw;
  const { workspace_id, disclaimer, ...rest } = raw;
  return { workspace_id, disclaimer, schemas: rest };
}

export async function searchProcurementSuppliers(payload: SupplierSearchPayload): Promise<SupplierSearchResult> {
  const raw = await requestJSONWithFallback<SupplierSearchResult & { vendors?: DiscoveredSupplier[]; results?: DiscoveredSupplier[] }>(
    ["/api/procurement/search", "/api/procurement/suppliers"],
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return {
    ...raw,
    category: raw.category || payload.category,
    suppliers: raw.suppliers ?? raw.vendors ?? raw.results ?? [],
  };
}

export async function createRfq(wsId: string, entry: CreateRFQPayload): Promise<RFQEntry> {
  const enc = encodeURIComponent(wsId);
  const raw = await requestJSONWithFallback<RFQEntry | { rfq: RFQEntry }>(
    [`/api/workspaces/${enc}/rfqs`, `/api/workspaces/${enc}/rfq`],
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    },
  );
  return "rfq" in raw && raw.rfq ? raw.rfq : (raw as RFQEntry);
}

export async function updateRfq(rfqId: string, patch: UpdateRFQPayload): Promise<RFQEntry> {
  const enc = encodeURIComponent(rfqId);
  const raw = await requestJSONWithFallback<RFQEntry | { rfq: RFQEntry }>(
    [`/api/rfqs/${enc}`, `/api/rfq/${enc}`],
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return "rfq" in raw && raw.rfq ? raw.rfq : (raw as RFQEntry);
}

export async function parseVendorQuote(payload: ParseQuotePayload): Promise<ParsedQuoteResult> {
  return requestJSONWithFallback<ParsedQuoteResult>(
    ["/api/procurement/parse-quote", "/api/procurement/quote-parse"],
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export async function toggleCompliance(wsId: string, taskId: string, done: boolean, notes?: string): Promise<ComplianceTask> {
  const body: { done: boolean; notes?: string } = { done };
  if (notes !== undefined) body.notes = notes;
  const raw = await requestJSON<ComplianceTask | { task: ComplianceTask }>(
    `/api/workspaces/${encodeURIComponent(wsId)}/compliance/${encodeURIComponent(taskId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  return "task" in raw && raw.task ? raw.task : (raw as ComplianceTask);
}

export async function scanRegulatoryRadar(wsId: string): Promise<RadarResult> {
  const raw = await requestJSON<RadarResult & { results?: RadarUpdateItem[]; items?: RadarUpdateItem[] }>(
    `/api/workspaces/${encodeURIComponent(wsId)}/radar`,
    { method: "POST" },
  );
  return {
    ...raw,
    workspace_id: raw.workspace_id || wsId,
    updates: raw.updates ?? raw.results ?? raw.items ?? [],
  };
}

export async function addShopFloorLog(wsId: string, payload: AddShopFloorLogPayload): Promise<ShopFloorLog> {
  const raw = await requestJSON<ShopFloorLog | { log: ShopFloorLog }>(
    `/api/workspaces/${encodeURIComponent(wsId)}/shopfloor`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return "log" in raw && raw.log ? raw.log : (raw as ShopFloorLog);
}

export const tallyXmlUrl = (id: string): string => apiUrl(`/api/workspaces/${encodeURIComponent(id)}/tally.xml`);

export async function fetchTallyPreview(id: string): Promise<string> {
  const url = tallyXmlUrl(id);
  const res = await fetch(url);
  if (!res.ok) throw new Error(await readErrorMessage(res, url));
  const ctype = res.headers.get("content-type") ?? "";
  if (ctype.includes("application/json")) {
    const data = (await res.json()) as { xml?: string; preview?: string };
    return data.xml ?? data.preview ?? JSON.stringify(data, null, 2);
  }
  return res.text();
}

export async function simulateTreds(wsId: string, payload: TReDSPayload): Promise<TReDSResult> {
  return requestJSON<TReDSResult>(`/api/workspaces/${encodeURIComponent(wsId)}/treds`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function transcribeVoiceAudio(blob: Blob, mode: "setup" | "shopfloor"): Promise<VoiceTranscribeResult> {
  const res = await fetch(apiUrl("/api/voice/transcribe"), {
    method: "POST",
    headers: {
      "Content-Type": blob.type || "audio/webm",
      "X-Voice-Mode": mode,
    },
    body: blob,
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, "/api/voice/transcribe"));
  return (await res.json()) as VoiceTranscribeResult;
}

export async function parseHinglishText(transcript: string, mode: "setup" | "shopfloor"): Promise<VoiceTranscribeResult> {
  return requestJSON<VoiceTranscribeResult>("/api/voice/transcribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Voice-Mode": mode,
    },
    body: JSON.stringify({ transcript, mode }),
  });
}

export function formatInrCompact(amountInr: number | null | undefined): string {
  if (amountInr === null || amountInr === undefined || Number.isNaN(amountInr)) return "—";
  if (amountInr >= 1e7) return `₹ ${(amountInr / 1e7).toFixed(2)} Cr`;
  if (amountInr >= 1e5) return `₹ ${(amountInr / 1e5).toFixed(2)} L`;
  return `₹ ${Math.round(amountInr).toLocaleString("en-IN")}`;
}

const DISTRICT_PATTERNS: [RegExp, string][] = [
  [/pithampur|dhar/i, "Dhar"],
  [/dewas/i, "Dewas"],
  [/sanwer|indore/i, "Indore"],
  [/mandideep|raisen/i, "Raisen"],
  [/bagroda|bhopal/i, "Bhopal"],
  [/vikram\s*udyogpuri|ujjain/i, "Ujjain"],
  [/malanpur|bhind/i, "Bhind"],
  [/mohasa|babai|narmadapuram|hoshangabad/i, "Narmadapuram"],
  [/jabalpur/i, "Jabalpur"],
  [/gwalior/i, "Gwalior"],
  [/ratlam/i, "Ratlam"],
  [/satna/i, "Satna"],
];

const SECTOR_PATTERNS: [RegExp, string][] = [
  [/pharma|formulation|api|cleanroom|tablet/i, "Pharmaceuticals"],
  [/auto|ev|stamping|bracket|cnc|component/i, "Auto Components"],
  [/food|agro|dairy|cold\s*chain|beverage/i, "Food Processing"],
  [/corrugated|box|packaging|carton|polymer|plastic/i, "Packaging & Corrugated Boxes"],
  [/textile|garment|apparel|spinning|weaving/i, "Textiles & Apparel"],
  [/warehouse|warehousing|3pl|logistics|fulfilment/i, "Grade-A Warehousing"],
  [/electronic|esdm|pcb|semiconductor/i, "Electronics & ESDM"],
  [/solar|renewable|battery|wind|module/i, "Renewable Equipment"],
  [/chemical|specialty|resin|solvent/i, "Specialty Chemicals"],
];

/** Extracts plant workspace seed fields from a chat user question and structured assistant cards. */
export function parseProjectBriefFromTurn(question: string, reply?: Reply): CreateWorkspacePayload {
  const q = question.trim();
  let sector = "General Manufacturing";
  let district = "Dhar";
  let zoneId: string | undefined;
  let acres = 3.0;
  let capexCr = 10.0;
  let workers = 60;
  let origin = "Mumbai";
  let destination = "Delhi NCR";

  if (reply) {
    for (const part of reply.parts) {
      if (part.type !== "card") continue;
      const c = part.card;
      if (c.kind === "arbitrage_debate") {
        sector = c.inputs.sector || sector;
        district = c.winning_district || district;
        zoneId = c.recommended_zone_id || zoneId;
        acres = c.inputs.acres || acres;
        capexCr = c.inputs.capex_cr || capexCr;
        workers = c.inputs.workers || workers;
        origin = c.inputs.raw_material_origin || origin;
        destination = c.inputs.customer_region || destination;
      } else if (c.kind === "zone_assessment") {
        sector = c.query.sector || sector;
        district = c.recommended_zone.district || district;
        zoneId = c.recommended_zone.zone_id || zoneId;
        acres = c.query.land_area_acres || acres;
      } else if (c.kind === "subsidy_breakdown") {
        sector = c.inputs.sector || sector;
        district = c.inputs.district || district;
        capexCr = c.inputs.capex_cr || capexCr;
        workers = c.inputs.employment_count || workers;
      } else if (c.kind === "supply_chain_gravity") {
        origin = c.inputs.raw_material_origin || origin;
        destination = c.inputs.customer_region || destination;
      }
    }
  }

  for (const [re, matched] of SECTOR_PATTERNS) {
    if (re.test(q)) {
      sector = matched;
      break;
    }
  }
  for (const [re, matched] of DISTRICT_PATTERNS) {
    if (re.test(q)) {
      district = matched;
      break;
    }
  }

  const acreMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:acres?|ekad|ac\b)/i);
  if (acreMatch) acres = Math.max(0.5, Number(acreMatch[1]));

  const crMatch = q.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/i);
  if (crMatch) capexCr = Math.max(0.5, Number(crMatch[1]));
  else {
    const lakhMatch = q.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/i);
    if (lakhMatch) capexCr = Math.max(0.2, Number((Number(lakhMatch[1]) / 100).toFixed(2)));
  }

  const workersMatch = q.match(/(\d+)\s*(?:workers?|jobs?|employees?|staff|log)\b/i);
  if (workersMatch) workers = Math.max(5, Number(workersMatch[1]));

  return {
    name: `${sector} Unit — ${district}`,
    sector,
    district,
    ...(zoneId ? { zone_id: zoneId } : {}),
    acres,
    capex_cr: capexCr,
    workers,
    raw_material_origin: origin,
    customer_region: destination,
    plant_type: `${sector} Manufacturing Plant`,
  };
}
