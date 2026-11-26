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
    id: "pithampur-sec-123",
    name: "Pithampur Sector 1/2/3",
    district: "Dhar",
    category: "Established MIDC",
    dominantSector: "Auto Components, Heavy Engineering & Packaging",
    availableArea: "142 acres",
    landRateRange: "₹1,450 – ₹2,100 / sq m",
    cetpStatus: "Operational (15 MLD CETP)",
    lat: 22.6167,
    lng: 75.6833,
    highlights: ["DMIC Indore-Pithampur node", "33/11 kV dedicated substation", "40 km from Indore Airport"],
  },
  {
    id: "pithampur-pharma-sez",
    name: "Pithampur Pharma SEZ",
    district: "Dhar",
    category: "SEZ",
    dominantSector: "Pharmaceuticals, APIs & Medical Devices",
    availableArea: "88 acres",
    landRateRange: "₹2,200 – ₹3,100 / sq m",
    cetpStatus: "Zero Liquid Discharge (ZLD) + CETP Active",
    lat: 22.605,
    lng: 75.635,
    highlights: ["Customs bonded SEZ benefits", "USFDA/WHO-GMP cluster ecosystem", "Plug-and-play steam & ETP"],
  },
  {
    id: "dewas-industrial-area",
    name: "Dewas Industrial Area",
    district: "Dewas",
    category: "Established MIDC",
    dominantSector: "Textiles, Food Processing & Auto Ancillaries",
    availableArea: "210 acres",
    landRateRange: "₹1,100 – ₹1,750 / sq m",
    cetpStatus: "Operational (4.5 MLD CETP)",
    lat: 22.9676,
    lng: 76.0534,
    highlights: ["NH-52 & AB Road frontage", "Abundant Narmada water allocation", "Strong MSME supplier base"],
  },
  {
    id: "sanwer-road-cluster",
    name: "Sanwer Road Cluster",
    district: "Indore",
    category: "Upcoming",
    dominantSector: "Warehousing, Cold Chain & Light Manufacturing",
    availableArea: "315 acres",
    landRateRange: "₹1,650 – ₹2,450 / sq m",
    cetpStatus: "Proposed (Phase-II ETP under DPR)",
    lat: 22.775,
    lng: 75.845,
    highlights: ["12 km from Indore city center", "Direct Ring Road & Ujjain Highway link", "Ideal for FMCG & 3PL hubs"],
  },
];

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
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates) && geom.coordinates[0]?.[0]) {
    const ring = geom.coordinates[0] as number[][];
    const lng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return [lng, lat];
  }
  return null;
}

/** Normalizes `/api/zones` responses (GeoJSON FeatureCollection or zone array) and falls back to CORE_ZONES. */
export function parseZonesResponse(payload: unknown): IndustrialZone[] {
  if (!payload || typeof payload !== "object") return CORE_ZONES;

  if ("features" in payload && Array.isArray((payload as ZonesGeoJSON).features)) {
    const parsed = (payload as ZonesGeoJSON).features
      .map((f, idx): IndustrialZone | null => {
        const props = f.properties ?? ({} as ZoneFeature["properties"]);
        const coords = pointFromGeometry(f.geometry);
        const lng = props.lng ?? coords?.[0];
        const lat = props.lat ?? coords?.[1];
        if (typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) return null;
        return {
          id: String(props.id ?? `zone-${idx}`),
          name: String(props.name ?? "Unnamed Industrial Zone"),
          district: String(props.district ?? "Madhya Pradesh"),
          category: normalizeCategory(props.category),
          dominantSector: String(props.dominantSector ?? "Multi-sector Manufacturing"),
          availableArea: String(props.availableArea ?? "On inquiry"),
          landRateRange: String(props.landRateRange ?? "MPIDC scheduled rate"),
          cetpStatus: String(props.cetpStatus ?? "Standard ETP norms"),
          lat,
          lng,
          highlights: Array.isArray(props.highlights) ? props.highlights : undefined,
        };
      })
      .filter((z): z is IndustrialZone => z !== null);
    return parsed.length ? parsed : CORE_ZONES;
  }

  if (Array.isArray(payload) && payload.length > 0) {
    return (payload as Partial<IndustrialZone>[]).map((z, idx) => ({
      id: String(z.id ?? `zone-${idx}`),
      name: String(z.name ?? "Unnamed Industrial Zone"),
      district: String(z.district ?? "Madhya Pradesh"),
      category: normalizeCategory(z.category),
      dominantSector: String(z.dominantSector ?? "Multi-sector Manufacturing"),
      availableArea: String(z.availableArea ?? "On inquiry"),
      landRateRange: String(z.landRateRange ?? "MPIDC scheduled rate"),
      cetpStatus: String(z.cetpStatus ?? "Standard ETP norms"),
      lat: typeof z.lat === "number" ? z.lat : 22.7196,
      lng: typeof z.lng === "number" ? z.lng : 75.8577,
      highlights: Array.isArray(z.highlights) ? z.highlights : undefined,
    }));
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
