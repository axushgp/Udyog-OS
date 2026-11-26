// A slowly turning 3D globe of Madhya Pradesh industrial zones and core UDYOG-OS tools that folds down into a featured zone card.
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chip } from "../bits";
import type { Overview, RawZoneSummary } from "../../lib/api";
import { cn } from "../../lib/ui";

type Tile =
  | { kind: "zone"; z: RawZoneSummary }
  | { kind: "tool"; name: string; label: string };

const TOOL_LABELS: { name: string; label: string }[] = [
  { name: "MPIPP Subsidies", label: "Policy Engine" },
  { name: "Lok Seva DAG", label: "Clearance SLA" },
  { name: "MPPCB Sandbox", label: "CETP & ZLD" },
  { name: "Dignitary Intel", label: "VIP Protocol" },
  { name: "DPR Compiler", label: "5-Yr Financials" },
  { name: "Supply Gravity", label: "ICD & NE-4" },
];

function TileCard({ t }: { t: Tile }) {
  if (t.kind === "tool") {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl bg-gradient-to-br from-brand to-brand-2 p-3.5 text-white">
        <span className="serif text-[19px] leading-tight">{t.name}</span>
        <span className="tnum text-[12px] font-medium opacity-90">{t.label}</span>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col rounded-2xl border border-rule bg-card p-3.5 text-left">
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
        <span className={cn("size-1.5 rounded-full", t.z.cetp ? "bg-kept" : "bg-amber")} />
        {t.z.district} · {t.z.zone_type.toUpperCase()}
      </span>
      <span className="serif mt-1 line-clamp-2 text-[15px] leading-[1.15] text-ink">{t.z.name}</span>
      <span className="mt-auto flex items-end justify-between gap-2">
        <span className="font-mono text-[11px] tracking-tight text-ink-2">
          ₹{Math.round(t.z.land_rate_min)}–{Math.round(t.z.land_rate_max)}/m²
        </span>
        <span className="tnum text-[10px] text-muted">{t.z.available_area_ha} ha</span>
      </span>
    </div>
  );
}

export function Sphere({ overview, onAsk }: { overview: Overview | null; onAsk: (t: string) => void }) {
  const reduce = !!useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const inView = useInView(section, { margin: "200px 0px" });
  const { scrollYProgress: p } = useScroll({ target: section, offset: ["start start", "end end"] });
  const [vw, setVw] = useState(() => innerWidth);
  useEffect(() => {
    const onResize = () => setVw(innerWidth);
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  const tiles = useMemo<Tile[]>(() => {
    const zones = overview?.zones ?? [];
    const zoneTiles: Tile[] = zones.map((z) => ({ kind: "zone", z }));
    const toolTiles: Tile[] = TOOL_LABELS.map((t) => ({ kind: "tool", ...t }));
    const combined: Tile[] = [];
    const maxLen = Math.max(zoneTiles.length, toolTiles.length, 1);
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < maxLen; i++) {
        if (zoneTiles.length) combined.push(zoneTiles[i % zoneTiles.length]);
        if (i < toolTiles.length) combined.push(toolTiles[i]);
      }
    }
    return combined;
  }, [overview]);

  const scale = Math.min(1, Math.max(0.46, vw / 1250));
  const R = 470;
  const tilt = useTransform(p, [0, 1], reduce ? [-12, -12] : [-24, 18]);
  const turn = useTransform(p, [0, 1], reduce ? [0, 0] : [0, -140]);
  const globeScale = useTransform(p, [0, 0.12, 0.55, 0.78], reduce ? [1, 1, 1, 1] : [0.72, 1, 1, 0.16]);
  const globeOpacity = useTransform(p, [0.6, 0.8], reduce ? [1, 1] : [1, 0]);
  const titleY = useTransform(p, [0.5, 0.78], reduce ? [0, 0] : [0, -40]);
  const titleOpacity = useTransform(p, [0.55, 0.75], reduce ? [1, 1] : [1, 0]);
  const cardOpacity = useTransform(p, [0.7, 0.86], reduce ? [1, 1] : [0, 1]);
  const cardScale = useTransform(p, [0.7, 0.9], reduce ? [1, 1] : [0.86, 1]);
  const cardEvents = useTransform(p, (v: number) => (reduce || v > 0.78 ? "auto" : "none"));
  const cardBlur = useTransform(p, (v: number) => (reduce || v >= 0.86 ? "none" : `blur(${Math.min(10, 10 * (1 - (v - 0.7) / 0.16))}px)`));

  const zones = overview?.zones ?? [];
  const featuredZone =
    zones.find((z) => z.id.includes("pharma") || z.zone_type === "sez") ??
    zones[0] ??
    null;
  const totalTools = overview?.totals.tools ?? 13;
  const totalZones = overview?.totals.zones ?? 8;

  const card = featuredZone && (
    <div className="surface-float w-[min(520px,100%)] rounded-[28px] p-6 text-left sm:p-8">
      <h3 className="serif text-[1.7rem] leading-tight sm:text-[2rem]">{featuredZone.name}</h3>
      <dl className="mt-5 divide-y divide-rule text-[15px]">
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-muted">Scheduled MPIDC land rate</dt>
          <dd className="font-mono text-ink">
            ₹{Math.round(featuredZone.land_rate_min).toLocaleString("en-IN")} – ₹{Math.round(featuredZone.land_rate_max).toLocaleString("en-IN")}/sq.m
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-muted">Effluent &amp; CETP</dt>
          <dd>
            <Chip tone={featuredZone.cetp ? "kept" : "amber"}>
              {featuredZone.cetp ? "Operational CETP" : "Standalone ETP"}
            </Chip>
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-muted">Nearest ICD rail freight</dt>
          <dd className="font-mono text-ink">{featuredZone.nearest_icd_km} km</dd>
        </div>
      </dl>
      <button
        onClick={() => onAsk(`Evaluate ${featuredZone.name} in ${featuredZone.district} for a ₹20 Cr manufacturing facility, MPIPP subsidies, Lok Seva clearances, and local vendors.`)}
        className="group mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-2"
      >
        Evaluate this zone
        <ArrowRight className="size-4 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
      </button>
    </div>
  );

  return (
    <section ref={section} className={cn("relative", reduce ? "py-24" : "h-[320vh]")} aria-labelledby="sphere-title">
      <div className={cn("flex flex-col items-center justify-center overflow-hidden", reduce ? "gap-10" : "sticky top-0 h-dvh")}>
        <motion.div aria-hidden style={{ scale: globeScale, opacity: globeOpacity }}
          className={cn("pointer-events-none grid place-items-center [perspective:1600px]", reduce ? "relative h-[min(80vw,640px)] w-full" : "absolute inset-0")}>
          <div style={{ transform: `scale(${scale})` }} className="[transform-style:preserve-3d]">
            <motion.div style={{ rotateX: tilt, rotateY: turn }} className="[transform-style:preserve-3d]">
              <div className={cn("kh-spin-y relative size-0", (!inView || reduce) && "kh-paused")}>
                {tiles.map((tile, i) => {
                  const y = 1 - (2 * (i + 0.5)) / tiles.length;
                  const lon = i * 137.508;
                  const lat = Math.asin(y) * (180 / Math.PI);
                  return (
                    <div key={i} className="absolute -left-[88px] -top-[56px] h-[112px] w-[176px] [backface-visibility:hidden]"
                      style={{ transform: `rotateY(${lon}deg) rotateX(${lat}deg) translateZ(${R}px)` }}>
                      <TileCard t={tile} />
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </motion.div>

        <motion.div style={{ y: titleY, opacity: titleOpacity }} className="relative z-10 px-5 text-center">
          <div className="absolute inset-[-20%] -z-10 rounded-full bg-[radial-gradient(closest-side,var(--color-paper)_45%,transparent)]" />
          <h2 id="sphere-title" className="display text-[clamp(3rem,9vw,8rem)] leading-[0.92] tracking-[-0.04em]">
            <span className="tnum text-brand">{totalTools}</span> workflows<br />into <span className="relative">one<span className="text-pop">.</span></span>
          </h2>
          <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-ink-2 sm:text-lg">
            Across {totalZones} MP industrial corridors — policy, clearances, vendors, VIP intel &amp; DPRs.
          </p>
        </motion.div>

        {card && (reduce ? <div className="px-5">{card}</div> : (
          <motion.div style={{ opacity: cardOpacity, scale: cardScale, filter: cardBlur, pointerEvents: cardEvents }} className="absolute inset-x-5 z-20 flex justify-center">{card}</motion.div>
        ))}
      </div>
    </section>
  );
}
