// Domain-specific Sector -> Plant Type options & architectural archetypes for UDYOG-OS.

export interface PlantTypeOption {
  id: string;
  desc: string;
  defaultCapexCr: number;
  defaultJobs: number;
  defaultAcres: number;
}

export const QUESTIONNAIRE_SECTORS = [
  "Auto Components & EV",
  "Pharmaceuticals",
  "Food Processing",
  "Textiles & Apparel",
  "Grade-A Warehousing",
  "Electronics & ESDM",
  "Renewable Equipment",
  "Specialty Chemicals",
  "Packaging & Corrugated Boxes",
] as const;

export const SECTOR_PLANT_TYPES: Record<string, PlantTypeOption[]> = {
  "Auto Components & EV": [
    {
      id: "EV Battery Pack & BMS Assembly",
      desc: "Clean-dry cell grading, module welding, thermal management & BMS testing bays",
      defaultCapexCr: 45,
      defaultJobs: 180,
      defaultAcres: 5,
    },
    {
      id: "Precision CNC & Sheet-Metal Stamping",
      desc: "Heavy press shop with EOT crane bay, coil decoil store & metrology lab",
      defaultCapexCr: 22,
      defaultJobs: 110,
      defaultAcres: 3.5,
    },
    {
      id: "Powertrain Forging & Aluminum Casting",
      desc: "High-load HT induction melting, die-casting & heat-treatment furnaces",
      defaultCapexCr: 65,
      defaultJobs: 240,
      defaultAcres: 6,
    },
    {
      id: "EV Power Electronics & Wiring Harness",
      desc: "Static-controlled harness assembly, motor controller HIL & end-of-line test bay",
      defaultCapexCr: 15,
      defaultJobs: 220,
      defaultAcres: 2.5,
    },
  ],
  Pharmaceuticals: [
    {
      id: "OSD Tablet & Capsule Formulation (WHO-GMP)",
      desc: "Classified Class-C/D HVAC cleanrooms, granulation, blister & stability chambers",
      defaultCapexCr: 38,
      defaultJobs: 160,
      defaultAcres: 4.5,
    },
    {
      id: "Sterile Injectable & Vial Lyophilization",
      desc: "Aseptic isolator fill-finish core, WFI utilities & cold-chain finished vault",
      defaultCapexCr: 85,
      defaultJobs: 210,
      defaultAcres: 5,
    },
    {
      id: "API & Bulk Drug Synthesis (ZLD Mandatory)",
      desc: "Multi-stage reactor blocks, solvent recovery tank farm & MEE Zero-Liquid-Discharge",
      defaultCapexCr: 75,
      defaultJobs: 180,
      defaultAcres: 7,
    },
    {
      id: "Pharma Packaging & Cold-Chain Distribution",
      desc: "2–8°C GDP packaging suites, tamper-evident serializing & refrigerated dock bays",
      defaultCapexCr: 20,
      defaultJobs: 150,
      defaultAcres: 4,
    },
  ],
  "Food Processing": [
    {
      id: "Mega Cold Storage & IQF Agro Packhouse",
      desc: "Multi-temperature blast freezing (-20°C), CA chambers & grading/sorting line",
      defaultCapexCr: 18,
      defaultJobs: 90,
      defaultAcres: 4,
    },
    {
      id: "Dairy, UHT Milk & Beverage Aseptic Bottling",
      desc: "Hygienic CIP stainless process hall, boiler utility & anaerobic biogas ETP",
      defaultCapexCr: 32,
      defaultJobs: 130,
      defaultAcres: 4.5,
    },
    {
      id: "Flour, Pulse & Soybean Extrusion Mill",
      desc: "Raw grain silos, pneumatic Buhler milling tower & bulk bagger dispatch bays",
      defaultCapexCr: 14,
      defaultJobs: 75,
      defaultAcres: 3.5,
    },
    {
      id: "Ready-to-Eat Snacks & Spice Extraction",
      desc: "Food-grade extrusion/frying lines, nitrogen-flush packing & FSSC QC laboratory",
      defaultCapexCr: 12,
      defaultJobs: 110,
      defaultAcres: 2.5,
    },
  ],
  "Textiles & Apparel": [
    {
      id: "Apparel Cut-and-Sew Export Unit",
      desc: "Wide daylight sewing floor, CAD cutting tables, finishing & low-effluent Green category",
      defaultCapexCr: 15,
      defaultJobs: 450,
      defaultAcres: 3.5,
    },
    {
      id: "Air-Jet Weaving & Technical Textiles Mill",
      desc: "High-speed loom shed, sizing/warping bay & roof solar for heavy base-load power",
      defaultCapexCr: 55,
      defaultJobs: 220,
      defaultAcres: 6,
    },
    {
      id: "Fabric Dyeing & Mercerizing Plant (ZLD)",
      desc: "High-steam boiler house, RO + MEE ZLD plant & salt recovery under Orange/Red norms",
      defaultCapexCr: 48,
      defaultJobs: 170,
      defaultAcres: 5.5,
    },
    {
      id: "Non-Woven Hygiene & Geotextiles Line",
      desc: "Continuous spunbond/meltblown extrusion tower & jumbo roll automated warehousing",
      defaultCapexCr: 36,
      defaultJobs: 120,
      defaultAcres: 4,
    },
  ],
  "Grade-A Warehousing": [
    {
      id: "Grade-A Ambient E-Commerce Fulfillment Hub",
      desc: "14m clear-height FM2 superflat racking hall, mezzanine sortation & cross-dock apron",
      defaultCapexCr: 25,
      defaultJobs: 140,
      defaultAcres: 6,
    },
    {
      id: "Multi-Chamber Cold Chain (-20°C to +4°C)",
      desc: "Insulated PUF freezer/chiller vaults, ammonia compressor room & dock leveler seals",
      defaultCapexCr: 28,
      defaultJobs: 85,
      defaultAcres: 4.5,
    },
    {
      id: "Bonded ICD Container & Rail Cross-Dock Yard",
      desc: "Reach-stacker hardstand container apron, customs exam shed & dual truck gates",
      defaultCapexCr: 42,
      defaultJobs: 110,
      defaultAcres: 8,
    },
    {
      id: "Automated High-Bay ASRS & Pharma GDP Depot",
      desc: "18m narrow-aisle ASRS racking spine, ambient-controlled staging & 100% DG backup",
      defaultCapexCr: 35,
      defaultJobs: 95,
      defaultAcres: 4,
    },
  ],
  "Electronics & ESDM": [
    {
      id: "SMT PCB Fabrication & Box-Build Plant",
      desc: "ESD positive-pressure surface-mount hall, dehumidified reel vault & X-ray QA bay",
      defaultCapexCr: 40,
      defaultJobs: 190,
      defaultAcres: 3,
    },
    {
      id: "Smart Energy Meters & Industrial IoT Unit",
      desc: "Automated calibration racks, firmware burn-in bay & anti-static kitting stores",
      defaultCapexCr: 18,
      defaultJobs: 160,
      defaultAcres: 2,
    },
    {
      id: "Motor Controller & EV Inverter Assembly",
      desc: "Clean-bay power electronics assembly, thermal soak chamber & 11kV clean UPS room",
      defaultCapexCr: 32,
      defaultJobs: 150,
      defaultAcres: 3,
    },
    {
      id: "Semiconductor ATMP / LED Driver Facility",
      desc: "ISO-6/7 vibration-isolated cleanroom, ultra-pure DI water plant & nitrogen yard",
      defaultCapexCr: 120,
      defaultJobs: 320,
      defaultAcres: 6,
    },
  ],
  "Renewable Equipment": [
    {
      id: "Solar PV TOPCon Module Lamination Line",
      desc: "Long-span automated stringer-laminator hall, glass/EVA store & EL flash test bays",
      defaultCapexCr: 75,
      defaultJobs: 240,
      defaultAcres: 6,
    },
    {
      id: "BESS Containerized Battery Storage Factory",
      desc: "BMS integration bays, containerized UL9540 thermal test yard & HV substation",
      defaultCapexCr: 55,
      defaultJobs: 150,
      defaultAcres: 5,
    },
    {
      id: "Wind Turbine Nacelle & Tower Fabrication",
      desc: "Heavy rolling, submerged-arc welding bays, 50T crane girders & blast-paint booth",
      defaultCapexCr: 95,
      defaultJobs: 280,
      defaultAcres: 9,
    },
    {
      id: "DC Fast Charger & Solar Inverter Plant",
      desc: "Sheet-metal enclosure line, power stack assembly & full-load burn-in load bank",
      defaultCapexCr: 22,
      defaultJobs: 130,
      defaultAcres: 3,
    },
  ],
  "Specialty Chemicals": [
    {
      id: "Specialty Resin & Batch Reactor Facility",
      desc: "Flameproof reactor block, separated tank farm dyke, scrubbers & mandatory MEE ZLD",
      defaultCapexCr: 52,
      defaultJobs: 140,
      defaultAcres: 6,
    },
    {
      id: "Paints, Coatings & Industrial Adhesives Unit",
      desc: "High-speed dispersion vessels, pigment warehouse, VOC capture & hazardous waste yard",
      defaultCapexCr: 24,
      defaultJobs: 95,
      defaultAcres: 4,
    },
    {
      id: "Biodegradable & Compostable Polymer Granules",
      desc: "Twin-screw compounding extrusion hall, moisture-free silo farm & QC testing lab",
      defaultCapexCr: 18,
      defaultJobs: 80,
      defaultAcres: 3,
    },
    {
      id: "Agrochemical Formulation & Bottling Unit",
      desc: "Segregated liquid/granular formulation bays, fume scrubbers & HDPE container store",
      defaultCapexCr: 28,
      defaultJobs: 110,
      defaultAcres: 4.5,
    },
  ],
  "Packaging & Corrugated Boxes": [
    {
      id: "Automated 5-Ply / 7-Ply Corrugated Box Plant",
      desc: "Long-span corrugator line, kraft paper reel yard, starch glue kitchen & baler bay",
      defaultCapexCr: 8,
      defaultJobs: 65,
      defaultAcres: 2.5,
    },
    {
      id: "Mono-Carton & Offset Folding Box Unit",
      desc: "Climate-stabilized offset print hall, die-cutting/folder-gluer wing & CTP prepress lab",
      defaultCapexCr: 14,
      defaultJobs: 90,
      defaultAcres: 2.5,
    },
    {
      id: "Rigid Blow-Molded & Injection Packaging",
      desc: "Chilled mold cooling loop, resin silo bays, automated leak-test & palletized store",
      defaultCapexCr: 12,
      defaultJobs: 75,
      defaultAcres: 2,
    },
  ],
};

export function normalizeSectorKey(sector: string): string {
  const s = (sector || "").toLowerCase();
  if (s.includes("pharma") || s.includes("drug")) return "Pharmaceuticals";
  if (s.includes("auto") || s.includes("ev") || s.includes("forging")) return "Auto Components & EV";
  if (s.includes("food") || s.includes("agro") || s.includes("dairy")) return "Food Processing";
  if (s.includes("textile") || s.includes("garment") || s.includes("apparel")) return "Textiles & Apparel";
  if (s.includes("warehous") || s.includes("logistics") || s.includes("3pl") || s.includes("cold")) {
    return "Grade-A Warehousing";
  }
  if (s.includes("electronic") || s.includes("esdm") || s.includes("pcb") || s.includes("semiconductor")) {
    return "Electronics & ESDM";
  }
  if (s.includes("renew") || s.includes("solar") || s.includes("wind") || s.includes("battery")) {
    return "Renewable Equipment";
  }
  if (s.includes("chem") || s.includes("resin") || s.includes("paint") || s.includes("agrochem")) {
    return "Specialty Chemicals";
  }
  if (s.includes("box") || s.includes("packag") || s.includes("corrugat") || s.includes("carton")) {
    return "Packaging & Corrugated Boxes";
  }
  return "Auto Components & EV";
}

export function resolvePlantTypesForSector(sector: string): PlantTypeOption[] {
  const key = normalizeSectorKey(sector);
  return SECTOR_PLANT_TYPES[key] ?? SECTOR_PLANT_TYPES["Auto Components & EV"];
}
