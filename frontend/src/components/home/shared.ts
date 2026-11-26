// What the home page's pieces share: the example questions, a quiet focus, and the featured zone/office.
import { Building2, Factory, FileCheck2, IndianRupee } from "lucide-react";
import type { OfficeSummary } from "../../lib/api";

export const EXAMPLES = [
  { q: "Best industrial zone near Indore for a ₹15 Cr pharma unit?", topic: "Site selection", icon: Factory },
  { q: "How much MPIPP subsidy can a food processing plant in Dewas claim?", topic: "MPIPP subsidies", icon: IndianRupee },
  { q: "What Lok Seva & MPPCB clearances are needed for Pithampur Sector 3?", topic: "Lok Seva clearances", icon: FileCheck2 },
  { q: "Generate a bank-ready DPR and local contractor list for Sanwer Road", topic: "DPR & vendors", icon: Building2 },
];

/** Focus without scrolling, and only where there's a real keyboard: on a phone it would pop the keyboard over the page. */
export function focusQuietly(el: HTMLElement | null) {
  if (el && matchMedia("(hover: hover) and (pointer: fine)").matches) el.focus({ preventScroll: true });
}

/** Featured record when overview data is present. */
export const featured = (offices: OfficeSummary[]) =>
  offices.find((o) => o.maps === "no_phone" && o.ai === "own" && o.official) ?? offices.find((o) => o.official) ?? offices[0];
