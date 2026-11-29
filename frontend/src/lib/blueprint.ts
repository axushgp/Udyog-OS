// Shared 2D CAD & 3D Mapbox/deck.gl Factory Layout model + live MPPCB/MPIDC compliance engine.

export type BlueprintBlockKind =
  | "shed"
  | "solar"
  | "warehouse"
  | "etp"
  | "substation"
  | "docks"
  | "admin";

export type BlueprintLayer = "all" | "production" | "green" | "logistics";

export interface CustomBlueprintBlock {
  id: string;
  kind: BlueprintBlockKind;
  label: string;
  /** Normalized 0..1 coordinates inside the buildable inner yard (inside 9m fire loop & 33% perimeter buffer). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Extruded 3D height in meters. */
  heightM: number;
  notes?: string;
}

export interface CustomBlueprintState {
  version: 1;
  gridSnapM: number;
  blocks: CustomBlueprintBlock[];
  updatedAt?: string;
}

export interface BlueprintPlantInput {
  id?: string;
  name?: string;
  sector?: string;
  acres?: number;
  capex_cr?: number;
  workers?: number;
  cpcb_category?: string;
  raw_material_origin?: string;
  customer_region?: string;
  cetpStatus?: string;
  snapshot?: {
    custom_blueprint?: CustomBlueprintState;
    pollution_assessment?: { cpcb_category?: string; cetp_connection_eligible?: boolean; zld_mandated?: boolean };
    zone_assessment?: { infrastructure?: { cetp_connected?: boolean } };
  };
}

export interface BlueprintCatalogItem {
  kind: BlueprintBlockKind;
  title: string;
  shortLabel: string;
  layer: Exclude<BlueprintLayer, "all">;
  defaultW: number;
  defaultH: number;
  defaultHeightM: number;
  fillHex: string;
  strokeHex: string;
  rgb: [number, number, number, number];
  lineRgb: [number, number, number, number];
  complianceNote: string;
}

export const SQM_PER_ACRE = 4046.86;
/** Inner buildable yard spans 84% width x 80% depth (~67.2% of total plot), leaving outer perimeter for 33% green buffer + 9m fire loop. */
export const YARD_W_RATIO = 0.84;
export const YARD_D_RATIO = 0.80;

export const SVG_PARCEL = { x: 38, y: 42, w: 744, h: 362 };
export const SVG_FIRE_LOOP = { x: 70, y: 74, w: 680, h: 298 };
export const SVG_YARD = { x: 84, y: 96, w: 652, h: 266 };

export const BLOCK_CATALOG: Record<BlueprintBlockKind, BlueprintCatalogItem> = {
  shed: {
    kind: "shed",
    title: "PEB Production Shed",
    shortLabel: "+ PEB Shed",
    layer: "production",
    defaultW: 0.40,
    defaultH: 0.44,
    defaultHeightM: 12.0,
    fillHex: "#ece6fb",
    strokeHex: "#5a3fc0",
    rgb: [90, 63, 192, 235],
    lineRgb: [236, 230, 251, 255],
    complianceNote: "DIHS Factory Plan & NBC Group-G Industrial bay setback compliant",
  },
  solar: {
    kind: "solar",
    title: "Solar PV Array",
    shortLabel: "+ Solar PV",
    layer: "production",
    defaultW: 0.30,
    defaultH: 0.28,
    defaultHeightM: 2.2,
    fillHex: "#2c2463",
    strokeHex: "#ffb31a",
    rgb: [44, 36, 99, 248],
    lineRgb: [255, 179, 26, 255],
    complianceNote: "MPERC Net-Metering / Green Energy Open Access (places on shed roof or open yard)",
  },
  warehouse: {
    kind: "warehouse",
    title: "Grade-A Warehouse / Cold Store",
    shortLabel: "+ Warehouse",
    layer: "logistics",
    defaultW: 0.32,
    defaultH: 0.36,
    defaultHeightM: 13.5,
    fillHex: "#e6eaf8",
    strokeHex: "#2563eb",
    rgb: [37, 99, 235, 225],
    lineRgb: [255, 253, 249, 245],
    complianceNote: "FM2 superflat floor / 6-tier high-bay racking or 2-8°C cold room",
  },
  etp: {
    kind: "etp",
    title: "ETP / ZLD Recovery Plant",
    shortLabel: "+ ETP / ZLD",
    layer: "green",
    defaultW: 0.24,
    defaultH: 0.26,
    defaultHeightM: 6.5,
    fillHex: "#dcf3e8",
    strokeHex: "#0a7449",
    rgb: [22, 163, 74, 235],
    lineRgb: [255, 253, 249, 245],
    complianceNote: "MPPCB XGN consent + OCEMS effluent monitoring telemetry point",
  },
  substation: {
    kind: "substation",
    title: "33/11 kV HT Substation & DG",
    shortLabel: "+ HT Sub / DG",
    layer: "production",
    defaultW: 0.22,
    defaultH: 0.26,
    defaultHeightM: 5.5,
    fillHex: "#fff1d1",
    strokeHex: "#d97706",
    rgb: [255, 179, 26, 240],
    lineRgb: [28, 21, 48, 240],
    complianceNote: "CEIG Bhopal HT clearance + 10m transformer oil-soak setback",
  },
  docks: {
    kind: "docks",
    title: "Truck Apron & Loading Docks",
    shortLabel: "+ Truck Docks",
    layer: "logistics",
    defaultW: 0.52,
    defaultH: 0.18,
    defaultHeightM: 3.8,
    fillHex: "#efe7d9",
    strokeHex: "#7b5fe0",
    rgb: [123, 95, 224, 235],
    lineRgb: [255, 253, 249, 240],
    complianceNote: "18m turning radius apron linking directly to MPIDC service corridor",
  },
  admin: {
    kind: "admin",
    title: "QA Lab & Admin Block",
    shortLabel: "+ QA / Admin",
    layer: "production",
    defaultW: 0.16,
    defaultH: 0.26,
    defaultHeightM: 8.5,
    fillHex: "#fffdf9",
    strokeHex: "#6b6178",
    rgb: [107, 97, 120, 230],
    lineRgb: [255, 253, 249, 255],
    complianceNote: "QC laboratory, DIHS welfare amenities, first-aid room & admin block",
  },
};

export function sectorBayProfile(sector: string): { shedLabel: string; subLabel: string; heightM: number } {
  const s = (sector || "").toLowerCase();
  if (s.includes("pharma")) {
    return { shedLabel: "WHO-GMP Cleanroom & Blister Block", subLabel: "Class C/D HVAC · Isolator Corridor", heightM: 10.5 };
  }
  if (s.includes("auto") || s.includes("ev")) {
    return { shedLabel: "CNC, Stamping & Assembly Bays", subLabel: "10T EOT Crane Span · Heavy Slab", heightM: 12.0 };
  }
  if (s.includes("warehous") || s.includes("logistics")) {
    return { shedLabel: "Grade-A High-Bay Racking Shed", subLabel: "FM2 Superflat Floor · 6-Tier Racks", heightM: 13.5 };
  }
  if (s.includes("box") || s.includes("packag") || s.includes("corrugat")) {
    return { shedLabel: "Corrugation, Printing & Die-Cut Shed", subLabel: "Reel Store + Automated Slotting", heightM: 10.0 };
  }
  return { shedLabel: "PEB Manufacturing & Process Bay", subLabel: "Clear-Span Steel Frame · QA Lab", heightM: 11.5 };
}

export function clampBlock(b: CustomBlueprintBlock): CustomBlueprintBlock {
  const w = Math.min(0.96, Math.max(0.06, Number(b.w) || 0.18));
  const h = Math.min(0.96, Math.max(0.08, Number(b.h) || 0.18));
  const x = Math.min(1 - w, Math.max(0, Number(b.x) || 0));
  const y = Math.min(1 - h, Math.max(0, Number(b.y) || 0));
  const heightM = Math.min(30, Math.max(2, Math.round((Number(b.heightM) || 8) * 10) / 10));
  return {
    ...b,
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
    w: Math.round(w * 1000) / 1000,
    h: Math.round(h * 1000) / 1000,
    heightM,
  };
}

export function createDefaultBlueprint(plant?: BlueprintPlantInput): CustomBlueprintState {
  const sector = plant?.sector || "Manufacturing";
  const bay = sectorBayProfile(sector);
  const snap = plant?.snapshot;
  const poll = snap?.pollution_assessment;
  const zoneInf = snap?.zone_assessment?.infrastructure;
  const noCetp = plant?.cetpStatus ? /no centralized cetp/i.test(plant.cetpStatus) : false;
  const cetpConnected = zoneInf?.cetp_connected ?? poll?.cetp_connection_eligible ?? !noCetp;
  const zldRequired =
    poll?.zld_mandated ??
    (!cetpConnected && (/red|orange/i.test(plant?.cpcb_category || "")));

  const powerKva = Math.round(Math.max(125, (Number(plant?.capex_cr) || 20) * 45 + (Number(plant?.workers) || 120) * 1.5));

  return {
    version: 1,
    gridSnapM: 2,
    blocks: [
      clampBlock({
        id: "blk-shed-1",
        kind: "shed",
        label: bay.shedLabel,
        x: 0.02,
        y: 0.04,
        w: 0.61,
        h: 0.68,
        heightM: bay.heightM,
        notes: bay.subLabel,
      }),
      clampBlock({
        id: "blk-solar-1",
        kind: "solar",
        label: "Rooftop Solar PV Array",
        x: 0.05,
        y: 0.28,
        w: 0.40,
        h: 0.38,
        heightM: 2.2,
      }),
      clampBlock({
        id: "blk-admin-1",
        kind: "admin",
        label: "QA & Admin",
        x: 0.47,
        y: 0.28,
        w: 0.14,
        h: 0.38,
        heightM: 8.5,
      }),
      clampBlock({
        id: "blk-etp-1",
        kind: "etp",
        label: zldRequired ? "Mandatory ZLD + RO" : "CETP Pre-Treatment",
        x: 0.67,
        y: 0.04,
        w: 0.30,
        h: 0.31,
        heightM: 6.5,
      }),
      clampBlock({
        id: "blk-sub-1",
        kind: "substation",
        label: `33/11 kV HT (${powerKva} kVA)`,
        x: 0.67,
        y: 0.40,
        w: 0.30,
        h: 0.32,
        heightM: 5.5,
      }),
      clampBlock({
        id: "blk-docks-1",
        kind: "docks",
        label: "Truck Apron & Loading Docks",
        x: 0.02,
        y: 0.77,
        w: 0.95,
        h: 0.19,
        heightM: 3.8,
      }),
    ],
  };
}

export function resolveBlueprintForPlant(plant?: BlueprintPlantInput): CustomBlueprintState {
  const custom = plant?.snapshot?.custom_blueprint;
  if (custom && Array.isArray(custom.blocks) && custom.blocks.length > 0) {
    return {
      version: 1,
      gridSnapM: typeof custom.gridSnapM === "number" ? custom.gridSnapM : 2,
      updatedAt: custom.updatedAt,
      blocks: custom.blocks.map(clampBlock),
    };
  }
  return createDefaultBlueprint(plant);
}

export interface PlotDimensions {
  acres: number;
  totalSqm: number;
  widthM: number;
  depthM: number;
  yardWidthM: number;
  yardDepthM: number;
  yardSqm: number;
}

export function getPlotDimensions(acresRaw?: number): PlotDimensions {
  const acres = Math.max(0.5, Number(acresRaw) || 3);
  const totalSqm = Math.round(acres * SQM_PER_ACRE);
  const widthM = Math.round(Math.sqrt(totalSqm * 1.48));
  const depthM = Math.max(20, Math.round(totalSqm / widthM));
  const yardWidthM = Math.round(widthM * YARD_W_RATIO);
  const yardDepthM = Math.round(depthM * YARD_D_RATIO);
  const yardSqm = Math.round(yardWidthM * yardDepthM);
  return { acres, totalSqm, widthM, depthM, yardWidthM, yardDepthM, yardSqm };
}

function overlapAreaRatio(inner: CustomBlueprintBlock, outer: CustomBlueprintBlock): number {
  const ix0 = Math.max(inner.x, outer.x);
  const iy0 = Math.max(inner.y, outer.y);
  const ix1 = Math.min(inner.x + inner.w, outer.x + outer.w);
  const iy1 = Math.min(inner.y + inner.h, outer.y + outer.h);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const innerArea = Math.max(1e-6, inner.w * inner.h);
  return inter / innerArea;
}

function rectsOverlap(a: CustomBlueprintBlock, b: CustomBlueprintBlock, eps = 0.008): boolean {
  return !(
    a.x + a.w <= b.x + eps ||
    b.x + b.w <= a.x + eps ||
    a.y + a.h <= b.y + eps ||
    b.y + b.h <= a.y + eps
  );
}

/** Finds whether a block is mounted inside/on a parent shed or warehouse roof. */
export function findRoofHost(block: CustomBlueprintBlock, allBlocks: CustomBlueprintBlock[]): CustomBlueprintBlock | null {
  if (block.kind !== "solar" && block.kind !== "admin") return null;
  for (const cand of allBlocks) {
    if (cand.id === block.id) continue;
    if (cand.kind !== "shed" && cand.kind !== "warehouse") continue;
    if (overlapAreaRatio(block, cand) >= 0.5) return cand;
  }
  return null;
}

export interface BlueprintAnalysis {
  dims: PlotDimensions;
  blockAreaSqm: Record<string, number>;
  rooftopMountedIds: Set<string>;
  mezzanineAdminIds: Set<string>;
  clashIds: Set<string>;
  clashPairs: [string, string][];
  builtGroundSqm: number;
  apronGroundSqm: number;
  greenOpenSqm: number;
  groundCoveragePct: number;
  effectiveGreenPct: number;
  solarSqm: number;
  solarKwp: number;
  powerKva: number;
  solarOffsetPct: number;
  waterKld: number;
  dockBaysCount: number;
  greenCompliant: boolean;
  coverageCompliant: boolean;
  clashFree: boolean;
  score: number;
}

export function analyzeBlueprint(blocks: CustomBlueprintBlock[], plant?: BlueprintPlantInput): BlueprintAnalysis {
  const dims = getPlotDimensions(plant?.acres);
  const capex = Math.max(0.5, Number(plant?.capex_cr) || 20);
  const workers = Math.max(10, Number(plant?.workers) || 120);
  const secL = (plant?.sector || "").toLowerCase();

  const blockAreaSqm: Record<string, number> = {};
  const rooftopMountedIds = new Set<string>();
  const mezzanineAdminIds = new Set<string>();

  for (const b of blocks) {
    blockAreaSqm[b.id] = Math.round(b.w * b.h * dims.yardSqm);
    const host = findRoofHost(b, blocks);
    if (host && b.kind === "solar") rooftopMountedIds.add(b.id);
    if (host && b.kind === "admin") mezzanineAdminIds.add(b.id);
  }

  let builtGroundSqm = 0;
  let apronGroundSqm = 0;
  let solarSqm = 0;
  let dockSqm = 0;

  for (const b of blocks) {
    const area = blockAreaSqm[b.id] ?? 0;
    if (b.kind === "solar") {
      solarSqm += area;
      if (!rooftopMountedIds.has(b.id)) builtGroundSqm += area;
    } else if (b.kind === "docks") {
      dockSqm += area;
      apronGroundSqm += area;
    } else if (b.kind === "admin") {
      if (!mezzanineAdminIds.has(b.id)) builtGroundSqm += area;
    } else {
      builtGroundSqm += area;
    }
  }

  // Clamp ground totals realistically to yard capacity while surfacing over-build.
  const totalImperviousInYard = builtGroundSqm + apronGroundSqm;
  const clampedBuilt = Math.min(dims.yardSqm, builtGroundSqm);
  const perimeterReserveSqm = Math.max(0, dims.totalSqm - dims.yardSqm);
  const unusedYardSqm = Math.max(0, dims.yardSqm - totalImperviousInYard);
  // Green belt consists of outer perimeter green strip (~75% of perimeter buffer; remaining 25% is 9m fire loop) plus unused yard reserve.
  const greenOpenSqm = Math.round(perimeterReserveSqm * 0.78 + unusedYardSqm * 0.65);

  const groundCoveragePct = Math.round((clampedBuilt / dims.totalSqm) * 1000) / 10;
  const effectiveGreenPct = Math.min(72, Math.round((greenOpenSqm / dims.totalSqm) * 1000) / 10);

  // Pairwise ground clash check (ignore nested solar rooftop & mezzanine admin on sheds).
  const clashIds = new Set<string>();
  const clashPairs: [string, string][] = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      const nestedA = rooftopMountedIds.has(a.id) || mezzanineAdminIds.has(a.id);
      const nestedB = rooftopMountedIds.has(b.id) || mezzanineAdminIds.has(b.id);
      if (nestedA || nestedB) continue;
      if (rectsOverlap(a, b)) {
        clashIds.add(a.id);
        clashIds.add(b.id);
        clashPairs.push([a.id, b.id]);
      }
    }
  }

  const powerKva = Math.round(Math.max(125, capex * 45 + workers * 1.5));
  const solarKwp = Math.round(solarSqm * 0.145);
  const solarOffsetPct = Math.min(100, Math.round((solarKwp / Math.max(1, powerKva * 0.8)) * 35));
  const waterKld = secL.includes("pharma") || secL.includes("chem")
    ? Math.round(Math.max(15, capex * 2.2 + workers * 0.12))
    : secL.includes("warehous")
      ? Math.round(Math.max(4, workers * 0.08))
      : Math.round(Math.max(8, capex * 0.9 + workers * 0.08));

  const dockBaysCount = dockSqm > 0 ? Math.max(1, Math.min(12, Math.round(dockSqm / 550))) : 0;

  const greenCompliant = effectiveGreenPct >= 33.0;
  const coverageCompliant = groundCoveragePct <= 60.0;
  const clashFree = clashPairs.length === 0;

  let score = 100;
  if (!greenCompliant) score -= 22;
  if (!coverageCompliant) score -= 18;
  if (!clashFree) score -= Math.min(25, clashPairs.length * 10);
  if (solarKwp < 25) score -= 5;
  score = Math.max(25, Math.min(100, score));

  return {
    dims,
    blockAreaSqm,
    rooftopMountedIds,
    mezzanineAdminIds,
    clashIds,
    clashPairs,
    builtGroundSqm,
    apronGroundSqm,
    greenOpenSqm,
    groundCoveragePct,
    effectiveGreenPct,
    solarSqm,
    solarKwp,
    powerKva,
    solarOffsetPct,
    waterKld,
    dockBaysCount,
    greenCompliant,
    coverageCompliant,
    clashFree,
    score,
  };
}

/** Auto-packs non-rooftop blocks neatly in rows with adaptive scaling so 0 ground overlaps ever occur. */
export function autoArrangeBlueprint(blocks: CustomBlueprintBlock[]): CustomBlueprintBlock[] {
  const ground = blocks.filter((b) => b.kind !== "solar" && b.kind !== "docks");
  const docks = blocks.filter((b) => b.kind === "docks");
  const solars = blocks.filter((b) => b.kind === "solar");

  const gap = 0.025;
  const dockH = docks.length > 0 ? Math.min(0.18, Math.max(0.13, docks[0].h)) : 0;
  const maxBottomY = docks.length > 0 ? 0.96 - dockH - gap : 0.96;
  const availH = Math.max(0.25, maxBottomY - 0.03);

  const sortedGround = [...ground].sort((a, b) => b.w * b.h - a.w * a.h);

  const packWithScale = (scale: number): CustomBlueprintBlock[] | null => {
    let curX = 0.02;
    let curY = 0.03;
    let rowH = 0;
    const out: CustomBlueprintBlock[] = [];
    for (const blk of sortedGround) {
      const w = Math.min(0.94, Math.max(0.08, blk.w * scale));
      const h = Math.min(availH, Math.max(0.10, blk.h * scale));
      if (curX + w > 0.98) {
        curX = 0.02;
        curY += rowH + gap;
        rowH = 0;
      }
      if (curY + h > maxBottomY) return null;
      out.push(clampBlock({ ...blk, x: curX, y: curY, w, h }));
      curX += w + gap;
      rowH = Math.max(rowH, h);
    }
    return out;
  };

  let arranged: CustomBlueprintBlock[] | null = null;
  for (let s = 1.0; s >= 0.4; s -= 0.05) {
    arranged = packWithScale(s);
    if (arranged) break;
  }

  // Fallback equal grid if extreme block count exceeds shelf scales
  if (!arranged) {
    const cols = Math.max(2, Math.ceil(Math.sqrt(sortedGround.length)));
    const rows = Math.max(1, Math.ceil(sortedGround.length / cols));
    const cellW = Math.max(0.08, (0.94 - gap * (cols - 1)) / cols);
    const cellH = Math.max(0.10, (availH - gap * (rows - 1)) / rows);
    arranged = sortedGround.map((blk, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      return clampBlock({
        ...blk,
        x: 0.02 + c * (cellW + gap),
        y: 0.03 + r * (cellH + gap),
        w: cellW,
        h: cellH,
      });
    });
  }

  const primaryShed = arranged.find((b) => b.kind === "shed" || b.kind === "warehouse") ?? null;

  // Place truck docks cleanly side-by-side along bottom edge
  if (docks.length > 0) {
    const dGap = 0.02;
    const totalDockSpan = 0.96 - dGap * (docks.length - 1);
    const sumW = docks.reduce((acc, d) => acc + d.w, 0) || docks.length * 0.4;
    const dockScale = Math.min(1, totalDockSpan / sumW);
    let dockX = 0.02;
    for (const d of docks) {
      const w = Math.max(0.12, d.w * dockScale);
      arranged.push(clampBlock({ ...d, x: dockX, y: 0.96 - dockH, w: Math.min(0.98 - dockX, w), h: dockH }));
      dockX += w + dGap;
    }
  }

  // Mount solar arrays neatly onto the largest shed/warehouse roof
  solars.forEach((s, idx) => {
    if (primaryShed) {
      const sw = Math.min(primaryShed.w * 0.72, Math.max(0.14, s.w));
      const sh = Math.min(primaryShed.h * 0.62, Math.max(0.12, s.h));
      const sx = primaryShed.x + Math.min(Math.max(0.01, primaryShed.w - sw - 0.02), 0.03 + idx * 0.04);
      const sy = primaryShed.y + Math.max(0.02, primaryShed.h - sh - 0.03);
      arranged!.push(clampBlock({ ...s, x: sx, y: sy, w: sw, h: sh }));
    } else {
      arranged!.push(clampBlock({ ...s, x: 0.04 + idx * 0.05, y: 0.06 }));
    }
  });

  return arranged;
}
