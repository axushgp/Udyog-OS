// The headline finding: MP's ₹6,000+ Cr in active subsidy schemes, and why 9 out of 10 manufacturers miss the optimal combination.
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router";
import { CountUp } from "../bits";
import type { Overview } from "../../lib/api";
import { cn } from "../../lib/ui";

const ease = [0.16, 1, 0.3, 1] as const;

// 10 units representing manufacturers: 9 miss the optimal district/sector incentive stack, 1 captures it fully.
const COHORT = Array.from({ length: 10 }, (_, i) => i === 9 ? "optimal" : "missed") as ("optimal" | "missed")[];

function Stat({ value, suffix, label, children }: { value: number; suffix?: string; label: string; children: string }) {
  return (
    <div className="border-t border-rule pt-5">
      <p className="display text-[clamp(2.6rem,5vw,3.6rem)] tracking-[-0.03em]">
        {label}<CountUp value={value} />{suffix && <span className="text-muted"> {suffix}</span>}
      </p>
      <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-ink-2">{children}</p>
    </div>
  );
}

export function Finding({ overview }: { overview?: Overview | null }) {
  const reduce = useReducedMotion();
  const grid = useRef<HTMLDivElement>(null);
  const shown = useInView(grid, { once: true, margin: "-15% 0px" });
  const toolCount = overview?.totals?.tools ?? 14;

  return (
    <section className="mx-auto max-w-[1280px] px-5 py-24 sm:px-8 sm:py-36" aria-labelledby="finding-title">
      <div className="grid items-end gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
        <div>
          <h2 id="finding-title" className="display text-[clamp(2.4rem,5.2vw,4.6rem)] leading-[0.98] tracking-[-0.035em]">
            <span className="text-kept">₹6,000+ Cr</span> in active MP subsidies—yet <span className="text-amber">9 of 10</span> manufacturers miss the optimal stack.
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-2">
            Choosing the right district category, sector policy, and MPIDC cluster can shift net project IRR by 4–7%.
            Most plants pick a plot first and discover missed state &amp; central incentives after commissioning.
          </p>
        </div>

        <div>
          <div ref={grid} role="img" aria-label="9 out of 10 manufacturers miss the optimal district and sector subsidy combination." className="grid grid-cols-5 gap-2.5 sm:gap-3">
            {COHORT.map((status, i) => (
              <motion.div key={i}
                title={status === "optimal" ? "Optimal district + sector subsidy stack captured" : "Missed optimal district/sector combination"}
                initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                animate={shown ? { opacity: 1, scale: 1 } : undefined}
                transition={{ duration: 0.8, delay: (i % 5) * 0.05 + Math.floor(i / 5) * 0.08, ease }}
                className={cn("aspect-square rounded-[24%]", status === "optimal" ? "bg-kept" : "bg-amber")} />
            ))}
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-[28%] bg-amber" aria-hidden />Missed optimal district/sector stack <span className="tnum font-semibold text-ink">9</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-[28%] bg-kept" aria-hidden />Captured full MPIPP + sector stack <span className="tnum font-semibold text-ink">1</span>
            </li>
          </ul>
          <p className="mt-3 text-[13px] text-muted">One square per manufacturer in a 10-plant cohort.</p>
        </div>
      </div>

      <div className="mt-20 grid gap-10 sm:grid-cols-2 sm:gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
        <Stat value={6000} label="₹" suffix="+ Cr">Active Madhya Pradesh capital, interest, power, and employment subsidy schemes tracked in UDYOG-OS.</Stat>
        <Stat value={toolCount} label="" suffix="workflows">End-to-end modules from land arbitrage and CAF ZIPs to RFQ parsing and bankable DPRs.</Stat>
      </div>
      <div className="mt-14 flex flex-wrap gap-3">
        <Link to="/zones" className="group inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-paper transition hover:bg-brand">
          Explore industrial zones<ArrowRight className="size-4 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
        </Link>
        <Link to="/map" className="inline-flex items-center gap-2 rounded-full border border-rule bg-card px-5 py-3 text-sm font-medium text-ink transition hover:border-brand">Open zone map</Link>
      </div>
    </section>
  );
}
