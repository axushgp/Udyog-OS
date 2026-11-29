import type { Layer } from "@deck.gl/core";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { ArcLayer, GeoJsonLayer, PolygonLayer, ScatterplotLayer } from "@deck.gl/layers";
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from "motion/react";
import { ArrowRight, Box, Factory, MessageCircleQuestion, Route, WifiOff, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import MapGL, { NavigationControl, useControl, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Link, useSearchParams } from "react-router";
import { CountUp } from "../components/bits";
import { apiUrl } from "../lib/api";
import { listWorkspaces, type WorkspaceSummary } from "../lib/os";
import { cn } from "../lib/ui";
import { useTitle } from "../lib/useTitle";
import {
  CORE_LOGISTICS_NODES,
  CORE_ZONES,
  NATIONAL_FREIGHT_HUBS,
  ZONE_COLORS,
  ZONE_RGB,
  buildFactoryTwin3D,
  parseLogisticsResponse,
  parseZonesResponse,
  resolveZoneId,
  zonesToGeoJSON,
  type FactoryTwinBlock,
  type FreightHub,
  type IndustrialZone,
  type LogisticsNode,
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

interface CorridorArc {
  id: string;
  label: string;
  kind: "icd" | "inbound" | "outbound";
  source: [number, number];
  target: [number, number];
  sourceColor: [number, number, number, number];
  targetColor: [number, number, number, number];
  detail: string;
}

function approxKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

export default function MapPage() {
  const reduce = useReducedMotion();
  const wide = useWide();
  const mapRef = useRef<MapRef>(null);
  const pendingFlyRef = useRef<{ zone: IndustrialZone; zoom3D: boolean } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const drag = useDragControls();
  const [searchParams, setSearchParams] = useSearchParams();

  const [height, setHeight] = useState(0);
  const [zones, setZones] = useState<IndustrialZone[]>(CORE_ZONES);
  const [logisticsNodes, setLogisticsNodes] = useState<LogisticsNode[]>(CORE_LOGISTICS_NODES);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [twinWsId, setTwinWsId] = useState<string>("");
  const [showCorridors, setShowCorridors] = useState(true);
  const [showTwin3D, setShowTwin3D] = useState(false);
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
    fetch(apiUrl("/api/logistics"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((payload) => {
        if (!cancelled) setLogisticsNodes(parseLogisticsResponse(payload));
      })
      .catch(() => {
        if (!cancelled) setLogisticsNodes(CORE_LOGISTICS_NODES);
      });
    listWorkspaces()
      .then((list) => {
        if (!cancelled && list.length > 0) {
          setWorkspaces(list);
          setTwinWsId((prev) => prev || list[0].id);
        }
      })
      .catch(() => { /* fallback plant profile used when API offline */ });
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

  const anchorZone = selected ?? shown[0] ?? zones[0];
  const corridorArcs = useMemo<CorridorArc[]>(() => {
    if (!showCorridors || !anchorZone) return [];
    const zonePt: [number, number] = [anchorZone.lng, anchorZone.lat];
    const nearestLocal = [...logisticsNodes]
      .sort((a, b) => approxKm(anchorZone.lat, anchorZone.lng, a.lat, a.lng) - approxKm(anchorZone.lat, anchorZone.lng, b.lat, b.lng))
      .slice(0, 3);
    const localArcs: CorridorArc[] = nearestLocal.map((node) => ({
      id: `arc-local-${node.id}`,
      label: `${anchorZone.district} ↔ ${node.name}`,
      kind: "icd",
      source: zonePt,
      target: [node.lng, node.lat],
      sourceColor: [90, 63, 192, 235],
      targetColor: [123, 95, 224, 235],
      detail: `${node.type} Multimodal Link · ~${approxKm(anchorZone.lat, anchorZone.lng, node.lat, node.lng)} km straight-line`,
    }));
    const nationalArcs: CorridorArc[] = NATIONAL_FREIGHT_HUBS.map((hub) => {
      const isInbound = hub.role === "inbound";
      return {
        id: `arc-nat-${hub.id}`,
        label: isInbound ? `${hub.name} → ${anchorZone.name}` : `${anchorZone.name} → ${hub.name}`,
        kind: hub.role,
        source: isInbound ? [hub.lng, hub.lat] : zonePt,
        target: isInbound ? zonePt : [hub.lng, hub.lat],
        sourceColor: isInbound ? [217, 119, 6, 220] : [90, 63, 192, 225],
        targetColor: isInbound ? [255, 179, 26, 235] : [10, 116, 73, 235],
        detail: `${hub.corridorNote} (~${approxKm(anchorZone.lat, anchorZone.lng, hub.lat, hub.lng)} km air)`,
      };
    });
    return [...localArcs, ...nationalArcs];
  }, [showCorridors, anchorZone, logisticsNodes]);

  const activePlant = useMemo(
    () => workspaces.find((w) => w.id === twinWsId) ?? workspaces[0],
    [workspaces, twinWsId],
  );

  const twinBlocks = useMemo<FactoryTwinBlock[]>(() => {
    if (!showTwin3D || !anchorZone) return [];
    return buildFactoryTwin3D(anchorZone, activePlant);
  }, [showTwin3D, anchorZone, activePlant]);

  const pad = (card: boolean) =>
    wide
      ? { left: 420, right: card ? 460 : 60, top: 60, bottom: 60 }
      : { top: 70, left: 30, right: 30, bottom: card ? 330 : PEEK + 30 };

  function flyToZone(zone: IndustrialZone, zoom3D: boolean) {
    if (!mapRef.current) {
      pendingFlyRef.current = { zone, zoom3D };
      return;
    }
    pendingFlyRef.current = null;
    const view = zoom3D
      ? { center: [zone.lng, zone.lat] as [number, number], zoom: 15.6, pitch: 54, bearing: -24, padding: pad(true) }
      : { center: [zone.lng, zone.lat] as [number, number], zoom: 11.8, pitch: 35, bearing: 0, padding: pad(true) };
    if (reduce) mapRef.current.jumpTo(view);
    else mapRef.current.flyTo({ ...view, duration: 1400, curve: 1.5 });
  }

  function selectZone(zone: IndustrialZone, forceTwin?: boolean) {
    setSelected(zone);
    setExpanded(false);
    const use3D = forceTwin ?? showTwin3D;
    if (forceTwin !== undefined) setShowTwin3D(forceTwin);
    flyToZone(zone, use3D);
  }

  function toggleTwin3D() {
    const next = !showTwin3D;
    const target = selected ?? shown[0] ?? zones[0];
    setShowTwin3D(next);
    if (target) {
      if (!selected) setSelected(target);
      setExpanded(false);
      flyToZone(target, next);
    }
  }

  // Deep-link support: /map?zone=pithampur-pharma-sez&ws=ws-pharma-pithampur&twin=1
  useEffect(() => {
    const targetId = searchParams.get("zone");
    const wsParam = searchParams.get("ws");
    const twinParam = searchParams.get("twin") === "1";
    if (wsParam) setTwinWsId(wsParam);
    if (!targetId) {
      if (twinParam) {
        const fallbackZone = selected ?? zones[0];
        if (fallbackZone) selectZone(fallbackZone, true);
        setSearchParams({}, { replace: true });
      }
      return;
    }
    const match = resolveZoneId(zones, targetId);
    if (match) {
      selectZone(match, twinParam ? true : undefined);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones, searchParams]);

  const layers: Layer[] = useMemo(() => [
    ...(showCorridors
      ? [
          new ArcLayer<CorridorArc>({
            id: "mp-corridor-arcs",
            data: corridorArcs,
            pickable: true,
            getSourcePosition: (d) => d.source,
            getTargetPosition: (d) => d.target,
            getSourceColor: (d) => d.sourceColor,
            getTargetColor: (d) => d.targetColor,
            getWidth: (d) => (d.kind === "icd" ? 3 : 2.5),
            getHeight: (d) => (d.kind === "icd" ? 0.35 : 0.45),
            greatCircle: true,
          }),
          new ScatterplotLayer<LogisticsNode>({
            id: "mp-logistics-nodes",
            data: logisticsNodes,
            pickable: true,
            radiusUnits: "pixels",
            getPosition: (n) => [n.lng, n.lat],
            getRadius: 6,
            getFillColor: (n) =>
              n.type === "ICD"
                ? [90, 63, 192, 235]
                : n.type === "Expressway"
                  ? [217, 119, 6, 235]
                  : n.type === "Rail"
                    ? [10, 116, 73, 235]
                    : [63, 53, 85, 220],
            stroked: true,
            getLineColor: [255, 253, 249, 255],
            getLineWidth: 1.5,
            lineWidthUnits: "pixels",
          }),
          new ScatterplotLayer<FreightHub>({
            id: "mp-freight-hubs",
            data: NATIONAL_FREIGHT_HUBS,
            pickable: true,
            radiusUnits: "pixels",
            getPosition: (h) => [h.lng, h.lat],
            getRadius: 7.5,
            getFillColor: (h) => (h.role === "inbound" ? [217, 119, 6, 235] : [10, 116, 73, 235]),
            stroked: true,
            getLineColor: [255, 253, 249, 255],
            getLineWidth: 2,
            lineWidthUnits: "pixels",
          }),
        ]
      : []),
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
    ...(showTwin3D
      ? [
          new PolygonLayer<FactoryTwinBlock>({
            id: "mp-3d-factory-twin",
            data: twinBlocks,
            pickable: true,
            extruded: true,
            stroked: true,
            filled: true,
            wireframe: false,
            material: true,
            getPolygon: (b) => b.polygon,
            getElevation: (b) => b.elevationM,
            getFillColor: (b) => b.fillColor,
            getLineColor: (b) => b.lineColor,
            lineWidthMinPixels: 1,
            autoHighlight: true,
            highlightColor: [255, 179, 26, 200],
          }),
        ]
      : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [geojson, selected, colors, zones, showCorridors, corridorArcs, logisticsNodes, showTwin3D, twinBlocks]);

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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[11px] leading-tight text-ink-2" aria-label="Zone legend">
          {CATEGORIES.map((cat) => (
            <li key={cat} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[cat] }} aria-hidden />
              <span>{cat}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCorridors((v) => !v)}
            aria-pressed={showCorridors}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              showCorridors
                ? "border-brand/40 bg-wash text-brand"
                : "border-rule bg-paper-2/70 text-ink-2 hover:text-ink",
            )}
          >
            <Route className="size-3" aria-hidden />
            {showCorridors ? "Corridors: ON" : "Corridors"}
          </button>
          <button
            type="button"
            onClick={toggleTwin3D}
            aria-pressed={showTwin3D}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              showTwin3D
                ? "border-kept bg-kept text-white"
                : "border-rule bg-paper-2/70 text-ink-2 hover:text-ink",
            )}
          >
            <Box className="size-3" aria-hidden />
            {showTwin3D ? "3D Plant Twin: ON" : "3D Plant Twin"}
          </button>
        </div>
      </div>
      {showTwin3D && (
        <div className="mt-2.5 rounded-xl border border-kept/30 bg-kept-soft/35 p-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-kept">3D Extruded Parcel Twin</span>
            <span className="font-mono text-ink-2">
              {activePlant ? `${activePlant.acres} ac · ₹${activePlant.capex_cr} Cr` : "5 ac · ₹20 Cr"}
            </span>
          </div>
          {workspaces.length > 0 && (
            <select
              aria-label="Select plant workspace for 3D Twin"
              value={activePlant?.id ?? ""}
              onChange={(e) => setTwinWsId(e.target.value)}
              className="mt-1.5 h-8 w-full truncate rounded-lg border border-rule bg-card px-2.5 text-[11px] font-medium text-ink outline-none focus:border-brand"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.acres} ac · {w.sector})
                </option>
              ))}
            </select>
          )}
          {activePlant && (
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px]">
              <span className="text-muted">
                {activePlant.snapshot?.custom_blueprint?.blocks?.length
                  ? `Custom layout (${activePlant.snapshot.custom_blueprint.blocks.length} blocks)`
                  : "Auto-sized default layout"}
              </span>
              <Link
                to={`/os?ws=${encodeURIComponent(activePlant.id)}&tab=arbitrage`}
                className="font-semibold text-brand hover:underline"
              >
                Customize in Studio →
              </Link>
            </div>
          )}
        </div>
      )}
      {showCorridors && (
        <p className="mt-2 text-[10.5px] leading-snug text-muted">
          Arcs show {anchorZone?.district ?? "MP"} freight corridors: <span className="font-semibold text-brand">ICD/Rail</span>,{" "}
          <span className="font-semibold text-[#b45309]">Inbound (Ankleshwar/Pune)</span>,{" "}
          <span className="font-semibold text-kept">Outbound (JNPT/NCR)</span>.
        </p>
      )}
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
      className="glass absolute z-20 max-h-[calc(100%-9.5rem)] overflow-y-auto overscroll-contain rounded-[1.75rem] border border-rule/70 p-5 shadow-[var(--shadow-float)] md:bottom-12 md:right-4 md:max-h-[calc(100%-10.5rem)] md:w-[min(410px,calc(100%-26.75rem))] max-md:inset-x-3 max-md:bottom-12">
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
        <button
          type="button"
          onClick={toggleTwin3D}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition",
            showTwin3D ? "bg-kept text-white" : "bg-ink text-paper hover:bg-brand",
          )}
        >
          <Box className="size-3.5" aria-hidden />
          {showTwin3D ? "Exit 3D Twin" : "Zoom to 3D Twin"}
        </button>
        <Link to={`/?q=${encodeURIComponent(`Evaluate ${selected.name} (${selected.district}) for land, MPIPP subsidies, and Lok Seva clearances`)}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-paper shadow-sm transition hover:brightness-110">
          <MessageCircleQuestion className="size-3.5" /> Ask UDYOG-OS
        </Link>
        <Link to="/zones" className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card/70 px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-ink-2">
          <Factory className="size-3.5" /> All zones <ArrowRight className="size-3" />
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
            onLoad={(e) => {
              e.target.once("idle", () => setRevealed(true));
              if (pendingFlyRef.current) {
                const pending = pendingFlyRef.current;
                pendingFlyRef.current = null;
                requestAnimationFrame(() => flyToZone(pending.zone, pending.zoom3D));
              }
            }}
            onError={() => setTilesFailed(true)}
            onData={(e) => { if (e.dataType === "source" && "isSourceLoaded" in e && e.isSourceLoaded) setTilesFailed(false); }}
          >
            <NavigationControl position="top-right" />
            <DeckOverlay
              overlayRef={overlayRef}
              layers={layers}
              getTooltip={({ object, layer }: { object?: unknown; layer?: { id?: string } | null }) => {
                if (!object || typeof object !== "object") return null;
                let text = "";
                if (layer?.id === "mp-3d-factory-twin") {
                  const blk = object as FactoryTwinBlock;
                  text = `${blk.title} (${blk.elevationM}m)\n${blk.areaSqm.toLocaleString("en-IN")} sq.m · ${blk.spec}`;
                } else if (layer?.id === "mp-corridor-arcs") {
                  const arc = object as CorridorArc;
                  text = `${arc.label}\n${arc.detail}`;
                } else if (layer?.id === "mp-logistics-nodes") {
                  const node = object as LogisticsNode;
                  text = `${node.name} (${node.type})\n${node.notes}`;
                } else if (layer?.id === "mp-freight-hubs") {
                  const hub = object as FreightHub;
                  text = `${hub.name}\n${hub.corridorNote}`;
                } else if ("properties" in object && (object as ZoneFeature).properties) {
                  const p = (object as ZoneFeature).properties;
                  text = [
                    `${p.name} (${p.category})`,
                    `Sector: ${p.dominantSector}`,
                    `Available: ${p.availableArea} · Rate: ${p.landRateRange}`,
                    `CETP: ${p.cetpStatus}`,
                  ].join("\n");
                }
                if (!text) return null;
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
        <p role="status" className="glass absolute right-14 top-3 z-10 flex max-w-xs items-start gap-2 rounded-2xl border border-rule/70 px-4 py-3 text-sm text-ink-2 shadow-[var(--shadow-soft)] max-md:left-3 max-md:max-w-none">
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
          className={cn(
            "glass absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-[1.75rem] border-t border-rule/70 shadow-[0_-12px_40px_-16px_rgb(28_21_48/0.35)] transition-opacity",
            selected && "pointer-events-none invisible opacity-0",
          )}>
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
