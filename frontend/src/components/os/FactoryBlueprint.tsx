import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Copy,
  Download,
  Factory,
  Flame,
  Grid3x3,
  LayoutGrid,
  Leaf,
  Loader2,
  Move,
  PencilRuler,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Truck,
  Undo2,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router";
import {
  BLOCK_CATALOG,
  SVG_FIRE_LOOP,
  SVG_PARCEL,
  SVG_YARD,
  analyzeBlueprint,
  autoArrangeBlueprint,
  clampBlock,
  createDefaultBlueprint,
  resolveBlueprintForPlant,
  type BlueprintBlockKind,
  type BlueprintLayer,
  type CustomBlueprintBlock,
  type CustomBlueprintState,
} from "../../lib/blueprint";
import { saveWorkspaceBlueprint, type WorkspaceDetail } from "../../lib/os";
import { cn } from "../../lib/ui";
import { Mono } from "../bits";

interface DragSession {
  mode: "move" | "resize";
  blockId: string;
  startNormX: number;
  startNormY: number;
  orig: CustomBlueprintBlock;
  moved: boolean;
}

const PALETTE_KINDS: BlueprintBlockKind[] = [
  "shed",
  "solar",
  "warehouse",
  "etp",
  "substation",
  "docks",
  "admin",
];

function KindIcon({ kind, className = "size-3" }: { kind: BlueprintBlockKind | "greenbelt" | "fire"; className?: string }) {
  if (kind === "solar") return <Sun className={className} aria-hidden />;
  if (kind === "greenbelt" || kind === "etp") return <Leaf className={className} aria-hidden />;
  if (kind === "substation") return <Zap className={className} aria-hidden />;
  if (kind === "fire") return <Flame className={className} aria-hidden />;
  if (kind === "docks" || kind === "warehouse") return <Truck className={className} aria-hidden />;
  return <Factory className={className} aria-hidden />;
}

export function FactoryBlueprint({
  workspace,
  onWorkspaceUpdated,
}: {
  workspace: WorkspaceDetail;
  onWorkspaceUpdated?: (updated: WorkspaceDetail) => void;
}) {
  const navigate = useNavigate();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);

  const initialBp = useMemo(() => resolveBlueprintForPlant(workspace), [workspace]);

  const [blocks, setBlocks] = useState<CustomBlueprintBlock[]>(initialBp.blocks);
  const [gridSnapM, setGridSnapM] = useState<number>(initialBp.gridSnapM);
  const [history, setHistory] = useState<CustomBlueprintBlock[][]>([]);
  const [editMode, setEditMode] = useState(false);
  const [layer, setLayer] = useState<BlueprintLayer>("all");
  const [selectedId, setSelectedId] = useState<string>(initialBp.blocks[0]?.id ?? "");
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const lastWsIdRef = useRef<string>(workspace.id);

  // Sync local designer state when switching workspaces or receiving an external snapshot update
  useEffect(() => {
    const wsChanged = lastWsIdRef.current !== workspace.id;
    lastWsIdRef.current = workspace.id;
    const resolved = resolveBlueprintForPlant(workspace);
    setBlocks(resolved.blocks);
    setGridSnapM(resolved.gridSnapM);
    if (wsChanged) {
      setHistory([]);
      setSelectedId(resolved.blocks[0]?.id ?? "");
      setSaveNotice(null);
      setSaveError(null);
    }
    setDirty(false);
  }, [workspace.id, workspace.snapshot?.custom_blueprint?.updatedAt]);

  const analysis = useMemo(() => analyzeBlueprint(blocks, workspace), [blocks, workspace]);
  const { dims } = analysis;

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? blocks[0] ?? null,
    [blocks, selectedId],
  );

  const isCustomSaved = Boolean(workspace.snapshot?.custom_blueprint?.blocks?.length);

  const pushHistory = useCallback((snapshot: CustomBlueprintBlock[]) => {
    setHistory((prev) => [...prev.slice(-19), snapshot]);
  }, []);

  const snapNorm = useCallback(
    (normVal: number, spanM: number): number => {
      if (!gridSnapM || gridSnapM <= 0) return normVal;
      const step = gridSnapM / Math.max(10, spanM);
      return Math.round(normVal / step) * step;
    },
    [gridSnapM],
  );

  const clientToNorm = useCallback((clientX: number, clientY: number): { nx: number; ny: number } => {
    const svg = svgRef.current;
    if (!svg) return { nx: 0.5, ny: 0.5 };
    let svgX = 0;
    let svgY = 0;
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const mapped = pt.matrixTransform(ctm.inverse());
      svgX = mapped.x;
      svgY = mapped.y;
    } else {
      const rect = svg.getBoundingClientRect();
      svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * 820;
      svgY = ((clientY - rect.top) / Math.max(1, rect.height)) * 470;
    }
    return {
      nx: (svgX - SVG_YARD.x) / SVG_YARD.w,
      ny: (svgY - SVG_YARD.y) / SVG_YARD.h,
    };
  }, []);

  const handlePointerDownBlock = (
    e: ReactPointerEvent<SVGGElement | SVGRectElement>,
    blk: CustomBlueprintBlock,
    mode: "move" | "resize",
  ) => {
    setSelectedId(blk.id);
    if (!editMode) return;
    e.stopPropagation();
    const { nx, ny } = clientToNorm(e.clientX, e.clientY);
    dragRef.current = {
      mode,
      blockId: blk.id,
      startNormX: nx,
      startNormY: ny,
      orig: { ...blk },
      moved: false,
    };
    setActiveDragId(blk.id);
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* synthetic test events may not hold active pointerId */
    }
  };

  const handlePointerMoveSvg = (e: ReactPointerEvent<SVGSVGElement>) => {
    const session = dragRef.current;
    if (!session || !editMode) return;
    const { nx, ny } = clientToNorm(e.clientX, e.clientY);
    const dx = nx - session.startNormX;
    const dy = ny - session.startNormY;
    if (!session.moved && Math.hypot(dx, dy) < 0.004) return;
    if (!session.moved) {
      pushHistory(blocks);
      session.moved = true;
    }

    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== session.blockId) return b;
        if (session.mode === "move") {
          const nextX = snapNorm(session.orig.x + dx, dims.yardWidthM);
          const nextY = snapNorm(session.orig.y + dy, dims.yardDepthM);
          return clampBlock({ ...b, x: nextX, y: nextY });
        }
        const nextW = snapNorm(Math.max(0.06, session.orig.w + dx), dims.yardWidthM);
        const nextH = snapNorm(Math.max(0.08, session.orig.h + dy), dims.yardDepthM);
        return clampBlock({
          ...b,
          w: Math.min(1 - session.orig.x, nextW),
          h: Math.min(1 - session.orig.y, nextH),
        });
      }),
    );
    setDirty(true);
    setSaveNotice(null);
  };

  const endDrag = () => {
    dragRef.current = null;
    setActiveDragId(null);
  };

  const updateBlock = (id: string, patch: Partial<CustomBlueprintBlock>, recordHistory = true) => {
    if (recordHistory) pushHistory(blocks);
    setBlocks((prev) => prev.map((b) => (b.id === id ? clampBlock({ ...b, ...patch }) : b)));
    setDirty(true);
    setSaveNotice(null);
  };

  const addBlock = (kind: BlueprintBlockKind) => {
    pushHistory(blocks);
    const meta = BLOCK_CATALOG[kind];
    const seq = blocks.filter((b) => b.kind === kind).length + 1;
    const offset = ((blocks.length % 5) * 0.04) % 0.24;
    const newBlk = clampBlock({
      id: `blk-${kind}-${Date.now().toString(36).slice(-4)}${seq}`,
      kind,
      label: seq > 1 ? `${meta.title} #${seq}` : meta.title,
      x: Math.min(0.94 - meta.defaultW, 0.06 + offset),
      y: Math.min(0.92 - meta.defaultH, 0.08 + offset),
      w: meta.defaultW,
      h: meta.defaultH,
      heightM: meta.defaultHeightM,
    });
    setBlocks((prev) => [...prev, newBlk]);
    setSelectedId(newBlk.id);
    setEditMode(true);
    setDirty(true);
    setSaveNotice(null);
  };

  const duplicateSelected = () => {
    if (!selectedBlock) return;
    pushHistory(blocks);
    const copy = clampBlock({
      ...selectedBlock,
      id: `blk-${selectedBlock.kind}-${Date.now().toString(36).slice(-4)}`,
      label: `${selectedBlock.label} (Copy)`,
      x: Math.min(0.96 - selectedBlock.w, selectedBlock.x + 0.04),
      y: Math.min(0.96 - selectedBlock.h, selectedBlock.y + 0.04),
    });
    setBlocks((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    setDirty(true);
    setSaveNotice(null);
  };

  const rotateSelected = () => {
    if (!selectedBlock) return;
    const wMeters = selectedBlock.w * dims.yardWidthM;
    const hMeters = selectedBlock.h * dims.yardDepthM;
    const swappedW = Math.min(0.94, Math.max(0.06, hMeters / Math.max(10, dims.yardWidthM)));
    const swappedH = Math.min(0.94, Math.max(0.08, wMeters / Math.max(10, dims.yardDepthM)));
    updateBlock(selectedBlock.id, { w: swappedW, h: swappedH });
  };

  const deleteSelected = () => {
    if (!selectedBlock || blocks.length <= 1) return;
    pushHistory(blocks);
    const remaining = blocks.filter((b) => b.id !== selectedBlock.id);
    setBlocks(remaining);
    setSelectedId(remaining[0]?.id ?? "");
    setDirty(true);
    setSaveNotice(null);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBlocks(prev);
    if (!prev.some((b) => b.id === selectedId)) setSelectedId(prev[0]?.id ?? "");
    setDirty(true);
    setSaveNotice(null);
  };

  const handleAutoArrange = () => {
    pushHistory(blocks);
    setBlocks((prev) => autoArrangeBlueprint(prev));
    setDirty(true);
    setSaveNotice(null);
  };

  const handleResetDefault = () => {
    pushHistory(blocks);
    const def = createDefaultBlueprint(workspace);
    setBlocks(def.blocks);
    setSelectedId(def.blocks[0]?.id ?? "");
    setDirty(true);
    setSaveNotice(null);
  };

  const persistLayout = async (): Promise<boolean> => {
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      const payload: CustomBlueprintState = { version: 1, gridSnapM, blocks };
      const updated = await saveWorkspaceBlueprint(workspace.id, payload);
      onWorkspaceUpdated?.(updated);
      setDirty(false);
      setSaveNotice("Custom layout saved to workspace & synced with 3D Map Twin.");
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save custom factory layout.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openTwinOnMap = async () => {
    if (dirty && !saving) {
      await persistLayout();
    }
    navigate(`/map?zone=${encodeURIComponent(workspace.zone_id)}&ws=${encodeURIComponent(workspace.id)}&twin=1`);
  };

  const downloadSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${workspace.id}_factory_blueprint.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Render order: ground buildings first, docks next, mezzanine admin & solar PV on top
  const sortedRenderBlocks = useMemo(() => {
    const rank = (k: BlueprintBlockKind) => (k === "solar" ? 3 : k === "admin" ? 2 : 1);
    return [...blocks].sort((a, b) => rank(a.kind) - rank(b.kind));
  }, [blocks]);

  const opacityFor = (blockLayer: Exclude<BlueprintLayer, "all">) =>
    layer === "all" || layer === blockLayer ? 1 : 0.2;

  const cycleSnap = () => {
    setGridSnapM((prev) => (prev === 2 ? 5 : prev === 5 ? 0 : 2));
  };

  return (
    <section className="surface overflow-hidden rounded-[1.5rem]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-rule/80 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <Factory className="size-3.5" aria-hidden /> {analysis.archetypeTitle}
            </p>
            {workspace.plant_type && (
              <span className="rounded-full bg-wash px-2.5 py-0.5 text-[10.5px] font-semibold text-brand">
                {workspace.plant_type}
              </span>
            )}
            {isCustomSaved && !dirty && (
              <span className="rounded-full bg-kept-soft px-2 py-0.5 text-[10.5px] font-semibold text-kept">
                Custom Layout Active
              </span>
            )}
            {dirty && (
              <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[10.5px] font-semibold text-amber">
                Unsaved Edits
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Scaled {dims.acres} acres ({dims.totalSqm.toLocaleString("en-IN")} sq.m · {dims.widthM}m × {dims.depthM}m) ·{" "}
            {blocks.length} blocks · {analysis.solarKwp} kWp Solar · {analysis.powerKva} kVA ·{" "}
            {analysis.dockBaysCount} docks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap gap-1 rounded-full border border-rule bg-paper/70 p-1"
            role="group"
            aria-label="Blueprint layer filter"
          >
            {(
              [
                { id: "all", label: "All Layers" },
                { id: "production", label: "Shed & Solar" },
                { id: "green", label: "33% Green & ETP" },
                { id: "logistics", label: "Fire & Docks" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayer(item.id)}
                aria-pressed={layer === item.id}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  layer === item.id ? "bg-brand text-white" : "text-ink-2 hover:text-ink",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={editMode}
            onClick={() => setEditMode((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
              editMode
                ? "border-kept bg-kept text-white shadow-sm"
                : "border-brand/40 bg-wash text-brand hover:bg-brand hover:text-white",
            )}
          >
            <PencilRuler className="size-3.5" aria-hidden />
            {editMode ? "Design Studio: ON" : "Customize Factory"}
          </button>

          <button
            type="button"
            onClick={() => void openTwinOnMap()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-2 disabled:opacity-60"
          >
            <Box className="size-3.5" aria-hidden /> View 3D Twin on Map
          </button>

          <button
            type="button"
            onClick={downloadSvg}
            className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-3 py-1.5 text-xs font-semibold text-ink-2 transition hover:border-brand hover:text-brand"
          >
            <Download className="size-3.5" aria-hidden /> Export SVG
          </button>
        </div>
      </header>

      <div className="space-y-4 p-4 sm:p-6">
        {/* Live MPPCB & Engineering Compliance Strip */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div
            className={cn(
              "rounded-xl border px-3 py-2",
              analysis.greenCompliant ? "border-kept/35 bg-kept-soft/35" : "border-broken/40 bg-broken-soft/50",
            )}
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">MPPCB Green Belt (≥33%)</p>
            <p className={cn("tnum mt-0.5 font-mono text-sm font-bold", analysis.greenCompliant ? "text-kept" : "text-broken")}>
              {analysis.effectiveGreenPct}% · {analysis.greenOpenSqm.toLocaleString("en-IN")} sq.m
            </p>
          </div>

          <div
            className={cn(
              "rounded-xl border px-3 py-2",
              analysis.coverageCompliant ? "border-rule bg-paper/60" : "border-broken/40 bg-broken-soft/50",
            )}
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Ground Coverage (≤60%)</p>
            <p className={cn("tnum mt-0.5 font-mono text-sm font-bold", analysis.coverageCompliant ? "text-ink" : "text-broken")}>
              {analysis.groundCoveragePct}% · {analysis.builtGroundSqm.toLocaleString("en-IN")} sq.m
            </p>
          </div>

          <div className="rounded-xl border border-rule bg-paper/60 px-3 py-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Captive Solar Yield</p>
            <p className="tnum mt-0.5 font-mono text-sm font-bold text-brand">
              {analysis.solarKwp} kWp · ~{analysis.solarOffsetPct}% offset
            </p>
          </div>

          <div
            className={cn(
              "rounded-xl border px-3 py-2",
              analysis.clashFree ? "border-rule bg-paper/60" : "border-broken/40 bg-broken-soft/50",
            )}
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">9m Fire Loop &amp; Clash</p>
            <p className={cn("tnum mt-0.5 font-mono text-sm font-bold", analysis.clashFree ? "text-kept" : "text-broken")}>
              {analysis.clashFree
                ? `Clear · Layout ${analysis.score}/100`
                : `${analysis.clashPairs.length} Overlap(s) · ${analysis.score}/100`}
            </p>
          </div>
        </div>

        {/* Interactive Design Toolbar (visible in Customize Factory mode) */}
        {editMode && (
          <div className="space-y-2.5 rounded-2xl border border-brand/25 bg-wash/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-brand">
                  <Move className="size-3.5" aria-hidden /> Add Module:
                </span>
                {PALETTE_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addBlock(kind)}
                    className="rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:border-brand hover:text-brand"
                  >
                    {BLOCK_CATALOG[kind].shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={cycleSnap}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand hover:text-brand"
                >
                  <Grid3x3 className="size-3" aria-hidden />
                  {gridSnapM > 0 ? `Snap ${gridSnapM}m` : "Free Move"}
                </button>
                <button
                  type="button"
                  onClick={handleAutoArrange}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand hover:text-brand"
                >
                  <Sparkles className="size-3" aria-hidden /> Auto-Pack
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={history.length === 0}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand hover:text-brand disabled:opacity-45"
                >
                  <Undo2 className="size-3" aria-hidden /> Undo
                </button>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-broken hover:text-broken"
                >
                  <RotateCcw className="size-3" aria-hidden /> Reset
                </button>
                <button
                  type="button"
                  onClick={() => void persistLayout()}
                  disabled={saving}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold transition disabled:opacity-60",
                    dirty ? "bg-kept text-white hover:brightness-110" : "border border-kept/40 bg-kept-soft text-kept",
                  )}
                >
                  {saving ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Save className="size-3" aria-hidden />}
                  {saving ? "Saving…" : dirty ? "Save Custom Layout" : "Saved to 3D Twin"}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-ink-2">
              Drag any building on the grid to reposition it, pull the <strong className="text-ink">corner handle</strong> to resize, or edit dimensions &amp; 3D extrusion height below. Place Solar PV over a shed roof for rooftop mount.
            </p>
          </div>
        )}

        {saveNotice && (
          <p className="flex items-center gap-2 rounded-xl bg-kept-soft/75 px-3.5 py-2 text-xs font-medium text-kept" role="status">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
            {saveNotice}
          </p>
        )}
        {saveError && (
          <p className="flex items-center gap-2 rounded-xl bg-broken-soft px-3.5 py-2 text-xs font-medium text-broken" role="alert">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
            {saveError}
          </p>
        )}

        {/* Interactive Scaled Architectural Plot SVG */}
        <div className="overflow-hidden rounded-2xl border border-rule/80 bg-[#fcfaf5] p-2 sm:p-3">
          <svg
            ref={svgRef}
            viewBox="0 0 820 470"
            className={cn("h-auto w-full select-none", editMode && "touch-none")}
            role="img"
            aria-label={`Interactive factory layout designer for ${workspace.name}`}
            onPointerMove={handlePointerMoveSvg}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id="bp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke={editMode ? "#ddd2bf" : "#e8dfd0"} strokeWidth="0.7" />
              </pattern>
              <pattern id="solar-grid" width="14" height="10" patternUnits="userSpaceOnUse">
                <rect width="14" height="10" fill="#2c2463" />
                <path d="M 14 0 L 0 0 0 10" fill="none" stroke="#7b5fe0" strokeWidth="0.8" />
              </pattern>
              {sortedRenderBlocks.map((blk) => {
                const px = SVG_YARD.x + blk.x * SVG_YARD.w;
                const py = SVG_YARD.y + blk.y * SVG_YARD.h;
                const pw = blk.w * SVG_YARD.w;
                const ph = blk.h * SVG_YARD.h;
                return (
                  <clipPath key={`clip-${blk.id}`} id={`clip-${blk.id}`}>
                    <rect x={px + 2} y={py + 2} width={Math.max(4, pw - 4)} height={Math.max(4, ph - 4)} rx="4" />
                  </clipPath>
                );
              })}
            </defs>

            {/* Plot canvas & engineering grid */}
            <rect x="0" y="0" width="820" height="470" rx="14" fill="#fcfaf5" />
            <rect
              x="30"
              y="34"
              width="760"
              height="378"
              rx="10"
              fill="url(#bp-grid)"
              stroke="#1c1530"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />

            {/* Dimension callouts */}
            <text x="410" y="21" textAnchor="middle" fill="#3f3555" fontSize="11" fontFamily="monospace" fontWeight="600">
              PLOT FRONTAGE: {dims.widthM} m ({dims.acres} Acres / {dims.totalSqm.toLocaleString("en-IN")} sq.m)
            </text>
            <text
              x="16"
              y="223"
              textAnchor="middle"
              transform="rotate(-90 16 223)"
              fill="#3f3555"
              fontSize="10.5"
              fontFamily="monospace"
              fontWeight="600"
            >
              DEPTH: {dims.depthM} m
            </text>

            {/* 33% Mandatory MPPCB Green Belt Perimeter */}
            <g style={{ opacity: opacityFor("green") }}>
              <rect
                x={SVG_PARCEL.x}
                y={SVG_PARCEL.y}
                width={SVG_PARCEL.w}
                height={SVG_PARCEL.h}
                rx="8"
                fill={analysis.greenCompliant ? "#dcf3e8" : "#fde8e8"}
                fillOpacity="0.65"
                stroke={analysis.greenCompliant ? "#7cc7a3" : "#c42a17"}
                strokeWidth={1.3}
              />
              {[480, 560, 640, 720, 760].map((cx) => (
                <g key={`t-top-${cx}`}>
                  <circle cx={cx} cy="58" r="9" fill="#0a7449" fillOpacity="0.3" stroke="#0a7449" strokeWidth="1" />
                  <circle cx={cx} cy="58" r="3" fill="#0a7449" />
                </g>
              ))}
              {[72, 160, 260, 560, 660, 745].map((cx) => (
                <g key={`t-bot-${cx}`}>
                  <circle cx={cx} cy="388" r="9" fill="#0a7449" fillOpacity="0.3" stroke="#0a7449" strokeWidth="1" />
                  <circle cx={cx} cy="388" r="3" fill="#0a7449" />
                </g>
              ))}
              <text x="58" y="62" fill={analysis.greenCompliant ? "#0a7449" : "#c42a17"} fontSize="10.5" fontWeight="700">
                {analysis.effectiveGreenPct}% MPPCB GREEN RESERVE ({analysis.greenOpenSqm.toLocaleString("en-IN")} sq.m) + RAINWATER PITS
              </text>
            </g>

            {/* 9m Fire Tender Driveway */}
            <g style={{ opacity: opacityFor("logistics") }}>
              <rect
                x={SVG_FIRE_LOOP.x}
                y={SVG_FIRE_LOOP.y}
                width={SVG_FIRE_LOOP.w}
                height={SVG_FIRE_LOOP.h}
                rx="6"
                fill="#f8f3ea"
                stroke="#d8ccb8"
                strokeWidth="1.4"
              />
              <text x="82" y="89" fill="#6b6178" fontSize="9.5" fontFamily="monospace" fontWeight="600">
                9m FIRE TENDER PERIMETER LOOP · BUILDABLE YARD ({dims.yardWidthM}m × {dims.yardDepthM}m)
              </text>
            </g>

            {/* Buildable Zone Dashed Guide when editing */}
            {editMode && (
              <rect
                x={SVG_YARD.x}
                y={SVG_YARD.y}
                width={SVG_YARD.w}
                height={SVG_YARD.h}
                rx="4"
                fill="none"
                stroke="#5a3fc0"
                strokeOpacity="0.35"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            )}

            {/* User-Customizable & Draggable Blocks */}
            {sortedRenderBlocks.map((blk) => {
              const meta = BLOCK_CATALOG[blk.kind];
              const isSelected = blk.id === selectedBlock?.id;
              const isDragging = blk.id === activeDragId;
              const isClash = analysis.clashIds.has(blk.id);
              const isRooftop = analysis.rooftopMountedIds.has(blk.id);

              const px = SVG_YARD.x + blk.x * SVG_YARD.w;
              const py = SVG_YARD.y + blk.y * SVG_YARD.h;
              const pw = blk.w * SVG_YARD.w;
              const ph = blk.h * SVG_YARD.h;
              const widthM = Math.round(blk.w * dims.yardWidthM);
              const depthM = Math.round(blk.h * dims.yardDepthM);
              const areaSqm = analysis.blockAreaSqm[blk.id] ?? widthM * depthM;

              const zldTint = blk.kind === "etp" && /zld/i.test(blk.label);
              const fillVal =
                blk.kind === "solar"
                  ? "url(#solar-grid)"
                  : zldTint
                    ? "#fbf0d4"
                    : meta.fillHex;
              const strokeVal = isClash
                ? "#c42a17"
                : isSelected
                  ? "#1c1530"
                  : meta.strokeHex;

              const compact = pw < 115 || ph < 52;
              const textColor = blk.kind === "solar" ? "#ffb31a" : "#1c1530";
              const subColor = blk.kind === "solar" ? "#fffdf9" : "#3f3555";

              return (
                <g
                  key={blk.id}
                  data-block-id={blk.id}
                  data-block-kind={blk.kind}
                  style={{
                    opacity: opacityFor(meta.layer),
                    cursor: editMode ? (isDragging ? "grabbing" : "grab") : "pointer",
                  }}
                  onPointerDown={(e) => handlePointerDownBlock(e, blk, "move")}
                >
                  <rect
                    x={px}
                    y={py}
                    width={pw}
                    height={ph}
                    rx="7"
                    fill={fillVal}
                    fillOpacity={blk.kind === "solar" ? 0.96 : 0.92}
                    stroke={strokeVal}
                    strokeWidth={isSelected ? 2.6 : isClash ? 2.2 : 1.4}
                    strokeDasharray={isClash ? "5 3" : undefined}
                  />

                  {/* Structural bay lines for PEB sheds */}
                  {blk.kind === "shed" && pw > 140 && (
                    <>
                      {[0.25, 0.5, 0.75].map((f) => (
                        <line
                          key={f}
                          x1={px + pw * f}
                          y1={py + 2}
                          x2={px + pw * f}
                          y2={py + ph - 2}
                          stroke="#c7b8f0"
                          strokeWidth="1"
                          strokeDasharray="4 4"
                        />
                      ))}
                    </>
                  )}

                  {/* Truck bays accent for docks */}
                  {blk.kind === "docks" && pw > 120 && (
                    <>
                      {[0.08, 0.19, 0.3].map((f) => (
                        <rect
                          key={f}
                          x={px + pw * f}
                          y={py - 5}
                          width={Math.min(34, pw * 0.08)}
                          height="10"
                          rx="3"
                          fill="#5a3fc0"
                        />
                      ))}
                    </>
                  )}

                  {/* Clipped Labels inside block */}
                  <g clipPath={`url(#clip-${blk.id})`} pointerEvents="none">
                    {blk.kind === "solar" && pw > 130 && ph > 55 && (
                      <rect x={px + 8} y={py + ph / 2 - 17} width={pw - 16} height="34" rx="6" fill="#1c1530" fillOpacity="0.86" />
                    )}
                    <text
                      x={blk.kind === "solar" || blk.kind === "admin" || compact ? px + pw / 2 : px + 10}
                      y={blk.kind === "solar" || compact ? py + ph / 2 - 2 : py + 19}
                      textAnchor={blk.kind === "solar" || blk.kind === "admin" || compact ? "middle" : "start"}
                      fill={textColor}
                      fontSize={compact ? "9.5" : "11"}
                      fontWeight="700"
                    >
                      {blk.label}
                    </text>
                    {ph >= 36 && (
                      <text
                        x={blk.kind === "solar" || blk.kind === "admin" || compact ? px + pw / 2 : px + 10}
                        y={blk.kind === "solar" || compact ? py + ph / 2 + 12 : py + 34}
                        textAnchor={blk.kind === "solar" || blk.kind === "admin" || compact ? "middle" : "start"}
                        fill={subColor}
                        fontSize="9"
                        fontFamily="monospace"
                        fontWeight="600"
                      >
                        {widthM}×{depthM}m ({areaSqm.toLocaleString("en-IN")} sq.m) · {blk.heightM}m H
                      </text>
                    )}
                    {isClash && ph >= 48 && (
                      <text x={px + pw - 8} y={py + 15} textAnchor="end" fill="#c42a17" fontSize="8.5" fontWeight="800">
                        OVERLAP
                      </text>
                    )}
                    {isRooftop && !isClash && ph >= 48 && (
                      <text x={px + 8} y={py + 14} fill="#ffb31a" fontSize="8" fontWeight="700">
                        ROOF PV
                      </text>
                    )}
                  </g>

                  {/* SE Corner Resize Grip when selected in Edit Mode */}
                  {editMode && isSelected && (
                    <g
                      data-resize-handle={blk.id}
                      style={{ cursor: "nwse-resize" }}
                      onPointerDown={(e) => handlePointerDownBlock(e, blk, "resize")}
                    >
                      <rect
                        x={px + pw - 13}
                        y={py + ph - 13}
                        width="13"
                        height="13"
                        rx="3"
                        fill="#1c1530"
                        stroke="#fffdf9"
                        strokeWidth="1.5"
                      />
                      <path
                        d={`M ${px + pw - 9} ${py + ph - 4} L ${px + pw - 4} ${py + ph - 9}`}
                        stroke="#ffb31a"
                        strokeWidth="1.5"
                        pointerEvents="none"
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Approach Highway Band */}
            <rect x="30" y="420" width="760" height="32" rx="8" fill="#1c1530" />
            <line x1="50" y1="436" x2="770" y2="436" stroke="#ffb31a" strokeWidth="1.5" strokeDasharray="12 10" />
            <text x="410" y="440" textAnchor="middle" fill="#fffdf9" fontSize="10.5" fontFamily="monospace" fontWeight="700">
              MPIDC APPROACH ROAD &amp; NH CORRIDOR GATE ({workspace.district}, MP)
            </text>
          </svg>
        </div>

        {/* Selected Block Inspector & Live Properties Editor */}
        {selectedBlock && (
          <div className="rounded-2xl border border-rule/80 bg-paper/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-wash px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                  <KindIcon kind={selectedBlock.kind} className="size-3" />
                  Selected Module
                </span>
                {editMode ? (
                  <input
                    type="text"
                    aria-label="Module name"
                    value={selectedBlock.label}
                    onChange={(e) => updateBlock(selectedBlock.id, { label: e.target.value }, false)}
                    className="h-8 rounded-lg border border-rule bg-card px-2.5 text-sm font-semibold text-ink outline-none focus:border-brand"
                  />
                ) : (
                  <h4 className="text-sm font-semibold text-ink">{selectedBlock.label}</h4>
                )}
                <Mono className="tnum rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-ink-2 ring-1 ring-rule">
                  {(analysis.blockAreaSqm[selectedBlock.id] ?? 0).toLocaleString("en-IN")} sq.m ·{" "}
                  {Math.round(selectedBlock.w * dims.yardWidthM)}m × {Math.round(selectedBlock.h * dims.yardDepthM)}m ·{" "}
                  {selectedBlock.heightM}m H
                </Mono>
                {analysis.rooftopMountedIds.has(selectedBlock.id) && (
                  <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[10.5px] font-semibold text-amber">
                    Rooftop Mounted
                  </span>
                )}
                {analysis.clashIds.has(selectedBlock.id) && (
                  <span className="rounded-full bg-broken-soft px-2 py-0.5 text-[10.5px] font-semibold text-broken">
                    Overlaps Adjacent Bay
                  </span>
                )}
              </div>

              {editMode ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={rotateSelected}
                    className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand hover:text-brand"
                  >
                    <RotateCw className="size-3" aria-hidden /> Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={duplicateSelected}
                    className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand hover:text-brand"
                  >
                    <Copy className="size-3" aria-hidden /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    disabled={blocks.length <= 1}
                    className="inline-flex items-center gap-1 rounded-full border border-rule bg-card px-2.5 py-1 text-[11px] font-semibold text-broken hover:border-broken disabled:opacity-40"
                  >
                    <Trash2 className="size-3" aria-hidden /> Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditMode(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  <LayoutGrid className="size-3.5" aria-hidden /> Edit &amp; Move Buildings
                </button>
              )}
            </div>

            {editMode ? (
              <div className="mt-3 grid gap-3 border-t border-rule/70 pt-3 sm:grid-cols-3">
                <label className="block text-[11px] font-medium text-ink-2">
                  Width: <span className="font-mono font-semibold text-ink">{Math.round(selectedBlock.w * dims.yardWidthM)} m</span>
                  <input
                    type="range"
                    min={Math.max(5, Math.round(dims.yardWidthM * 0.06))}
                    max={Math.round(dims.yardWidthM * (1 - selectedBlock.x))}
                    value={Math.round(selectedBlock.w * dims.yardWidthM)}
                    onChange={(e) =>
                      updateBlock(
                        selectedBlock.id,
                        { w: Number(e.target.value) / Math.max(10, dims.yardWidthM) },
                        false,
                      )
                    }
                    className="mt-1 w-full accent-[#5a3fc0]"
                  />
                </label>

                <label className="block text-[11px] font-medium text-ink-2">
                  Depth: <span className="font-mono font-semibold text-ink">{Math.round(selectedBlock.h * dims.yardDepthM)} m</span>
                  <input
                    type="range"
                    min={Math.max(4, Math.round(dims.yardDepthM * 0.08))}
                    max={Math.round(dims.yardDepthM * (1 - selectedBlock.y))}
                    value={Math.round(selectedBlock.h * dims.yardDepthM)}
                    onChange={(e) =>
                      updateBlock(
                        selectedBlock.id,
                        { h: Number(e.target.value) / Math.max(10, dims.yardDepthM) },
                        false,
                      )
                    }
                    className="mt-1 w-full accent-[#5a3fc0]"
                  />
                </label>

                <label className="block text-[11px] font-medium text-ink-2">
                  3D Clear Height: <span className="font-mono font-semibold text-ink">{selectedBlock.heightM} m</span>
                  <input
                    type="range"
                    min={2}
                    max={26}
                    step={0.5}
                    value={selectedBlock.heightM}
                    onChange={(e) => updateBlock(selectedBlock.id, { heightM: Number(e.target.value) }, false)}
                    className="mt-1 w-full accent-[#0a7449]"
                  />
                </label>
              </div>
            ) : (
              <p className="mt-1.5 text-[11.5px] text-kept">
                {BLOCK_CATALOG[selectedBlock.kind].complianceNote}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
