import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useData } from "@/app/providers";
import { useClinic } from "@/app/clinic-context";
import { Button, Card, Field, fieldClass, Pill } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { digitsOf, looksLikePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { ScribeMedication, ScribeSoapDraft, ScribeVaccination } from "@/shared/scribe";
import { isTransientError, useAutoRetry } from "@/hooks/useAutoRetry";
import { drugAllergyAlerts } from "@/shared/safety";
import { isConditionalFollowUp } from "@/shared/pipelines";
import { candidateLabel, classifyMatch, nameSimilarity, petIdentityLine, type GuardResult } from "@/shared/profile";
import type { Pet } from "@/shared/schemas";
import { LocalFallback } from "./LocalFallback";
import { PipelinePreview } from "./PipelinePreview";
import { ScribeSaved } from "./ScribeSaved";
import { mmss } from "./Scribe";
import { MED_COLUMNS } from "@/shared/medicine-columns";
import { NOTE_SECTIONS } from "@/shared/clinical-notes";

const Please = () => <Pill tone="warn">Please check</Pill>;
const num = (v: string) => (v === "" ? undefined : Number(v));
/** Example text inside each empty note box, so the vet sees what belongs there. */
const SOAP_EXAMPLE = {
  subjective: "e.g. Owner reports limping on the right front leg for 3 days.",
  objective: "e.g. Temp 38.6 °C, weight 24.5 kg, pain on elbow flexion.",
  assessment: "e.g. Suspected elbow sprain.",
  plan: "e.g. Meloxicam for 5 days, rest, X-ray, recheck in a week.",
} as const;

export default function ScribeReview() {
  const { sessionId = "" } = useParams();
  const data = useData();
  const qc = useQueryClient();
  const { role } = useClinic();

  const { data: fetched, isLoading } = useQuery({
    queryKey: ["scribe", sessionId],
    queryFn: () => data.getScribeSession(sessionId),
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d) return false;
      if (["uploaded", "processing"].includes(d.status)) return 3000;
      // The note is ready first; the transcript is written a little later. Keep looking for it for a few minutes.
      if (d.status === "ready" && d.draft && d.draft.transcript.length === 0 && d.updatedAt && Date.now() - Date.parse(d.updatedAt) < 4 * 60_000) return 5000;
      return false;
    },
  });

  let session = fetched;
  const [draft, setDraft] = useState<ScribeSoapDraft | null>(null);
  const [petId, setPetId] = useState<string | null | undefined>(undefined);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [previewing, setPreviewing] = useState(false);
  const [autoMatched, setAutoMatched] = useState(false);
  /** Set when the recording's pet does not clearly match a record. The vet decides; nothing is linked or created silently. */
  const [guard, setGuard] = useState<Extract<GuardResult, { kind: "ask" }> | null>(null);
  /** Which sections start open: only the ones that need a decision. Computed once, so typing never collapses a section. */
  const [open0, setOpen0] = useState<ReturnType<typeof attention> | null>(null);
  const touched = useRef(false);
  const matchTried = useRef(false);

  // Load the working copy once the draft is ready (the vet's edits win over the raw AI output).
  useEffect(() => {
    if (session?.status === "ready" && !draft) {
      const d = session.draftEdited ?? session.draft ?? null;
      setDraft(d);
      setPetId(session.petId ?? null);
      if (d) setOpen0(attention(d));
    }
  }, [session, draft]);

  // The transcript can arrive after the note. Add it to the working copy without counting it as an edit.
  useEffect(() => {
    const late = session?.draft?.transcript;
    if (draft && late?.length && draft.transcript.length === 0) setDraft({ ...draft, transcript: late });
  }, [session, draft]);

  // Autosave: every edit is kept a second after you stop typing. No Save edits button.
  useEffect(() => {
    if (!draft || !touched.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      data
        .saveScribeEdits(sessionId, draft, petId ?? null)
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("error"));
    }, 1000);
    return () => clearTimeout(t);
  }, [draft, petId, sessionId, data]);

  // Duplicate guard. Links on its own only when BOTH the owner's phone and the pet's name agree. A second pet
  // for the same owner, or a name that does not match, becomes a question for the vet.
  useEffect(() => {
    if (!draft || petId || matchTried.current) return;
    const det = draft.patient_detection;
    const phone = det.owner_phone && digitsOf(det.owner_phone).length >= 7 ? det.owner_phone : undefined;
    const query = phone ?? det.pet_name;
    if (!query || query.trim().length < 3) return;
    matchTried.current = true;
    data
      .searchPatients(query)
      .then((rows) => {
        const r = classifyMatch({ name: det.pet_name, species: det.species, phone }, rows);
        if (r.kind === "same_pet") {
          setPetId(r.pet.id);
          setAutoMatched(true);
        } else if (r.kind === "ask") setGuard(r);
      })
      .catch(() => undefined);
  }, [draft, petId, data]);

  const retry = useMutation({
    mutationFn: () => data.retryScribeSession(sessionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scribe", sessionId] }),
  });
  // Temporary Google errors (busy, rate limit) retry by themselves: 30 s, 60 s, 120 s, then stop.
  const auto = useAutoRetry(sessionId, session?.error, session?.status === "failed" && !retry.isPending, () => retry.mutate());

  const upd = (fn: (d: ScribeSoapDraft) => ScribeSoapDraft) => {
    touched.current = true;
    setDraft((p) => (p ? fn(p) : p));
  };
  const pickPet = (id: string | null) => {
    touched.current = true;
    setAutoMatched(false);
    setGuard(null);
    setPetId(id);
  };

  if (isLoading) return <PawLoader label="Opening the recording" />;
  if (!session) return <p className="p-6 text-sm text-muted-foreground">Recording not found.</p>;

  // A job has a 135 s budget on the server and always writes a result before it. Nothing for 3 minutes means the platform cut it off.
  const stale =
    session.status === "processing" && !!session.updatedAt && Date.now() - Date.parse(session.updatedAt) > 3 * 60_000;
  if (stale) {
    session = { ...session, status: "failed", error: "The AI took too long and was stopped by the server. Your recording is safe." };
  }

  const back = (
    <Link to="/clinic/scribe" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <ArrowLeft className="size-4" /> Scribe
    </Link>
  );

  if (session.status === "saved") return <ScribeSaved session={session} />;

  if (session.status === "uploaded" || session.status === "processing") {
    return (
      <section className="space-y-4 p-6">
        {back}
        <PawLoader label="Writing your notes" />
        <p className="text-center text-xs text-muted-foreground">This takes a minute or two for a long consultation. You can leave this page; the draft will be waiting.</p>
      </section>
    );
  }

  if (session.status === "failed") {
    return (
      <section className="max-w-xl space-y-4 p-6">
        {back}
        <Card className="space-y-3">
          {isTransientError(session.error) ? (
            <>
              <h1 className="font-semibold">Google's AI is busy right now</h1>
              <p className="text-sm text-muted-foreground">This is temporary and usually clears within a few minutes.</p>
            </>
          ) : (
            <>
              <h1 className="font-semibold">Could not write the notes</h1>
              <p className="text-sm text-muted-foreground">{session.error ?? "Something went wrong."}</p>
            </>
          )}
          {auto.waiting && auto.secondsLeft !== null && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-secondary px-3 py-2 text-sm">
              <span>
                Trying again automatically in <b className="tabular-nums">{mmss(auto.secondsLeft)}</b> (attempt {auto.attempt} of {auto.maxAttempts})
              </span>
              <button type="button" onClick={auto.stop} className="text-xs underline">
                Stop
              </button>
            </div>
          )}
          {isTransientError(session.error) && auto.exhausted && (
            <p className="text-sm text-muted-foreground">Automatic retries are used up. Try again later, or use the local model below.</p>
          )}
          <p className="text-xs text-muted-foreground">The recording is safe. Nothing was saved to any patient record.</p>
          <Button loading={retry.isPending} onClick={() => retry.mutate()}>
            Try again now
          </Button>
          {isTransientError(session.error) && session.error && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Technical details</summary>
              <p className="mt-1 break-words">{session.error}</p>
            </details>
          )}
        </Card>
        <LocalFallback sessionId={sessionId} />
      </section>
    );
  }

  if (!draft) return <PawLoader label="Loading the draft" />;

  const a = draft.extracted_actions;
  const safety = drugAllergyAlerts(draft);

  return (
    <section className="max-w-4xl space-y-5 p-6 pb-28">
      {back}
      <div>
        <h1 className="text-lg font-semibold">Quick check</h1>
        <p className="text-sm text-muted-foreground">
          Written from the recording{session.durationSec ? ` (${mmss(session.durationSec)})` : ""}. Fix only what is marked. Your changes save themselves.
        </p>
      </div>

      {guard && !petId && <GuardPrompt guard={guard} detectedName={draft.patient_detection.pet_name} onPick={(id) => pickPet(id)} onNew={() => setGuard(null)} />}

      <Glance draft={draft} petId={petId} autoMatched={autoMatched} onChangePatient={() => document.getElementById("patient-block")?.setAttribute("open", "")} />

      {safety.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="size-4" aria-hidden /> Possible drug allergy conflict
          </div>
          {safety.map((s) => (
            <p key={s.drug + s.allergy}>{s.message}</p>
          ))}
        </div>
      )}

      {draft.missing_or_unclear_fields.length > 0 && (
        <details className="group rounded-xl bg-warn/25 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-medium">
            <span className="flex items-center gap-2"><AlertTriangle className="size-4" aria-hidden /> {draft.missing_or_unclear_fields.length} notes from the AI</span>
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="list-disc space-y-1 px-4 pb-3 pl-9">
            {draft.missing_or_unclear_fields.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </details>
      )}

      <PatientMatch draft={draft} petId={petId} onPick={pickPet} />

      <Block title="Clinical notes" summary={draft.soap.subjective.slice(0, 70) || "Empty"}>
        {NOTE_SECTIONS.map(({ key: k, label }) => (
          <Field key={k} label={label}>
            <textarea placeholder={SOAP_EXAMPLE[k]} rows={k === "assessment" ? 2 : 3} className={fieldClass} value={draft.soap[k]} onChange={(e) => upd((d) => ({ ...d, soap: { ...d.soap, [k]: e.target.value } }))} />
          </Field>
        ))}
        {!draft.soap.assessment.trim() && <p className="text-xs text-muted-foreground">The vet did not state an assessment. The diagnosis stays empty; the AI does not diagnose.</p>}
      </Block>

      <Block title="Owner summary" summary={draft.visit_summary.what_happened_en.trim() ? "Written" : "Empty, please write one"} defaultOpen={open0?.summary}>
        <Field label="Purpose">
          <input placeholder="e.g. Ear recheck and leg limping" className={fieldClass} value={draft.visit_summary.purpose_one_liner} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, purpose_one_liner: e.target.value } }))} />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="What happened (English)">
            <textarea placeholder={"e.g. Bruno's ear was clean. We started pain relief for his leg."} rows={4} className={fieldClass} value={draft.visit_summary.what_happened_en} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, what_happened_en: e.target.value } }))} />
          </Field>
          <Field label="What happened (اردو)">
            <textarea placeholder="مثال: برونو کے کان کا معائنہ کیا گیا اور وہ صاف تھا۔" dir="rtl" rows={4} className={fieldClass} value={draft.visit_summary.what_happened_ur} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, what_happened_ur: e.target.value } }))} />
          </Field>
          <Field label="Care at home (English)">
            <textarea placeholder="e.g. Rest for 3 days. Give the tablet after food." rows={3} className={fieldClass} value={draft.visit_summary.home_care_en} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, home_care_en: e.target.value } }))} />
          </Field>
          <Field label="Care at home (اردو)">
            <textarea placeholder="مثال: تین دن آرام کروائیں۔ دوا کھانے کے بعد دیں۔" dir="rtl" rows={3} className={fieldClass} value={draft.visit_summary.home_care_ur} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, home_care_ur: e.target.value } }))} />
          </Field>
        </div>
      </Block>

      <Block
        title="Medicines"
        summary={a.medications.map((m) => m.name).filter(Boolean).join(", ") || "None"}
        defaultOpen={open0?.meds}
        action={
          <Button variant="soft" className="min-h-9" onClick={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: [...d.extracted_actions.medications, { name: "", confidence: "medium" }] } }))}>
            <Plus className="size-4" /> Add
          </Button>
        }
      >
        {a.medications.length === 0 && <p className="text-sm text-muted-foreground">No medicines mentioned.</p>}
        {a.medications.length > 0 && <MedicineHeader />}
        {a.medications.map((m, i) => (
          <MedicineRow
            key={i}
            m={m}
            onChange={(n) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: d.extracted_actions.medications.map((x, j) => (j === i ? n : x)) } }))}
            onRemove={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: d.extracted_actions.medications.filter((_, j) => j !== i) } }))}
          />
        ))}
      </Block>

      <Block title="Follow-up" summary={a.follow_up ? (a.follow_up.in_days ? `in ${a.follow_up.in_days} days` : a.follow_up.explicit_date ?? "needs a date") : "None"} defaultOpen={open0?.followUp}>
        {!a.follow_up ? (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">No follow-up mentioned.</p>
            <Button variant="soft" className="min-h-9" onClick={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { requested: true } } }))}>
              <Plus className="size-4" /> Add
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="As said">
                <input placeholder="e.g. recheck in a week" className={fieldClass} value={a.follow_up.raw_phrase ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, raw_phrase: e.target.value || undefined } } }))} />
              </Field>
              <Field label="In days">
                <input placeholder="e.g. 7" type="number" min={1} className={fieldClass} value={a.follow_up.in_days ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, in_days: num(e.target.value) } } }))} />
              </Field>
              <Field label="Exact date">
                <input type="date" className={fieldClass} value={a.follow_up.explicit_date ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, explicit_date: e.target.value || undefined } } }))} />
              </Field>
            </div>
            <Field label="Reason">
              <input placeholder="e.g. Ear recheck" className={fieldClass} value={a.follow_up.reason ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, reason: e.target.value || undefined } } }))} />
            </Field>
            {!a.follow_up.in_days && !a.follow_up.explicit_date && <Please />}
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: null } }))}>
              Remove follow-up
            </button>
          </div>
        )}
      </Block>

      <Block
        title="Vaccines"
        summary={a.vaccinations.map((v) => v.vaccine_name).filter(Boolean).join(", ") || "None"}
        defaultOpen={open0?.vaccines}
        action={
          <Button variant="soft" className="min-h-9" onClick={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, vaccinations: [...d.extracted_actions.vaccinations, { vaccine_name: "", status: "administered_today", confidence: "medium" }] } }))}>
            <Plus className="size-4" /> Add
          </Button>
        }
      >
        {a.vaccinations.length === 0 && <p className="text-sm text-muted-foreground">No vaccines mentioned.</p>}
        {a.vaccinations.map((v, i) => (
          <VaccineRow
            key={i}
            v={v}
            onChange={(n) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, vaccinations: d.extracted_actions.vaccinations.map((x, j) => (j === i ? n : x)) } }))}
            onRemove={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, vaccinations: d.extracted_actions.vaccinations.filter((_, j) => j !== i) } }))}
          />
        ))}
      </Block>

      <Block title="Tests and alerts" summary={`${a.tests_ordered.length} tests · ${a.allergies_or_alerts.length} alerts`}>
        <ListEditor
          label="Tests ordered"
          example="e.g. X-ray, right front leg"
          items={a.tests_ordered.map((t) => t.name)}
          onChange={(items) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, tests_ordered: items.map((name) => ({ name })) } }))}
        />
        <ListEditor
          label="Allergies and alerts"
          example="e.g. Allergic to penicillin"
          items={a.allergies_or_alerts}
          onChange={(items) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, allergies_or_alerts: items } }))}
        />
      </Block>

      <details className="rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">
          {draft.transcript.length > 0
            ? `Transcript (${draft.transcript.length} turns)`
            : session.updatedAt && Date.now() - Date.parse(session.updatedAt) < 4 * 60_000
              ? "Transcript (still being written…)"
              : "Transcript (not available)"}
        </summary>
        <div className="mt-3 space-y-2 text-sm">
          {draft.transcript.map((t, i) => (
            <div key={i} className="flex gap-3">
              <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">{t.start_sec != null ? mmss(t.start_sec) : ""}</span>
              <Pill tone={t.speaker === "vet" ? "sage" : t.speaker === "owner" ? "tan" : "neutral"}>{t.speaker}</Pill>
              <span dir="auto" className="flex-1">{t.text}</span>
            </div>
          ))}
        </div>
      </details>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-card/95 px-6 py-3 backdrop-blur md:left-56">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            {saveState === "saving" && "Saving your changes…"}
            {saveState === "saved" && (<><Check className="size-3.5 text-sage-deep" aria-hidden /> All changes saved</>)}
            {saveState === "error" && <span className="text-destructive">Could not save changes. Check your connection.</span>}
            {saveState === "idle" && (role === "vet" ? "Nothing is saved to the record until you press Save visit." : "Your save will be marked awaiting vet.")}
          </p>
          <Button onClick={() => setPreviewing(true)}>Save visit</Button>
        </div>
      </div>
      {previewing && (
        <PipelinePreview
          session={session}
          draft={draft}
          petId={petId}
          onPickPet={pickPet}
          onClose={() => setPreviewing(false)}
        />
      )}
    </section>
  );
}

/** Which sections need a decision. Everything else starts collapsed. */
function attention(d: ScribeSoapDraft) {
  const a = d.extracted_actions;
  return {
    meds: a.medications.some((m) => m.needs_check || m.confidence === "low" || !m.name.trim() || (!(m.as_needed || m.until_finished) && (!m.times_per_day || !m.duration_days)) || !m.dose_text),
    followUp: !!a.follow_up && ((!a.follow_up.in_days && !a.follow_up.explicit_date) || isConditionalFollowUp(a.follow_up)),
    vaccines: a.vaccinations.some((v) => v.status === "administered_today" && !v.next_due_in_days && !v.next_due_date),
    summary: !d.visit_summary.what_happened_en.trim(),
  };
}

/** Glanceable status: who it is, what was found, how many things need a look. */
function Glance({ draft, petId, autoMatched, onChangePatient }: { draft: ScribeSoapDraft; petId: string | null | undefined; autoMatched: boolean; onChangePatient: () => void }) {
  const data = useData();
  const { data: pet } = useQuery({ queryKey: ["pet", petId], queryFn: () => data.getPet(petId!), enabled: !!petId });
  const a = draft.extracted_actions;
  const flags = attention(draft);
  const toCheck = Object.values(flags).filter(Boolean).length;
  const said = draft.patient_detection.pet_name;
  const mismatch = !!(pet && said && nameSimilarity(said, pet.name) < 0.5);
  const chips = [
    a.medications.length ? `${a.medications.length} medicine${a.medications.length > 1 ? "s" : ""}` : null,
    a.follow_up ? "follow-up" : null,
    a.vaccinations.length ? `${a.vaccinations.length} vaccine${a.vaccinations.length > 1 ? "s" : ""}` : null,
    a.tests_ordered.length ? `${a.tests_ordered.length} test${a.tests_ordered.length > 1 ? "s" : ""}` : null,
    draft.patient_detection.weight_kg ? `${draft.patient_detection.weight_kg} kg` : null,
  ].filter(Boolean) as string[];

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">Patient</div>
          {petId ? (
            <div className="truncate font-medium">
              {pet ? `${pet.name}${pet.ownerName ? ` · ${pet.ownerName}` : ""}` : "Loading…"}
              {autoMatched && <span className="ml-2 text-xs font-normal text-sage-deep">matched by phone</span>}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">Not matched yet. You can add them when you save.</div>
          )}
        </div>
        <button type="button" onClick={onChangePatient} className="text-sm font-medium underline">{petId ? "Change" : "Pick patient"}</button>
      </div>
      {mismatch && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          The recording mentions <b>{said}</b>, but you are saving to <b>{pet!.name}</b>. Check this is the right patient.
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {chips.length === 0 && <span className="text-sm text-muted-foreground">No medicines, vaccines or follow-up were mentioned.</span>}
        {chips.map((c) => <Pill key={c} tone="sage">{c}</Pill>)}
        {toCheck > 0 ? <Pill tone="warn">{toCheck} to check</Pill> : chips.length > 0 ? <Pill tone="sage">Looks complete</Pill> : null}
      </div>
    </Card>
  );
}

/** Same owner, but the pet in the recording is not clearly one we know. Ask; never guess. */
function GuardPrompt({
  guard,
  detectedName,
  onPick,
  onNew,
}: {
  guard: Extract<GuardResult, { kind: "ask" }>;
  detectedName?: string;
  onPick: (id: string) => void;
  onNew: () => void;
}) {
  const who = (p: Pet) => `${p.name} (${petIdentityLine(p)})`;
  const title =
    guard.reason === "same_owner_other_pet"
      ? `This owner already has ${guard.candidates.map(who).join(" and ")}. Is this a new pet?`
      : guard.reason === "no_name"
        ? "No pet name was said. Which pet is this?"
        : "This looks like a pet we already have. Is it the same one?";
  return (
    <Card className="space-y-3 border-warn bg-warn/15">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4" aria-hidden /> {title}
      </div>
      <div className="flex flex-wrap gap-2">
        {guard.candidates.map((p) => (
          <Button key={p.id} variant="soft" onClick={() => onPick(p.id)} title={candidateLabel(p)}>
            It's {candidateLabel(p)}
          </Button>
        ))}
        <Button onClick={onNew}>{detectedName ? `New pet: ${detectedName}` : "New pet"}</Button>
      </div>
    </Card>
  );
}

function Block({ title, summary, defaultOpen, action, id, children }: { title: string; summary?: ReactNode; defaultOpen?: boolean; action?: ReactNode; id?: string; children: ReactNode }) {
  return (
    <details id={id} open={defaultOpen} className="group rounded-2xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
        <h2 className="font-semibold">{title}</h2>
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <span className="truncate">{summary}</span>
          <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="space-y-3 border-t px-4 py-4">
        {action && <div className="flex justify-end">{action}</div>}
        {children}
      </div>
    </details>
  );
}

function PatientMatch({ draft, petId, onPick }: { draft: ScribeSoapDraft; petId: string | null | undefined; onPick: (id: string | null) => void }) {
  const data = useData();
  const p = draft.patient_detection;
  const query = p.owner_phone && digitsOf(p.owner_phone).length >= 7 ? p.owner_phone : p.pet_name ?? "";
  const { data: matches = [] } = useQuery({
    queryKey: ["scribe-match", query],
    queryFn: () => data.searchPatients(query),
    enabled: query.length >= 3 && (looksLikePhone(query) || query.length >= 3),
  });
  const detected = [p.pet_name, p.species, p.breed, p.weight_kg && `${p.weight_kg} kg`, p.owner_name, p.owner_phone, p.examining_doctor_name && `examined by ${p.examining_doctor_name}`].filter(Boolean).join(" · ");

  return (
    <Block id="patient-block" title="Patient" summary={petId ? "Matched" : detected ? "Pick or add" : "Not detected"} defaultOpen={!petId}>
      <p className="text-sm">{detected || "No patient details were said in the recording."}</p>
      {p.is_possible_first_visit && <Pill tone="tan">Possibly a first visit</Pill>}
      {matches.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Matches in your records. Pick one, or leave unlinked.</div>
          {matches.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onPick(petId === m.id ? null : m.id)}
              className={cn("flex w-full items-center justify-between rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-secondary", petId === m.id && "border-sage-deep bg-sage-soft/30")}
            >
              <span>
                <b>{m.name}</b> <span className="text-muted-foreground">{[m.ownerName, m.ownerPhone].filter(Boolean).join(" · ")}</span>
              </span>
              {petId === m.id && <Check className="size-4 text-sage-deep" aria-hidden />}
            </button>
          ))}
        </div>
      )}
      {matches.length === 0 && query && <p className="text-xs text-muted-foreground">No match yet. A new patient can be created when you save.</p>}
    </Block>
  );
}

const MED_GRID = "grid gap-2 sm:grid-cols-[1.4fr_1fr_7rem_7rem]";

/** Column headers above the medicine rows (wide screens; narrow screens label each box instead). */
function MedicineHeader() {
  return (
    <div className={cn(MED_GRID, "hidden px-3 sm:grid")} aria-hidden>
      {MED_COLUMNS.map((c) => (
        <div key={c.label} className="text-xs font-semibold text-muted-foreground" title={c.hint}>{c.label}</div>
      ))}
    </div>
  );
}

/** One labelled box. The label is visible on narrow screens and read by screen readers everywhere. */
function MedField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="text-xs font-medium text-muted-foreground sm:sr-only">{label}</span>
      {children}
    </label>
  );
}

function MedicineRow({ m, onChange, onRemove }: { m: ScribeMedication; onChange: (m: ScribeMedication) => void; onRemove: () => void }) {
  const ongoing = m.as_needed || m.until_finished;
  const flag = m.needs_check || m.confidence === "low" || !m.name.trim() || (!ongoing && (!m.times_per_day || !m.duration_days)) || !m.dose_text;
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className={MED_GRID}>
        <MedField label={MED_COLUMNS[0].label}>
          <input placeholder="e.g. Amoxicillin" className={fieldClass} value={m.name} onChange={(e) => onChange({ ...m, name: e.target.value })} />
        </MedField>
        <MedField label={MED_COLUMNS[1].label}>
          <input placeholder="e.g. 1 ml, 1 drop, 1 tab" className={fieldClass} value={m.dose_text ?? ""} onChange={(e) => onChange({ ...m, dose_text: e.target.value || undefined })} />
        </MedField>
        <MedField label={MED_COLUMNS[2].label}>
          <input type="number" min={1} max={24} inputMode="numeric" placeholder="e.g. 2" className={fieldClass} value={m.times_per_day ?? ""} onChange={(e) => onChange({ ...m, times_per_day: num(e.target.value) })} />
        </MedField>
        <MedField label={MED_COLUMNS[3].label}>
          <input type="number" min={1} max={365} inputMode="numeric" placeholder="e.g. 7" className={fieldClass} value={m.duration_days ?? ""} onChange={(e) => onChange({ ...m, duration_days: num(e.target.value) })} />
        </MedField>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block min-w-0 space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Form / Route</span>
          <input placeholder="e.g. Oral suspension, eye drops (right eye)" maxLength={80} className={fieldClass} value={m.route ?? ""} onChange={(e) => onChange({ ...m, route: e.target.value || undefined })} />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Indication</span>
          <input placeholder="What it is for, e.g. ear infection" maxLength={160} className={fieldClass} value={m.indication ?? ""} onChange={(e) => onChange({ ...m, indication: e.target.value || undefined })} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={!!m.as_needed} onChange={(e) => onChange({ ...m, as_needed: e.target.checked || undefined })} /> As needed
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={!!m.until_finished} onChange={(e) => onChange({ ...m, until_finished: e.target.checked || undefined })} /> Until finished
        </label>
        {flag && <Please />}
        <button type="button" aria-label="Remove medicine" onClick={onRemove} className="ml-auto p-1.5 text-muted-foreground hover:text-foreground">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

function VaccineRow({ v, onChange, onRemove }: { v: ScribeVaccination; onChange: (v: ScribeVaccination) => void; onRemove: () => void }) {
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[1.4fr_1.2fr_7rem_auto]">
      <input aria-label="Vaccine" placeholder="e.g. Rabies" className={fieldClass} value={v.vaccine_name} onChange={(e) => onChange({ ...v, vaccine_name: e.target.value })} />
      <select aria-label="Status" className={fieldClass} value={v.status} onChange={(e) => onChange({ ...v, status: e.target.value as ScribeVaccination["status"] })}>
        <option value="administered_today">Given today</option>
        <option value="mentioned_history">Past history</option>
        <option value="due_soon">Due soon</option>
      </select>
      <input aria-label="Next due in days" type="number" min={1} placeholder="e.g. 365" className={fieldClass} value={v.next_due_in_days ?? ""} onChange={(e) => onChange({ ...v, next_due_in_days: num(e.target.value) })} />
      <div className="flex items-center gap-2">
        {v.status === "administered_today" && !v.next_due_in_days && !v.next_due_date && <Please />}
        <button type="button" aria-label="Remove vaccine" onClick={onRemove} className="p-1.5 text-muted-foreground hover:text-foreground">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

function ListEditor({ label, items, onChange, example }: { label: string; items: string[]; onChange: (items: string[]) => void; example: string }) {
  const [value, setValue] = useState("");
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex flex-wrap gap-2">
        {items.length === 0 && <span className="text-sm text-muted-foreground">None.</span>}
        {items.map((t, i) => (
          <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              <Trash2 className="size-3.5 text-muted-foreground" />
            </button>
          </span>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            onChange([...items, value.trim()]);
            setValue("");
          }
        }}
      >
        <input className={fieldClass} placeholder={example} aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" variant="soft">Add</Button>
      </form>
    </div>
  );
}
