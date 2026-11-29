import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BadgeIndianRupee,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  Loader2,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  briefPdfUrl,
  cmaCsvUrl,
  discoverWorkspaceSchemes,
  prospectusPdfUrl,
  shareDossierPath,
  updateWorkspaceCapital,
  type CapitalProfile,
  type LiveSchemeDiscoveryResult,
  type SchemeMatchItem,
  type WorkspaceDetail,
} from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";

function safeUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function CapitalTab({
  workspace,
  analyzing,
  onRunFullAnalysis,
  onWorkspaceUpdated,
}: {
  workspace: WorkspaceDetail;
  analyzing: boolean;
  onRunFullAnalysis: () => Promise<void>;
  onWorkspaceUpdated: (updated: WorkspaceDetail) => void;
}) {
  const snap = workspace.snapshot ?? {};
  const prof = snap.capital_profile;
  const cost = snap.cost_of_project;
  const means = snap.means_of_finance;
  const schemes = snap.scheme_matches;
  const cma = snap.cma_model;
  const prosp = snap.investor_prospectus;

  const [mode, setMode] = useState<"debt" | "investor">(prof?.report_mode ?? "debt");
  const [form, setForm] = useState<Partial<CapitalProfile>>(() => prof ?? {});
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const [circulars, setCirculars] = useState<LiveSchemeDiscoveryResult | null>(
    snap.live_scheme_circulars ?? null,
  );
  const [scanning, setScanning] = useState(false);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const [showIneligible, setShowIneligible] = useState(false);

  useEffect(() => {
    setForm(prof ?? {});
    setMode(prof?.report_mode ?? "debt");
    setCirculars(snap.live_scheme_circulars ?? null);
    setSaveMsg(null);
    setSaveErr(null);
  }, [workspace.id, workspace.updated_at, prof, snap.live_scheme_circulars]);

  if (!prof || !cost || !means || !schemes || !cma || !prosp) {
    return (
      <div className="surface rounded-[1.75rem] p-8 text-center">
        <p className="serif text-2xl text-ink">Capital Stack &amp; Bankability Model Pending</p>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
          Run OS analysis to compute the 5-bucket CapEx split, Central + MP 2025 schemes, CGTMSE coverage, CMA Forms I–VI, and Investor Prospectus.
        </p>
        <button
          type="button"
          disabled={analyzing}
          onClick={() => void onRunFullAnalysis()}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-2 disabled:opacity-60"
        >
          {analyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
          Run Capital &amp; CMA Engine
        </button>
      </div>
    );
  }

  const updateNum = (k: keyof CapitalProfile, v: string) => {
    const n = Number(v);
    if (!Number.isNaN(n)) setForm((prev) => ({ ...prev, [k]: n }));
  };

  const handleSave = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveErr(null);
    setSaveMsg(null);
    try {
      const updated = await updateWorkspaceCapital(workspace.id, { ...form, report_mode: mode });
      onWorkspaceUpdated(updated);
      setSaveMsg("5-Bucket CapEx, MP 2025 EFCI Subsidies, CGTMSE & CMA 7-Yr schedules recalculated and saved.");
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : "Could not recalculate capital model.");
    } finally {
      setSaving(false);
    }
  };

  const handleScanSchemes = async () => {
    if (scanning) return;
    setScanning(true);
    setScanErr(null);
    try {
      const res = await discoverWorkspaceSchemes(workspace.id, {
        sector: workspace.sector,
        district: workspace.district,
      });
      setCirculars(res);
    } catch (err) {
      setScanErr(err instanceof Error ? err.message : "Scheme radar query failed.");
    } finally {
      setScanning(false);
    }
  };

  const cov = cma.covenants;
  const f1 = cma.form_1_limits;
  const eligibleList = schemes.all_schemes.filter((s) => s.status !== "not_applicable");
  const notApplicableList = schemes.all_schemes.filter((s) => s.status === "not_applicable");
  const displayedSchemes: SchemeMatchItem[] = showIneligible ? schemes.all_schemes : eligibleList;

  return (
    <div className="space-y-6">
      {/* Top Mode & MSME Verification Strip */}
      <section className="surface rounded-[1.5rem] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-kept-soft px-3 py-0.5 text-[11px] font-semibold text-kept">
                <ShieldCheck className="size-3.5" aria-hidden /> MSME Tier: {schemes.msme_classification.msme_class}
              </span>
              <Mono className="rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[10.5px] text-ink-2">
                {schemes.msme_classification.gazette_ref}
              </Mono>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  cost.verification.quoted_pct >= 30 ? "bg-kept-soft text-kept" : "bg-amber-soft text-amber",
                )}
              >
                CapEx Coverage: {cost.verification.quoted_pct}% Vendor-Quoted ({cost.verification.quoted_count} RFQs)
              </span>
            </div>
            <h2 className="serif mt-2 text-2xl text-ink">
              Capital Stack, MP/Central Schemes &amp; Bankable CMA Studio
            </h2>
            <p className="mt-1 text-xs text-ink-2">
              Anchor Land &amp; P&amp;M quotes directly into Indian bank appraisal (CMA Forms I–VI) or export an Equity Prospectus without leaving the workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-rule bg-paper p-1 text-xs font-semibold" role="group" aria-label="Appraisal mode">
              <button
                type="button"
                onClick={() => setMode("debt")}
                className={cn(
                  "rounded-full px-3.5 py-1.5 transition-colors",
                  mode === "debt" ? "bg-brand text-white" : "text-ink-2 hover:text-ink",
                )}
              >
                <Landmark className="mr-1 inline size-3.5" aria-hidden /> Bank Loan (CMA)
              </button>
              <button
                type="button"
                onClick={() => setMode("investor")}
                className={cn(
                  "rounded-full px-3.5 py-1.5 transition-colors",
                  mode === "investor" ? "bg-ink text-paper" : "text-ink-2 hover:text-ink",
                )}
              >
                <TrendingUp className="mr-1 inline size-3.5" aria-hidden /> Investor Prospectus
              </button>
            </div>
          </div>
        </div>

        {/* Downloads & Dossier Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule/70 pt-4">
          <a
            href={prospectusPdfUrl(workspace.id, mode)}
            download
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-2"
          >
            <Download className="size-3.5" aria-hidden />
            {mode === "investor" ? "Download Investor Prospectus (.pdf)" : "Download Bank CMA Appraisal (.pdf)"}
          </a>
          <a
            href={cmaCsvUrl(workspace.id)}
            download
            className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-3.5 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
          >
            <FileSpreadsheet className="size-3.5 text-kept" aria-hidden /> Export CMA Data (.csv)
          </a>
          <a
            href={briefPdfUrl(workspace.id)}
            download
            className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-3.5 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
          >
            <FileText className="size-3.5 text-brand" aria-hidden /> 1-Page Executive Brief (.pdf)
          </a>
          <Link
            to={shareDossierPath(workspace.id, mode)}
            className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-wash px-3.5 py-2 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
          >
            Open Live {mode === "investor" ? "Investor" : "Banker"} Share Link <ExternalLink className="size-3" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Automated Pre-Sanction Credit Officer Linter */}
      {cma.red_flags.length > 0 && (
        <section className="rounded-[1.5rem] border border-amber/35 bg-amber-soft/35 p-4 sm:p-5" aria-label="Credit officer pre-sanction checks">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber">
            <ShieldAlert className="size-4" aria-hidden /> Pre-Sanction Bank Appraisal Linter ({cma.red_flags.length} flag{cma.red_flags.length > 1 ? "s" : ""})
          </p>
          <ul className="mt-2.5 grid gap-2.5 md:grid-cols-2">
            {cma.red_flags.map((rf) => (
              <li key={rf.code} className="rounded-xl border border-amber/25 bg-card/90 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{rf.title}</span>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", rf.severity === "High" ? "bg-broken-soft text-broken" : "bg-amber-soft text-amber")}>
                    {rf.severity}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-2">
                  <strong className="text-kept">Fix:</strong> {rf.fix}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 5-Bucket CapEx Split + Financing Parameters Form */}
      <form onSubmit={handleSave} className="surface rounded-[1.5rem] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <Building2 className="size-3.5" aria-hidden /> 5-Bucket Cost of Project &amp; MP 2025 EFCI Calculator
            </p>
            <p className="mt-0.5 text-xs text-muted">
              MP MSME 2025 excludes Land &amp; NWC from subsidy base (EFCI) and caps Factory Shed at {cost.civil_cap_pct_of_pm}% of Plant &amp; Machinery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-kept px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
              {saving ? "Recalculating…" : "Recalculate & Save CMA"}
            </button>
          </div>
        </div>

        {/* Borrower Context Controls */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-medium text-ink-2">
            Project Type
            <select
              value={form.project_type ?? prof.project_type}
              onChange={(e) => setForm((p) => ({ ...p, project_type: e.target.value as "greenfield" | "expansion" }))}
              className="mt-1 h-9 w-full rounded-xl border border-rule bg-paper px-3 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="greenfield">Greenfield New Plant</option>
              <option value="expansion">Brownfield Expansion / Machinery Upgrade</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-ink-2">
            Promoter Category (Policy Booster)
            <select
              value={form.promoter_category ?? prof.promoter_category}
              onChange={(e) => setForm((p) => ({ ...p, promoter_category: e.target.value }))}
              className="mt-1 h-9 w-full rounded-xl border border-rule bg-paper px-3 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="General">General Category</option>
              <option value="Women">Women Entrepreneur (+8% MSME IPA)</option>
              <option value="SC/ST">SC / ST Promoter (+8% MSME IPA)</option>
              <option value="ZED-MSME">ZED Certified MSME (CGTMSE 10% Disc)</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-ink-2">
            Moratorium &amp; Tenure
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <input
                type="number"
                aria-label="Moratorium months"
                min={0}
                max={24}
                step={3}
                value={form.moratorium_months ?? prof.moratorium_months}
                onChange={(e) => updateNum("moratorium_months", e.target.value)}
                className="h-9 w-full rounded-xl border border-rule bg-paper px-2.5 text-xs text-ink"
                title="Construction moratorium (months)"
              />
              <input
                type="number"
                aria-label="Loan tenure years"
                min={3}
                max={15}
                value={form.loan_tenure_years ?? prof.loan_tenure_years}
                onChange={(e) => updateNum("loan_tenure_years", e.target.value)}
                className="h-9 w-full rounded-xl border border-rule bg-paper px-2.5 text-xs text-ink"
                title="Term loan tenure (years)"
              />
            </div>
          </label>
          <label className="block text-xs font-medium text-ink-2">
            Immovable Collateral (₹ Cr)
            <input
              type="number"
              min={0}
              step={0.25}
              value={form.collateral_cr ?? prof.collateral_cr}
              onChange={(e) => updateNum("collateral_cr", e.target.value)}
              className="mt-1 h-9 w-full rounded-xl border border-rule bg-paper px-3 text-xs text-ink outline-none focus:border-brand"
              placeholder="0 = Collateral-Free CGTMSE"
            />
          </label>
        </div>

        {/* 5 CapEx Bucket Inputs */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="block rounded-xl border border-rule/80 bg-paper/50 p-3 text-xs">
            <span className="text-[11px] font-medium text-muted">1. Land (0% EFCI)</span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={form.land_cr ?? prof.land_cr}
              onChange={(e) => updateNum("land_cr", e.target.value)}
              className="tnum mt-1 h-8 w-full rounded-lg border border-rule bg-card px-2 font-mono text-xs font-semibold text-ink"
            />
          </label>
          <label className="block rounded-xl border border-rule/80 bg-paper/50 p-3 text-xs">
            <span className="text-[11px] font-medium text-muted">2. Shed &amp; Civil (Cr)</span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={form.civil_cr ?? prof.civil_cr}
              onChange={(e) => updateNum("civil_cr", e.target.value)}
              className="tnum mt-1 h-8 w-full rounded-lg border border-rule bg-card px-2 font-mono text-xs font-semibold text-ink"
            />
          </label>
          <label className="block rounded-xl border border-brand/30 bg-wash/35 p-3 text-xs">
            <span className="text-[11px] font-semibold text-brand">3. Plant &amp; Machinery (Cr)</span>
            <input
              type="number"
              min={0.1}
              step={0.1}
              value={form.plant_machinery_cr ?? prof.plant_machinery_cr}
              onChange={(e) => updateNum("plant_machinery_cr", e.target.value)}
              className="tnum mt-1 h-8 w-full rounded-lg border border-brand/40 bg-card px-2 font-mono text-xs font-semibold text-ink"
            />
          </label>
          <label className="block rounded-xl border border-rule/80 bg-paper/50 p-3 text-xs">
            <span className="text-[11px] font-medium text-muted">4. ETP / ZLD &amp; Solar (Cr)</span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={form.etp_solar_cr ?? prof.etp_solar_cr}
              onChange={(e) => updateNum("etp_solar_cr", e.target.value)}
              className="tnum mt-1 h-8 w-full rounded-lg border border-rule bg-card px-2 font-mono text-xs font-semibold text-ink"
            />
          </label>
          <label className="block rounded-xl border border-rule/80 bg-paper/50 p-3 text-xs">
            <span className="text-[11px] font-medium text-muted">5. Pre-Op / IDC (Cr)</span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={form.preop_idc_cr ?? prof.preop_idc_cr}
              onChange={(e) => updateNum("preop_idc_cr", e.target.value)}
              className="tnum mt-1 h-8 w-full rounded-xl border border-rule bg-card px-2 font-mono text-xs font-semibold text-ink"
            />
          </label>
          <div className="flex flex-col justify-between rounded-xl border border-kept/35 bg-kept-soft/35 p-3 text-xs">
            <span className="text-[11px] font-semibold text-kept">Verified EFCI Base</span>
            <p className="tnum font-mono text-base font-bold text-ink">₹ {cost.efci_eligible_cr.toFixed(2)} Cr</p>
            <span className="text-[10px] text-muted">NWC ₹{cost.wc_margin_cr.toFixed(2)} Cr incl.</span>
          </div>
        </div>

        {/* Fine Toggles & Rate Assumptions */}
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-2">
          <label className="inline-flex items-center gap-1.5">
            <span>Debt %</span>
            <input
              type="number"
              min={0}
              max={85}
              step={5}
              value={form.debt_ratio_pct ?? prof.debt_ratio_pct}
              onChange={(e) => updateNum("debt_ratio_pct", e.target.value)}
              className="tnum h-7 w-16 rounded-lg border border-rule bg-paper px-2 font-mono text-xs text-ink"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>TL Rate %</span>
            <input
              type="number"
              min={4}
              max={20}
              step={0.25}
              value={form.interest_rate_pct ?? prof.interest_rate_pct}
              onChange={(e) => updateNum("interest_rate_pct", e.target.value)}
              className="tnum h-7 w-16 rounded-lg border border-rule bg-paper px-2 font-mono text-xs text-ink"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>EBITDA %</span>
            <input
              type="number"
              min={5}
              max={55}
              step={1}
              value={form.ebitda_margin_pct ?? prof.ebitda_margin_pct}
              onChange={(e) => updateNum("ebitda_margin_pct", e.target.value)}
              className="tnum h-7 w-16 rounded-lg border border-rule bg-paper px-2 font-mono text-xs text-ink"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>TReDS %</span>
            <input
              type="number"
              min={0}
              max={90}
              step={10}
              value={form.treds_carveout_pct ?? prof.treds_carveout_pct}
              onChange={(e) => updateNum("treds_carveout_pct", e.target.value)}
              className="tnum h-7 w-16 rounded-lg border border-rule bg-paper px-2 font-mono text-xs text-ink"
            />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={Boolean(form.udyam_pre_capex ?? prof.udyam_pre_capex)}
              onChange={(e) => setForm((p) => ({ ...p, udyam_pre_capex: e.target.checked }))}
              className="accent-[var(--color-brand)]"
            />
            <span>Pre-CapEx Udyam Done</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={Boolean(form.use_cgtmse ?? prof.use_cgtmse)}
              onChange={(e) => setForm((p) => ({ ...p, use_cgtmse: e.target.checked }))}
              className="accent-[var(--color-brand)]"
            />
            <span>Enable CGTMSE Cover</span>
          </label>
        </div>

        {saveMsg && (
          <p className="mt-3 rounded-xl bg-kept-soft/75 px-3.5 py-2 text-xs font-medium text-kept" role="status">
            {saveMsg}
          </p>
        )}
        {saveErr && (
          <p className="mt-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs font-medium text-broken" role="alert">
            {saveErr}
          </p>
        )}
      </form>

      {/* Main Content Split by Selected Mode (Debt CMA vs Investor Prospectus) */}
      {mode === "debt" ? (
        <section className="surface overflow-hidden rounded-[1.5rem] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                SBI / SIDBI Credit Monitoring Arrangement (CMA Forms I–VI)
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {f1.wc_assessment_method} · CGTMSE: {schemes.cgtmse.mode} ({schemes.cgtmse.guarantee_pct}% cover, AGF {schemes.cgtmse.agf_pct}% p.a.)
              </p>
            </div>
            <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", cma.credit_ready ? "bg-kept-soft text-kept" : "bg-amber-soft text-amber")}>
              {cma.credit_ready ? "Bank Credit Covenants Met" : "Review High-Severity Flags"}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">Term Loan / Equity</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-ink">
                ₹{means.term_loan_cr} / ₹{means.promoter_equity_cr} Cr
              </dd>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">Peak CC Limit</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-brand">₹ {f1.working_capital_cc_cr} Cr</dd>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">Avg / Min DSCR</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-kept">
                {cov.avg_dscr}x / {cov.min_dscr}x
              </dd>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">Yr-1 Current Ratio</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-ink">{cov.current_ratio_y1}x</dd>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">Yr-1 TOL / TNW</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-ink">{cov.tol_tnw_y1}x</dd>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3">
              <dt className="text-[11px] text-muted">TReDS WC Saving</dt>
              <dd className="tnum mt-1 font-mono text-sm font-bold text-kept">₹ {f1.treds_annual_savings_lakhs} L/yr</dd>
            </div>
          </dl>

          {/* 7-Year CMA Projection Table */}
          <div className="mt-5 overflow-x-auto rounded-2xl border border-rule/80">
            <table className="w-full min-w-[780px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-rule/80 bg-paper/75 text-left font-semibold uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-3 py-2.5 text-right">Util%</th>
                  <th className="px-3 py-2.5 text-right">Revenue</th>
                  <th className="px-3 py-2.5 text-right">EBITDA</th>
                  <th className="px-3 py-2.5 text-right">PAT</th>
                  <th className="px-3 py-2.5 text-right">MP Grant</th>
                  <th className="px-3 py-2.5 text-right">Closing TL</th>
                  <th className="px-3 py-2.5 text-right">DSCR</th>
                  <th className="px-3 py-2.5 text-right">CurRatio</th>
                  <th className="px-4 py-2.5 text-right">TOL/TNW</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70 font-mono">
                {cma.form_2_operating_7yr.map((row) => (
                  <tr key={row.year} className="bg-card hover:bg-paper/40">
                    <td className="px-4 py-2 text-left font-sans font-semibold text-ink">{row.year}</td>
                    <td className="tnum px-3 py-2 text-muted">{row.utilization_pct}%</td>
                    <td className="tnum px-3 py-2 text-ink">₹{row.revenue_cr.toFixed(2)}</td>
                    <td className="tnum px-3 py-2 text-ink">₹{row.ebitda_cr.toFixed(2)}</td>
                    <td className="tnum px-3 py-2 text-ink-2">₹{row.pat_cr.toFixed(2)}</td>
                    <td className="tnum px-3 py-2 text-kept">+₹{row.subsidy_inflow_cr.toFixed(2)}</td>
                    <td className="tnum px-3 py-2 text-ink-2">₹{row.closing_debt_cr.toFixed(2)}</td>
                    <td className={cn("tnum px-3 py-2 font-bold", row.dscr >= 1.25 ? "text-kept" : "text-amber")}>
                      {row.dscr.toFixed(2)}x
                    </td>
                    <td className="tnum px-3 py-2 text-ink-2">{row.current_ratio.toFixed(2)}</td>
                    <td className="tnum px-4 py-2 text-ink-2">{row.tol_tnw.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 4-Scenario Stress Sensitivity */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Bank Credit Stress Sensitivity Matrix</h3>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {cma.stress_matrix.map((st) => (
                <div key={st.scenario} className="rounded-xl border border-rule/80 bg-paper/50 p-3 text-xs">
                  <p className="font-semibold text-ink">{st.scenario}</p>
                  <p className="tnum mt-1 font-mono text-ink-2">
                    Avg {st.avg_dscr.toFixed(2)}x · Min {st.min_dscr.toFixed(2)}x
                  </p>
                  <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold", st.verdict === "Pass" ? "bg-kept-soft text-kept" : "bg-amber-soft text-amber")}>
                    {st.verdict}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="surface rounded-[1.5rem] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                Equity Investor &amp; JV Partner Prospectus
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Separates Promoter Equity, Investor Dilution, Use-of-Funds Waterfall, and explicitly tagged {prosp.exit_ebitda_multiple_assumption}x Exit Multiple IRR.
              </p>
            </div>
            <span className="rounded-full bg-amber-soft px-3 py-1 text-[11px] font-semibold text-amber">
              <AlertTriangle className="mr-1 inline size-3" aria-hidden /> Illustrative Exit Multiple: {prosp.exit_ebitda_multiple_assumption}x Yr-5 EBITDA
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3.5">
              <dt className="text-[11px] text-muted">Investor Equity Ask</dt>
              <dd className="serif tnum mt-1 text-2xl text-brand">₹ {prosp.investor_equity_cr.toFixed(2)} Cr</dd>
              <p className="text-[11px] text-muted">{prosp.investor_dilution_pct}% of Equity Cap-Table</p>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3.5">
              <dt className="text-[11px] text-muted">Promoter Skin-in-Game</dt>
              <dd className="serif tnum mt-1 text-2xl text-ink">₹ {prosp.promoter_equity_cr.toFixed(2)} Cr</dd>
              <p className="text-[11px] text-muted">Paired w/ ₹{prosp.debt_cr} Cr Bank Debt</p>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3.5">
              <dt className="text-[11px] text-muted">Projected Equity IRR</dt>
              <dd className="serif tnum mt-1 text-2xl text-kept">{prosp.equity_irr_pct.toFixed(2)}%</dd>
              <p className="text-[11px] text-muted">Yr-3 Pre-Tax RoCE {prosp.roce_yr3_pct}%</p>
            </div>
            <div className="rounded-xl border border-rule/80 bg-paper/55 p-3.5">
              <dt className="text-[11px] text-muted">Project Payback / Unit</dt>
              <dd className="serif tnum mt-1 text-2xl text-ink">{prosp.payback_years} yrs</dd>
              <p className="text-[11px] text-muted">₹{prosp.revenue_per_worker_lakhs_yr3} L Yr-3 Rev/Worker</p>
            </div>
          </dl>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-rule/80 bg-paper/45 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Use-of-Funds Capital Waterfall</h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {prosp.use_of_funds.map((u) => (
                  <li key={u.bucket} className="space-y-1">
                    <div className="flex justify-between font-medium text-ink">
                      <span>{u.bucket}</span>
                      <Mono className="tnum">₹{u.amount_cr.toFixed(2)} Cr ({u.pct}%)</Mono>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, u.pct)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-rule/80 bg-paper/45 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Investment Thesis &amp; Mitigants</h3>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-2">
                {prosp.moats_and_risks.map((m, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Central + MP 2025 Verified Schemes + Quarantined Live Scheme Radar */}
      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="surface rounded-[1.5rem] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-kept">
                <BadgeIndianRupee className="size-3.5" aria-hidden /> Central + MP 2025 Matched Financing Schemes
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Rule-verified against MP MSME Policy 2025, CGTMSE ₹10 Cr norms &amp; JanSamarth / SIDBI (as of {schemes.as_of}).
              </p>
            </div>
            {notApplicableList.length > 0 && (
              <button
                type="button"
                onClick={() => setShowIneligible((v) => !v)}
                className="rounded-full border border-rule bg-paper px-3 py-1 text-[11px] font-semibold text-ink-2 hover:text-ink"
              >
                {showIneligible ? "Hide Ineligible" : `Show ${notApplicableList.length} Non-Matching`}
              </button>
            )}
          </div>

          <ul className="mt-4 space-y-2.5">
            {displayedSchemes.map((s) => (
              <li key={s.id} className="rounded-2xl border border-rule/80 bg-paper/45 p-3.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                          s.status === "eligible"
                            ? "bg-kept-soft text-kept"
                            : s.status === "conditional"
                              ? "bg-amber-soft text-amber"
                              : "bg-paper-2 text-muted",
                        )}
                      >
                        {s.status.replace("_", " ")}
                      </span>
                      <span className="font-semibold text-ink">{s.name}</span>
                    </div>
                    <p className="mt-1 font-medium text-brand">{s.estimated_benefit}</p>
                    <p className="mt-1 text-[11px] text-ink-2">{s.reasons.join(" ")}</p>
                  </div>
                  {safeUrl(s.portal_url) && (
                    <a
                      href={safeUrl(s.portal_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-brand hover:text-brand"
                    >
                      Portal <ArrowUpRight className="size-3" aria-hidden />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Quarantined Tavily Live Gov Scheme Circulars */}
        <section className="surface flex flex-col justify-between rounded-[1.5rem] p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                <Radar className="size-3.5" aria-hidden /> Live Scheme &amp; Circular Radar
              </p>
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScanSchemes()}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-semibold text-paper hover:bg-brand disabled:opacity-50"
              >
                {scanning ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <RefreshCw className="size-3" aria-hidden />}
                {scanning ? "Scanning Gov Portals…" : "Scan Live Circulars"}
              </button>
            </div>
            <p className="mt-1.5 rounded-xl border border-amber/25 bg-amber-soft/50 px-3 py-2 text-[11px] font-medium text-amber">
              Quarantined Advisory Layer: Web circulars never overwrite deterministic TOML subsidy or DSCR math automatically.
            </p>
            {scanErr && <p className="mt-2 text-xs text-broken">{scanErr}</p>}

            {circulars?.circulars?.length ? (
              <ul className="mt-3 max-h-[26rem] space-y-2.5 overflow-y-auto">
                {circulars.circulars.map((c, idx) => {
                  const link = safeUrl(c.url);
                  return (
                    <li key={`${c.title}-${idx}`} className="rounded-xl border border-rule/80 bg-card p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-wash px-2 py-0.5 text-[10px] font-semibold text-brand">
                          {c.trust_tier}
                        </span>
                        {c.published_date && <Mono className="text-[10px] text-muted">{c.published_date}</Mono>}
                      </div>
                      <p className="mt-1.5 font-semibold text-ink">{c.title}</p>
                      <p className="mt-1 line-clamp-3 text-[11px] text-ink-2">{c.snippet}</p>
                      {link && (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                        >
                          Verify Circular <ArrowUpRight className="size-3" aria-hidden />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-rule bg-paper/45 p-6 text-center text-xs text-muted">
                Click &ldquo;Scan Live Circulars&rdquo; to query `.gov.in`, `sidbi.in`, `cgtmse.in`, and `invest.mp.gov.in` notifications for {workspace.sector}.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
