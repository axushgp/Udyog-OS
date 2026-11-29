import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, Clock, IndianRupee, Loader2, ShieldCheck, TrendingUp } from "lucide-react";
import { useState } from "react";
import type { ImpactReceiptData } from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";

export function ImpactReceipt({
  receipt,
  loading = false,
  error = null,
  printStatic = false,
  compact = false,
  className,
}: {
  receipt?: ImpactReceiptData | null;
  loading?: boolean;
  error?: string | null;
  printStatic?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const [openSourceIdx, setOpenSourceIdx] = useState<number | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(!compact);

  if (loading && !receipt) {
    return (
      <section
        aria-label="Sourced impact estimate"
        className={cn("surface flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs text-muted", className)}
      >
        <Loader2 className="size-3.5 animate-spin text-brand" aria-hidden />
        Compiling sourced impact estimate…
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        aria-label="Sourced impact estimate error"
        className={cn("rounded-2xl border border-broken/30 bg-broken-soft px-4 py-3 text-xs font-medium text-broken", className)}
      >
        {error}
      </section>
    );
  }

  if (!receipt) return null;

  const hasSubsidy = typeof receipt.subsidy_cr === "number";
  const hasDays =
    typeof receipt.days_saved === "number" &&
    typeof receipt.days_parallel === "number" &&
    typeof receipt.days_sequential === "number";
  const hasIrr = typeof receipt.irr_pct === "number";
  const hasDscr = typeof receipt.avg_dscr === "number";
  const hasFinancials = hasIrr || hasDscr;
  const hasReadiness = typeof receipt.readiness_score === "number";

  const hasAnyMetric = hasSubsidy || hasDays || hasFinancials || hasReadiness;
  if (!hasAnyMetric && receipt.estimates.length === 0 && receipt.sources.length === 0) {
    return null;
  }

  const activeSource =
    openSourceIdx !== null && receipt.sources[openSourceIdx] ? receipt.sources[openSourceIdx] : null;

  return (
    <section
      aria-label="Sourced impact estimate"
      className={cn(
        "surface rounded-[1.5rem] border border-brand/20 bg-gradient-to-br from-card via-card to-wash/30 p-4 sm:p-5 print:shadow-none",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-kept-soft px-2.5 py-0.5 text-[11px] font-semibold text-kept">
            <ShieldCheck className="size-3.5" aria-hidden /> Sourced impact estimate
          </span>
          <span className="text-xs text-muted">
            Capital, clearance speed &amp; bankability with dataset citations
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasReadiness && (
            <span className="tnum rounded-full border border-rule bg-paper px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
              2036 Readiness {receipt.readiness_score}/100
            </span>
          )}
          {compact && (receipt.estimates.length > 0 || receipt.sources.length > 0) && (
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[11px] font-semibold text-ink-2 transition hover:border-brand hover:text-brand"
            >
              Assumptions &amp; Sources ({receipt.sources.length})
              <ChevronDown className={cn("size-3 transition-transform", detailsOpen && "rotate-180")} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* Headline Metrics Grid (hides any tile whose real metric is null) */}
      {(hasSubsidy || hasDays || hasFinancials) && (
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          {hasSubsidy && (
            <div className="min-w-0 rounded-2xl border border-kept/30 bg-kept-soft/35 p-3.5 print:bg-paper">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-kept">
                <IndianRupee className="size-3.5" aria-hidden /> Subsidy identified (eligible)
              </dt>
              <dd className="tnum mt-1 font-mono text-xl font-bold text-ink">
                ₹ {receipt.subsidy_cr!.toFixed(2)} Cr
              </dd>
              {typeof receipt.subsidy_missed_if_unoptimized_cr === "number" && (
                <p className="mt-0.5 text-[11px] text-ink-2">
                  +₹ {receipt.subsidy_missed_if_unoptimized_cr.toFixed(2)} Cr vs. unoptimized district tier
                </p>
              )}
            </div>
          )}

          {hasDays && (
            <div className="min-w-0 rounded-2xl border border-brand/25 bg-wash/45 p-3.5 print:bg-paper">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
                <Clock className="size-3.5" aria-hidden /> Time Saved (Parallel DAG)
              </dt>
              <dd className="tnum mt-1 font-mono text-xl font-bold text-ink">
                {receipt.days_saved} days
              </dd>
              <p className="tnum mt-0.5 font-mono text-[11px] text-ink-2">
                {receipt.days_parallel} vs {receipt.days_sequential} days (parallel vs sequential)
              </p>
            </div>
          )}

          {hasFinancials && (
            <div className="min-w-0 rounded-2xl border border-rule bg-paper/75 p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-2">
                <TrendingUp className="size-3.5 text-brand" aria-hidden /> IRR &amp; DSCR
              </dt>
              <dd className="tnum mt-1 font-mono text-xl font-bold text-ink">
                {hasIrr ? `${receipt.irr_pct!.toFixed(2)}%` : "—"}
                {hasIrr && hasDscr ? " · " : ""}
                {hasDscr ? `${receipt.avg_dscr!.toFixed(2)}x` : ""}
              </dd>
              {typeof receipt.bankability_score === "number" && (
                <p className="tnum mt-0.5 font-mono text-[11px] text-muted">
                  Bankability {receipt.bankability_score}/100
                </p>
              )}
            </div>
          )}
        </dl>
      )}

      {/* Labelled Estimates Section */}
      {detailsOpen && receipt.estimates.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber/30 bg-amber-soft/35 px-3.5 py-2.5 print:bg-paper">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-amber">
            <AlertTriangle className="size-3" aria-hidden /> Estimated, not verified (assumptions)
          </p>
          <ul className="mt-1.5 space-y-1 text-xs text-ink-2">
            {receipt.estimates.map((est) => (
              <li key={est.label} className="leading-snug">
                <span className="font-semibold text-ink">{est.label}:</span>{" "}
                <Mono className="tnum font-semibold text-amber">
                  {est.low}–{est.high} {est.unit}
                </Mono>{" "}
                <span className="text-[11px] text-muted">— {est.assumption}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Sources Chips (clickable on screen, flat footnote list in printStatic / print mode) */}
      {detailsOpen && receipt.sources.length > 0 && (
        <div className="mt-3 border-t border-rule/70 pt-2.5">
          <div className={cn("flex flex-wrap items-center gap-1.5", printStatic ? "print:hidden" : "")}>
            <span className="mr-1 inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
              <BookOpen className="size-3" aria-hidden /> Sources:
            </span>
            {receipt.sources.map((src, idx) => {
              const isOpen = openSourceIdx === idx;
              if (printStatic) {
                return (
                  <span
                    key={`${src.metric}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-2.5 py-0.5 font-mono text-[10.5px] text-ink-2"
                  >
                    <CheckCircle2 className="size-2.5 text-kept" aria-hidden />
                    {src.dataset} ({src.as_of})
                  </span>
                );
              }
              return (
                <button
                  key={`${src.metric}-${idx}`}
                  type="button"
                  onClick={() => setOpenSourceIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] transition-colors",
                    isOpen
                      ? "border-brand bg-brand text-white"
                      : "border-rule bg-paper text-ink-2 hover:border-brand/50 hover:text-brand",
                  )}
                >
                  <CheckCircle2 className={cn("size-2.5", isOpen ? "text-white" : "text-kept")} aria-hidden />
                  {src.dataset}
                </button>
              );
            })}
          </div>

          {!printStatic && activeSource && (
            <div className="mt-2 rounded-xl border border-brand/25 bg-paper/75 px-3 py-2 text-xs text-ink-2" role="region" aria-label="Selected source details">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{activeSource.metric}</span>
                <Mono className="text-[10.5px] text-muted">As of {activeSource.as_of}</Mono>
              </div>
              <p className="mt-0.5 text-[11.5px]">
                <span className="font-medium text-ink">Source:</span> {activeSource.source} ·{" "}
                <Mono className="text-brand">{activeSource.dataset}</Mono>
              </p>
            </div>
          )}

          {/* Print-friendly static footnote list */}
          <ul className={cn("space-y-0.5 text-[10.5px] text-muted", printStatic ? "mt-1.5" : "hidden print:mt-1.5 print:block")}>
            {receipt.sources.map((src, idx) => (
              <li key={`p-${src.metric}-${idx}`}>
                [{idx + 1}] <strong className="text-ink-2">{src.metric}</strong>: {src.source} ({src.dataset}, as of {src.as_of})
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
