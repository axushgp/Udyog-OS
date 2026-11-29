import {
  Activity,
  ArrowUpRight,
  CalendarCheck2,
  Check,
  Copy,
  Download,
  FileCode2,
  IndianRupee,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Wrench,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  addShopFloorLog,
  fetchTallyPreview,
  scanRegulatoryRadar,
  simulateTreds,
  tallyXmlUrl,
  toggleCompliance,
  type ComplianceTask,
  type RadarResult,
  type ShopFloorLog,
  type TReDSResult,
  type WorkspaceDetail,
} from "../../lib/os";
import { cn, safeUrl } from "../../lib/ui";
import { useHinglishRecorder } from "../../lib/voice";
import { Mono } from "../bits";

const SAMPLE_SHOPFLOOR_TEXT = "Line 2 motor garam ho raha hai, aaj 40 piece reject hue";

function severityStyle(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "high" || s === "critical") return "bg-broken-soft text-broken";
  if (s === "low") return "bg-kept-soft text-kept";
  return "bg-amber-soft text-amber";
}

export function OpsTab({
  workspace,
  onTaskToggled,
  onShopFloorAdded,
}: {
  workspace: WorkspaceDetail;
  onTaskToggled: (task: ComplianceTask) => void;
  onShopFloorAdded: (log: ShopFloorLog) => void;
}) {
  // 1. Compliance calendar
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [compError, setCompError] = useState<string | null>(null);

  const tasks = workspace.compliance_tasks;
  const doneCount = tasks.filter((t) => Boolean(t.done)).length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const handleToggleTask = async (task: ComplianceTask) => {
    if (togglingId) return;
    setTogglingId(task.id);
    setCompError(null);
    try {
      const updated = await toggleCompliance(workspace.id, task.id, !task.done);
      onTaskToggled(updated);
    } catch (err) {
      setCompError(err instanceof Error ? err.message : "Could not update compliance task.");
    } finally {
      setTogglingId(null);
    }
  };

  // 2. Regulatory Radar
  const [scanningRadar, setScanningRadar] = useState(false);
  const [radar, setRadar] = useState<RadarResult | null>(null);
  const [radarError, setRadarError] = useState<string | null>(null);

  const handleScanRadar = async () => {
    if (scanningRadar) return;
    setScanningRadar(true);
    setRadarError(null);
    try {
      const res = await scanRegulatoryRadar(workspace.id);
      setRadar(res);
    } catch (err) {
      setRadarError(err instanceof Error ? err.message : "Could not scan regulatory radar.");
    } finally {
      setScanningRadar(false);
    }
  };

  // 3. Hinglish Shop-Floor Voice & Maintenance Log
  const [lineName, setLineName] = useState("Line 2");
  const [logText, setLogText] = useState("");
  const [savingLog, setSavingLog] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const voice = useHinglishRecorder({
    mode: "shopfloor",
    onResult: (res) => {
      const text = (res.transcript || res.extracted?.clean_prompt || "").trim();
      if (text) setLogText(text);
      if (res.extracted?.line_name) setLineName(res.extracted.line_name);
    },
  });

  const submitShopFloor = async (transcript: string, line: string) => {
    if (!transcript.trim() || savingLog) return;
    setSavingLog(true);
    setLogError(null);
    try {
      const created = await addShopFloorLog(workspace.id, {
        transcript: transcript.trim(),
        line_name: line.trim() || "General Line",
      });
      onShopFloorAdded(created);
      setLogText("");
    } catch (err) {
      setLogError(err instanceof Error ? err.message : "Could not save shop-floor log.");
    } finally {
      setSavingLog(false);
    }
  };

  const handleLogSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitShopFloor(logText, lineName);
  };

  const handleSampleLog = async () => {
    setLineName("Line 2");
    setLogText(SAMPLE_SHOPFLOOR_TEXT);
    await submitShopFloor(SAMPLE_SHOPFLOOR_TEXT, "Line 2");
  };

  // 4a. TallyPrime XML Bridge
  const [tallyXml, setTallyXml] = useState<string | null>(null);
  const [tallyLoading, setTallyLoading] = useState(false);
  const [tallyError, setTallyError] = useState<string | null>(null);
  const [copiedXml, setCopiedXml] = useState(false);

  const loadTallyXml = async () => {
    setTallyLoading(true);
    setTallyError(null);
    try {
      const xml = await fetchTallyPreview(workspace.id);
      setTallyXml(xml);
    } catch (err) {
      setTallyError(err instanceof Error ? err.message : "Could not load TallyPrime XML preview.");
    } finally {
      setTallyLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setTallyLoading(true);
    fetchTallyPreview(workspace.id)
      .then((xml) => {
        if (active) {
          setTallyXml(xml);
          setTallyError(null);
        }
      })
      .catch((err: Error) => {
        if (active) setTallyError(err.message);
      })
      .finally(() => {
        if (active) setTallyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspace.id]);

  const copyTallyXml = () => {
    if (!tallyXml) return;
    try {
      navigator.clipboard.writeText(tallyXml).then(() => {
        setCopiedXml(true);
        setTimeout(() => setCopiedXml(false), 1800);
      });
    } catch {
      /* clipboard blocked */
    }
  };

  // 4b. TReDS Working Capital Simulator
  const [revCr, setRevCr] = useState(() => String(Math.max(5, Math.round(workspace.capex_cr * 1.65))));
  const [recvDays, setRecvDays] = useState("75");
  const [ccPct, setCcPct] = useState("10.5");
  const [tredsPct, setTredsPct] = useState("7.4");
  const [tredsRes, setTredsRes] = useState<TReDSResult | null>(null);
  const [tredsLoading, setTredsLoading] = useState(false);
  const [tredsError, setTredsError] = useState<string | null>(null);

  const runTredsCalc = async (rCr: number, days: number, cc: number, tr: number) => {
    setTredsLoading(true);
    setTredsError(null);
    try {
      const res = await simulateTreds(workspace.id, {
        annual_revenue_cr: rCr,
        receivable_days: days,
        bank_cc_rate_pct: cc,
        treds_rate_pct: tr,
      });
      setTredsRes(res);
    } catch (err) {
      setTredsError(err instanceof Error ? err.message : "TReDS simulator unavailable.");
    } finally {
      setTredsLoading(false);
    }
  };

  useEffect(() => {
    const initialRev = Math.max(5, Math.round(workspace.capex_cr * 1.65));
    let active = true;
    simulateTreds(workspace.id, {
      annual_revenue_cr: initialRev,
      receivable_days: 75,
      bank_cc_rate_pct: 10.5,
      treds_rate_pct: 7.4,
    })
      .then((res) => {
        if (active) setTredsRes(res);
      })
      .catch(() => {
        /* user can manually simulate when API is ready */
      });
    return () => {
      active = false;
    };
  }, [workspace.id, workspace.capex_cr]);

  const handleTredsSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTredsCalc(
      Math.max(0.5, Number(revCr) || 10),
      Math.max(15, Math.min(180, Number(recvDays) || 75)),
      Math.max(1, Number(ccPct) || 10.5),
      Math.max(1, Number(tredsPct) || 7.4),
    );
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {/* Module 1: 12-Month Compliance Calendar */}
      <section className="surface flex min-w-0 flex-col overflow-hidden rounded-[1.5rem]">
        <header className="border-b border-rule/80 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CalendarCheck2 className="size-4 text-brand" aria-hidden /> 12-Month Compliance Calendar
            </h3>
            <span className="tnum rounded-full bg-kept-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-kept">
              {doneCount}/{tasks.length} ({pct}%)
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-kept transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          {compError && <p className="mt-2 text-xs text-broken">{compError}</p>}
        </header>

        <ul className="max-h-[30rem] divide-y divide-rule/70 overflow-y-auto">
          {tasks.map((task) => {
            const done = Boolean(task.done);
            return (
              <li key={task.id} className={cn("transition-colors", done && "bg-kept-soft/20")}>
                <button
                  type="button"
                  disabled={togglingId === task.id}
                  onClick={() => void handleToggleTask(task)}
                  aria-pressed={done}
                  className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-wash/25 sm:px-6"
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                      done ? "border-kept bg-kept text-white" : "border-rule bg-card text-transparent",
                    )}
                  >
                    <Check className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium text-ink", done && "line-through text-muted")}>{task.title}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {task.due_label} · {task.authority} · <span className="text-brand">{task.category}</span>
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Module 2: Live Policy & Regulatory Radar */}
      <section className="surface flex min-w-0 flex-col overflow-hidden rounded-[1.5rem]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-rule/80 px-5 py-4 sm:px-6">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Radio className="size-4 text-brand" aria-hidden /> Live Policy &amp; Regulatory Radar
            </h3>
            <p className="mt-0.5 text-xs text-muted">Tavily scan for MPIDC, MPPCB &amp; {workspace.sector} circulars.</p>
          </div>
          <button
            type="button"
            disabled={scanningRadar}
            onClick={() => void handleScanRadar()}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-2 disabled:opacity-60"
          >
            {scanningRadar ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
            {scanningRadar ? "Scanning MPIDC/MPPCB…" : "Scan Live Updates"}
          </button>
        </header>

        <div className="flex-1 p-5 sm:p-6">
          {radarError && (
            <p className="mb-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs text-broken">{radarError}</p>
          )}
          {!radar && !scanningRadar && (
            <div className="rounded-2xl border border-dashed border-rule bg-paper/45 p-6 text-center">
              <p className="text-sm font-medium text-ink">Monitor MPIDC incentives, MPPCB norms &amp; district tenders.</p>
              <p className="mt-1 text-xs text-muted">
                Click &ldquo;Scan Live Updates&rdquo; to query real-time circulars for {workspace.district} &amp; {workspace.sector}.
              </p>
            </div>
          )}
          {radar && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">{radar.updates.length} updates found</span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", radar.tavily_live ? "bg-kept-soft text-kept" : "bg-paper-2 text-ink-2")}>
                  {radar.tavily_live ? "Tavily Live Scan" : "Curated Policy Digest"}
                </span>
              </div>
              {radar.summary && <p className="rounded-xl bg-wash/40 p-3 text-xs leading-relaxed text-ink-2">{radar.summary}</p>}
              <ul className="max-h-[22rem] divide-y divide-rule/70 overflow-y-auto rounded-2xl border border-rule/80 bg-card">
                {radar.updates.map((u, idx) => {
                  const link = safeUrl(u.url);
                  return (
                    <li key={`${u.title}-${idx}`} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        {link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-medium text-ink decoration-brand/40 underline-offset-4 hover:text-brand hover:underline"
                          >
                            {u.title} <ArrowUpRight className="inline size-3.5" aria-hidden />
                          </a>
                        ) : (
                          <p className="text-sm font-medium text-ink">{u.title}</p>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {u.source || u.domain || "MP Portal"} {(u.published_date || u.date) ? `· ${u.published_date || u.date}` : ""}
                      </p>
                      {u.snippet && <p className="mt-1 text-xs leading-relaxed text-ink-2">{u.snippet}</p>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Module 3: Hinglish Shop-Floor Voice & Maintenance Log */}
      <section className="surface flex min-w-0 flex-col overflow-hidden rounded-[1.5rem]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/80 px-5 py-4 sm:px-6">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Wrench className="size-4 text-brand" aria-hidden /> Hinglish Shop-Floor Voice &amp; Maintenance Log
            </h3>
            <p className="mt-0.5 text-xs text-muted">Auto-detects severity &amp; corrective action from Hinglish/English operator notes.</p>
          </div>
          <button
            type="button"
            disabled={savingLog}
            onClick={() => void handleSampleLog()}
            className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-wash px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-50"
          >
            <Sparkles className="size-3" aria-hidden /> Try Sample
          </button>
        </header>

        <div className="space-y-4 p-5 sm:p-6">
          <form onSubmit={handleLogSubmit} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Production line name"
                value={lineName}
                onChange={(e) => setLineName(e.target.value)}
                placeholder="Line name"
                className="h-10 w-full rounded-xl border border-rule bg-paper/50 px-3 text-xs font-medium text-ink outline-none focus:border-brand sm:w-36"
              />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="text"
                  aria-label="Shop-floor issue in Hinglish or English"
                  value={logText}
                  onChange={(e) => setLogText(e.target.value)}
                  placeholder="Speak or type: Line 2 motor garam ho raha hai…"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-rule bg-paper/50 px-3 text-sm text-ink outline-none placeholder:text-muted focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => void voice.startOrStop()}
                  disabled={voice.status === "transcribing"}
                  aria-pressed={voice.status === "recording"}
                  aria-label={voice.status === "recording" ? "Stop shop-floor recording" : "Record Hinglish shop-floor log"}
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-full transition-colors",
                    voice.status === "recording"
                      ? "animate-pulse bg-broken text-white"
                      : "border border-rule bg-paper text-ink-2 hover:border-brand hover:text-brand",
                  )}
                >
                  {voice.status === "recording" ? (
                    <Square className="size-3.5 fill-current" aria-hidden />
                  ) : voice.status === "transcribing" ? (
                    <Loader2 className="size-4 animate-spin text-brand" aria-hidden />
                  ) : (
                    <Mic className="size-4" aria-hidden />
                  )}
                </button>
                <button
                  type="submit"
                  disabled={!logText.trim() || savingLog}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand-2 disabled:opacity-50"
                >
                  {savingLog ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />}
                  Log
                </button>
              </div>
            </div>
            {(voice.error || logError) && <p className="text-xs text-broken">{voice.error || logError}</p>}
          </form>

          <ul className="max-h-72 space-y-2.5 overflow-y-auto">
            {workspace.shop_floor_logs.map((entry) => (
              <li key={entry.id} className="rounded-2xl border border-rule/80 bg-paper/45 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{entry.line_name}</span>
                  <div className="flex items-center gap-2">
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", severityStyle(entry.severity))}>
                      {entry.severity}
                    </span>
                    <Mono className="text-[10.5px] text-muted">{entry.created_at.slice(0, 10)}</Mono>
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-ink-2">{entry.transcript}</p>
                {entry.action_item && (
                  <p className="mt-2 rounded-xl bg-kept-soft/50 px-3 py-1.5 text-xs font-medium text-kept">
                    Corrective Action: {entry.action_item}
                  </p>
                )}
              </li>
            ))}
            {workspace.shop_floor_logs.length === 0 && (
              <li className="rounded-xl border border-dashed border-rule p-5 text-center text-xs text-muted">
                No shop-floor logs yet. Record a Hinglish note or click &ldquo;Try Sample&rdquo;.
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* Module 4: TallyPrime XML Bridge + TReDS Working Capital Simulator */}
      <section className="surface flex min-w-0 flex-col overflow-hidden rounded-[1.5rem]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/80 px-5 py-4 sm:px-6">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <FileCode2 className="size-4 text-brand" aria-hidden /> TallyPrime XML Bridge &amp; TReDS Simulator
            </h3>
            <p className="mt-0.5 text-xs text-muted">ERP voucher export + MSME invoice discounting cash-flow model.</p>
          </div>
          <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber">
            Desktop Tally XML · localhost:9000 mode
          </span>
        </header>

        <div className="space-y-5 p-5 sm:p-6">
          {/* TallyPrime XML */}
          <div className="rounded-2xl border border-rule/80 bg-paper/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">TallyPrime Import XML (&lt;ENVELOPE&gt;)</p>
                <p className="text-[11px] text-muted">
                  Import directly via TallyPrime Gateway or post locally to <Mono>http://localhost:9000</Mono>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadTallyXml()}
                  disabled={tallyLoading}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:text-ink"
                >
                  <RefreshCw className={cn("size-3", tallyLoading && "animate-spin")} aria-hidden /> Refresh
                </button>
                <button
                  type="button"
                  onClick={copyTallyXml}
                  disabled={!tallyXml}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:text-ink disabled:opacity-45"
                >
                  {copiedXml ? <Check className="size-3 text-kept" /> : <Copy className="size-3" />}
                  {copiedXml ? "Copied" : "Copy XML"}
                </button>
                <a
                  href={tallyXmlUrl(workspace.id)}
                  download
                  className="inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-paper hover:bg-brand"
                >
                  <Download className="size-3" aria-hidden /> Download TallyPrime Import XML
                </a>
              </div>
            </div>
            {tallyError && <p className="mt-2 text-xs text-broken">{tallyError}</p>}
            <pre className="mt-3 max-h-40 overflow-auto rounded-xl border border-rule bg-card p-3 font-mono text-[11px] leading-relaxed text-ink">
              {tallyLoading ? "Loading <ENVELOPE> XML…" : tallyXml || "<ENVELOPE><!-- Run workspace analysis or click Refresh --></ENVELOPE>"}
            </pre>
          </div>

          {/* TReDS Working Capital Simulator */}
          <div className="rounded-2xl border border-brand/20 bg-wash/35 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand">
                <Activity className="size-3.5" aria-hidden /> TReDS Working Capital Simulator (RXIL / M1xchange / Invoicemart)
              </p>
            </div>

            <form onSubmit={handleTredsSubmit} className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <label className="text-[11px] font-medium text-ink-2">
                Revenue (₹ Cr)
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={revCr}
                  onChange={(e) => setRevCr(e.target.value)}
                  className="tnum mt-1 h-9 w-full rounded-lg border border-rule bg-card px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                />
              </label>
              <label className="text-[11px] font-medium text-ink-2">
                Receivable Days
                <input
                  type="number"
                  step="5"
                  min="15"
                  max="180"
                  value={recvDays}
                  onChange={(e) => setRecvDays(e.target.value)}
                  className="tnum mt-1 h-9 w-full rounded-lg border border-rule bg-card px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                />
              </label>
              <label className="text-[11px] font-medium text-ink-2">
                Bank CC (%)
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={ccPct}
                  onChange={(e) => setCcPct(e.target.value)}
                  className="tnum mt-1 h-9 w-full rounded-lg border border-rule bg-card px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                />
              </label>
              <label className="text-[11px] font-medium text-ink-2">
                TReDS Rate (%)
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={tredsPct}
                  onChange={(e) => setTredsPct(e.target.value)}
                  className="tnum mt-1 h-9 w-full rounded-lg border border-rule bg-card px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
                />
              </label>
              <div className="col-span-2 flex items-center justify-end sm:col-span-4">
                <button
                  type="submit"
                  disabled={tredsLoading}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-2 disabled:opacity-50"
                >
                  {tredsLoading ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <IndianRupee className="size-3" aria-hidden />}
                  Calculate Savings
                </button>
              </div>
            </form>

            {tredsError && <p className="mt-2 text-xs text-broken">{tredsError}</p>}

            {tredsRes && (
              <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-kept-soft/75 p-2.5">
                  <dt className="text-[10.5px] font-medium text-kept">Annual Interest Saved</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-bold text-kept">
                    ₹ {tredsRes.annual_interest_saved_lakhs.toFixed(2)} L
                  </dd>
                </div>
                <div className="rounded-xl bg-card p-2.5 ring-1 ring-brand/20">
                  <dt className="text-[10.5px] font-medium text-brand">Cash Freed</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-bold text-brand">
                    ₹ {tredsRes.cash_freed_cr.toFixed(2)} Cr
                  </dd>
                </div>
                <div className="rounded-xl bg-card p-2.5 ring-1 ring-rule">
                  <dt className="text-[10.5px] text-muted">WC Locked</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">
                    ₹ {tredsRes.working_capital_locked_cr.toFixed(2)} Cr
                  </dd>
                </div>
                <div className="rounded-xl bg-card p-2.5 ring-1 ring-rule">
                  <dt className="text-[10.5px] text-muted">Rate Spread</dt>
                  <dd className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">
                    {tredsRes.rate_spread_bps} bps
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
