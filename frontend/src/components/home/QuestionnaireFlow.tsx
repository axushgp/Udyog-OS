// 5-step industrial project intake flow for UDYOG-OS:
// Location -> Sector pills -> Plant Type -> Capex slider -> Employment estimate.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Building2, Check, Factory, IndianRupee, MapPin, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { QUESTIONNAIRE_SECTORS, resolvePlantTypesForSector } from "../../lib/sectors";
import { cn } from "../../lib/ui";

const ease = [0.16, 1, 0.3, 1] as const;

const LOCATIONS = [
  { id: "Pithampur", label: "Pithampur (Dhar)", note: "Auto, Pharma & DMIC Hub" },
  { id: "Mandideep", label: "Mandideep (Raisen)", note: "Bhopal Industrial Belt" },
  { id: "Bagroda", label: "Bagroda (Bhopal)", note: "MSME & Engineering Park" },
  { id: "Vikram Udyogpuri", label: "Vikram Udyogpuri (Ujjain)", note: "Smart Industrial City" },
  { id: "Malanpur", label: "Malanpur (Bhind)", note: "Gwalior-NCR Corridor" },
  { id: "Mohasa-Babai", label: "Mohasa-Babai (Narmadapuram)", note: "Power & Renewable Park" },
];

const SECTORS = QUESTIONNAIRE_SECTORS;

const EMPLOYMENT_PRESETS = [35, 75, 150, 300, 600, 1000];

const STEPS = [
  { key: "location", label: "Location", icon: MapPin },
  { key: "sector", label: "Sector", icon: Factory },
  { key: "plant", label: "Plant Type", icon: Building2 },
  { key: "capex", label: "Capex", icon: IndianRupee },
  { key: "employment", label: "Employment", icon: Users },
] as const;

export function QuestionnaireFlow({
  onSend,
  busy = false,
  className,
}: {
  onSend: (prompt: string) => void;
  busy?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [location, setLocation] = useState("Pithampur");
  const [customLocation, setCustomLocation] = useState("");
  const [sector, setSector] = useState<string>(SECTORS[0]);
  const availablePlantTypes = resolvePlantTypesForSector(sector);
  const [plantType, setPlantType] = useState<string>(resolvePlantTypesForSector(SECTORS[0])[0].id);
  const [capexCr, setCapexCr] = useState<number>(resolvePlantTypesForSector(SECTORS[0])[0].defaultCapexCr);
  const [employment, setEmployment] = useState<number>(resolvePlantTypesForSector(SECTORS[0])[0].defaultJobs);
  const [editedCapex, setEditedCapex] = useState(false);
  const [editedJobs, setEditedJobs] = useState(false);

  const handleSelectSector = (nextSector: string) => {
    setSector(nextSector);
    const matching = resolvePlantTypesForSector(nextSector);
    const primary = matching[0];
    if (primary) {
      setPlantType(primary.id);
      if (!editedCapex) setCapexCr(primary.defaultCapexCr);
      if (!editedJobs) setEmployment(primary.defaultJobs);
    }
  };

  const handleSelectPlantType = (ptId: string) => {
    setPlantType(ptId);
    const hit = availablePlantTypes.find((p) => p.id === ptId);
    if (hit) {
      if (!editedCapex) setCapexCr(hit.defaultCapexCr);
      if (!editedJobs) setEmployment(hit.defaultJobs);
    }
  };

  const effectiveLocation = customLocation.trim() || location;
  const tier = capexCr >= 100 ? "Mega" : capexCr >= 50 ? "Large" : "MSME";

  const assembledPrompt = `Assess setting up a ${plantType} in the ${sector} sector near ${effectiveLocation}, Madhya Pradesh with INR ${capexCr} Cr capex (${tier} tier) and ~${employment} direct jobs. Please evaluate MPIDC zones, eligible subsidies, clearance timeline, pollution norms, and compile an initial plan.`;

  const next = () => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else if (!busy) onSend(assembledPrompt);
  };

  const back = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  return (
    <section
      aria-label="5-step industrial project intake"
      className={cn(
        "mx-auto w-full max-w-[780px] rounded-[2rem] border border-rule/80 bg-card p-5 shadow-[var(--shadow-float)] sm:p-8",
        className,
      )}
    >
      {/* Progress Stepper */}
      <nav aria-label="Intake steps" className="mb-6 flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, idx) => {
          const Icon = s.icon;
          const active = idx === step;
          const done = idx < step;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setStep(idx)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-brand text-white"
                  : done
                    ? "bg-kept-soft text-kept"
                    : "bg-paper-2/70 text-muted hover:text-ink",
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
              <span>{idx + 1}. {s.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Step Body */}
      <div className="min-h-[230px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease }}
          >
            {step === 0 && (
              <div>
                <h3 className="serif text-2xl text-ink">Where in Madhya Pradesh are you looking to build?</h3>
                <p className="mt-1 text-sm text-muted">Pick a primary MPIDC industrial corridor or enter a custom district.</p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {LOCATIONS.map((loc) => {
                    const selected = !customLocation.trim() && location === loc.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          setLocation(loc.id);
                          setCustomLocation("");
                        }}
                        className={cn(
                          "rounded-2xl border px-4 py-3 text-left transition-colors",
                          selected
                            ? "border-brand bg-wash/60 text-ink"
                            : "border-rule/80 bg-paper/40 text-ink-2 hover:border-brand/40",
                        )}
                      >
                        <p className="text-sm font-semibold">{loc.label}</p>
                        <p className="text-xs text-muted">{loc.note}</p>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="Or type another MP city / district (e.g., Dewas, Satna, Singrauli)"
                  className="mt-3 w-full rounded-xl border border-rule bg-paper/40 px-4 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-brand"
                />
              </div>
            )}

            {step === 1 && (
              <div>
                <h3 className="serif text-2xl text-ink">Which industry sector?</h3>
                <p className="mt-1 text-sm text-muted">Select your primary manufacturing or logistics vertical for policy & CPCB mapping.</p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {SECTORS.map((sec) => {
                    const selected = sector === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => handleSelectSector(sec)}
                        className={cn(
                          "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                          selected
                            ? "border-brand bg-brand text-white"
                            : "border-rule/80 bg-paper/50 text-ink-2 hover:border-brand/40 hover:text-brand",
                        )}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="serif text-2xl text-ink">What type of facility?</h3>
                  <span className="rounded-full bg-wash px-3 py-0.5 text-xs font-semibold text-brand">
                    {sector} archetypes
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  Options adapt dynamically to your chosen sector — driving PEB/cleanroom layout, CPCB ZLD norms, and vendor matching.
                </p>
                <div className="mt-4 grid gap-2.5">
                  {availablePlantTypes.map((pt) => {
                    const selected = plantType === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => handleSelectPlantType(pt.id)}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors",
                          selected
                            ? "border-brand bg-wash/60 text-ink"
                            : "border-rule/80 bg-paper/40 text-ink-2 hover:border-brand/40",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{pt.id}</p>
                          <p className="text-xs text-muted">{pt.desc}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="hidden rounded-full bg-paper-2 px-2 py-0.5 font-mono text-[10.5px] text-ink-2 sm:inline">
                            ~₹{pt.defaultCapexCr} Cr · {pt.defaultJobs} jobs
                          </span>
                          {selected && <Check className="size-4 shrink-0 text-brand" aria-hidden />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h3 className="serif text-2xl text-ink">Estimated Fixed Capex</h3>
                <p className="mt-1 text-sm text-muted">Determines MP MSME Development Policy 2025 &amp; IPP 2025 subsidy slab and clearance fast-track tier.</p>
                <div className="mt-6 rounded-2xl border border-rule/80 bg-paper/50 p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="serif tnum text-4xl text-brand">INR {capexCr} Cr</span>
                    <span className="rounded-full bg-wash px-3 py-1 text-xs font-semibold text-brand">{tier} Tier</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={250}
                    step={1}
                    value={capexCr}
                    onChange={(e) => {
                      setEditedCapex(true);
                      setCapexCr(Number(e.target.value));
                    }}
                    aria-label="Capex in INR Crores"
                    className="mt-5 w-full accent-[var(--color-brand)]"
                  />
                  <div className="mt-2 flex justify-between font-mono text-[11px] text-muted">
                    <span>INR 2 Cr (MSME)</span>
                    <span>INR 50 Cr (Large)</span>
                    <span>INR 100+ Cr (Mega)</span>
                    <span>INR 250 Cr</span>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <h3 className="serif text-2xl text-ink">Projected Direct Employment</h3>
                <p className="mt-1 text-sm text-muted">Unlocks MP domicile skill-training grants and local Panchayat synergy scoring.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {EMPLOYMENT_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setEditedJobs(true);
                        setEmployment(n);
                      }}
                      className={cn(
                        "tnum rounded-full border px-4 py-2 font-mono text-sm font-medium transition-colors",
                        employment === n
                          ? "border-brand bg-brand text-white"
                          : "border-rule/80 bg-paper/50 text-ink-2 hover:border-brand/40",
                      )}
                    >
                      {n} jobs
                    </button>
                  ))}
                </div>
                <div className="mt-5 rounded-2xl border border-rule/80 bg-paper/50 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-brand">
                    <Sparkles className="size-3.5" aria-hidden /> Assembled Brief
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{assembledPrompt}</p>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer Navigation */}
      <footer className="mt-6 flex items-center justify-between border-t border-rule/70 pt-5">
        <button
          type="button"
          onClick={back}
          disabled={step === 0}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-rule px-4 py-2 text-sm font-medium transition-colors",
            step === 0 ? "cursor-not-allowed opacity-40" : "text-ink-2 hover:border-brand/40 hover:text-ink",
          )}
        >
          <ArrowLeft className="size-4" aria-hidden /> Back
        </button>

        <button
          type="button"
          onClick={next}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_16px_-6px_rgb(90_63_192/0.55)] transition-colors hover:bg-brand-2 disabled:opacity-50"
        >
          {step < STEPS.length - 1 ? (
            <>
              Next <ArrowRight className="size-4" aria-hidden />
            </>
          ) : (
            <>
              Launch Assessment <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </button>
      </footer>
    </section>
  );
}
