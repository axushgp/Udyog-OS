// Plain-language glossary and source attribution chip for UDYOG-OS.
import { Check, Copy } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Engine } from "../lib/api";
import { cn } from "../lib/ui";

export const GLOSSARY = {
  mpidc: "Madhya Pradesh Industrial Development Corporation: the state nodal agency managing industrial land allotment and single-window approvals.",
  mpipp: "Madhya Pradesh Industrial Promotion Policy: sets state capital subsidies (IPA), interest rebates, stamp duty waivers, and power concessions.",
  lokseva: "MP Lok Seva Guarantee Act (2010): India's first statutory service-delivery timeline law enforcing SLA deadlines for approvals.",
  cetp: "Common Effluent Treatment Plant: shared industrial wastewater treatment infrastructure enabling plug-and-play compliance.",
  zld: "Zero Liquid Discharge: closed-loop treatment mandatory for high-effluent Red category units without CETP access.",
  dpr: "Detailed Project Report: bankable financial and technical dossier required by SIDBI, PSU banks, and MPIDC.",
  tavily: "Live web intelligence source used to enrich dignitary portfolios and vendor lookups.",
} as const;

export type TermKey = keyof typeof GLOSSARY;

/** A word with a dotted underline that explains itself on tap, hover or focus. */
export function Term({ k, children }: { k: TermKey; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const width = Math.min(288, innerWidth - 32);
    setPos({ left: Math.max(16, Math.min(r.left, innerWidth - width - 16)), top: r.bottom + 8 });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    addEventListener("scroll", close, { passive: true });
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => { removeEventListener("scroll", close); removeEventListener("keydown", onKey); removeEventListener("pointerdown", onDown); };
  }, [open]);
  return (
    <>
      <button ref={ref} type="button" aria-describedby={open ? id : undefined} aria-expanded={open}
        onClick={() => setOpen(true)} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        className="cursor-help font-[inherit] text-inherit [letter-spacing:inherit] [text-transform:inherit] underline decoration-current/40 decoration-dotted decoration-2 underline-offset-[0.2em] transition-colors hover:decoration-pop">
        {children}
      </button>
      {open && pos && (
        <span id={id} role="tooltip" style={{ left: pos.left, top: pos.top }}
          className="fixed z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl bg-ink px-4 py-3 text-left font-sans text-sm font-normal leading-snug tracking-normal text-paper shadow-[var(--shadow-float)] normal-case">
          {GLOSSARY[k]}
        </span>
      )}
    </>
  );
}

/** Source engine and trace ID behind one piece of evidence, with a copy button. */
export function SearchId({ engine, id, className }: { engine: Engine; id: string; className?: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = () => {
    const done = (ok: boolean) => { setCopied(ok ? "yes" : "no"); setTimeout(() => setCopied(null), 1600); };
    try { navigator.clipboard.writeText(id).then(() => done(true), () => done(false)); } catch { done(false); }
  };
  return (
    <span className={cn("inline-flex max-w-full items-center gap-2 rounded-full border border-rule/80 bg-paper/70 py-0.5 pl-3 pr-0.5 text-[11px] font-medium text-muted", className)}>
      <span className="font-semibold text-brand">UDYOG-OS</span>
      <span className="whitespace-nowrap font-mono">source=<span className="text-ink-2">{engine}</span></span>
      <span className="h-3 w-px shrink-0 bg-rule" aria-hidden />
      <span className="truncate font-mono" title={`Trace ID ${id}`}><span className="sr-only">trace ID </span>{id}</span>
      <button type="button" onClick={copy} aria-label={`Copy trace ID ${id}`}
        className="grid size-6 shrink-0 place-items-center rounded-full transition hover:bg-wash hover:text-brand">
        {copied === "yes" ? <Check className="size-3.5 text-kept" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      </button>
      <span className="sr-only" aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy; select the ID instead" : ""}</span>
    </span>
  );
}
