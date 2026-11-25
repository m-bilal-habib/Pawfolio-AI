import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, Plus, Trash2 } from "lucide-react";
import { useData } from "@/app/providers";
import { useClinic } from "@/app/clinic-context";
import { Button, Card, Field, fieldClass, Pill } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { digitsOf, looksLikePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { ScribeMedication, ScribeSoapDraft, ScribeVaccination } from "@/shared/scribe";
import { LocalFallback } from "./LocalFallback";
import { mmss } from "./Scribe";

const Please = () => <Pill tone="warn">Please check</Pill>;
const num = (v: string) => (v === "" ? undefined : Number(v));

export default function ScribeReview() {
  const { sessionId = "" } = useParams();
  const data = useData();
  const qc = useQueryClient();
  const { role } = useClinic();

  const { data: session, isLoading } = useQuery({
    queryKey: ["scribe", sessionId],
    queryFn: () => data.getScribeSession(sessionId),
    refetchInterval: (q) => (q.state.data && ["uploaded", "processing"].includes(q.state.data.status) ? 3000 : false),
  });

  const [draft, setDraft] = useState<ScribeSoapDraft | null>(null);
  const [petId, setPetId] = useState<string | null | undefined>(undefined);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Load the working copy once the draft is ready (the vet's edits win over the raw AI output).
  useEffect(() => {
    if (session?.status === "ready" && !draft) {
      setDraft(session.draftEdited ?? session.draft ?? null);
      setPetId(session.petId ?? null);
    }
  }, [session, draft]);

  const retry = useMutation({
    mutationFn: () => data.retryScribeSession(sessionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scribe", sessionId] }),
  });
  const save = useMutation({
    mutationFn: () => data.saveScribeEdits(sessionId, draft!, petId ?? null),
    onSuccess: () => setSavedAt(Date.now()),
  });

  const upd = (fn: (d: ScribeSoapDraft) => ScribeSoapDraft) => {
    setSavedAt(null);
    setDraft((p) => (p ? fn(p) : p));
  };

  if (isLoading) return <PawLoader label="Opening the recording" />;
  if (!session) return <p className="p-6 text-sm text-muted-foreground">Recording not found.</p>;

  const back = (
    <Link to="/clinic/scribe" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <ArrowLeft className="size-4" /> Scribe
    </Link>
  );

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
          <h1 className="font-semibold">Could not write the notes</h1>
          <p className="text-sm text-muted-foreground">{session.error ?? "Something went wrong."}</p>
          <p className="text-xs text-muted-foreground">The recording is safe. Nothing was saved to any patient record.</p>
          <Button loading={retry.isPending} onClick={() => retry.mutate()}>
            Try again
          </Button>
        </Card>
        <LocalFallback sessionId={sessionId} />
      </section>
    );
  }

  if (!draft) return <PawLoader label="Loading the draft" />;

  const a = draft.extracted_actions;

  return (
    <section className="max-w-4xl space-y-5 p-6 pb-28">
      {back}
      <div>
        <h1 className="text-lg font-semibold">Review the draft</h1>
        <p className="text-sm text-muted-foreground">
          Written by AI from the recording{session.durationSec ? ` (${mmss(session.durationSec)})` : ""}. Nothing is saved to the patient record until you save it.
        </p>
      </div>

      {draft.missing_or_unclear_fields.length > 0 && (
        <div className="space-y-1 rounded-xl bg-warn/25 p-4 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" aria-hidden /> Please check
          </div>
          <ul className="list-disc pl-5">
            {draft.missing_or_unclear_fields.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      <PatientMatch draft={draft} petId={petId} onPick={(id) => { setPetId(id); setSavedAt(null); }} />

      <Block title="SOAP note">
        {(["subjective", "objective", "assessment", "plan"] as const).map((k) => (
          <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
            <textarea rows={k === "assessment" ? 2 : 3} className={fieldClass} value={draft.soap[k]} onChange={(e) => upd((d) => ({ ...d, soap: { ...d.soap, [k]: e.target.value } }))} />
          </Field>
        ))}
        {!draft.soap.assessment.trim() && <p className="text-xs text-muted-foreground">The vet did not state an assessment. It stays empty; the AI does not diagnose.</p>}
      </Block>

      <Block title="Owner summary">
        <Field label="Purpose">
          <input className={fieldClass} value={draft.visit_summary.purpose_one_liner} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, purpose_one_liner: e.target.value } }))} />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="What happened (English)">
            <textarea rows={4} className={fieldClass} value={draft.visit_summary.what_happened_en} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, what_happened_en: e.target.value } }))} />
          </Field>
          <Field label="What happened (اردو)">
            <textarea dir="rtl" rows={4} className={fieldClass} value={draft.visit_summary.what_happened_ur} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, what_happened_ur: e.target.value } }))} />
          </Field>
          <Field label="Care at home (English)">
            <textarea rows={3} className={fieldClass} value={draft.visit_summary.home_care_en} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, home_care_en: e.target.value } }))} />
          </Field>
          <Field label="Care at home (اردو)">
            <textarea dir="rtl" rows={3} className={fieldClass} value={draft.visit_summary.home_care_ur} onChange={(e) => upd((d) => ({ ...d, visit_summary: { ...d.visit_summary, home_care_ur: e.target.value } }))} />
          </Field>
        </div>
      </Block>

      <Block
        title="Medicines"
        action={
          <Button variant="soft" className="min-h-9" onClick={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: [...d.extracted_actions.medications, { name: "", confidence: "medium" }] } }))}>
            <Plus className="size-4" /> Add
          </Button>
        }
      >
        {a.medications.length === 0 && <p className="text-sm text-muted-foreground">No medicines mentioned.</p>}
        {a.medications.map((m, i) => (
          <MedicineRow
            key={i}
            m={m}
            onChange={(n) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: d.extracted_actions.medications.map((x, j) => (j === i ? n : x)) } }))}
            onRemove={() => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, medications: d.extracted_actions.medications.filter((_, j) => j !== i) } }))}
          />
        ))}
      </Block>

      <Block title="Follow-up">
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
                <input className={fieldClass} value={a.follow_up.raw_phrase ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, raw_phrase: e.target.value || undefined } } }))} />
              </Field>
              <Field label="In days">
                <input type="number" min={1} className={fieldClass} value={a.follow_up.in_days ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, in_days: num(e.target.value) } } }))} />
              </Field>
              <Field label="Exact date">
                <input type="date" className={fieldClass} value={a.follow_up.explicit_date ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, explicit_date: e.target.value || undefined } } }))} />
              </Field>
            </div>
            <Field label="Reason">
              <input className={fieldClass} value={a.follow_up.reason ?? ""} onChange={(e) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, follow_up: { ...d.extracted_actions.follow_up!, reason: e.target.value || undefined } } }))} />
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

      <Block title="Tests and alerts">
        <ListEditor
          label="Tests ordered"
          items={a.tests_ordered.map((t) => t.name)}
          onChange={(items) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, tests_ordered: items.map((name) => ({ name })) } }))}
        />
        <ListEditor
          label="Allergies and alerts"
          items={a.allergies_or_alerts}
          onChange={(items) => upd((d) => ({ ...d, extracted_actions: { ...d.extracted_actions, allergies_or_alerts: items } }))}
        />
      </Block>

      <details className="rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">Transcript ({draft.transcript.length} turns)</summary>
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
          <p className="text-xs text-muted-foreground">
            {savedAt ? "Edits saved." : role === "vet" ? "Saving to the patient record comes next." : "Only a vet can verify. Staff drafts will be marked awaiting vet."}
          </p>
          <div className="flex gap-2">
            <Button variant="soft" loading={save.isPending} onClick={() => save.mutate()}>
              {savedAt ? <Check className="size-4" /> : null} Save edits
            </Button>
            <Button disabled title="Next stage: runs the medicine, follow-up and vaccine pipelines">
              Save and run pipelines
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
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
  const detected = [p.pet_name, p.species, p.breed, p.weight_kg && `${p.weight_kg} kg`, p.owner_name, p.owner_phone].filter(Boolean).join(" · ");

  return (
    <Block title="Patient">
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

function MedicineRow({ m, onChange, onRemove }: { m: ScribeMedication; onChange: (m: ScribeMedication) => void; onRemove: () => void }) {
  const ongoing = m.as_needed || m.until_finished;
  const flag = m.needs_check || m.confidence === "low" || !m.name.trim() || (!ongoing && (!m.times_per_day || !m.duration_days)) || !m.dose_text;
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_6rem_6rem]">
        <input aria-label="Medicine" placeholder="Name" className={fieldClass} value={m.name} onChange={(e) => onChange({ ...m, name: e.target.value })} />
        <input aria-label="Dose" placeholder="Dose" className={fieldClass} value={m.dose_text ?? ""} onChange={(e) => onChange({ ...m, dose_text: e.target.value || undefined })} />
        <input aria-label="Times per day" type="number" min={1} placeholder="Per day" className={fieldClass} value={m.times_per_day ?? ""} onChange={(e) => onChange({ ...m, times_per_day: num(e.target.value) })} />
        <input aria-label="Days" type="number" min={1} placeholder="Days" className={fieldClass} value={m.duration_days ?? ""} onChange={(e) => onChange({ ...m, duration_days: num(e.target.value) })} />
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
      <input aria-label="Vaccine" placeholder="Name" className={fieldClass} value={v.vaccine_name} onChange={(e) => onChange({ ...v, vaccine_name: e.target.value })} />
      <select aria-label="Status" className={fieldClass} value={v.status} onChange={(e) => onChange({ ...v, status: e.target.value as ScribeVaccination["status"] })}>
        <option value="administered_today">Given today</option>
        <option value="mentioned_history">Past history</option>
        <option value="due_soon">Due soon</option>
      </select>
      <input aria-label="Next due in days" type="number" min={1} placeholder="Due in days" className={fieldClass} value={v.next_due_in_days ?? ""} onChange={(e) => onChange({ ...v, next_due_in_days: num(e.target.value) })} />
      <div className="flex items-center gap-2">
        {v.status === "administered_today" && !v.next_due_in_days && !v.next_due_date && <Please />}
        <button type="button" aria-label="Remove vaccine" onClick={onRemove} className="p-1.5 text-muted-foreground hover:text-foreground">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

function ListEditor({ label, items, onChange }: { label: string; items: string[]; onChange: (items: string[]) => void }) {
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
        <input className={fieldClass} placeholder="Add" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" variant="soft">Add</Button>
      </form>
    </div>
  );
}
