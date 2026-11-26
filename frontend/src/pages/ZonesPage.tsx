import { ArrowRight, Factory, MapPin, MessageCircleQuestion, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Footer } from "../components/Shell";
import { apiUrl } from "../lib/api";
import { cn } from "../lib/ui";
import { useTitle } from "../lib/useTitle";
import {
  CORE_ZONES,
  ZONE_COLORS,
  parseZonesResponse,
  type IndustrialZone,
  type ZoneCategory,
} from "../lib/zones";

const CATEGORIES: ("all" | ZoneCategory)[] = ["all", "SEZ", "Established MIDC", "Upcoming"];

export default function ZonesPage() {
  const [zones, setZones] = useState<IndustrialZone[]>(CORE_ZONES);
  const [category, setCategory] = useState<"all" | ZoneCategory>("all");
  const [query, setQuery] = useState("");
  const [usingFallback, setUsingFallback] = useState(false);

  useTitle("Industrial Zones");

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return zones.filter((z) => {
      if (category !== "all" && z.category !== category) return false;
      if (!q) return true;
      return `${z.name} ${z.district} ${z.dominantSector} ${z.category}`.toLowerCase().includes(q);
    });
  }, [zones, category, query]);

  return (
    <>
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Madhya Pradesh Industrial Clusters</p>
            <h1 className="display mt-2 text-[clamp(2.2rem,5vw,4rem)] leading-[0.98] tracking-[-0.035em] text-ink">
              Industrial Zones Explorer
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-2">
              Compare SEZs, established MPIDC/MIDC estates, and upcoming clusters across the Indore–Malwa belt and Madhya Pradesh
              by dominant sector, available land, scheduled rates, and CETP readiness.
            </p>
          </div>
          <Link to="/map" className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-paper transition hover:bg-brand">
            <MapPin className="size-4" /> View on Map <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="mt-8 flex flex-col gap-4 border-b border-rule pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by zone category">
            {CATEGORIES.map((c) => {
              const active = category === c;
              return (
                <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={active}
                  className={cn("inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition",
                    active ? "bg-brand text-paper" : "bg-paper-2 text-ink-2 hover:text-ink")}>
                  {c !== "all" && <span className="size-2 rounded-full" style={{ backgroundColor: active ? "#fff" : ZONE_COLORS[c] }} aria-hidden />}
                  {c === "all" ? `All (${zones.length})` : c}
                </button>
              );
            })}
          </div>
          <label className="relative flex w-full items-center sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search zone, sector, or district…"
              className="h-10 w-full rounded-full border border-rule bg-card pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:border-brand" />
          </label>
        </div>

        {usingFallback && (
          <p className="mt-5 text-xs text-muted">Showing core Indore–Malwa industrial clusters (standalone mode).</p>
        )}

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {filtered.map((z) => (
            <article key={z.id} className="surface flex flex-col rounded-[28px] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper-2 px-3 py-1 text-xs font-semibold text-ink">
                  <span className="size-2 rounded-full" style={{ backgroundColor: ZONE_COLORS[z.category] }} aria-hidden />
                  {z.category}
                </span>
                <span className="text-xs font-medium text-muted">{z.district} District</span>
              </div>
              <h2 className="headline mt-4 text-[1.55rem] leading-tight text-ink">{z.name}</h2>
              <p className="mt-1.5 text-sm font-medium text-brand">{z.dominantSector}</p>

              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-rule pt-4 text-[13px]">
                <div>
                  <dt className="text-muted">Available area</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-ink">{z.availableArea}</dd>
                </div>
                <div>
                  <dt className="text-muted">Land rate range</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-ink">{z.landRateRange}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-muted">CETP / Utility status</dt>
                  <dd className="mt-0.5 text-ink-2">{z.cetpStatus}</dd>
                </div>
              </dl>

              {z.highlights && z.highlights.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {z.highlights.map((h) => (
                    <li key={h} className="rounded-full bg-paper-2 px-2.5 py-1 text-[11px] text-ink-2">{h}</li>
                  ))}
                </ul>
              )}

              <div className="mt-6 flex flex-wrap gap-2 pt-1">
                <Link to={`/map?zone=${encodeURIComponent(z.id)}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-paper transition hover:brightness-110">
                  <Factory className="size-3.5" /> Inspect on map
                </Link>
                <Link to={`/?q=${encodeURIComponent(`Evaluate ${z.name} (${z.district}) for my manufacturing unit`)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-4 py-2 text-xs font-semibold text-ink transition hover:border-brand">
                  <MessageCircleQuestion className="size-3.5" /> Ask UDYOG-OS
                </Link>
              </div>
            </article>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="surface mt-8 rounded-[28px] p-12 text-center">
            <p className="serif text-2xl text-ink">No matching industrial zones.</p>
            <p className="mt-2 text-sm text-muted">Try clearing the search query or switching back to All categories.</p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
