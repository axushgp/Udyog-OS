// "The industrial hotline": published MPIDC, DIC, and MPPCB nodal lines across Madhya Pradesh industrial corridors
// float at different depths round the headline, connecting manufacturers straight to ground intelligence.
import { useEffect, useMemo, useRef } from "react";
import { useJSON, type Overview } from "../../../lib/api";
import type { SceneProps } from "./signals";
import { Director, type Depth } from "./director";
import "./scene.css";

type Slot = { x: number; y: number; side: "l" | "r"; depth: Depth; calls: boolean };

const SLOTS: Record<"wide" | "narrow", Slot[]> = {
  wide: [
    { x: 0.045, y: 0.15, side: "l", depth: "mid", calls: true },
    { x: 0.09, y: 0.4, side: "l", depth: "near", calls: true },
    { x: 0.04, y: 0.63, side: "l", depth: "far", calls: true },
    { x: 0.075, y: 0.83, side: "l", depth: "mid", calls: true },
    { x: 0.27, y: 0.05, side: "l", depth: "far", calls: false },
    { x: 0.72, y: 0.055, side: "r", depth: "far", calls: false },
  ],
  narrow: [
    { x: 0.07, y: 0.05, side: "l", depth: "far", calls: false },
    { x: 0.93, y: 0.12, side: "r", depth: "mid", calls: false },
    { x: 0.07, y: 0.79, side: "l", depth: "mid", calls: true },
    { x: 0.12, y: 0.89, side: "l", depth: "far", calls: true },
  ],
};

const MP_NODAL_DESKS = [
  { id: "mpidc-indore", name: "MPIDC Indore RO", number: "0731 2972623" },
  { id: "dic-indore", name: "DIC Indore", number: "0731 2422087" },
  { id: "mppcb-ho", name: "MPPCB Bhopal", number: "0755 2466191" },
  { id: "pithampur-sez", name: "Pithampur SEZ", number: "07292 253118" },
  { id: "mandideep-ro", name: "MPIDC Mandideep", number: "07480 233201" },
  { id: "invest-mp", name: "Invest MP Desk", number: "0755 2577145" },
];

export default function Scene({ signals, still, running, dense, onReady }: SceneProps) {
  const { data } = useJSON<Overview>("/api/overview");
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const director = useRef<Director | null>(null);
  const slots = SLOTS[dense ? "wide" : "narrow"];

  const lines = useMemo(() => {
    const zoneFallback = (data?.zones ?? []).slice(0, slots.length).map((z, idx) => ({
      id: z.id,
      name: z.name.split("(")[0].trim().slice(0, 22),
      number: MP_NODAL_DESKS[idx % MP_NODAL_DESKS.length].number,
    }));
    return zoneFallback.length >= slots.length ? zoneFallback : MP_NODAL_DESKS.slice(0, slots.length);
  }, [data, slots.length]);

  useEffect(() => {
    if (!canvas.current || !root.current || !layer.current) return;
    let d: Director;
    try {
      d = new Director(canvas.current, root.current, layer.current, signals, dense, onReady);
    } catch {
      return; // No WebGL2 after all: the poster stays.
    }
    director.current = d;
    d.measure();
    const ro = new ResizeObserver(() => { d.measure(); if (still) d.still(); });
    ro.observe(root.current);
    const move = (e: PointerEvent) => d.setPointer(e.clientX, e.clientY);
    if (!still) addEventListener("pointermove", move, { passive: true });
    return () => { ro.disconnect(); removeEventListener("pointermove", move); d.dispose(); director.current = null; };
  }, [signals, dense, still, onReady]);

  // Hand the numbers to the timeline once they are on the page.
  useEffect(() => {
    const d = director.current;
    if (!d || !layer.current) return;
    d.setFragments([...layer.current.querySelectorAll<HTMLElement>("[data-frag]")]);
    if (still) d.still();
  }, [lines, still, dense]);

  // Run the clock only while the panel is visible; in reduced motion draw once.
  useEffect(() => {
    const d = director.current;
    if (!d) return;
    if (still) { d.still(); return; }
    if (!running) return;
    // Adaptive resolution: a frame time averaged over a few seconds above ~22 ms (under about 45 fps) steps the
    // shader's resolution down, to 60% at most; a long fast run steps it back up. The change is applied before the
    // frame is drawn (a resize wipes the canvas), and at most every few seconds, so a scroll's brief hitch never
    // triggers it. Capable devices never leave full resolution.
    let raf = 0, last = performance.now(), avg = 16, quality = 1, since = 0, scrolled = -1e9, odd = false, owed = 0;
    // While the page is scrolling, draw every other frame: the scene is sliding past anyway, and the GPU time goes to
    // the scroll itself. Full rate resumes the moment scrolling stops.
    const onScroll = () => { scrolled = performance.now(); };
    addEventListener("scroll", onScroll, { passive: true });
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      raf = requestAnimationFrame(loop);
      if (now - scrolled < 160 && (odd = !odd)) { owed += dt; return; }
      const step = dt + owed;
      owed = 0;
      if (dt < 250) {  // ignore the gap after a tab switch or a scroll back into view
        avg += (dt - avg) * 0.01;
        since += dt;
        const down = avg > 22 && quality > 0.6 && since > 3000, up = avg < 18 && quality < 1 && since > 8000;
        if (down || up) {
          quality = Math.round((quality + (down ? -0.1 : 0.1)) * 10) / 10;
          d.setQuality(quality);
          since = 0;
        }
      }
      d.tick(step / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); };
  }, [still, running, dense, lines]);

  return (
    <div ref={root} className="kc-scene absolute inset-0">
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={layer} className="kc-layer absolute inset-0">
        {lines.map((l, i) => {
          const s = slots[i];
          let n = 0;
          return (
            <div key={l.id} data-frag data-depth={s.depth} data-side={s.side} data-calls={s.calls ? "1" : "0"} className="kc-frag"
              style={{ top: `${s.y * 100}%`, ...(s.side === "l" ? { left: `${s.x * 100}%` } : { right: `${(1 - s.x) * 100}%` }), transitionDelay: `${i * 90}ms` }}>
              <span data-dot className="kc-dot" />
              <span className="kc-text">
                <span className="kc-num">
                  {[...l.number].map((ch, j) => (ch === " " ? <span key={j} className="kc-gap" /> : <span key={j} data-digit={n++}>{ch}</span>))}
                </span>
                <span className="kc-name">{l.name}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
