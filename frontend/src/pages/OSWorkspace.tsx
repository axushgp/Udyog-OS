import { ChevronDown, Download, ExternalLink, Factory, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Footer } from "../components/Shell";
import { Mono } from "../components/bits";
import { ArbitrageLabTab } from "../components/os/ArbitrageLabTab";
import { ImpactReceipt } from "../components/os/ImpactReceipt";
import { NewPlantModal } from "../components/os/NewPlantModal";
import { OpsTab } from "../components/os/OpsTab";
import { ProcurementTab } from "../components/os/ProcurementTab";
import { VaultTab } from "../components/os/VaultTab";
import { TabList, type TabItem } from "../components/tabs";
import {
  deleteWorkspace,
  getWorkspace,
  listWorkspaces,
  packetZipUrl,
  runWorkspaceAnalysis,
  shareDossierPath,
  type ComplianceTask,
  type RFQEntry,
  type ShopFloorLog,
  type WorkspaceAnalysisOverrides,
  type WorkspaceDetail,
  type WorkspaceSummary,
} from "../lib/os";
import { cn } from "../lib/ui";
import { useTitle } from "../lib/useTitle";

type OSTabId = "arbitrage" | "vault" | "procurement" | "ops";

const OS_TABS: TabItem<OSTabId>[] = [
  { id: "arbitrage", label: "Site & Arbitrage Lab" },
  { id: "vault", label: "CAF & Document Vault" },
  { id: "procurement", label: "Procurement & RFQ Desk" },
  { id: "ops", label: "Day-2 Autopilot & Tally" },
];

function normalizeTab(raw: string | null): OSTabId {
  if (raw === "vault" || raw === "procurement" || raw === "ops" || raw === "arbitrage") return raw;
  return "arbitrage";
}

function cpcbTone(cat: string): string {
  const c = (cat || "").toLowerCase();
  if (c === "white" || c === "green") return "bg-kept-soft text-kept";
  if (c === "red") return "bg-broken-soft text-broken";
  return "bg-amber-soft text-amber";
}

export default function OSWorkspace() {
  const [params, setParams] = useSearchParams();
  const activeTab = normalizeTab(params.get("tab"));
  const requestedWsId = params.get("ws");
  const autoAnalyze = params.get("analyze") === "1";

  const [summaries, setSummaries] = useState<WorkspaceSummary[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useTitle(workspace ? `${workspace.name} · OS Desk` : "OS Desk · Plant Workbench");

  const syncSummary = useCallback((ws: WorkspaceDetail) => {
    setSummaries((prev) => {
      const idx = prev.findIndex((p) => p.id === ws.id);
      if (idx === -1) return [ws, ...prev];
      const next = [...prev];
      next[idx] = ws;
      return next;
    });
  }, []);

  const loadWorkspaceDetail = useCallback(
    async (id: string, shouldAnalyze = false) => {
      setLoading(true);
      setError(null);
      setConfirmDelete(false);
      try {
        let detail = await getWorkspace(id);
        setWorkspace(detail);
        syncSummary(detail);
        if (shouldAnalyze) {
          setAnalyzing(true);
          try {
            detail = await runWorkspaceAnalysis(id);
            setWorkspace(detail);
            syncSummary(detail);
          } finally {
            setAnalyzing(false);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load plant workspace.");
      } finally {
        setLoading(false);
      }
    },
    [syncSummary],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listWorkspaces()
      .then(async (list) => {
        if (cancelled) return;
        setSummaries(list);
        const targetId =
          (requestedWsId && list.some((w) => w.id === requestedWsId) ? requestedWsId : null) ??
          requestedWsId ??
          list[0]?.id;
        if (!targetId) {
          setWorkspace(null);
          setLoading(false);
          return;
        }
        const detail = await getWorkspace(targetId);
        if (cancelled) return;
        setWorkspace(detail);
        setSummaries((prev) => (prev.some((p) => p.id === detail.id) ? prev : [detail, ...prev]));
        setLoading(false);

        if (autoAnalyze) {
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete("analyze");
              next.set("ws", detail.id);
              return next;
            },
            { replace: true },
          );
          setAnalyzing(true);
          try {
            const analyzed = await runWorkspaceAnalysis(detail.id);
            if (!cancelled) {
              setWorkspace(analyzed);
              syncSummary(analyzed);
            }
          } finally {
            if (!cancelled) setAnalyzing(false);
          }
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message || "Could not connect to UDYOG-OS workspace API.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestedWsId, autoAnalyze, setParams, syncSummary]);

  const selectTab = (tab: OSTabId) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", tab);
      if (workspace?.id) next.set("ws", workspace.id);
      return next;
    });
  };

  const selectWorkspace = (id: string) => {
    if (!id || id === workspace?.id) return;
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("ws", id);
      next.delete("analyze");
      return next;
    });
    void loadWorkspaceDetail(id);
  };

  const handleRunAgents = async (overrides?: WorkspaceAnalysisOverrides) => {
    if (!workspace || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      const updated = await runWorkspaceAnalysis(workspace.id, overrides);
      setWorkspace(updated);
      syncSummary(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run OS agents.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreated = (created: WorkspaceDetail) => {
    setWorkspace(created);
    syncSummary(created);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("ws", created.id);
      next.delete("analyze");
      return next;
    });
  };

  const handleDelete = async () => {
    if (!workspace || deleting) return;
    setDeleting(true);
    setError(null);
    const removedId = workspace.id;
    try {
      await deleteWorkspace(removedId);
      const remaining = summaries.filter((s) => s.id !== removedId);
      setSummaries(remaining);
      setConfirmDelete(false);
      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        setParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set("ws", nextId);
          return next;
        });
        await loadWorkspaceDetail(nextId);
      } else {
        setWorkspace(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete plant workspace.");
    } finally {
      setDeleting(false);
    }
  };

  const handleTaskToggled = (task: ComplianceTask) => {
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            compliance_tasks: prev.compliance_tasks.map((t) => (t.id === task.id ? task : t)),
          }
        : prev,
    );
  };

  const handleRfqCreated = (rfq: RFQEntry) => {
    setWorkspace((prev) => (prev ? { ...prev, rfq_entries: [rfq, ...prev.rfq_entries] } : prev));
  };

  const handleRfqUpdated = (rfq: RFQEntry) => {
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            rfq_entries: prev.rfq_entries.map((r) => (r.id === rfq.id ? rfq : r)),
          }
        : prev,
    );
  };

  const handleShopFloorAdded = (log: ShopFloorLog) => {
    setWorkspace((prev) => (prev ? { ...prev, shop_floor_logs: [log, ...prev.shop_floor_logs] } : prev));
  };

  const handleWorkspaceUpdated = (updated: WorkspaceDetail) => {
    setWorkspace(updated);
    syncSummary(updated);
  };

  return (
    <>
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        {/* Top OS Header & Plant Switcher */}
        <section className="surface rounded-[2rem] p-5 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
                UDYOG-OS · Lifecycle Manufacturing Workbench
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <h1 className="display text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.04] tracking-[-0.03em] text-ink">
                  {workspace ? workspace.name : "Plant Operating System"}
                </h1>
              </div>

              {workspace && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-wash px-3 py-1 font-mono font-semibold text-brand">
                    NIC {workspace.nic_code}
                  </span>
                  <span className={cn("rounded-full px-3 py-1 font-semibold", cpcbTone(workspace.cpcb_category))}>
                    CPCB {workspace.cpcb_category}
                  </span>
                  <span className="rounded-full bg-paper-2 px-3 py-1 font-medium text-ink-2">
                    {workspace.sector}
                  </span>
                  <span className="tnum rounded-full border border-rule bg-card px-3 py-1 font-mono text-ink-2">
                    {workspace.district} · {workspace.acres} ac · ₹{workspace.capex_cr} Cr · {workspace.workers} workers
                  </span>
                  <span className="rounded-full border border-rule bg-card px-3 py-1 text-muted">
                    {workspace.status}
                  </span>
                </div>
              )}
            </div>

            {/* Header Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setNewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-paper transition hover:bg-brand"
              >
                <Plus className="size-3.5" aria-hidden /> New Plant
              </button>

              {workspace && (
                <>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleRunAgents()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-wash px-4 py-2.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white disabled:opacity-60"
                  >
                    <RefreshCw className={cn("size-3.5", analyzing && "animate-spin")} aria-hidden />
                    {analyzing ? "Running Agents…" : "Re-Run Agents"}
                  </button>

                  <a
                    href={packetZipUrl(workspace.id)}
                    download
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2"
                  >
                    <Download className="size-3.5" aria-hidden /> Download CAF Packet (.zip)
                  </a>

                  {summaries.length > 1 && (
                    confirmDelete ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-broken/30 bg-broken-soft px-2.5 py-1">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleDelete()}
                          className="text-xs font-semibold text-broken hover:underline"
                        >
                          {deleting ? "Deleting…" : "Confirm Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-xs text-muted hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        aria-label="Delete plant workspace"
                        title="Delete plant workspace"
                        className="grid size-9 place-items-center rounded-full border border-rule bg-paper text-muted transition hover:border-broken/40 hover:text-broken"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    )
                  )}
                </>
              )}
            </div>
          </div>

          {/* Plant Switcher Strip */}
          <div className="mt-5 flex flex-col gap-3 border-t border-rule/75 pt-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted">
                <Factory className="size-3.5 text-brand" aria-hidden /> Active Plant:
              </span>
              {summaries.length <= 5 ? (
                <div className="flex min-w-0 flex-wrap gap-1.5">
                  {summaries.map((ws) => {
                    const active = ws.id === workspace?.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => selectWorkspace(ws.id)}
                        className={cn(
                          "max-w-full truncate rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-brand bg-brand text-white"
                            : "border-rule bg-paper/70 text-ink-2 hover:border-brand/40 hover:text-ink",
                        )}
                      >
                        {ws.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <label className="flex w-full min-w-0 flex-col gap-1.5 text-xs text-muted sm:w-auto sm:flex-row sm:items-center sm:gap-2 lg:shrink-0">
              <span className="shrink-0">Switch Plant</span>
              <span className="relative block w-full min-w-0 sm:w-[320px] lg:w-[340px]">
                <select
                  aria-label="Select plant workspace"
                  value={workspace?.id ?? ""}
                  onChange={(e) => selectWorkspace(e.target.value)}
                  className="h-9 w-full min-w-0 appearance-none truncate whitespace-nowrap rounded-full border border-rule bg-paper pl-3.5 pr-9 text-xs font-medium text-ink outline-none focus:border-brand"
                >
                  {summaries.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} · {ws.district} (₹{ws.capex_cr} Cr)
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
              </span>
            </label>
          </div>
        </section>

        {error && (
          <p className="mt-5 rounded-2xl border border-broken/30 bg-broken-soft px-5 py-3.5 text-sm font-medium text-broken" role="alert">
            {error}
          </p>
        )}

        {/* Executive Factory Readiness Strip & Verified Impact Receipt */}
        {workspace && (() => {
          const snap = workspace.snapshot ?? {};
          const arb = snap.arbitrage_debate ?? snap.arbitrage;
          const sub = snap.subsidy_breakdown;
          const clr = snap.clearance_pipeline;
          const dpr = snap.dpr_ready;
          const doneCount = workspace.compliance_tasks.filter((t) => Boolean(t.done)).length;
          const quotedCount = workspace.rfq_entries.filter((r) => r.quoted_price_inr !== null).length;
          return (
            <div className="mt-5 space-y-4">
              <ImpactReceipt
                receipt={workspace.impact_receipt}
                loading={analyzing && !workspace.impact_receipt}
              />
              <section aria-label="Executive factory readiness summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="surface min-w-0 rounded-2xl p-3.5">
                <p className="text-[11px] font-medium text-muted">5-Yr NPV Edge</p>
                <p className="tnum mt-1 font-mono text-base font-bold text-kept">
                  {arb ? `+₹ ${arb.net_5yr_npv_advantage_cr.toFixed(2)} Cr` : "—"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {arb ? `${arb.winning_district} wins` : "Run agents"}
                </p>
              </div>
              <div className="surface min-w-0 rounded-2xl p-3.5">
                <p className="text-[11px] font-medium text-muted">MPIPP Subsidies</p>
                <p className="tnum mt-1 font-mono text-base font-bold text-brand">
                  {sub ? `₹ ${sub.total_incentive_cr} Cr` : dpr ? `₹ ${dpr.projected_subsidies_cr} Cr` : "—"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {sub ? `${sub.effective_capex_reduction_pct}% CapEx offset` : "Policy model"}
                </p>
              </div>
              <div className="surface min-w-0 rounded-2xl p-3.5">
                <p className="text-[11px] font-medium text-muted">Critical Path</p>
                <p className="tnum mt-1 font-mono text-base font-bold text-ink">
                  {clr ? `${clr.critical_path_days} days` : "—"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {clr ? `${clr.stages.length} parallel/serial clearances` : "Invest MP DAG"}
                </p>
              </div>
              <div className="surface min-w-0 rounded-2xl p-3.5">
                <p className="text-[11px] font-medium text-muted">Bankability &amp; IRR</p>
                <p className="tnum mt-1 font-mono text-base font-bold text-ink">
                  {dpr ? `${dpr.bankability_score}/100` : "—"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {dpr?.financial_highlights ? `${dpr.financial_highlights.project_irr_pct}% IRR · ${dpr.financial_highlights.average_dscr}x DSCR` : "5-Yr DPR"}
                </p>
              </div>
              <div className="surface col-span-2 flex min-w-0 flex-col justify-between rounded-2xl p-3.5 sm:col-span-1">
                <div>
                  <p className="text-[11px] font-medium text-muted">Ops &amp; Investor Share</p>
                  <p className="tnum mt-1 font-mono text-xs font-semibold text-ink">
                    {doneCount}/{workspace.compliance_tasks.length} tasks · {quotedCount}/{workspace.rfq_entries.length} quotes
                  </p>
                </div>
                <Link
                  to={shareDossierPath(workspace.id)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  Open Investor Dossier <ExternalLink className="size-3" aria-hidden />
                </Link>
              </div>
              </section>
            </div>
          );
        })()}

        {/* 4 Interactive OS App Tabs */}
        {workspace && (
          <div className="mt-6">
            <div>
              <TabList
                tabs={OS_TABS}
                value={activeTab}
                onChange={selectTab}
                idBase="udyog-os"
                label="UDYOG-OS Plant Modules"
                className="flex flex-wrap gap-1.5 rounded-2xl border border-rule/80 bg-card p-1.5 shadow-[var(--shadow-soft)] md:inline-flex md:flex-nowrap md:rounded-full"
                indicator="rounded-full bg-brand shadow-[0_6px_16px_-8px_var(--color-brand)]"
                tabClass={(selected) =>
                  cn(
                    "whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition-colors lg:px-4 lg:text-[13px]",
                    selected ? "text-white" : "text-ink-2 hover:text-ink",
                  )
                }
              />
            </div>

            <div id="udyog-os-panel" role="tabpanel" aria-labelledby={`udyog-os-tab-${activeTab}`} className="mt-6">
              {activeTab === "arbitrage" && (
                <ArbitrageLabTab
                  key={workspace.id}
                  workspace={workspace}
                  analyzing={analyzing}
                  onRunFullAnalysis={handleRunAgents}
                  onWorkspaceUpdated={handleWorkspaceUpdated}
                />
              )}
              {activeTab === "vault" && (
                <VaultTab
                  key={workspace.id}
                  workspace={workspace}
                  analyzing={analyzing}
                  onRunAgents={() => handleRunAgents()}
                />
              )}
              {activeTab === "procurement" && (
                <ProcurementTab
                  key={workspace.id}
                  workspace={workspace}
                  onRfqCreated={handleRfqCreated}
                  onRfqUpdated={handleRfqUpdated}
                />
              )}
              {activeTab === "ops" && (
                <OpsTab
                  key={workspace.id}
                  workspace={workspace}
                  onTaskToggled={handleTaskToggled}
                  onShopFloorAdded={handleShopFloorAdded}
                />
              )}
            </div>
          </div>
        )}

        {loading && !workspace && (
          <div className="surface mt-6 flex items-center justify-center gap-3 rounded-[2rem] p-12 text-sm text-muted">
            <Loader2 className="size-5 animate-spin text-brand" aria-hidden /> Loading plant workspaces from SQLite…
          </div>
        )}

        {!loading && !workspace && (
          <div className="surface mt-6 rounded-[2rem] p-12 text-center">
            <p className="serif text-2xl text-ink">No plant workspaces found.</p>
            <p className="mt-2 text-sm text-muted">
              Create your first Madhya Pradesh plant workspace via text or Hinglish voice intake.
            </p>
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-2"
            >
              <Plus className="size-4" aria-hidden /> Create First Plant Workspace
            </button>
          </div>
        )}

        {workspace && (
          <p className="mt-6 text-right font-mono text-[11px] text-muted">
            Workspace ID <Mono>{workspace.id}</Mono> · Updated {workspace.updated_at.slice(0, 19).replace("T", " ")}
          </p>
        )}
      </main>

      <NewPlantModal open={newOpen} onOpenChange={setNewOpen} onCreated={handleCreated} />
      <Footer />
    </>
  );
}
