import {
  BLOCK_CATALOG,
  YARD_D_RATIO,
  YARD_W_RATIO,
  analyzeBlueprint,
  findRoofHost,
  resolveBlueprintForPlant,
  type BlueprintPlantInput,
} from "./blueprint";

export type ZoneCategory = "SEZ" | "Established MIDC" | "Upcoming";

export interface IndustrialZone {
  id: string;
  name: string;
  district: string;
  category: ZoneCategory;
  dominantSector: string;
  availableArea: string;
  landRateRange: string;
  cetpStatus: string;
  lat: number;
  lng: number;
  highlights?: string[];
}

export interface ZoneFeature {
  type: "Feature";
  geometry: {
    type: "Point" | "Polygon" | "MultiPolygon";
    coordinates: number[] | number[][][] | number[][][][];
  };
  properties: Omit<IndustrialZone, "lat" | "lng"> & {
    lat?: number;
    lng?: number;
  };
}

export interface ZonesGeoJSON {
  type: "FeatureCollection";
  features: ZoneFeature[];
}

export const ZONE_COLORS: Record<ZoneCategory, string> = {
  SEZ: "#16a34a",
  "Established MIDC": "#2563eb",
  Upcoming: "#d97706",
};

export const ZONE_RGB: Record<ZoneCategory, [number, number, number]> = {
  SEZ: [22, 163, 74],
  "Established MIDC": [37, 99, 235],
  Upcoming: [217, 119, 6],
};

export const CORE_ZONES: IndustrialZone[] = [
  {
    id: "pithampur-sector-1-2-3",
    name: "Pithampur Industrial Area (Sector 1, 2 & 3)",
    district: "Dhar",
    category: "Established MIDC",
    dominantSector: "Auto & Engineering",
    availableArea: "105 acres (42.5 ha)",
    landRateRange: "₹1,850 – ₹3,200 / sq m",
    cetpStatus: "Operational CETP & TSDF access",
    lat: 22.6126,
    lng: 75.6768,
    highlights: ["Detroit of India OEM cluster", "Narmada-Kshipra pipeline", "132/220 kV substations"],
  },
  {
    id: "pithampur-pharma-sez",
    name: "Indore Special Economic Zone (Pithampur Pharma & Multi-Product SEZ)",
    district: "Dhar",
    category: "SEZ",
    dominantSector: "Pharma & Formulations",
    availableArea: "168 acres (68 ha)",
    landRateRange: "₹2,400 – ₹3,800 / sq m",
    cetpStatus: "Integrated CETP & ZLD Active",
    lat: 22.6255,
    lng: 75.6410,
    highlights: ["Customs bonded SEZ benefits", "USFDA/WHO-GMP pharma cluster", "28 km from Indore Airport"],
  },
  {
    id: "dewas-industrial-area",
    name: "Dewas Industrial Area (Phase I, II & III)",
    district: "Dewas",
    category: "Established MIDC",
    dominantSector: "Auto Components, Textiles & Pharma",
    availableArea: "210 acres (85 ha)",
    landRateRange: "₹950 – ₹2,100 / sq m",
    cetpStatus: "Operational CETP + Narmada supply",
    lat: 22.9676,
    lng: 76.0534,
    highlights: ["NH-52 & NH-86 frontage", "Direct broad-gauge railhead", "Competitive MPIDC lease rate"],
  },
  {
    id: "sanwer-road-indore",
    name: "Sanwer Road Industrial Cluster (Sector A–F)",
    district: "Indore",
    category: "Established MIDC",
    dominantSector: "Food Processing, Plastics & Light Engineering",
    availableArea: "34.6 acres (14 ha)",
    landRateRange: "₹3,200 – ₹5,500 / sq m",
    cetpStatus: "No centralized CETP (White/Green/Dry)",
    lat: 22.7712,
    lng: 75.8475,
    highlights: ["Prime urban MSME cluster", "12 km from Indore Airport", "Tool rooms & NABL labs nearby"],
  },
];

const ZONE_ID_ALIASES: Record<string, string> = {
  "MPIDC-PTH-SEC3": "pithampur-sector-1-2-3",
  "MPIDC-PTH-SEZ": "pithampur-pharma-sez",
  "MPIDC-MND-IND": "mandideep-industrial-area",
  "pithampur-sec-123": "pithampur-sector-1-2-3",
  "sanwer-road-cluster": "sanwer-road-indore",
};

export function resolveZoneId(zones: IndustrialZone[], rawId: string): IndustrialZone | undefined {
  const lower = rawId.trim().toLowerCase();
  const alias = ZONE_ID_ALIASES[rawId.trim()] ?? ZONE_ID_ALIASES[lower];
  return (
    zones.find((z) => z.id.toLowerCase() === lower) ??
    (alias ? zones.find((z) => z.id.toLowerCase() === alias.toLowerCase()) : undefined) ??
    zones.find((z) => z.name.toLowerCase().includes(lower) || lower.includes(z.id.toLowerCase()))
  );
}

function normalizeCategory(raw?: string): ZoneCategory {
  if (!raw) return "Established MIDC";
  const lower = raw.toLowerCase();
  if (lower.includes("sez")) return "SEZ";
  if (lower.includes("upcoming") || lower.includes("proposed") || lower.includes("greenfield")) return "Upcoming";
  return "Established MIDC";
}

function pointFromGeometry(geom: ZoneFeature["geometry"] | undefined): [number, number] | null {
  if (!geom) return null;
  if (geom.type === "Point" && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
    return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  }
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
    const poly = geom.coordinates as number[][][];
    if (poly[0]?.[0]) {
      const ring = poly[0];
      const lng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      return [lng, lat];
    }
  }
  return null;
}

interface RawBackendZone {
  id?: string;
  name?: string;
  district?: string;
  lat?: number;
  lng?: number;
  zone_type?: string;
  category?: string;
  sector_dominant?: string;
  dominantSector?: string;
  available_area_ha?: number;
  availableArea?: string;
  land_rate_min?: number;
  land_rate_max?: number;
  landRateRange?: string;
  cetp?: boolean;
  cetpStatus?: string;
  special_features?: string[];
  highlights?: string[];
  nh_access?: string;
  nearest_icd_name?: string;
  nearest_icd_km?: number;
}

function mapRawZone(z: RawBackendZone, idx: number): IndustrialZone {
  const ha = typeof z.available_area_ha === "number" ? z.available_area_ha : null;
  const acres = ha !== null ? Math.round(ha * 2.47105) : null;
  const availableArea = z.availableArea
    ?? (ha !== null ? `${acres} acres (${ha} ha)` : "On inquiry");

  const hasRates = typeof z.land_rate_min === "number" && typeof z.land_rate_max === "number";
  const landRateRange = z.landRateRange
    ?? (hasRates
      ? `₹${Math.round(z.land_rate_min!).toLocaleString("en-IN")} – ₹${Math.round(z.land_rate_max!).toLocaleString("en-IN")} / sq m`
      : "MPIDC scheduled rate");

  const cetpStatus = z.cetpStatus
    ?? (typeof z.cetp === "boolean"
      ? (z.cetp ? "Operational CETP available" : "No centralized CETP (Standalone ETP / dry)")
      : "Standard MPPCB norms");

  const highlights = Array.isArray(z.highlights)
    ? z.highlights
    : Array.isArray(z.special_features)
      ? z.special_features
      : undefined;

  return {
    id: String(z.id ?? `zone-${idx}`),
    name: String(z.name ?? "Unnamed Industrial Zone"),
    district: String(z.district ?? "Madhya Pradesh"),
    category: normalizeCategory(z.category ?? z.zone_type),
    dominantSector: String(z.dominantSector ?? z.sector_dominant ?? "Multi-sector Manufacturing"),
    availableArea,
    landRateRange,
    cetpStatus,
    lat: typeof z.lat === "number" ? z.lat : 22.7196,
    lng: typeof z.lng === "number" ? z.lng : 75.8577,
    highlights,
  };
}

/** Normalizes `/api/zones` responses (`{ zones: [...] }`, GeoJSON FeatureCollection, or array) with fallback. */
export function parseZonesResponse(payload: unknown): IndustrialZone[] {
  if (!payload || typeof payload !== "object") return CORE_ZONES;

  if ("zones" in payload && Array.isArray((payload as { zones?: unknown[] }).zones)) {
    const rawList = (payload as { zones: RawBackendZone[] }).zones;
    if (rawList.length > 0) return rawList.map(mapRawZone);
  }

  if ("features" in payload && Array.isArray((payload as ZonesGeoJSON).features)) {
    const parsed = (payload as ZonesGeoJSON).features
      .map((f, idx): IndustrialZone | null => {
        const props = f.properties ?? ({} as ZoneFeature["properties"]);
        const coords = pointFromGeometry(f.geometry);
        const lng = props.lng ?? coords?.[0];
        const lat = props.lat ?? coords?.[1];
        if (typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) return null;
        return mapRawZone({ ...props, lat, lng }, idx);
      })
      .filter((z): z is IndustrialZone => z !== null);
    return parsed.length ? parsed : CORE_ZONES;
  }

  if (Array.isArray(payload) && payload.length > 0) {
    return (payload as RawBackendZone[]).map(mapRawZone);
  }

  return CORE_ZONES;
}

export interface LogisticsNode {
  id: string;
  name: string;
  type: "ICD" | "NH" | "Rail" | "Expressway";
  lat: number;
  lng: number;
  notes: string;
}

export interface FreightHub {
  id: string;
  name: string;
  role: "inbound" | "outbound";
  lat: number;
  lng: number;
  corridorNote: string;
}

export const CORE_LOGISTICS_NODES: LogisticsNode[] = [
  {
    id: "icd-dhannad-pithampur",
    name: "ICD Pithampur (Dhannad — CONCOR)",
    type: "ICD",
    lat: 22.6345,
    lng: 75.605,
    notes: "Primary customs-bonded dry port for Pithampur, Indore & Dewas with rail link to JNPT.",
  },
  {
    id: "icd-tihi-pithampur",
    name: "ICD Tihi (Pithampur Rail Container Terminal)",
    type: "ICD",
    lat: 22.648,
    lng: 75.689,
    notes: "Rail-linked ICD serving Pithampur Sector 1-3 and Pharma SEZ export containers.",
  },
  {
    id: "icd-mandideep",
    name: "ICD Mandideep (CONCOR Dry Port)",
    type: "ICD",
    lat: 23.089,
    lng: 77.521,
    notes: "Customs-bonded Inland Container Depot with broad-gauge rail siding on Bhopal-Itarsi line.",
  },
  {
    id: "indore-airport-cargo",
    name: "Indore Airport Air Cargo & Pharma Cold Terminal",
    type: "ICD",
    lat: 22.7218,
    lng: 75.8011,
    notes: "International & domestic air cargo complex with 2-8°C pharma cold-storage.",
  },
  {
    id: "ne4-ratlam-node",
    name: "Delhi-Mumbai Expressway (NE-4) — Ratlam Interchange",
    type: "Expressway",
    lat: 23.3315,
    lng: 75.0367,
    notes: "8-lane access-controlled expressway node cutting transit time to Delhi NCR & JNPT by 40%.",
  },
  {
    id: "dewas-rail-freight",
    name: "Dewas Junction — Rail Freight & Goods Shed",
    type: "Rail",
    lat: 22.9625,
    lng: 76.0485,
    notes: "Broad-gauge junction on Indore-Ujjain-Bhopal corridor.",
  },
];

export const NATIONAL_FREIGHT_HUBS: FreightHub[] = [
  {
    id: "hub-ankleshwar",
    name: "Ankleshwar API & Chemical Hub, GJ",
    role: "inbound",
    lat: 21.6264,
    lng: 73.0152,
    corridorNote: "Inbound Pharma API & Specialty Chemical Corridor",
  },
  {
    id: "hub-pune",
    name: "Pune Auto & Engineering Belt, MH",
    role: "inbound",
    lat: 18.5204,
    lng: 73.8567,
    corridorNote: "Inbound OEM Components & Tooling Corridor",
  },
  {
    id: "hub-jnpt",
    name: "JNPT Nhava Sheva Export Port, MH",
    role: "outbound",
    lat: 18.9499,
    lng: 72.951,
    corridorNote: "Outbound Sea Export Gateway (Container Rail via ICD)",
  },
  {
    id: "hub-delhi-ncr",
    name: "Delhi NCR Consumption & Auto Hub",
    role: "outbound",
    lat: 28.6139,
    lng: 77.209,
    corridorNote: "Outbound North India Market via NE-4 / NH-52",
  },
];

export function parseLogisticsResponse(payload: unknown): LogisticsNode[] {
  if (!payload || typeof payload !== "object") return CORE_LOGISTICS_NODES;
  const raw = (payload as { nodes?: unknown[] }).nodes;
  if (!Array.isArray(raw) || raw.length === 0) return CORE_LOGISTICS_NODES;
  return raw
    .filter((n): n is Record<string, unknown> => !!n && typeof n === "object")
    .map((n, i) => {
      const t = String(n.type ?? "ICD");
      const normType: LogisticsNode["type"] =
        t === "NH" || t === "Rail" || t === "Expressway" ? t : "ICD";
      return {
        id: String(n.id ?? `log-${i}`),
        name: String(n.name ?? "MP Logistics Node"),
        type: normType,
        lat: Number(n.lat ?? 22.72),
        lng: Number(n.lng ?? 75.86),
        notes: String(n.notes ?? ""),
      };
    });
}

export interface FactoryTwinBlock {
  id: string;
  title: string;
  polygon: [number, number][];
  elevationM: number;
  fillColor: [number, number, number, number];
  lineColor: [number, number, number, number];
  areaSqm: number;
  spec: string;
}

export function buildFactoryTwin3D(
  zone: IndustrialZone,
  plant?: BlueprintPlantInput,
): FactoryTwinBlock[] {
  const acres = Math.max(0.5, Number(plant?.acres) || 5);
  const totalSqm = Math.round(acres * 4046.86);
  const widthM = Math.sqrt(totalSqm * 1.48);
  const depthM = totalSqm / widthM;

  const mPerDegLat = 111132;
  const mPerDegLng = 111320 * Math.cos((zone.lat * Math.PI) / 180);

  // Convert local plot meter rect (centered at 0,0) into [lng, lat] polygon ring.
  const rectPoly = (x0: number, y0: number, x1: number, y1: number): [number, number][] => {
    const pt = (mx: number, my: number): [number, number] => [
      zone.lng + mx / mPerDegLng,
      zone.lat + my / mPerDegLat,
    ];
    return [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1), pt(x0, y0)];
  };

  const hw = widthM / 2;
  const hd = depthM / 2;
  const yardW = widthM * YARD_W_RATIO;
  const yardD = depthM * YARD_D_RATIO;
  const hyw = yardW / 2;
  const hyd = yardD / 2;

  const bp = resolveBlueprintForPlant({ ...plant, acres, cetpStatus: zone.cetpStatus });
  const stats = analyzeBlueprint(bp.blocks, { ...plant, acres, cetpStatus: zone.cetpStatus });
  const noCetp = /no centralized cetp/i.test(zone.cetpStatus);
  const zldMode = noCetp || /red/i.test(plant?.cpcb_category || "");

  const baseBlocks: FactoryTwinBlock[] = [
    {
      id: "greenbelt",
      title: `MPPCB Green Belt (${stats.effectiveGreenPct}% open/green cover)`,
      polygon: rectPoly(-hw, -hd, hw, hd),
      elevationM: 1.6,
      fillColor: stats.greenCompliant ? [10, 116, 73, 195] : [217, 119, 6, 195],
      lineColor: [255, 253, 249, 230],
      areaSqm: stats.greenOpenSqm,
      spec: `${acres} acres (${totalSqm.toLocaleString("en-IN")} sq.m) · Ground coverage ${stats.groundCoveragePct}%`,
    },
    {
      id: "fireloop",
      title: "9m Fire Tender Driveway & Industrial Apron",
      polygon: rectPoly(-hw * 0.90, -hd * 0.86, hw * 0.90, hd * 0.86),
      elevationM: 2.3,
      fillColor: [239, 231, 217, 235],
      lineColor: [185, 170, 146, 240],
      areaSqm: Math.round(totalSqm * 0.16),
      spec: "9m clear perimeter loop · DIHS & Fire NOC compliant",
    },
  ];

  // Draw ground buildings before rooftop solar & mezzanine blocks so deck.gl stacks cleanly
  const ordered = [...bp.blocks].sort((a, b) => {
    const rank = (k: string) => (k === "solar" || k === "admin" ? 2 : 1);
    return rank(a.kind) - rank(b.kind);
  });

  for (const blk of ordered) {
    const meta = BLOCK_CATALOG[blk.kind];
    const mx0 = -hyw + blk.x * yardW;
    const mx1 = -hyw + (blk.x + blk.w) * yardW;
    const myTop = hyd - blk.y * yardD;
    const myBottom = hyd - (blk.y + blk.h) * yardD;

    const host = findRoofHost(blk, bp.blocks);
    const elevationM = host ? Math.round((host.heightM + blk.heightM) * 10) / 10 : blk.heightM;
    const areaSqm = stats.blockAreaSqm[blk.id] ?? Math.round((mx1 - mx0) * (myTop - myBottom));

    let fillColor = meta.rgb;
    if (blk.kind === "etp" && zldMode) {
      fillColor = [217, 119, 6, 235];
    }

    baseBlocks.push({
      id: blk.id,
      title: blk.label,
      polygon: rectPoly(mx0, myBottom, mx1, myTop),
      elevationM,
      fillColor,
      lineColor: meta.lineRgb,
      areaSqm,
      spec: host
        ? `Mounted on ${host.label} · ${Math.round(blk.w * yardW)}m × ${Math.round(blk.h * yardD)}m`
        : `${Math.round(blk.w * yardW)}m × ${Math.round(blk.h * yardD)}m · ${meta.complianceNote}`,
    });
  }

  return baseBlocks;
}

export function zonesToGeoJSON(zones: IndustrialZone[]): ZonesGeoJSON {
  return {
    type: "FeatureCollection",
    features: zones.map((z) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [z.lng, z.lat] },
      properties: {
        id: z.id,
        name: z.name,
        district: z.district,
        category: z.category,
        dominantSector: z.dominantSector,
        availableArea: z.availableArea,
        landRateRange: z.landRateRange,
        cetpStatus: z.cetpStatus,
        lat: z.lat,
        lng: z.lng,
        highlights: z.highlights,
      },
    })),
  };
}
