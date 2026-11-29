import { ArrowRight, ArrowUpRight, Check, Copy, Loader2, Mail, MessageCircle, Plus, Search, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  createRfq,
  formatInrCompact,
  parseVendorQuote,
  searchProcurementSuppliers,
  updateRfq,
  type DiscoveredSupplier,
  type ParsedQuoteResult,
  type RFQEntry,
  type SupplierSearchResult,
  type WorkspaceDetail,
} from "../../lib/os";
import { cn, safeUrl } from "../../lib/ui";
import { Mono } from "../bits";

const TRADE_CATEGORIES = [
  "ETP / STP / ZLD",
  "PEB & Industrial Civil",
  "Cleanroom & Pharma HVAC",
  "HT/LT Electrical",
  "Solar Rooftop",
  "CNC Machining",
] as const;

const RFQ_STATUSES = ["Draft", "RFQ Sent", "Quote Received", "Negotiating"] as const;
const SAMPLE_QUOTE = "Fabtech Offer: Rs 2.15 Cr + 18% GST, 13 weeks delivery, 24 months warranty";

function buildWhatsappHref(ws: WorkspaceDetail, vendorName: string, category: string, boq: string): string {
  const text = `Namaste ${vendorName}, we are setting up ${ws.name} (${ws.sector}, ${ws.capex_cr} Cr) in ${ws.district}, MP. Requesting formal BOQ & quote for ${category}${boq ? ` (${boq})` : ""}.`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function buildMailtoHref(ws: WorkspaceDetail, rfq: RFQEntry): string {
  const emailMatch = rfq.contact.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const to = emailMatch ? emailMatch[0] : "";
  const subject = `RFQ: ${rfq.category} — ${ws.name} (${ws.district}, MP)`;
  const body = `Dear ${rfq.vendor_name} Team,\n\nWe are establishing ${ws.name} (${ws.sector}, ${ws.acres} acres, INR ${ws.capex_cr} Cr capex) in ${ws.district}, Madhya Pradesh.\n\nPlease share your technical & commercial offer (base price, GST %, delivery timeline in weeks, and warranty terms) for:\nCategory: ${rfq.category}\nScope: ${rfq.boq_summary || rfq.cost_band}\n\nRegards,\nProcurement Desk — ${ws.name}`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function ProcurementTab({
  workspace,
  onRfqCreated,
  onRfqUpdated,
}: {
  workspace: WorkspaceDetail;
  onRfqCreated: (rfq: RFQEntry) => void;
  onRfqUpdated: (rfq: RFQEntry) => void;
}) {
  const [category, setCategory] = useState<string>(TRADE_CATEGORIES[0]);
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SupplierSearchResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingIdx, setAddingIdx] = useState<number | null>(null);
  const [addedNames, setAddedNames] = useState<Record<string, boolean>>({});

  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [quoteText, setQuoteText] = useState("");
  const [targetRfqId, setTargetRfqId] = useState<string>(workspace.rfq_entries[0]?.id ?? "");
  const [parsingQuote, setParsingQuote] = useState(false);
  const [parsedQuote, setParsedQuote] = useState<ParsedQuoteResult | null>(null);
  const [counterScript, setCounterScript] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [copiedCounter, setCopiedCounter] = useState(false);
  const [savingQuote, setSavingQuote] = useState(false);

  const handleSearchSuppliers = async (e: FormEvent) => {
    e.preventDefault();
    if (searching) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await searchProcurementSuppliers({
        category,
        district: workspace.district,
        sector: workspace.sector,
        workspace_id: workspace.id,
      });
      setSearchResult(res);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Could not discover suppliers.");
    } finally {
      setSearching(false);
    }
  };

  const handleAddToLedger = async (sup: DiscoveredSupplier, idx: number) => {
    const vName = sup.vendor_name || sup.name || "Discovered Vendor";
    setAddingIdx(idx);
    try {
      const created = await createRfq(workspace.id, {
        vendor_name: vName,
        category: sup.category || sup.trade || category,
        source: sup.source || (searchResult?.tavily_live ? "tavily_live" : "mp_catalog"),
        location: sup.location || `${workspace.district}, MP`,
        contact: sup.contact || sup.source_url || sup.url || "",
        source_url: sup.source_url || sup.url || "",
        cost_band: sup.cost_band || sup.indicative_cost_range || "BOQ Request",
        lead_time_weeks: sup.lead_time_weeks || 8,
        boq_summary: sup.boq_summary || sup.snippet || sup.track_record || `${category} package for ${workspace.name}`,
        status: "Draft",
      });
      onRfqCreated(created);
      setAddedNames((prev) => ({ ...prev, [vName]: true }));
      if (!targetRfqId) setTargetRfqId(created.id);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Failed to add supplier to RFQ ledger.");
    } finally {
      setAddingIdx(null);
    }
  };

  const handleStatusChange = async (rfq: RFQEntry, nextStatus: string) => {
    setUpdatingId(rfq.id);
    try {
      const updated = await updateRfq(rfq.id, { status: nextStatus });
      onRfqUpdated(updated);
    } catch {
      /* keep current status on transient error */
    } finally {
      setUpdatingId(null);
    }
  };

  const handleParseQuote = async (e: FormEvent) => {
    e.preventDefault();
    if (!quoteText.trim() || parsingQuote) return;
    setParsingQuote(true);
    setParseError(null);
    try {
      const selectedRfq = workspace.rfq_entries.find((r) => r.id === targetRfqId);
      const res = await parseVendorQuote({
        quote_text: quoteText.trim(),
        rfq_id: selectedRfq?.id || undefined,
        vendor_name: selectedRfq?.vendor_name,
        workspace_id: workspace.id,
        category: selectedRfq?.category || category,
      });
      setParsedQuote(res);
      setCounterScript(res.counter_offer_script || "");
      if (res.rfq_updated) onRfqUpdated(res.rfq_updated);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Failed to parse vendor quote.");
    } finally {
      setParsingQuote(false);
    }
  };

  const handleSaveQuoteToRfq = async () => {
    if (!targetRfqId || !parsedQuote || savingQuote) return;
    setSavingQuote(true);
    try {
      const updated = await updateRfq(targetRfqId, {
        status: "Quote Received",
        quoted_price_inr: parsedQuote.base_price_inr,
        quoted_gst_pct: parsedQuote.gst_pct,
        quoted_lead_weeks: parsedQuote.lead_time_weeks,
        warranty_months: parsedQuote.warranty_months,
        quote_raw: quoteText.trim(),
      });
      onRfqUpdated(updated);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Could not save parsed quote to RFQ.");
    } finally {
      setSavingQuote(false);
    }
  };

  const copyCounterOffer = () => {
    if (!counterScript) return;
    try {
      navigator.clipboard.writeText(counterScript).then(() => {
        setCopiedCounter(true);
        setTimeout(() => setCopiedCounter(false), 1800);
      });
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Live Supplier Discovery Bar */}
      <section className="surface rounded-[1.5rem] p-5 sm:p-6">
        <form onSubmit={handleSearchSuppliers} className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">Live Supplier Discovery (Tavily · IndiaMART / GeM / MP)</p>
            <p className="mt-1 text-sm text-ink-2">
              Search active EPC, utility, and equipment suppliers near {workspace.district} &amp; Indore–Malwa, then push to your RFQ ledger.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {TRADE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    category === cat ? "bg-brand text-white" : "bg-paper-2 text-ink-2 hover:text-ink",
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Supplier trade category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-full border border-rule bg-paper px-4 text-xs font-medium text-ink outline-none focus:border-brand"
            >
              {TRADE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2 disabled:opacity-60"
            >
              {searching ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Search className="size-3.5" aria-hidden />}
              {searching ? "Searching Suppliers…" : "Find Real Suppliers (Tavily)"}
            </button>
          </div>
        </form>

        {searchError && (
          <p className="mt-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs text-broken">{searchError}</p>
        )}

        {searchResult && (
          <div className="mt-5 border-t border-rule/70 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                {searchResult.suppliers.length} suppliers discovered for {searchResult.category}
              </p>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  searchResult.tavily_live ? "bg-kept-soft text-kept" : "bg-paper-2 text-ink-2",
                )}
              >
                {searchResult.tavily_live ? "Tavily Live Web Results" : "MP Curated + Benchmark Vendors"}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {searchResult.suppliers.map((sup, idx) => {
                const name = sup.vendor_name || sup.name || `Vendor ${idx + 1}`;
                const link = safeUrl(sup.source_url || sup.url);
                const isAdded = !!addedNames[name] || workspace.rfq_entries.some((r) => r.vendor_name === name);
                return (
                  <article key={`${name}-${idx}`} className="flex flex-col justify-between rounded-2xl border border-rule/80 bg-paper/45 p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-brand">{sup.source || searchResult.source || "Vendor"}</p>
                          <h4 className="mt-0.5 truncate text-sm font-semibold text-ink">{name}</h4>
                          <p className="text-xs text-muted">{sup.location || `${workspace.district}, MP`}</p>
                        </div>
                        {sup.lead_time_weeks && (
                          <Mono className="tnum shrink-0 rounded-full bg-card px-2 py-0.5 text-[11px] text-ink-2 ring-1 ring-rule">
                            {sup.lead_time_weeks}w lead
                          </Mono>
                        )}
                      </div>
                      {(sup.boq_summary || sup.snippet || sup.track_record) && (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-2">
                          {sup.boq_summary || sup.snippet || sup.track_record}
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-rule/60 pt-2.5">
                      <span className="font-mono text-[11px] font-medium text-ink">
                        {sup.cost_band || sup.indicative_cost_range || "Quote on BOQ"}
                      </span>
                      <div className="flex items-center gap-2">
                        {link && (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-brand hover:underline"
                          >
                            Source <ArrowUpRight className="size-3" aria-hidden />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={addingIdx === idx || isAdded}
                          onClick={() => void handleAddToLedger(sup, idx)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                            isAdded
                              ? "bg-kept-soft text-kept"
                              : "bg-ink text-paper hover:bg-brand disabled:opacity-50",
                          )}
                        >
                          {addingIdx === idx ? (
                            <Loader2 className="size-3 animate-spin" aria-hidden />
                          ) : isAdded ? (
                            <Check className="size-3" aria-hidden />
                          ) : (
                            <Plus className="size-3" aria-hidden />
                          )}
                          {isAdded ? "In RFQ Ledger" : "Add to RFQ Ledger"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. Persistent RFQ Ledger */}
      <section className="surface overflow-hidden rounded-[1.5rem]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/80 px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-sm font-semibold text-ink">Persistent RFQ Ledger</h3>
            <p className="text-xs text-muted">Saved in SQLite for {workspace.name} · Launch WhatsApp or Email RFQs directly.</p>
          </div>
          <span className="tnum rounded-full bg-paper-2 px-3 py-1 font-mono text-xs font-semibold text-ink-2">
            {workspace.rfq_entries.length} vendors
          </span>
        </header>

        {workspace.rfq_entries.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-muted">
            No vendors in RFQ ledger yet. Discover suppliers above and click &ldquo;+ Add to RFQ Ledger&rdquo;.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-rule/70 bg-paper/60 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <th scope="col" className="px-5 py-3">Vendor</th>
                  <th scope="col" className="px-3 py-3">Category</th>
                  <th scope="col" className="px-3 py-3">Cost Band / Quote</th>
                  <th scope="col" className="px-3 py-3">Lead Weeks</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Outreach</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {workspace.rfq_entries.map((rfq) => {
                  const statusChoices = RFQ_STATUSES.includes(rfq.status as (typeof RFQ_STATUSES)[number])
                    ? [...RFQ_STATUSES]
                    : [rfq.status, ...RFQ_STATUSES];
                  return (
                    <tr key={rfq.id} className="bg-card hover:bg-paper/40">
                      <td className="px-5 py-3.5 align-top">
                        <p className="font-semibold text-ink">{rfq.vendor_name}</p>
                        <p className="text-xs text-muted">{rfq.location || workspace.district}</p>
                        {rfq.boq_summary && <p className="mt-1 max-w-xs text-xs text-ink-2">{rfq.boq_summary}</p>}
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <span className="inline-block rounded-full bg-wash px-2.5 py-0.5 text-xs font-medium text-brand">
                          {rfq.category}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <p className="font-mono text-xs text-ink-2">{rfq.cost_band || "BOQ Request"}</p>
                        {rfq.quoted_price_inr !== null && (
                          <p className="tnum mt-1 font-mono text-xs font-semibold text-kept">
                            Quoted: {formatInrCompact(rfq.quoted_price_inr)}
                            {rfq.quoted_gst_pct !== null ? ` + ${rfq.quoted_gst_pct}% GST` : ""}
                            {rfq.warranty_months !== null ? ` · ${rfq.warranty_months}m war.` : ""}
                          </p>
                        )}
                      </td>
                      <td className="tnum px-3 py-3.5 align-top font-mono text-xs text-ink">
                        {rfq.quoted_lead_weeks ?? rfq.lead_time_weeks} wks
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <select
                          aria-label={`Status for ${rfq.vendor_name}`}
                          value={rfq.status}
                          disabled={updatingId === rfq.id}
                          onChange={(e) => void handleStatusChange(rfq, e.target.value)}
                          className="h-8 rounded-lg border border-rule bg-paper px-2.5 text-xs font-medium text-ink outline-none focus:border-brand"
                        >
                          {statusChoices.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={safeUrl(buildWhatsappHref(workspace, rfq.vendor_name, rfq.category, rfq.boq_summary))}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-kept px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
                          >
                            <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
                          </a>
                          <a
                            href={safeUrl(buildMailtoHref(workspace, rfq))}
                            className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
                          >
                            <Mail className="size-3.5" aria-hidden /> Email
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. AI Quote Comparator & Counter-Offer Parser */}
      <section className="surface rounded-[1.5rem] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <Sparkles className="size-3.5" aria-hidden /> AI Quote Comparator &amp; Counter-Offer Parser
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Paste a raw messy WhatsApp or email quote to extract Base INR, GST, Total Landed cost, lead time, warranty &amp; a counter-offer script.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuoteText(SAMPLE_QUOTE)}
            className="rounded-full border border-brand/30 bg-wash px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
          >
            Load Sample Quote
          </button>
        </div>

        <form onSubmit={handleParseQuote} className="mt-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-[260px_1fr]">
            <label className="block text-xs font-medium text-ink-2">
              Target Vendor / RFQ
              <select
                value={targetRfqId}
                onChange={(e) => setTargetRfqId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-rule bg-paper/50 px-3 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Ad-hoc Vendor (unlinked)</option>
                {workspace.rfq_entries.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.vendor_name} ({r.category})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-ink-2">
              Raw Vendor WhatsApp / Email Quote
              <textarea
                rows={2}
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                placeholder={SAMPLE_QUOTE}
                className="mt-1 w-full rounded-xl border border-rule bg-paper/50 px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-brand"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="submit"
              disabled={!quoteText.trim() || parsingQuote}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2 disabled:opacity-50"
            >
              {parsingQuote && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              {parsingQuote ? "Parsing & Benchmarking…" : "Parse Quote & Draft Counter-Offer"}
            </button>
          </div>
        </form>

        {parseError && (
          <p className="mt-3 rounded-xl bg-broken-soft px-3.5 py-2 text-xs text-broken">{parseError}</p>
        )}

        {parsedQuote && (
          <div className="mt-5 space-y-4 border-t border-rule/70 pt-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-rule/80 bg-paper/50 p-3">
                <p className="text-[11px] text-muted">Base Price</p>
                <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">{formatInrCompact(parsedQuote.base_price_inr)}</p>
              </div>
              <div className="rounded-xl border border-rule/80 bg-paper/50 p-3">
                <p className="text-[11px] text-muted">GST</p>
                <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">
                  {parsedQuote.gst_pct !== null ? `${parsedQuote.gst_pct}%` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-brand/25 bg-wash/45 p-3">
                <p className="text-[11px] text-brand">Total Landed</p>
                <p className="tnum mt-0.5 font-mono text-sm font-semibold text-brand">{formatInrCompact(parsedQuote.total_landed_inr)}</p>
              </div>
              <div className="rounded-xl border border-rule/80 bg-paper/50 p-3">
                <p className="text-[11px] text-muted">Lead Time</p>
                <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">
                  {parsedQuote.lead_time_weeks !== null ? `${parsedQuote.lead_time_weeks} wks` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-rule/80 bg-paper/50 p-3">
                <p className="text-[11px] text-muted">Warranty</p>
                <p className="tnum mt-0.5 font-mono text-sm font-semibold text-ink">
                  {parsedQuote.warranty_months !== null ? `${parsedQuote.warranty_months} mos` : "—"}
                </p>
              </div>
            </div>

            {parsedQuote.benchmark_assessment && (
              <p className="rounded-xl bg-amber-soft/65 px-4 py-2.5 text-xs leading-relaxed text-amber">
                {parsedQuote.benchmark_assessment}
              </p>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="counter-offer-script" className="text-xs font-semibold text-ink">
                  Editable Counter-Offer Script
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyCounterOffer}
                    className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-3 py-1 text-xs font-medium text-ink-2 hover:border-brand hover:text-brand"
                  >
                    {copiedCounter ? <Check className="size-3 text-kept" /> : <Copy className="size-3" />}
                    {copiedCounter ? "Copied" : "Copy Script"}
                  </button>
                  {targetRfqId && (
                    <button
                      type="button"
                      disabled={savingQuote}
                      onClick={() => void handleSaveQuoteToRfq()}
                      className="inline-flex items-center gap-1 rounded-full border border-kept/35 bg-kept-soft px-3 py-1 text-xs font-semibold text-kept hover:bg-kept hover:text-white disabled:opacity-50"
                    >
                      {savingQuote ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
                      Save to RFQ Row
                    </button>
                  )}
                  <a
                    href={safeUrl(`https://wa.me/?text=${encodeURIComponent(counterScript)}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-kept px-3 py-1 text-xs font-medium text-white hover:opacity-90"
                  >
                    <MessageCircle className="size-3" aria-hidden /> Send via WhatsApp
                  </a>
                </div>
              </div>
              <textarea
                id="counter-offer-script"
                rows={4}
                value={counterScript}
                onChange={(e) => setCounterScript(e.target.value)}
                className="mt-2 w-full rounded-xl border border-rule bg-paper/50 p-3 text-sm leading-relaxed text-ink outline-none focus:border-brand"
              />
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-rule/70 pt-3.5 text-xs">
          <span className="text-muted">
            Quoted vendor offers feed straight into Plant &amp; Machinery Cost of Project &amp; MP 2025 EFCI subsidy verification.
          </span>
          <Link
            to={`/os?ws=${encodeURIComponent(workspace.id)}&tab=capital`}
            className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
          >
            Open Capital &amp; CMA Studio <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
