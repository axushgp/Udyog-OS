// Types for the JSON UDYOG-OS serves via udyogos/web.py.
import { useEffect, useState } from "react";

export interface OverviewTotals {
  zones: number;
  districts: number;
  tools: number;
  clearances: number;
  vendors: number;
  as_of?: string;
}

export interface RawZoneSummary {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  zone_type: string;
  sector_dominant: string;
  available_area_ha: number;
  land_rate_min: number;
  land_rate_max: number;
  cetp: boolean;
  nearest_icd_km: number;
  nearest_icd_name?: string;
  nh_access?: string;
  special_features?: string[];
}

export interface Overview {
  state: string;
  policy_framework: string;
  single_window: string;
  totals: OverviewTotals;
  districts: string[];
  zones: RawZoneSummary[];
  tools: string[];
}

export type Engine = "tavily" | "mp_toml" | "llm";

export interface Search {
  engine: Engine;
  purpose: string;
  search_id: string;
}

const cache = new Map<string, Promise<unknown>>();

export const API_BASE: string = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
export const apiUrl = (path: string) => API_BASE + path;

async function fetchWithColdStartRetry(url: string): Promise<Response> {
  const maxAttempts = API_BASE ? 3 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status < 502 || attempt === maxAttempts - 1) return r;
    } catch (e) {
      lastError = e;
      if (attempt === maxAttempts - 1) throw e;
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed ${url}`);
}

export function fetchJSON<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetchWithColdStartRetry(apiUrl(path))
        .then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${path}`);
          return r.json();
        })
        .catch((e) => {
          cache.delete(path);
          throw e;
        }),
    );
  }
  return cache.get(path) as Promise<T>;
}

export function useJSON<T>(path: string | null): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({
    path: null,
    data: null,
    error: null,
  });
  useEffect(() => {
    if (!path) return;
    let live = true;
    fetchJSON<T>(path)
      .then((data) => live && setState({ path, data, error: null }))
      .catch((e: Error) => live && setState({ path, data: null, error: e.message }));
    return () => {
      live = false;
    };
  }, [path]);
  return state.path === path ? { data: state.data, error: state.error } : { data: null, error: null };
}
