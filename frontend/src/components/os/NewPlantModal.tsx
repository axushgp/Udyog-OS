import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Mic, Sparkles, Square, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createWorkspace, runWorkspaceAnalysis, type WorkspaceDetail } from "../../lib/os";
import { resolvePlantTypesForSector } from "../../lib/sectors";
import { cn } from "../../lib/ui";
import { useHinglishRecorder } from "../../lib/voice";

const HINGLISH_PLANT_SAMPLE = "Bhaiya Dewas mein 3 acre par 5 crore ka corrugated box plant lagana hai, 60 workers";

const SECTORS = [
  "Pharmaceuticals",
  "Auto Components",
  "Packaging & Corrugated Boxes",
  "Food Processing",
  "Textiles & Apparel",
  "Grade-A Warehousing",
  "Electronics & ESDM",
  "Renewable Equipment",
  "Specialty Chemicals",
  "General Manufacturing",
];

const DISTRICTS = ["Dhar", "Dewas", "Indore", "Raisen", "Bhopal", "Ujjain", "Bhind", "Narmadapuram", "Ratlam", "Jabalpur", "Gwalior"];

export function NewPlantModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (ws: WorkspaceDetail) => void;
}) {
  const [name, setName] = useState("");
  const [sector, setSector] = useState("Packaging & Corrugated Boxes");
  const [plantType, setPlantType] = useState(resolvePlantTypesForSector("Packaging & Corrugated Boxes")[0].id);
  const [district, setDistrict] = useState("Dewas");
  const [acres, setAcres] = useState("3");
  const [capexCr, setCapexCr] = useState("5");
  const [workers, setWorkers] = useState("60");
  const [origin, setOrigin] = useState("Ahmedabad");
  const [destination, setDestination] = useState("Delhi NCR");
  const [heardTranscript, setHeardTranscript] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const sectorPlantTypes = resolvePlantTypesForSector(sector);

  const handleSectorChange = (nextSector: string) => {
    setSector(nextSector);
    const nextTypes = resolvePlantTypesForSector(nextSector);
    if (nextTypes[0]) setPlantType(nextTypes[0].id);
  };

  const voice = useHinglishRecorder({
    mode: "setup",
    onResult: (res) => {
      setHeardTranscript(res.transcript || res.extracted?.clean_prompt || null);
      const ex = res.extracted ?? {};
      if (ex.sector && ex.sector_detected !== false) {
        handleSectorChange(ex.sector);
      }
      if (ex.district && ex.location_detected !== false) setDistrict(ex.district);
      if (typeof ex.acres === "number" && ex.acres > 0) setAcres(String(ex.acres));
      if (typeof ex.capex_cr === "number" && ex.capex_cr > 0) setCapexCr(String(ex.capex_cr));
      if (typeof ex.workers === "number" && ex.workers > 0) setWorkers(String(ex.workers));
      if (ex.raw_material_origin) setOrigin(ex.raw_material_origin);
      if (ex.customer_region) setDestination(ex.customer_region);
      if (ex.name) {
        setName(ex.name);
      } else if (ex.sector_detected || ex.location_detected) {
        setName(`${ex.sector ?? sector} Unit — ${ex.district ?? district}`);
      }
    },
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const cleanSector = sector.trim() || "General Manufacturing";
      const cleanPlantType = plantType.trim() || `${cleanSector} Unit`;
      const cleanDistrict = district.trim() || "Dhar";
      const cleanName = name.trim() || `${cleanSector} Unit (${cleanDistrict})`;
      const created = await createWorkspace({
        name: cleanName,
        sector: cleanSector,
        district: cleanDistrict,
        acres: Math.max(0.25, Number(acres) || 3),
        capex_cr: Math.max(0.25, Number(capexCr) || 5),
        workers: Math.max(5, Math.round(Number(workers) || 60)),
        raw_material_origin: origin.trim() || "Mumbai",
        customer_region: destination.trim() || "Delhi NCR",
        plant_type: cleanPlantType,
      });
      let analyzed = created;
      try {
        analyzed = await runWorkspaceAnalysis(created.id);
      } catch {
        /* Workspace was created cleanly; OS Desk allows re-running agents if analysis timed out */
      }
      onCreated(analyzed);
      onOpenChange(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not create plant workspace.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    "mt-1 h-10 w-full rounded-xl border border-rule bg-paper/50 px-3 text-sm text-ink outline-none placeholder:text-muted focus:border-brand";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[3px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(680px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[1.75rem] border border-rule bg-card p-5 shadow-[var(--shadow-float)] outline-none sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-rule/80 pb-4">
            <div>
              <Dialog.Title className="serif text-2xl text-ink">New Plant Workspace</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted">
                Speak a Hinglish brief or enter specs to spin up an end-to-end MP plant dossier.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close modal"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-rule bg-paper text-ink-2 hover:text-ink"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>

          {/* Hinglish Voice Auto-Fill Strip */}
          <div className="mt-4 rounded-2xl border border-brand/25 bg-wash/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">Hinglish Voice Intake</p>
                <p className="mt-0.5 text-xs text-ink-2">
                  Auto-fills district, acres, capex, sector &amp; workers via /api/voice/transcribe.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void voice.startOrStop()}
                  disabled={voice.status === "transcribing"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors",
                    voice.status === "recording"
                      ? "animate-pulse bg-broken text-white"
                      : "bg-brand text-white hover:bg-brand-2 disabled:opacity-50",
                  )}
                >
                  {voice.status === "recording" ? (
                    <>
                      <Square className="size-3 fill-current" aria-hidden /> Stop Recording
                    </>
                  ) : voice.status === "transcribing" ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden /> Extracting…
                    </>
                  ) : (
                    <>
                      <Mic className="size-3.5" aria-hidden /> Speak Hinglish Brief
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void voice.runSample(HINGLISH_PLANT_SAMPLE)}
                  disabled={voice.status !== "idle"}
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-card px-3.5 py-2 text-xs font-semibold text-brand transition-colors hover:bg-wash disabled:opacity-50"
                >
                  <Sparkles className="size-3.5" aria-hidden /> Try Hinglish Voice Sample
                </button>
              </div>
            </div>
            {heardTranscript && (
              <p className="mt-2.5 rounded-xl bg-card/80 px-3 py-2 text-xs text-ink-2">
                <span className="font-semibold text-kept">Parsed Brief:</span> {heardTranscript}
              </p>
            )}
            {voice.error && <p className="mt-2 text-xs text-broken">{voice.error}</p>}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-ink-2 sm:col-span-2">
                Plant / Project Name
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Malwa Corrugated Packaging Unit"
                  className={inputCls}
                />
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Sector
                <input
                  type="text"
                  list="udyog-sectors"
                  required
                  value={sector}
                  onChange={(e) => handleSectorChange(e.target.value)}
                  className={inputCls}
                />
                <datalist id="udyog-sectors">
                  {SECTORS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Facility / Plant Archetype
                <select
                  value={plantType}
                  onChange={(e) => setPlantType(e.target.value)}
                  className={inputCls}
                >
                  {sectorPlantTypes.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.id}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Preferred District (MP)
                <input
                  type="text"
                  list="udyog-districts"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className={inputCls}
                />
                <datalist id="udyog-districts">
                  {DISTRICTS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Land Area (Acres)
                <input
                  type="number"
                  min="0.25"
                  step="0.25"
                  required
                  value={acres}
                  onChange={(e) => setAcres(e.target.value)}
                  className={cn(inputCls, "tnum")}
                />
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Fixed Capex (INR Cr)
                <input
                  type="number"
                  min="0.25"
                  step="0.25"
                  required
                  value={capexCr}
                  onChange={(e) => setCapexCr(e.target.value)}
                  className={cn(inputCls, "tnum")}
                />
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Direct Workers
                <input
                  type="number"
                  min="5"
                  step="5"
                  required
                  value={workers}
                  onChange={(e) => setWorkers(e.target.value)}
                  className={cn(inputCls, "tnum")}
                />
              </label>

              <label className="block text-xs font-medium text-ink-2">
                Inbound Raw Material Origin
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Ankleshwar, Pune, Mumbai…"
                  className={inputCls}
                />
              </label>

              <label className="block text-xs font-medium text-ink-2 sm:col-span-2">
                Customer Destination Region
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="JNPT Mumbai, Delhi NCR, Central India…"
                  className={inputCls}
                />
              </label>
            </div>

            {submitError && (
              <p className="rounded-xl bg-broken-soft px-3.5 py-2.5 text-xs font-medium text-broken" role="alert">
                {submitError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-rule/70 pt-4">
              <Dialog.Close className="rounded-full border border-rule bg-paper px-4 py-2 text-xs font-semibold text-ink-2 hover:text-ink">
                Cancel
              </Dialog.Close>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition hover:bg-brand-2 disabled:opacity-60"
              >
                {submitting && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                {submitting ? "Creating & Running OS Agents…" : "Create Plant & Run Analysis"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
