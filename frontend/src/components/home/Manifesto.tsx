// What UDYOG-OS is, in one paragraph that sharpens word by word as it scrolls past.
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { Compass, Factory, IndianRupee, LockKeyhole, ShieldCheck, type LucideIcon } from "lucide-react";
import { Fragment, useRef, type ReactNode } from "react";
import type { OverviewTotals } from "../../lib/api";

type Piece = string | { icon: LucideIcon; tone: string };

const TEXT: Piece[] = [
  "Madhya Pradesh sits at India's geographic centre with surplus industrial power, DMIC corridors, and",
  { icon: Factory, tone: "bg-wash text-brand" },
  "plug-and-play clusters from Pithampur to Dewas and Mandideep. Yet manufacturers lose months navigating scattered portals, missed",
  { icon: IndianRupee, tone: "bg-pop-soft text-[#9a5b00]" },
  "MPIPP subsidies, and opaque clearance timelines. UDYOG-OS eliminates setup friction—combining",
  { icon: Compass, tone: "bg-kept-soft text-kept" },
  "site intelligence, Lok Seva SLAs, verified local vendors, and bank-ready DPRs",
  { icon: ShieldCheck, tone: "bg-wash text-brand" },
  "in one persistent OS—from site arbitrage and CAF packets to Day-2 Tally & TReDS ops.",
  { icon: LockKeyhole, tone: "bg-pop-soft text-[#9a5b00]" },
];

function Word({ children, progress, at, reduce }: { children: ReactNode; progress: MotionValue<number>; at: [number, number]; reduce: boolean }) {
  const opacity = useTransform(progress, at, [0.14, 1]);
  const blur = useTransform(progress, at, [6, 0], { clamp: true });
  const filter = useTransform(blur, (b) => b < 0.2 ? "none" : `blur(${b}px)`);
  if (reduce) return <span className="inline-block">{children}</span>;
  return <motion.span style={{ opacity, filter }} className="inline-block">{children}</motion.span>;
}

export function Manifesto({ totals: _totals }: { totals?: OverviewTotals | undefined }) {
  const reduce = !!useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] });
  // One token per word or pill; each sharpens over its own slice of the scroll.
  const tokens = TEXT.flatMap<Piece>((p) => typeof p === "string" ? p.split(" ") : [p]);
  const n = tokens.length;
  return (
    <section className="mx-auto max-w-[1180px] px-5 pb-24 pt-24 sm:px-8 sm:pb-36 sm:pt-36">
      <p ref={ref} className="display text-[clamp(1.9rem,4.3vw,3.8rem)] leading-[1.14] tracking-[-0.03em]">
        <span className="sr-only">
          {TEXT.map((p) => typeof p === "string" ? p : "").join(" ").replace(/\s+/g, " ")}
        </span>
        <span aria-hidden>
          {tokens.map((t, i) => {
            const at: [number, number] = [i / n, Math.min(1, (i + 2) / n)];
            const body = typeof t === "string" ? t : (
              <span className={`relative top-[-0.08em] inline-grid size-[0.92em] place-items-center rounded-full align-middle ${t.tone}`}>
                <t.icon className="size-[0.48em]" strokeWidth={2.2} />
              </span>
            );
            return <Fragment key={i}><Word progress={scrollYProgress} at={at} reduce={reduce}>{body}</Word>{" "}</Fragment>;
          })}
        </span>
      </p>
    </section>
  );
}
