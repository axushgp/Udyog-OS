import type { Layer } from "@deck.gl/core";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { GeoJsonLayer, ScatterplotLayer } from "@deck.gl/layers";
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from "motion/react";
import { ArrowRight, Factory, MessageCircleQuestion, WifiOff, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import MapGL, { NavigationControl, useControl, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Link, useSearchParams } from "react-router";
import { CountUp } from "../components/bits";
import { apiUrl } from "../lib/api";
import { cn } from "../lib/ui";
import { useTitle } from "../lib/useTitle";
import {
  CORE_ZONES,
  ZONE_COLORS,
  ZONE_RGB,
  parseZonesResponse,
  resolveZoneId,
  zonesToGeoJSON,
  type IndustrialZone,
  type ZoneCategory,
  type ZoneFeature,
} from "../lib/zones";
import "../styles/map.css";

// MapLibre loads its worker from beside its own script by default; Vite bundles that script, so
// point it at the worker file Vite copies into the build.
setWorkerUrl(workerUrl);

type Filter = "all" | ZoneCategory;

const CATEGORIES: ZoneCategory[] = ["SEZ", "Established MIDC", "Upcoming"];

const CATEGORY_BADGE: Record<ZoneCategory, string> = {
  SEZ: "bg-[#16a34a]/12 text-[#16a34a] border-[#16a34a]/30",
  "Established MIDC": "bg-[#2563eb]/12 text-[#2563eb] border-[#2563eb]/30",
  Upcoming: "bg-[#d97706]/12 text-[#d97706] border-[#d97706]/30",
};

const INDORE_MALWA_CENTER = { longitude: 75.8577, latitude: 22.7196, zoom: 8.2, pitch: 25 };

/* ---------- The street map: OpenFreeMap's free Positron tiles, recoloured to UDYOG-OS's palette ---------- */

const BASE_STYLE = "https://tiles.openfreemap.org/styles/positron";
let baseStyle: Promise<StyleSpecification> | null = null;
function loadBaseStyle() {
  baseStyle ??= fetch(BASE_STYLE).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .catch((e) => { baseStyle = null; throw e; });
  return baseStyle;
}

type Palette = Record<"land" | "residential" | "park" | "water" | "waterway" | "building" | "buildingLine" | "road" | "casing" | "minor"
  | "motorway" | "motorwayCasing" | "rail" | "boundary" | "place" | "label" | "roadLabel" | "waterLabel" | "halo", string>;

const PALETTE: Palette = {
  land: "#f6efe2", residential: "#f1e8d8", park: "#e5e9d2", water: "#d8cdf3", waterway: "#c8b8ee", building: "#ece1ce", buildingLine: "#e0d3bd",
  road: "#fffaf1", casing: "#e4d7c2", minor: "#fbf5ea", motorway: "#ffe7b8", motorwayCasing: "#f3d08f", rail: "#ddd0bd", boundary: "#b7a6d9",
  place: "#1c1530", label: "#3f3555", roadLabel: "#7a6f86", waterLabel: "#5a3fc0", halo: "#f8f3ea",
};

function paintFor(id: string, type: string, p: Palette): Record<string, string> | null {
  if (type === "background") return { "background-color": p.land };
  if (type === "symbol") {
    const color = /water/.test(id) ? p.waterLabel : /^label_/.test(id) ? (/village|other/.test(id) ? p.label : p.place) : p.roadLabel;
    return { "text-color": color, "text-halo-color": p.halo };
  }
  if (id === "park" || id === "landcover_wood") return { "fill-color": p.park };
  if (id === "landuse_residential") return { "fill-color": p.residential };
  if (id === "water") return { "fill-color": p.water };
  if (id === "waterway") return { "line-color": p.waterway };
  if (id === "building") return { "fill-color": p.building, "fill-outline-color": p.buildingLine };
  if (/motorway.*casing/.test(id)) return { "line-color": p.motorwayCasing };
  if (/motorway_(inner|bridge_inner)/.test(id)) return { "line-color": p.motorway };
  if (/motorway_subtle/.test(id)) return { "line-color": p.motorwayCasing };
  if (/major_casing|major_subtle/.test(id)) return { "line-color": p.casing };
  if (/major_inner/.test(id)) return { "line-color": p.road };
  if (/highway_(minor|path)|aeroway/.test(id)) return { [type === "fill" ? "fill-color" : "line-color"]: p.minor };
  if (/pier/.test(id)) return { [type === "fill" ? "fill-color" : "line-color"]: p.land };
  if (/railway.*dashline/.test(id)) return { "line-color": p.land };
  if (/railway/.test(id)) return { "line-color": p.rail };
  if (/boundary/.test(id)) return { "line-color": p.boundary };
  return null;
}

function themedStyle(base: StyleSpecification, p: Palette): StyleSpecification {
  return {
    ...base,
    layers: base.layers.map((l) => {
      const paint = paintFor(l.id, l.type, p);
      return paint ? ({ ...l, paint: { ...("paint" in l ? l.paint : {}), ...paint } } as typeof l) : l;
    }),
  };
}

const plainStyle = (p: Palette): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": p.land } }] });

/* ---------- Helpers ---------- */

function cssColor(name: string): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  document.body.append(probe);
  const [r, g, b] = getComputedStyle(probe).color.match(/\d+/g)!.map(Number);
  probe.remove();
  return [r, g, b];
}

type DeckProps = ConstructorParameters<typeof MapboxOverlay>[0];

function DeckOverlay({ overlayRef, ...props }: DeckProps & { overlayRef: { current: MapboxOverlay | null } }) {
  const overlay = useControl(() => new MapboxOverlay(props));
  overlay.setProps(props);
  useEffect(() => { overlayRef.current = overlay; return () => { overlayRef.current = null; }; }, [overlay, overlayRef]);
  return null;
}

function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/* ---------- The page ---------- */

const PEEK = 212;

export default function MapPage() {
  const reduce = useReducedMotion();
  const wide = useWide();
  const mapRef = useRef<MapRef>(null);
  const mainRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const drag = useDragControls();
  const [searchParams, setSearchParams] = useSearchParams();

  const [height, setHeight] = useState(0);
  const [zones, setZones] = useState<IndustrialZone[]>(CORE_ZONES);
  const [usingFallback, setUsingFallback] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<IndustrialZone | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [base, setBase] = useState<StyleSpecification | null>(null);
  const [revealed, setRevealed] = useState(false);

  useTitle("MP Industrial Zones Map");

  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/api/zones"))
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((payload) => {
        if (!cancelled) {
          setZones(parseZonesResponse(payload));
          setUsingFallback(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setZones(CORE_ZONES);
          setUsingFallback(true);
        }
      });
    return () => { cancelled = true; };
  }, []);

  const mapStyle = useMemo(() => (base ? themedStyle(base, PALETTE) : plainStyle(PALETTE)), [base]);
  useEffect(() => { loadBaseStyle().then(setBase).catch(() => setTilesFailed(true)); }, []);

  useLayoutEffect(() => {
    const fit = () => mainRef.current && setHeight(innerHeight - mainRef.current.getBoundingClientRect().top - scrollY);
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  const colors = useMemo(() => ({
    card: cssColor("--color-card"),
    ink: cssColor("--color-ink"),
    pop: cssColor("--color-pop"),
  }), []);

  const shown = useMemo(
    () => (filter === "all" ? zones : zones.filter((z) => z.category === filter)),
    [zones, filter],
  );

  const geojson = useMemo(() => zonesToGeoJSON(shown), [shown]);

  const pad = (card: boolean) =>
    wide
      ? { left: 420, right: card ? 460 : 60, top: 60, bottom: 60 }
      : { top: 70, left: 30, right: 30, bottom: card ? 330 : PEEK + 30 };

  function selectZone(zone: IndustrialZone) {
    setSelected(zone);
    setExpanded(false);
    const view = { center: [zone.lng, zone.lat] as [number, number], zoom: 11.8, pitch: 35, padding: pad(true) };
    if (reduce) mapRef.current?.jumpTo(view);
    else mapRef.current?.flyTo({ ...view, duration: 1400, curve: 1.5 });
  }

  // Deep-link support: /map?zone=pithampur-pharma-sez or /map?zone=MPIDC-PTH-SEC3
  useEffect(() => {
    const targetId = searchParams.get("zone");
    if (!targetId) return;
    const match = resolveZoneId(zones, targetId);
    if (match) {
      selectZone(match);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones, searchParams]);

  const layers: Layer[] = useMemo(() => [
    new GeoJsonLayer<ZoneFeature["properties"]>({
      id: "mp-industrial-zones",
      data: geojson as unknown as ConstructorParameters<typeof GeoJsonLayer>[0]["data"],
      pickable: true,
      stroked: true,
      filled: true,
      pointType: "circle",
      getPointRadius: 12,
      pointRadiusUnits: "pixels",
      getFillColor: (f) => [...ZONE_RGB[f.properties.category], 235],
      getLineColor: [...colors.card, 255],
      getLineWidth: 2.5,
      lineWidthUnits: "pixels",
      autoHighlight: true,
      highlightColor: [...colors.pop, 255],
      onClick: ({ object }) => {
        if (!object) return;
        const match = zones.find((z) => z.id === object.properties.id);
        if (match) selectZone(match);
      },
    }),
    new ScatterplotLayer<IndustrialZone>({
      id: "selected-zone-ring",
      data: selected ? [selected] : [],
      getPosition: (z) => [z.lng, z.lat],
      radiusUnits: "pixels",
      getRadius: 19,
      filled: false,
      stroked: true,
      getLineColor: [...colors.pop, 255],
      lineWidthUnits: "pixels",
      getLineWidth: 3,
      pickable: false,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [geojson, selected, colors, zones]);

  const ready = !!base || tilesFailed;
  useEffect(() => {
    if (!ready || revealed) return;
    const t = setTimeout(() => setRevealed(true), 2000);
    return () => clearTimeout(t);
  }, [ready, revealed]);

  const countBy = (c: ZoneCategory) => zones.filter((z) => z.category === c).length;

  const sheetMax = Math.max(0, height - 64);
  const sheetY = selected ? sheetMax + 24 : expanded ? 0 : Math.max(0, sheetMax - PEEK);
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.velocity.y) > 300) setExpanded(info.velocity.y < 0);
    else if (Math.abs(info.offset.y) > 60) setExpanded(info.offset.y < 0);
  };

  const panelHead = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Indore / Malwa Belt</p>
        {usingFallback && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[10px] font-medium text-muted">Core snapshot</span>}
      </div>
      <h1 className="headline mt-1 text-[1.45rem] leading-[1.06] md:text-[1.95rem]">
        MP Industrial Zones ({zones.length})
      </h1>
      <div className="mt-4 grid grid-cols-3 gap-1.5">
        {CATEGORIES.map((cat) => (
          <div key={cat} className="rounded-2xl bg-paper-2/80 px-2 py-2.5 text-center">
            <p className="serif tnum text-[1.6rem] leading-none" style={{ color: ZONE_COLORS[cat] }}>
              <CountUp value={countBy(cat)} />
            </p>
            <p className="mt-1.5 text-[10.5px] leading-tight text-ink-2">
              {cat === "Established MIDC" ? "MIDC" : cat}
            </p>
          </div>
        ))}
      </div>
    </>
  );

  const panelBody = (
    <>
      <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label="Filter industrial zones">
        {(["all", ...CATEGORIES] as Filter[]).map((f) => {
          const on = filter === f;
          return (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={on}
              className={cn("relative isolate rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-300", on ? "text-paper" : "bg-paper-2/70 text-ink-2 hover:text-ink")}>
              {on && <motion.span layoutId="map-filter" aria-hidden className="absolute inset-0 -z-10 rounded-full bg-brand" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
              {f === "all" ? "All Zones" : f}
            </button>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] leading-tight text-ink-2" aria-label="Zone legend">
        {CATEGORIES.map((cat) => (
          <li key={cat} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[cat] }} aria-hidden />
            <span>{cat}</span>
          </li>
        ))}
      </ul>
    </>
  );

  const list = (
    <ul className="p-2" aria-label="Industrial zones">
      {shown.map((z) => (
        <li key={z.id}>
          <button type="button" onClick={() => selectZone(z)} aria-current={selected?.id === z.id || undefined}
            className={cn("group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors hover:bg-paper-2/80",
              selected?.id === z.id && "bg-wash text-ink")}>
            <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: ZONE_COLORS[z.category] }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-ink">{z.name}</span>
              <span className="block truncate text-[11.5px] text-muted">{z.dominantSector}</span>
            </span>
            <span className="tnum shrink-0 text-[11px] font-medium text-ink-2">{z.availableArea}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const card = selected && (
    <motion.div key={selected.id} initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.98 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} role="dialog" aria-label={selected.name}
      className="glass absolute z-20 rounded-[1.75rem] border border-rule/70 p-5 shadow-[var(--shadow-float)] md:bottom-6 md:right-6 md:w-[410px] max-md:inset-x-3 max-md:bottom-3">
      <button type="button" onClick={() => setSelected(null)} className="absolute right-3.5 top-3.5 grid size-8 place-items-center rounded-full text-muted transition hover:bg-paper-2 hover:text-ink" aria-label="Close">
        <X className="size-4" />
      </button>
      <div className="flex items-center gap-2 pr-8">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", CATEGORY_BADGE[selected.category])}>
          <span className="size-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[selected.category] }} />
          {selected.category}
        </span>
        <span className="text-xs text-muted">{selected.district} District</span>
      </div>
      <h2 className="headline mt-2 pr-8 text-[1.55rem] leading-[1.1]">{selected.name}</h2>
      <dl className="mt-4 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-rule pt-4 text-[13px]">
        <dt className="text-muted">Dominant sector</dt>
        <dd className="font-medium text-ink">{selected.dominantSector}</dd>
        <dt className="text-muted">Available area</dt>
        <dd className="font-mono text-ink">{selected.availableArea}</dd>
        <dt className="text-muted">Land rate range</dt>
        <dd className="font-mono text-ink">{selected.landRateRange}</dd>
        <dt className="text-muted">CETP status</dt>
        <dd className="text-ink-2">{selected.cetpStatus}</dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/?q=${encodeURIComponent(`Evaluate ${selected.name} (${selected.district}) for land, MPIPP subsidies, and Lok Seva clearances`)}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-paper shadow-sm transition hover:brightness-110">
          <MessageCircleQuestion className="size-4" /> Ask UDYOG-OS
        </Link>
        <Link to="/zones" className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card/70 px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink-2">
          <Factory className="size-4" /> All zones <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </motion.div>
  );

  return (
    <main ref={mainRef} className="kal-map relative overflow-hidden" style={{ height: height || "calc(100dvh - 6rem)" }}>
      {!ready && <div aria-hidden className="absolute inset-0 animate-pulse bg-paper-2/70" />}
      {ready && (
        <div className={cn("absolute inset-0 transition-opacity duration-700 ease-[var(--ease-out-expo)]", revealed ? "opacity-100" : "opacity-0")}>
          <MapGL
            ref={mapRef}
            initialViewState={INDORE_MALWA_CENTER}
            maxPitch={60}
            mapStyle={mapStyle}
            attributionControl={{ compact: true }}
            style={{ width: "100%", height: "100%" }}
            onLoad={(e) => e.target.once("idle", () => setRevealed(true))}
            onError={() => setTilesFailed(true)}
            onData={(e) => { if (e.dataType === "source" && "isSourceLoaded" in e && e.isSourceLoaded) setTilesFailed(false); }}
          >
            <NavigationControl position={wide ? "bottom-right" : "top-right"} />
            <DeckOverlay
              overlayRef={overlayRef}
              layers={layers}
              getTooltip={({ object }: { object?: ZoneFeature }) => {
                if (!object?.properties) return null;
                const p = object.properties;
                const text = [
                  `${p.name} (${p.category})`,
                  `Sector: ${p.dominantSector}`,
                  `Available: ${p.availableArea} · Rate: ${p.landRateRange}`,
                  `CETP: ${p.cetpStatus}`,
                ].join("\n");
                return {
                  text,
                  className: "deck-tooltip",
                  style: {
                    background: `rgb(${colors.card.join(" ")} / 0.96)`,
                    color: `rgb(${colors.ink.join(" ")})`,
                    borderRadius: "14px",
                    padding: "10px 12px",
                    font: "500 12px/1.45 'Inter Variable', system-ui, sans-serif",
                    maxWidth: "300px",
                    boxShadow: "var(--shadow-float)",
                    border: "1px solid var(--color-rule)",
                    backdropFilter: "blur(12px)",
                    whiteSpace: "pre-line",
                  },
                };
              }}
            />
          </MapGL>
        </div>
      )}

      {tilesFailed && (
        <p role="status" className="glass absolute right-3 top-3 z-10 flex max-w-xs items-start gap-2 rounded-2xl border border-rule/70 px-4 py-3 text-sm text-ink-2 shadow-[var(--shadow-soft)] max-md:left-3 max-md:right-14 max-md:max-w-none">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-broken" aria-hidden />
          Base map tiles are offline. Industrial zone markers and details remain active.
        </p>
      )}

      {wide ? (
        <motion.aside initial={reduce ? false : { opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="glass absolute bottom-4 left-4 top-4 z-10 flex w-[380px] flex-col overflow-hidden rounded-[1.75rem] border border-rule/70 shadow-[var(--shadow-float)]">
          <div className="border-b border-rule/70 p-5">{panelHead}{panelBody}</div>
          <div className="flex-1 overflow-y-auto overscroll-contain">{list}</div>
        </motion.aside>
      ) : (
        <motion.aside initial={reduce ? false : { y: sheetMax }} animate={{ y: sheetY }} transition={{ type: "spring", stiffness: 380, damping: 40 }}
          drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: sheetMax - PEEK }} dragElastic={0.06} onDragEnd={onDragEnd}
          style={{ height: sheetMax }} aria-label="MP Industrial Zones"
          className="glass absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-[1.75rem] border-t border-rule/70 shadow-[0_-12px_40px_-16px_rgb(28_21_48/0.35)]">
          <div className="touch-none px-5 pb-3" onPointerDown={(e) => drag.start(e)}>
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
              className="mx-auto flex h-6 w-full items-center justify-center" aria-label={expanded ? "Lower zone list" : "Raise zone list"}>
              <span className="h-1.5 w-11 rounded-full bg-muted/40" />
            </button>
            {panelHead}
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain border-t border-rule/70">
            <div className="px-5 pb-1">{panelBody}</div>
            {list}
          </div>
        </motion.aside>
      )}

      <AnimatePresence>{card}</AnimatePresence>
    </main>
  );
}
