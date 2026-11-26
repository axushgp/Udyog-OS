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
