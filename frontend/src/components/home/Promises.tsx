// Overview of UDYOG-OS's 13 capabilities plus three core architectural guarantees.
import { LockKeyhole } from "lucide-react";
import type { ReactNode } from "react";
import { Reveal } from "../bits";
import type { OfficeSummary } from "../../lib/api";
import { cn } from "../../lib/ui";

const CAPABILITIES = [
  "01 · Site Selection",
  "02 · MPIPP Subsidy Calculator",
  "03 · Lok Seva Clearances",
  "04 · MPPCB Consent Guide",
  "05 · AKVN & Land Allotment",
  "06 · Vendor & PEB Matching",
  "07 · Power & Water Utilities",
  "08 · Factory & Labour Act",
  "09 · Warehouse & 3PL Mapping",
  "10 · VIP & Investor Protocol",
  "11 · Bank-Ready DPR Builder",
  "12 · Incentive Claim Tracker",
  "13 · Compliance Calendar",
];

function Card({ visual, title, children, delay }: { visual: ReactNode; title: string; children: ReactNode; delay: number }) {
  return (
    <Reveal delay={delay} className="group flex flex-col">
      <div className="clip-corners relative aspect-[5/4] overflow-hidden rounded-[28px] bg-gradient-to-br from-wash to-paper-2">{visual}</div>
      <h3 className="serif mt-6 text-[1.75rem] leading-[1.1] tracking-[-0.02em]">{title}</h3>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{children}</p>
    </Reveal>
  );
}

function PolicyReceipt() {
  const row = "flex items-baseline justify-between gap-3 border-b border-dashed border-rule py-2";
  return (
    <div className="absolute inset-x-[12%] top-[14%] bottom-0 rotate-[-2.5deg] rounded-t-xl bg-card px-5 pt-5 shadow-[var(--shadow-float)]">
      <p className="serif line-clamp-1 text-[17px] text-ink">Pithampur Pharma SEZ · Dhar</p>
      <div className="mt-2 text-[12px]">
        <p className={row}><span className="text-muted">Policy</span><span className="font-mono text-ink">MPIPP 2021 + SEZ</span></p>
        <p className={row}><span className="text-muted">IPA Capex</span><span className="font-medium text-kept">Up to 40%</span></p>
        <p className={row}><span className="text-muted">CETP / ZLD</span><span className="font-mono text-ink-2">Active · 15 MLD</span></p>
      </div>
    </div>
  );
}

function Tab() {
  return (
    <div className="absolute inset-x-[10%] top-[16%] bottom-[-6%] overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-float)]">
      <div className="flex items-center gap-1.5 border-b border-rule bg-paper-2 px-3 py-2.5">
        {[0, 1, 2].map((i) => <span key={i} className="size-2 rounded-full bg-rule" />)}
        <span className="ml-3 flex items-center gap-1.5 rounded-md bg-card px-2.5 py-1 text-[11px] font-medium text-ink-2"><LockKeyhole className="size-3 text-brand" />This tab</span>
      </div>
      <div className="space-y-2.5 p-4">
        <div className="ml-auto h-7 w-[62%] rounded-2xl rounded-br-md bg-brand/85" />
        <div className="h-3 w-[86%] rounded bg-paper-2" /><div className="h-3 w-[70%] rounded bg-paper-2" />
        <div className="ml-auto h-7 w-[44%] rounded-2xl rounded-br-md bg-brand/85" />
        <div className="h-3 w-[78%] rounded bg-paper-2" />
      </div>
    </div>
  );
}

function CapabilityCloud() {
  return (
    <div className="absolute inset-0 flex flex-wrap content-center justify-center gap-1.5 p-5">
      {CAPABILITIES.map((c, i) => (
        <span key={c} className={cn("rounded-full px-2.5 py-1 font-mono text-[10.5px] shadow-[var(--shadow-soft)]",
          i >= 10 ? "bg-pop-soft text-[#7a4a00]" : "bg-card text-ink-2")}>{c}</span>
      ))}
    </div>
  );
}

export function Promises({ office: _office }: { office?: OfficeSummary | null }) {
  return (
    <section className="mx-auto max-w-[1280px] px-5 pb-24 pt-4 sm:px-8 sm:pb-32" aria-label="13 UDYOG-OS capabilities">
      <Reveal className="mb-12">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">13 Core Capabilities</p>
        <h2 className="display mt-2 text-[clamp(2rem,4vw,3.2rem)] leading-[1.05] tracking-[-0.03em] text-ink">
          Every stage of factory setup, built in.
        </h2>
      </Reveal>
      <div className="grid gap-12 md:grid-cols-3 md:gap-8">
        <Card delay={0} visual={<PolicyReceipt />} title="Policy-backed numbers, never guesses.">
          Subsidy slabs, Lok Seva SLAs, and MPIDC land rates come straight from Madhya Pradesh industrial circulars and zone schedules.
        </Card>
        <Card delay={0.1} visual={<Tab />} title="Your project stays in your tab.">
          UDYOG-OS keeps no server-side log of your capex plans, land shortlists, or DPR drafts. Your session stays private in your browser.
        </Card>
        <Card delay={0.2} visual={<CapabilityCloud />} title="13 specialized industrial workflows.">
          From site selection and MPIPP subsidy stacking to MPPCB consent, VIP protocol, and bank-ready DPR generation—all 13 tools work together.
        </Card>
      </div>
    </section>
  );
}
