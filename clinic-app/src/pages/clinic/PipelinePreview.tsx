import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronDown, Search, X } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { useDoctor } from "@/app/doctor-context";
import { defaultExaminer, type ExaminerChoice } from "@/shared/doctors";
import { Button, Pill, fieldClass } from "@/components/kit";
import { formatDay, localDay } from "@/lib/dates";
import { hasEnded } from "@/shared/care-engine";
import { digitsOf, looksLikePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { buildScribePlan } from "@/shared/pipelines";
import { describeIdentity, identityAdds, identityFromDetection, speciesFromDetection, type PetIdentity } from "@/shared/profile";
import { drugAllergyAlerts } from "@/shared/safety";
import type { Pet } from "@/shared/schemas";
import type { ScribeSession, ScribeSoapDraft } from "@/shared/scribe";

type NewPet = { name: string; species: Pet["species"]; ownerName: string; ownerPhone: string };

/** Collapsed by default: one line says what is inside, tap to look. */
function Section({ title, summary, tone, defaultOpen, children }: { title: string; summary: ReactNode; tone?: "warn"; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="font-medium">{title}</span>
        <span className={cn("flex items-center gap-2 text-sm", tone === "warn" ? "font-medium text-destructive" : "text-muted-foreground")}>
          {summary}
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="space-y-2 border-t px-4 py-3 text-sm">{children}</div>
    </details>
  );
}

/** One tap to pick an existing patient, or two short fields to add a new one. */
function PatientPicker({
  petId,
  detected,
  onPick,
  np,
  setNp,
}: {
  petId: string | null | undefined;
  detected: ScribeSoapDraft["patient_detection"];
  onPick: (id: string | null) => void;
  np: NewPet;
  setNp: (n: NewPet) => void;
}) {
  const data = useData();
  const { data: pet } = useQuery({ queryKey: ["pet", petId], queryFn: () => data.getPet(petId!), enabled: !!petId });
  const initial = detected.owner_phone && digitsOf(detected.owner_phone).length >= 7 ? detected.owner_phone : detected.pet_name ?? "";
  const [q, setQ] = useState(initial);
  const [showOwner, setShowOwner] = useState(!!np.ownerName);
  const [debounced, setDebounced] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data: matches = [], isFetching } = useQuery({
    queryKey: ["picker", debounced],
    queryFn: () => data.searchPatients(debounced),
    enabled: !petId && debounced.trim().length >= 3,
  });

  if (petId) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-sage-deep bg-sage-soft/25 px-4 py-3">
        <div className="min-w-0">
          <div className="truncate font-medium">{pet?.name ?? "Loading…"}</div>
          <div className="truncate text-xs text-muted-foreground">{[pet?.ownerName, pet?.ownerPhone].filter(Boolean).join(" · ")}</div>
        </div>
        <button type="button" onClick={() => onPick(null)} className="shrink-0 text-sm font-medium underline">Change</button>
      </div>
    );
  }

  const species: Pet["species"][] = ["dog", "cat", "bird", "rabbit", "other"];
  return (
    <div className="space-y-3">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden />
        <input
          className={cn(fieldClass, "pl-9")}
          placeholder="e.g. 0300 1234567 or Bruno"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          inputMode={looksLikePhone(q) ? "tel" : "text"}
          aria-label="Search patients"
        />
      </label>

      {matches.length > 0 && (
        <ul className="space-y-1.5">
          {matches.slice(0, 4).map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => onPick(m.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left transition hover:bg-secondary">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{m.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[m.ownerName, m.ownerPhone].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-sm font-medium text-sage-deep">Use</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!isFetching && debounced.trim().length >= 3 && matches.length === 0 && <p className="text-xs text-muted-foreground">No match. Add them below.</p>}

      <div className="space-y-3 rounded-xl bg-secondary p-3">
        <div className="text-xs font-medium text-muted-foreground">New patient</div>
        <input className={fieldClass} placeholder="e.g. Bruno" aria-label="Pet name" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Species">
          {species.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={np.species === s}
              onClick={() => setNp({ ...np, species: s })}
              className={cn("min-h-10 min-w-[4.5rem] flex-1 rounded-lg border text-sm font-medium capitalize transition", np.species === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}
            >
              {s}
            </button>
          ))}
        </div>
        <input className={fieldClass} placeholder="e.g. 0300 1234567" aria-label="Owner phone" inputMode="tel" autoComplete="tel" value={np.ownerPhone} onChange={(e) => setNp({ ...np, ownerPhone: e.target.value })} />
        {showOwner ? (
          <input className={fieldClass} placeholder="e.g. Ayesha Khan" aria-label="Owner name" value={np.ownerName} onChange={(e) => setNp({ ...np, ownerName: e.target.value })} />
        ) : (
          <button type="button" onClick={() => setShowOwner(true)} className="text-xs font-medium underline">+ Add owner name</button>
        )}
      </div>
    </div>
  );
}

/**
 * The last stop before anything is written. It shows what Save will create, computed by code from the
 * reviewed draft. Nothing is saved until the vet or staff member confirms here.
 */
export function PipelinePreview({
  session,
  draft,
  petId,
  onPickPet,
  onClose,
}: {
  session: ScribeSession;
  draft: ScribeSoapDraft;
  petId: string | null | undefined;
  onPickPet: (id: string | null) => void;
  onClose: () => void;
}) {
  const data = useData();
  const qc = useQueryClient();
  const { role, isAdmin, isDemo } = useClinic();
  const isVet = role === "vet";
  const canAddDoctor = isAdmin && !isDemo;

  const { data: pet } = useQuery({ queryKey: ["pet", petId], queryFn: () => data.getPet(petId!), enabled: !!petId });
  const { data: weights = [] } = useQuery({ queryKey: ["weights", petId], queryFn: () => data.weightSeries(petId!), enabled: !!petId });
  const { data: care = [] } = useQuery({ queryKey: ["care", petId], queryFn: () => data.listCareItems(petId!), enabled: !!petId });
  const activeMedicines = care.filter((c) => c.active && c.type === "medicine" && !hasEnded(c, localDay())).map((c) => c.title);

  const det = draft.patient_detection;
  const doctors = useDoctor();
  const suggested = useMemo(
    () => defaultExaminer({ heard: det.examining_doctor_name, doctors: doctors.doctors, sessionDoctorId: session.doctorId, onDutyId: doctors.doctor?.id, canAdd: canAddDoctor }),
    [det.examining_doctor_name, doctors.doctors, session.doctorId, doctors.doctor?.id, canAddDoctor],
  );
  const [examiner, setExaminer] = useState<ExaminerChoice | null>(null);
  const chosenExaminer = examiner ?? suggested;
  const [np, setNp] = useState<NewPet>({
    name: det.pet_name ?? "",
    species: speciesFromDetection(det),
    ownerName: det.owner_name ?? "",
    ownerPhone: det.owner_phone ?? "",
  });
  const [allergyPick, setAllergyPick] = useState<Record<string, boolean>>({});
  // Everything about the pet that was said, as profile fields. A returning pet only gets what it is missing.
  const heard = useMemo(() => identityFromDetection(det, session.visitDate), [det, session.visitDate]);
  const identity: PetIdentity = useMemo(() => {
    const base = petId ? identityAdds(pet, heard) : { ...heard, owner_name: np.ownerName.trim() || heard.owner_name, owner_phone: np.ownerPhone.trim() || heard.owner_phone };
    return base;
  }, [petId, pet, heard, np.ownerName, np.ownerPhone]);
  const identityLines = describeIdentity(identity);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState("");

  const alertsText = draft.extracted_actions.allergies_or_alerts;
  const allergiesToAdd = isVet ? alertsText.filter((a) => allergyPick[a]) : [];

  const { plan, warnings } = useMemo(
    () => buildScribePlan(draft, { visitDate: session.visitDate, lastWeightKg: weights.at(-1)?.kg, allergiesToAdd, activeMedicines }),
    // allergiesToAdd is derived from allergyPick
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft, session.visitDate, weights, allergyPick, isVet, care],
  );
  const conflicts = drugAllergyAlerts(draft, pet?.allergies ?? []);
  const needsAck = conflicts.length > 0;

  const phoneOk = digitsOf(np.ownerPhone).length >= 7;
  const nameOk = np.name.trim().length > 0;
  const patientOk = !!petId || (nameOk && phoneOk);

  // Say exactly what is missing instead of leaving a dead button.
  const blocker = !patientOk
    ? !nameOk
      ? "Enter the pet's name, or pick a patient above."
      : "Enter the owner's phone number."
    : needsAck && !ack
      ? "Confirm the allergy check to continue."
      : "";

  const save = useMutation({
    mutationFn: async () => {
      // Who examined: a doctor heard in the recording but not yet a profile is added to this clinic first.
      const doctorId =
        chosenExaminer.kind === "doctor" ? chosenExaminer.id : chosenExaminer.kind === "new" ? (await doctors.ensure(chosenExaminer.name)).id : null;
      await data.saveScribeEdits(session.id, draft, petId ?? null, doctorId); // keep the vet's edits as the audit copy
      return data.saveScribeVisit({
        sessionId: session.id,
        visitDate: session.visitDate,
        plan,
        petId: petId ?? undefined,
        newPet: petId ? undefined : { name: np.name.trim(), species: np.species, ownerName: np.ownerName.trim() || undefined, ownerPhone: np.ownerPhone.trim() },
        identity,
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["scribe", session.id] });
      await qc.invalidateQueries({ queryKey: ["scribe-sessions"] });
      await qc.invalidateQueries({ queryKey: ["awaiting-vet"] });
      onClose();
    },
    onError: (e) => setError((e as Error).message),
  });

  const target = petId ? (pet?.name ? `${pet.name}'s record` : "the record") : nameOk ? `a new patient, ${np.name.trim()}` : "a new patient";
  const warnCount = warnings.filter((w) => w.level === "warn").length;

  return (
    <div className="fixed inset-0 z-50 bg-foreground/40 sm:grid sm:place-items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Review before saving"
        className="flex h-full w-full flex-col bg-background sm:h-auto sm:max-h-[92vh] sm:max-w-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">Save this visit</h2>
            <p className="text-xs text-muted-foreground">Dates and schedules are calculated by the app, not by AI.</p>
          </div>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-2 hover:bg-secondary"><X className="size-4" /></button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">1. Who is this for?</h3>
            <PatientPicker petId={petId} detected={det} onPick={onPickPet} np={np} setNp={setNp} />
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">2. Examined by</h3>
            <ExaminerPicker
              value={chosenExaminer}
              onChange={setExaminer}
              heard={det.examining_doctor_name}
              suggested={suggested}
              doctors={doctors.doctors}
            />
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">3. What will be saved</h3>

            {warnCount > 0 || warnings.length > 0 ? (
              <Section title="Please check" tone="warn" summary={`${warnings.length} ${warnings.length === 1 ? "item" : "items"}`} defaultOpen={warnCount > 0}>
                <ul className="space-y-1.5 text-xs">
                  {warnings.map((w, i) => <li key={i}>{w.text}</li>)}
                </ul>
              </Section>
            ) : null}

            {conflicts.length > 0 && (
              <div role="alert" className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="size-4" aria-hidden /> Possible drug allergy conflict</div>
                {conflicts.map((c) => <p key={c.drug + c.allergy}>{c.message}</p>)}
                <label className="flex min-h-10 items-center gap-2 font-medium"><input type="checkbox" className="size-5" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I have checked this</label>
              </div>
            )}

            {identityLines.length > 0 && (
              <Section title={petId ? "Added to the profile" : "New profile"} summary={`${identityLines.length} detail${identityLines.length > 1 ? "s" : ""}`}>
                <ul className="space-y-0.5">{identityLines.map((l) => <li key={l}>{l}</li>)}</ul>
                <p className="text-xs text-muted-foreground">{petId ? "Only blanks are filled. Nothing already on the profile is changed." : "Heard in the consultation. You can edit any of it later."}</p>
              </Section>
            )}

            <Section title="Medicines" summary={plan.medicines.length ? plan.medicines.map((m) => m.name).join(", ") : "None"} defaultOpen={plan.medicines.length > 0}>
              {plan.medicines.map((m) => (
                <div key={m.name} className="flex items-start justify-between gap-2 rounded-lg bg-secondary px-3 py-2">
                  <span><b>{m.name}</b>{m.dose ? ` · ${m.dose}` : ""}<br /><span className="text-xs text-muted-foreground">{m.scheduleText}</span></span>
                  <Pill tone={m.rule.kind === "scheduled" ? "sage" : "neutral"}>{m.rule.kind === "scheduled" ? "Reminders" : "Instruction"}</Pill>
                </div>
              ))}
              {plan.medicines.length === 0 && <p className="text-muted-foreground">No medicines.</p>}
            </Section>

            <Section title="Follow-up" summary={plan.follow_up_on ? formatDay(plan.follow_up_on) : "None"}>
              {plan.follow_up_on ? <p><b>{formatDay(plan.follow_up_on)}</b>{plan.follow_up_reason ? ` · ${plan.follow_up_reason}` : ""}</p> : <p className="text-muted-foreground">No follow-up date.</p>}
            </Section>

            <Section title="Vaccines" summary={plan.vaccines.length ? plan.vaccines.map((v) => v.name).join(", ") : "None"}>
              {plan.vaccines.map((v) => (
                <p key={v.name + (v.given_on ?? "")}><b>{v.name}</b>{v.given_on ? ` given ${formatDay(v.given_on)}` : ""}{v.due_on ? `, next due ${formatDay(v.due_on)}` : ""}</p>
              ))}
              {plan.vaccines.length === 0 && <p className="text-muted-foreground">No vaccines.</p>}
            </Section>

            <Section title="Tests and weight" summary={[plan.tests.length ? `${plan.tests.length} test${plan.tests.length > 1 ? "s" : ""}` : null, plan.weight_kg ? `${plan.weight_kg} kg` : null].filter(Boolean).join(" · ") || "None"}>
              <p>Tests: {plan.tests.length ? plan.tests.map((t) => t.name).join(", ") : <span className="text-muted-foreground">none</span>}</p>
              <p>Weight: {plan.weight_kg ? `${plan.weight_kg} kg` : <span className="text-muted-foreground">not recorded</span>}</p>
            </Section>

            <Section title="What the owner will see" summary={plan.summary.en ? "Written" : "Empty"}>
              <p>{plan.summary.en || <span className="text-muted-foreground">No summary written.</span>}</p>
              {plan.summary.ur && <p dir="rtl">{plan.summary.ur}</p>}
              {plan.summary.home_care_en.length > 0 && <ul className="list-disc pl-5 text-muted-foreground">{plan.summary.home_care_en.map((l) => <li key={l}>{l}</li>)}</ul>}
            </Section>

            {alertsText.length > 0 && (
              <Section title="Allergies mentioned" summary={`${alertsText.length}`}>
                {alertsText.map((a) => (
                  <label key={a} className={cn("flex min-h-9 items-center gap-2", !isVet && "pointer-events-none")}>
                    {isVet && <input type="checkbox" className="size-4" checked={!!allergyPick[a]} onChange={(e) => setAllergyPick({ ...allergyPick, [a]: e.target.checked })} />}
                    {a}
                  </label>
                ))}
                <p className="text-xs text-muted-foreground">{isVet ? "Tick to add to the pet's allergy list. Nothing is added automatically." : "Only a vet can change the allergy list."}</p>
              </Section>
            )}
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        </div>

        <footer className="space-y-2 border-t bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <Pill tone={isVet ? "sage" : "tan"}>{isVet ? "Clinic-verified" : "Awaiting vet"}</Pill>
            {blocker ? <span role="status" className="text-right text-xs text-destructive">{blocker}</span> : <span className="text-right text-xs text-muted-foreground">Saves to {target}</span>}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={save.isPending}>Back</Button>
            <Button className="flex-1" loading={save.isPending} disabled={!!blocker} onClick={() => { setError(""); save.mutate(); }}>
              <Check className="size-4" /> {petId ? "Save visit" : "Create patient and save"}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** "Examined by": the clinic's doctor profiles, plus a doctor heard in the recording who is not a profile yet. */
function ExaminerPicker({
  value,
  onChange,
  heard,
  suggested,
  doctors,
}: {
  value: ExaminerChoice;
  onChange: (v: ExaminerChoice) => void;
  heard?: string;
  suggested: ExaminerChoice;
  doctors: { id: string; name: string }[];
}) {
  const key = value.kind === "doctor" ? value.id : value.kind === "new" ? "__new" : "__none";
  const pick = (k: string) =>
    onChange(k === "__none" ? { kind: "none" } : k === "__new" && suggested.kind === "new" ? suggested : { kind: "doctor", id: k });
  return (
    <div className="space-y-1.5">
      <select aria-label="Examined by" className={fieldClass} value={key} onChange={(e) => pick(e.target.value)}>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>{d.name}</option>
        ))}
        {suggested.kind === "new" && <option value="__new">{suggested.name} (heard in the recording, will be added)</option>}
        <option value="__none">Not recorded</option>
      </select>
      <p className="text-xs text-muted-foreground">
        {heard ? `Heard in the recording: "${heard}".` : "No doctor was named in the recording, so the doctor on duty is used."} The visit is saved under this doctor.
      </p>
    </div>
  );
}
