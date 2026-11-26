// Data engines UDYOG-OS uses, in plain words, and a media-query hook.
import { useSyncExternalStore } from "react";
import type { Engine } from "./api";

export const ENGINE: Record<Engine, { name: string; does: string }> = {
  mp_toml: { name: "MP Policy & Zone Store", does: "Verified MPIDC zones, MPIPP 2023-28 subsidies, Lok Seva SLAs, and officer contacts" },
  tavily: { name: "Tavily Live Intel", does: "Enriches dignitary recent activity and regional vendor updates with an 8s fallback" },
  llm: { name: "Groq / Mistral Orchestrator", does: "Routes natural-language manufacturing queries across 13 specialized tools" },
};

/** True when the media query matches; follows changes (for example a rotated phone). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => { const m = matchMedia(query); m.addEventListener("change", notify); return () => m.removeEventListener("change", notify); },
    () => matchMedia(query).matches,
    () => false,
  );
}
