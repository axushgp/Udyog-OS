import { Command } from "cmdk";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Factory, Layers, Menu as MenuIcon, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { apiUrl, useJSON, type Overview } from "../lib/api";
import { listWorkspaces, type WorkspaceSummary } from "../lib/os";
import { cn } from "../lib/ui";
import { BRAND, WORDMARKS } from "../lib/wordmarks";
import { CORE_ZONES, ZONE_COLORS, parseZonesResponse, type IndustrialZone, type ZoneCategory } from "../lib/zones";

const CATEGORIES: ZoneCategory[] = ["SEZ", "Established MIDC", "Upcoming"];

const OS_APPS = [
  { id: "arbitrage", label: "Site & Arbitrage", note: "3-zone NPV debate, OSRM gravity & 2D Studio", to: "/os?tab=arbitrage" },
  { id: "procurement", label: "Procurement & BOQ", note: "Tavily vendor search, RFQ ledger & quote AI", to: "/os?tab=procurement" },
  { id: "capital", label: "Capital & Bankability", note: "5-bucket CapEx, MP/Central schemes, CMA & Prospectus", to: "/os?tab=capital" },
  { id: "vault", label: "CAF & Document Vault", note: "4-PDF .zip packet, QR dossier & DPI schemas", to: "/os?tab=vault" },
  { id: "ops", label: "Day-2 Ops & Tally", note: "Compliance filings, radar, Hinglish log, Tally & TReDS", to: "/os?tab=ops" },
];

export function ZoneSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [zones, setZones] = useState<IndustrialZone[]>(CORE_ZONES);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const navigate = useNavigate();
  const go = (to: string) => { onOpenChange(false); navigate(to); };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(apiUrl("/api/zones"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((payload) => { if (!cancelled) setZones(parseZonesResponse(payload)); })
      .catch(() => { /* keep CORE_ZONES fallback */ });
    listWorkspaces()
      .then((list) => { if (!cancelled) setWorkspaces(list); })
      .catch(() => { /* backend may be offline */ });
    return () => { cancelled = true; };
  }, [open]);

  const kbd = "inline-grid h-5 min-w-5 place-items-center rounded-md border border-rule bg-card px-1 font-mono text-[10px] text-ink-2 shadow-[0_1px_0_var(--color-rule)]";
  const heading = "[&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:flex [&_[cmdk-group-heading]]:items-center [&_[cmdk-group-heading]]:gap-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-muted";
  const item = "group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-2 transition-colors duration-150 data-[selected=true]:bg-wash data-[selected=true]:text-ink";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 starting:opacity-0" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(660px,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-[1.6rem] border border-rule/80 bg-card/[0.93] shadow-[var(--shadow-float)] outline-none backdrop-blur-2xl backdrop-saturate-150 transition-[opacity,transform,scale] duration-300 ease-[var(--ease-out-expo)] starting:scale-[0.97] starting:opacity-0">
          <Dialog.Title className="sr-only">UDYOG-OS Command Palette</Dialog.Title>
          <Dialog.Description className="sr-only">Switch plant workspaces, open OS apps, find an industrial zone, or navigate pages.</Dialog.Description>
          <Command label="UDYOG-OS Command Palette" className="flex flex-col" loop>
            <div className="flex items-center gap-3 border-b border-rule/80 px-5">
              <Search className="size-[18px] shrink-0 text-brand" aria-hidden />
              <Command.Input autoFocus placeholder="Switch plant, open OS app, or find a zone: Pithampur, Dewas, Arbitrage, Tally" className="h-[3.75rem] min-w-0 flex-1 bg-transparent text-[1.05rem] text-ink outline-none placeholder:text-muted" />
              <button type="button" onClick={() => onOpenChange(false)} className={cn(kbd, "cursor-pointer px-1.5 hover:text-ink")} aria-label="Close">esc</button>
            </div>
            <Command.List className="max-h-[min(56vh,480px)] scroll-py-2 overflow-y-auto overscroll-contain px-2 pb-2">
              <Command.Empty className="px-6 py-12 text-center">
                <span className="serif block text-2xl text-ink">No matching workspace, app, or zone.</span>
                <span className="mt-1 block text-sm text-muted">Try Arbitrage, CAF Vault, Procurement, Tally, Pithampur, or Dewas.</span>
              </Command.Empty>

              {workspaces.length > 0 && (
                <Command.Group heading="Switch Plant Workspace" className={heading}>
                  {workspaces.map((ws) => (
                    <Command.Item
                      key={ws.id}
                      value={`plant workspace ${ws.name} ${ws.sector} ${ws.district}`}
                      onSelect={() => go(`/os?ws=${encodeURIComponent(ws.id)}`)}
                      className={item}
                    >
                      <Factory className="size-3.5 shrink-0 text-brand" aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-medium">{ws.name}</span>
                      <span className="hidden text-xs text-muted sm:inline">{ws.district} · {ws.sector}</span>
                      <span className="tnum text-[11px] font-mono text-muted">₹{ws.capex_cr} Cr</span>
                      <span className={cn(kbd, "opacity-0 transition-opacity group-data-[selected=true]:opacity-100")} aria-hidden>↵</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group heading="Open OS Apps" className={heading}>
                {OS_APPS.map((app) => (
                  <Command.Item
                    key={app.id}
                    value={`os app ${app.label} ${app.note}`}
                    onSelect={() => go(app.to)}
                    className={item}
                  >
                    <Layers className="size-3.5 shrink-0 text-kept" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{app.label}</span>
                    <span className="hidden max-w-[240px] truncate text-xs text-muted sm:inline">{app.note}</span>
                    <span className={cn(kbd, "opacity-0 transition-opacity group-data-[selected=true]:opacity-100")} aria-hidden>↵</span>
                  </Command.Item>
                ))}
              </Command.Group>

              {CATEGORIES.map((cat) => {
                const groupZones = zones.filter((z) => z.category === cat);
                if (!groupZones.length) return null;
                return (
                  <Command.Group key={cat} heading={`Find an Industrial Zone · ${cat}`} className={heading}>
                    {groupZones.map((z) => (
                      <Command.Item key={z.id} value={`zone ${z.name} ${z.district} ${z.dominantSector} ${z.category}`} onSelect={() => go(`/map?zone=${encodeURIComponent(z.id)}`)} className={item}>
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: ZONE_COLORS[z.category] }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-medium">{z.name}</span>
                        <span className="hidden text-xs text-muted sm:inline">{z.district}</span>
                        <span className="tnum text-[11px] font-mono text-muted">{z.availableArea}</span>
                        <span className={cn(kbd, "opacity-0 transition-opacity group-data-[selected=true]:opacity-100")} aria-hidden>↵</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                );
              })}

              <Command.Group heading="Navigate Pages" className={heading}>
                {nav.map((n) => (
                  <Command.Item key={n.to} value={`page ${n.label} ${n.note}`} onSelect={() => go(n.to)} className={item}>
                    <span className="size-2.5 shrink-0 rounded-full bg-brand/30" aria-hidden />
                    <span className="flex-1 font-medium">{n.label}</span>
                    <span className={cn(kbd, "opacity-0 transition-opacity group-data-[selected=true]:opacity-100")} aria-hidden>↵</span>
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-4 border-t border-rule/80 bg-paper-2/40 px-5 py-2.5 text-[11.5px] text-muted">
              <span className="flex items-center gap-1.5"><kbd className={kbd}>↑</kbd><kbd className={kbd}>↓</kbd> move</span>
              <span className="flex items-center gap-1.5"><kbd className={kbd}>↵</kbd> open</span>
              <span className="hidden items-center gap-1.5 sm:flex"><kbd className={kbd}>esc</kbd> close</span>
              <span className="ml-auto hidden items-center gap-3 sm:flex">
                {CATEGORIES.map((c) => (
                  <span key={c} className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[c] }} aria-hidden />
                    {c === "Established MIDC" ? "MIDC" : c}
                  </span>
                ))}
              </span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const nav = [
  { to: "/", label: "Ask", end: true, note: "Site selection, MPIPP subsidies, clearances & DPR" },
  { to: "/os", label: "OS Desk", note: "Persistent plants, Arbitrage Lab, CAF ZIP, RFQs & Day-2 Ops" },
  { to: "/map", label: "Map", note: "MP industrial zones, SEZs, land rates & CETP status" },
  { to: "/zones", label: "Zones", note: "Explore Indore–Malwa & MP industrial clusters" },
  { to: "/how-it-works", label: "How it works", note: "How UDYOG-OS verifies policy & zone intelligence" },
];

const HOME_TITLE = document.title;
const ease = [0.16, 1, 0.3, 1] as const;

/** The UDYOG-OS wordmark. With `cycle` it alternates cleanly between English and Devanagari. */
export function Wordmark({ className, cycle }: { className?: string; cycle?: boolean }) {
  const reduce = useReducedMotion();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!cycle || reduce) return;
    const t = setInterval(() => { if (!document.hidden) setTurn((n) => n + 1); }, 4200);
    return () => clearInterval(t);
  }, [cycle, reduce]);
  const marks = cycle ? WORDMARKS : WORDMARKS.slice(0, 1);
  const shown = marks[turn % marks.length];
  return (
    <span role="img" aria-label={BRAND.name} className={cn("inline-flex items-center gap-2 font-bold tracking-[-0.03em] text-ink", className)}>
      <span className="inline-grid size-7 place-items-center rounded-lg bg-brand text-[11px] font-bold tracking-tight text-paper">UO</span>
      <span className="display text-[1.2rem] leading-none">{shown.label}</span>
    </span>
  );
}

/** The desktop links: the current page sits in a violet pill that slides between links, and a soft one follows the pointer. */
function NavLinks() {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="relative flex items-center" onPointerLeave={() => setHover(null)}>
      {nav.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onPointerEnter={() => setHover(n.to)}
          className={({ isActive }) => cn("relative whitespace-nowrap rounded-full px-3.5 py-2 text-[14.5px] font-medium transition-colors duration-300",
            isActive ? "text-paper" : "text-ink-2 hover:text-ink")}>
          {({ isActive }) => (
            <>
              {hover === n.to && !isActive && (
                <motion.span layoutId="nav-hover" className="absolute inset-0 rounded-full bg-ink/[0.06]" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} />
              )}
              {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-brand shadow-[0_6px_16px_-8px_var(--color-brand)]" transition={{ type: "spring", bounce: 0.18, duration: 0.55 }} />}
              <span className="relative">{n.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </div>
  );
}

/** Phones: one Menu button opens a full-screen sheet with big links and search. */
function MobileMenu({ open, onOpenChange, onSearch }: { open: boolean; onOpenChange: (v: boolean) => void; onSearch: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="flex h-10 items-center gap-2 rounded-full bg-brand pl-4 pr-3.5 text-sm font-medium text-paper shadow-[0_6px_16px_-8px_var(--color-brand)] transition active:scale-95">
        Menu<MenuIcon className="size-4" aria-hidden />
      </Dialog.Trigger>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Content forceMount aria-describedby={undefined} className="fixed inset-0 z-50 outline-none">
              <motion.div className="absolute inset-0 flex flex-col overflow-y-auto bg-paper px-5 pb-8 pt-4"
                initial={{ clipPath: "circle(0% at 84% 6%)" }} animate={{ clipPath: "circle(150% at 84% 6%)" }}
                exit={{ clipPath: "circle(0% at 84% 6%)", transition: { duration: 0.38, ease: [0.7, 0, 0.84, 0] } }}
                transition={{ duration: 0.6, ease }}>
                <div className="flex h-12 items-center justify-between">
                  <Dialog.Title><Wordmark className="h-8 text-ink" /></Dialog.Title>
                  <Dialog.Close className="grid size-10 place-items-center rounded-full border border-rule bg-card text-ink" aria-label="Close menu"><X className="size-4" /></Dialog.Close>
                </div>
                <nav className="mt-10 flex-1" aria-label="Main">
                  {nav.map((n, i) => (
                    <motion.div key={n.to} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
                      transition={{ duration: 0.6, delay: 0.12 + i * 0.06, ease }}>
                      <NavLink to={n.to} end={n.end} onClick={() => onOpenChange(false)}
                        className={({ isActive }) => cn("group flex items-baseline justify-between gap-4 border-b border-rule py-5", isActive ? "text-brand" : "text-ink")}>
                        <span>
                          <span className="display block text-[2.6rem] leading-none tracking-[-0.03em]">{n.label}</span>
                          <span className="mt-2 block text-sm text-muted">{n.note}</span>
                        </span>
                        <ArrowUpRight className="size-5 shrink-0 text-muted transition-transform group-active:translate-x-0.5" aria-hidden />
                      </NavLink>
                    </motion.div>
                  ))}
                </nav>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.5, delay: 0.4 }}>
                  <button onClick={() => { onOpenChange(false); onSearch(); }} className="flex h-12 w-full items-center gap-2.5 rounded-full border border-rule bg-card px-5 text-[15px] text-muted">
                    <Search className="size-4" aria-hidden />Command palette
                  </button>
                </motion.div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  useEffect(() => { if (pathname === "/") document.title = HOME_TITLE; }, [pathname]);
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 24);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearching((s) => !s); } };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="pointer-events-none sticky top-0 z-40 px-3 pt-2 sm:px-5 sm:pt-3">
        <div className={cn("pointer-events-auto mx-auto flex h-14 items-center gap-2 rounded-full border pl-4 pr-2 transition-[max-width,background-color,border-color,box-shadow] duration-700 ease-[var(--ease-out-expo)] sm:pl-5",
          scrolled ? "glass max-w-5xl border-rule/70 shadow-[var(--shadow-soft)]" : "max-w-7xl border-transparent")}>
          <NavLink to="/" className="group flex shrink-0 items-center rounded-lg" aria-label="UDYOG-OS home">
            <Wordmark cycle className="h-[30px] text-ink transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-rotate-1 sm:h-8" />
          </NavLink>
          <nav className="mx-auto hidden md:block" aria-label="Main"><NavLinks /></nav>
          <div className="ml-auto flex items-center gap-1.5 md:ml-0">
            <button onClick={() => setSearching(true)} aria-label="Open UDYOG-OS command palette"
              className="group flex size-10 items-center justify-center gap-2 rounded-full text-sm text-muted transition hover:bg-ink/[0.06] hover:text-ink lg:w-auto lg:border lg:border-rule/80 lg:bg-card/70 lg:pl-3.5 lg:pr-2">
              <Search className="size-4" aria-hidden /><span className="hidden lg:inline">OS &amp; Zones</span>
              <kbd className="hidden rounded-md border border-rule bg-paper px-1.5 py-0.5 font-sans text-[11px] text-muted lg:inline">⌘K</kbd>
            </button>
            <div className="md:hidden"><MobileMenu open={menu} onOpenChange={setMenu} onSearch={() => setSearching(true)} /></div>
          </div>
        </div>
      </header>
      <Outlet />
      <ZoneSearch open={searching} onOpenChange={setSearching} />
      <ScrollRestoration />
    </div>
  );
}

export function Footer({ asOf }: { asOf?: string; searches?: number }) {
  const { data } = useJSON<Overview>("/api/overview");
  asOf ??= data?.totals.as_of;
  const link = "underline-offset-4 transition hover:text-ink hover:underline";
  return (
    <footer className="mt-32 border-t border-rule">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 text-sm text-muted sm:px-6 md:flex-row md:items-start md:justify-between">
        <div>
          <NavLink to="/" className="inline-flex items-center gap-2.5 text-ink">
            <Wordmark className="h-10 text-ink" />
          </NavLink>
          <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            <NavLink className={link} to="/">Ask</NavLink>
            <NavLink className={link} to="/os">OS Desk</NavLink>
            <NavLink className={link} to="/map">Map</NavLink>
            <NavLink className={link} to="/zones">Zones</NavLink>
            <NavLink className={link} to="/how-it-works">How it works</NavLink>
            <a className={link} href={apiUrl("/api/docs")}>JSON API</a>
          </p>
        </div>
        <p className="max-w-3xl leading-relaxed md:text-right">
          {asOf ? `Policy & zone index as of ${asOf}: ` : "Policy & zone intelligence: "}
          MP Industrial Promotion Policy (MPIPP), Invest MP / MPIDC industrial area schedules, Lok Seva Guarantee timelines,
          and MPPCB environmental norms. UDYOG-OS is an independent industrial operating system for manufacturers and warehousing
          operators in Madhya Pradesh.
        </p>
      </div>
    </footer>
  );
}
