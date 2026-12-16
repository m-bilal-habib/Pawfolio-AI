import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useClinic } from "@/app/clinic-context";
import { PatientForm } from "./PatientForm";
import { AlertTriangle, Camera, Check, Link2, Mic, Plus, Search, Stethoscope, Trash2, UserPlus, Zap } from "lucide-react";
import { useData } from "@/app/providers";
import { useDoctor } from "@/app/doctor-context";
import { Button, Card, EmptyState, ErrorState, Field, fieldClass, PageHeader, Pill, SkeletonList } from "@/components/kit";
import { PetAvatar } from "@/components/PetAvatar";
import { formatDay } from "@/lib/dates";
import { draftWarnings, parseVisitText } from "@/shared/draft-parser";
import { cn } from "@/lib/utils";
import { petIdentityLine } from "@/shared/profile";
import type { DraftMedicine, Frequency, Pet, Visit, VisitDraft } from "@/shared/schemas";

const emptyDraft: VisitDraft = { whatHappened: "", homeCare: [], medicines: [], vaccines: [] };
const freqs: { value: Frequency; label: string }[] = [
  { value: "OD", label: "Once a day (OD)" },
  { value: "BD", label: "Twice a day (BD)" },
  { value: "TDS", label: "3 times a day (TDS)" },
  { value: "QID", label: "4 times a day (QID)" },
  { value: "SOS", label: "As needed (SOS)" },
  { value: "until_finished", label: "Until finished" },
];

export default function QuickVisit() {
  const data = useData();
  const [params] = useSearchParams();
  const [picked, setPicked] = useState<Pet | null>(null);
  const [sent, setSent] = useState<Visit | null>(null);
  const visitId = params.get("visit") ?? undefined;
  const petParam = params.get("pet");

  const { data: preset } = useQuery({
    queryKey: ["pet", petParam],
    queryFn: () => data.getPet(petParam!),
    enabled: !!petParam,
  });
  const pet = picked ?? preset ?? null;

  if (sent && pet) return <Sent pet={pet} visit={sent} onAgain={() => { setSent(null); setPicked(null); }} />;
  if (!pet) return <FindPatient onPick={setPicked} />;
  return <Workspace pet={pet} visitId={visitId} onSaved={setSent} onChange={() => setPicked(null)} />;
}

export type SpeciesFilter = "all" | "dog" | "cat" | "bird" | "other";
const SPECIES_FILTERS: { value: SpeciesFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "dog", label: "Dogs" },
  { value: "cat", label: "Cats" },
  { value: "bird", label: "Birds" },
  { value: "other", label: "Others" },
];
/** "Others" is every species that is not a dog, cat or bird (rabbits included). */
export const matchesSpecies = (p: Pick<Pet, "species">, f: SpeciesFilter) =>
  f === "all" ? true : f === "other" ? !["dog", "cat", "bird"].includes(p.species) : p.species === f;

function FindPatient({ onPick }: { onPick: (p: Pet) => void }) {
  const data = useData();
  const [q, setQ] = useState("");
  const [species, setSpecies] = useState<SpeciesFilter>("all");
  const [adding, setAdding] = useState(false);
  const dq = useDebounced(q);
  const searched = dq.trim().length >= 3;
  const search = useQuery({
    queryKey: ["patients", dq],
    queryFn: () => data.searchPatients(dq),
    enabled: searched,
  });
  const recent = useQuery({ queryKey: ["patients", "recent"], queryFn: () => data.recentPatients(12) });
  const results = (search.data ?? []).filter((p) => matchesSpecies(p, species));
  const recents = (recent.data ?? []).filter((p) => matchesSpecies(p, species));

  return (
    <section className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Quick Visit" subtitle="Find the patient by owner phone or pet name, then type or dictate the visit." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <label className="relative block">
              <span className="sr-only">Owner phone or pet name</span>
              <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className={cn(fieldClass, "h-13 pl-12 text-base")}
                placeholder="Search by phone or pet name, e.g. 0300 1234567"
                aria-busy={search.isFetching}
              />
            </label>
            <div role="group" aria-label="Species" className="flex flex-wrap gap-2">
              {SPECIES_FILTERS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={species === s.value}
                  onClick={() => setSpecies(s.value)}
                  className={cn(
                    "min-h-9 rounded-full border px-4 text-sm font-semibold transition",
                    species === s.value ? "border-primary bg-primary text-white" : "bg-card text-[#1b3b2b] hover:bg-secondary",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Card>

          {searched && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-muted-foreground">Results for "{dq}"</h2>
              {search.isLoading ? (
                <SkeletonList rows={2} label="Searching" />
              ) : search.isError ? (
                <ErrorState message="Search failed." onRetry={() => void search.refetch()} />
              ) : results.length === 0 ? (
                <EmptyState title="No match" action={<Button variant="soft" onClick={() => setAdding(true)}><Plus className="size-4" /> Register as a new patient</Button>}>
                  {species === "all" ? "No patient has that phone or name yet." : "No patient of that species matches. Try All."}
                </EmptyState>
              ) : (
                <ul className="space-y-2">
                  {results.map((p) => (
                    <PatientRow key={p.id} pet={p} onPick={onPick} />
                  ))}
                </ul>
              )}
            </div>
          )}

          {adding && (
            <Card className="p-5">
              <h2 className="mb-3 font-display text-lg font-extrabold text-[#1b3b2b]">Register new patient</h2>
              <PatientForm
                defaults={/\d{4,}/.test(dq) ? { ownerPhone: dq } : { name: dq }}
                onCreated={onPick}
                onOpenExisting={onPick}
              />
            </Card>
          )}

          <div className="space-y-2">
            <h2 className="font-display text-lg font-extrabold text-[#1b3b2b]">Recent quick visits</h2>
            {recent.isLoading ? (
              <SkeletonList rows={3} label="Loading recent patients" />
            ) : recent.isError ? (
              <ErrorState message="Could not load recent patients." onRetry={() => void recent.refetch()} />
            ) : recents.length === 0 ? (
              <EmptyState icon={<Stethoscope className="size-5" aria-hidden />} title={species === "all" ? "No visits yet" : "No recent visits for this species"}>
                Patients you see appear here for a quick re-visit.
              </EmptyState>
            ) : (
              <ul className="space-y-2">
                {recents.map((p) => (
                  <PatientRow key={p.id} pet={p} onPick={onPick} revisit />
                ))}
              </ul>
            )}
          </div>
        </div>

        <Card className="h-fit space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#1b3b2b]">
            <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
              <Zap className="size-4" aria-hidden />
            </span>
            Quick actions
          </h2>
          <button type="button" onClick={() => setAdding(true)} className="lift flex w-full items-center gap-3 rounded-2xl border bg-[#fbfaf5] p-3 text-left">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary"><UserPlus className="size-5" aria-hidden /></span>
            <span>
              <span className="block font-semibold">Register new patient</span>
              <span className="block text-xs text-muted-foreground">Owner phone and pet name are enough</span>
            </span>
          </button>
          <Link to="/clinic/scribe" className="lift flex items-center gap-3 rounded-2xl border bg-[#fbfaf5] p-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary"><Mic className="size-5" aria-hidden /></span>
            <span>
              <span className="block font-semibold">Walk-in consultation</span>
              <span className="block text-xs text-muted-foreground">Record now; the patient is detected from the talk</span>
            </span>
          </Link>
          <Link to="/clinic/patients?link=1" className="lift flex items-center gap-3 rounded-2xl border bg-[#fbfaf5] p-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary"><Link2 className="size-5" aria-hidden /></span>
            <span>
              <span className="block font-semibold">Add from link</span>
              <span className="block text-xs text-muted-foreground">Paste an owner's Pawfolio share link</span>
            </span>
          </Link>
        </Card>
      </div>
    </section>
  );
}

function PatientRow({ pet: p, onPick, revisit = false }: { pet: Pet; onPick: (p: Pet) => void; revisit?: boolean }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-card">
      <PetAvatar pet={p} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">
          {p.name} <span className="text-sm font-normal text-muted-foreground">{petIdentityLine(p)}</span>
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {[p.ownerName, p.ownerPhone, p.lastVisitOn ? `Last visit ${formatDay(p.lastVisitOn, { day: "numeric", month: "short" })}` : undefined].filter(Boolean).join(" · ")}
        </div>
      </div>
      {p.ownerLinked ? <Pill tone="sage" className="hidden sm:inline-flex">On Pawfolio</Pill> : <Pill className="hidden sm:inline-flex">WhatsApp only</Pill>}
      <Button variant={revisit ? "soft" : "primary"} className="min-h-9 shrink-0" onClick={() => onPick(p)} aria-label={`${revisit ? "Quick re-visit" : "Start visit"} for ${p.name}`}>
        {revisit ? "Quick re-visit" : "Start visit"}
      </Button>
    </li>
  );
}

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

interface RecEvent { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }
interface Rec { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: RecEvent) => void) | null; onend: (() => void) | null; start(): void; stop(): void }
type RecCtor = new () => Rec;
const speechCtor = (): RecCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

function Workspace({ pet, visitId, onSaved, onChange }: { pet: Pet; visitId?: string; onSaved: (v: Visit) => void; onChange: () => void }) {
  const data = useData();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [lang, setLang] = useState("en-US");
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState<VisitDraft | null>(null);
  const [slipBusy, setSlipBusy] = useState(false);
  const [slipError, setSlipError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const rec = useRef<Rec | null>(null);
  const canDictate = !!speechCtor();
  const { role } = useClinic();
  const { doctor } = useDoctor();

  const { data: snap } = useQuery({ queryKey: ["snapshot", pet.id], queryFn: () => data.patientSnapshot(pet.id) });
  const lastWeight = snap?.weights.at(-1)?.kg;

  const save = useMutation({
    mutationFn: async (d: VisitDraft) => {
      const v = await data.saveVisit({ petId: pet.id, visitId, draft: d });
      if (!doctor) return v;
      // Attributed to the doctor on duty. The visit is already saved, so a failure here only leaves it unattributed.
      try {
        await data.setVisitDoctor(v.id, doctor.id);
        return { ...v, doctorId: doctor.id, examinedByName: doctor.name };
      } catch {
        return v;
      }
    },
    onSuccess: (v) => {
      qc.invalidateQueries();
      onSaved(v);
    },
  });

  const startDictation = () => {
    const Ctor = speechCtor();
    if (!Ctor || listening) return;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let add = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += e.results[i][0].transcript + ". ";
      if (add) setText((t) => (t ? `${t} ${add}` : add));
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };
  const stopDictation = () => rec.current?.stop();

  const readSlip = async (file?: File) => {
    if (!file) return;
    setSlipBusy(true);
    setSlipError("");
    try {
      setDraft(await data.captureVisitDraft(pet.id, file));
    } catch (e) {
      setSlipError((e as Error).message);
    } finally {
      setSlipBusy(false);
    }
  };

  const warnings = draft ? draftWarnings(draft, lastWeight) : [];
  const patch = (p: Partial<VisitDraft>) => setDraft((d) => ({ ...(d ?? emptyDraft), ...p }));

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-card p-4 shadow-card">
        <div className="flex min-w-0 items-center gap-3">
          <PetAvatar pet={pet} className="size-14 text-3xl" />
          <div className="min-w-0">
          <h1 className="font-display text-2xl font-black text-[#1b3b2b]">
            {pet.name} <span className="font-sans text-sm font-normal text-muted-foreground">{[pet.ownerName, pet.ownerPhone].filter(Boolean).join(" · ")}</span>
          </h1>
          <p className="text-sm text-muted-foreground">{petIdentityLine(pet)}</p>
          {pet.allergies.length > 0 && (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-warn/30 px-3 py-1 text-xs font-medium">
              <AlertTriangle className="size-3.5" aria-hidden /> Allergies: {pet.allergies.join(", ")}
            </p>
          )}
          </div>
        </div>
        <Button variant="soft" onClick={onChange}>Change patient</Button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold">What happened</h2>
          <textarea
            rows={9}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Type or dictate the visit.\nSyp Amoxil 2.5 ml BD x 5 days\nRabies vaccine given, booster in 1 year\nWeight 24.5 kg. Recheck in 1 week."}
            className={fieldClass}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canDictate}
              onPointerDown={startDictation}
              onPointerUp={stopDictation}
              onPointerLeave={stopDictation}
              onPointerCancel={stopDictation}
              title={canDictate ? "Hold to dictate" : "Dictation is not supported in this browser"}
              className={cn("inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium disabled:opacity-50", listening ? "bg-destructive text-white" : "bg-secondary")}
            >
              <Mic className="size-4" /> {listening ? "Listening…" : "Hold to dictate"}
            </button>
            <select aria-label="Dictation language" value={lang} onChange={(e) => setLang(e.target.value)} className="min-h-10 rounded-lg border bg-background px-2 text-sm">
              <option value="en-US">English</option>
              <option value="ur-PK">اردو</option>
            </select>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void readSlip(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" disabled={slipBusy} onClick={() => fileRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border bg-secondary px-4 text-sm font-medium disabled:opacity-50">
              <Camera className="size-4" /> {slipBusy ? "Reading…" : "Snap slip"}
            </button>
          </div>
          {slipError && <p className="text-xs text-destructive">{slipError}</p>}
          <div className="flex gap-2">
            <Button disabled={!text.trim()} onClick={() => setDraft(parseVisitText(text))}>Make draft</Button>
            <Button variant="soft" onClick={() => setDraft(draft ?? emptyDraft)}>Fill manually</Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">Draft <span className="text-sm font-normal text-muted-foreground">Edit anything, then save</span></h2>
          {!draft && <p className="text-sm text-muted-foreground">Make a draft from the text, or fill it in manually.</p>}
          {draft && (
            <>
              <Field label="Summary for the owner">
                <textarea placeholder="e.g. Ear infection cleaned, started antibiotic drops" rows={3} className={fieldClass} value={draft.whatHappened} onChange={(e) => patch({ whatHappened: e.target.value })} />
              </Field>

              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Medicines</div>
                {draft.medicines.map((m, i) => (
                  <MedicineRow
                    key={i}
                    m={m}
                    onChange={(n) => patch({ medicines: draft.medicines.map((x, j) => (j === i ? n : x)) })}
                    onRemove={() => patch({ medicines: draft.medicines.filter((_, j) => j !== i) })}
                  />
                ))}
                <Button variant="soft" className="min-h-9" onClick={() => patch({ medicines: [...draft.medicines, { name: "" }] })}>
                  <Plus className="size-4" /> Medicine
                </Button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Vaccines</div>
                {draft.vaccines.map((v, i) => (
                  <div key={i} className="flex gap-2">
                    <input placeholder="e.g. Rabies" aria-label="Vaccine" className={fieldClass} value={v.name} onChange={(e) => patch({ vaccines: draft.vaccines.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                    <input aria-label="Next due" type="date" className={`${fieldClass} w-40`} value={v.dueOn ?? ""} onChange={(e) => patch({ vaccines: draft.vaccines.map((x, j) => (j === i ? { ...x, dueOn: e.target.value || undefined } : x)) })} />
                    <button aria-label="Remove vaccine" onClick={() => patch({ vaccines: draft.vaccines.filter((_, j) => j !== i) })} className="p-2"><Trash2 className="size-4" /></button>
                  </div>
                ))}
                <Button variant="soft" className="min-h-9" onClick={() => patch({ vaccines: [...draft.vaccines, { name: "" }] })}>
                  <Plus className="size-4" /> Vaccine
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Weight (kg)">
                  <input placeholder="e.g. 24.5" type="number" step="0.1" className={fieldClass} value={draft.weightKg ?? ""} onChange={(e) => patch({ weightKg: e.target.value ? Number(e.target.value) : undefined })} />
                </Field>
                <Field label="Next visit">
                  <input type="date" className={fieldClass} value={draft.nextVisitOn ?? ""} onChange={(e) => patch({ nextVisitOn: e.target.value || undefined })} />
                </Field>
              </div>
              <Field label="Care at home (one per line)">
                <textarea placeholder={"e.g. Keep the ear dry\nGive the tablet after food (one per line)"} rows={3} className={fieldClass} value={draft.homeCare.join("\n")} onChange={(e) => patch({ homeCare: e.target.value.split("\n").filter((l) => l.trim()) })} />
              </Field>

              {warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg bg-warn/20 p-3 text-xs">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              {role !== "vet" && <p className="text-xs text-muted-foreground">Only a vet can save and send a visit. Ask a vet to review this draft.</p>}
              <Button className="w-full" disabled={save.isPending || role !== "vet"} onClick={() => save.mutate(draft)}>
                <Check className="size-4" /> Save & Send
              </Button>
            </>
          )}
        </Card>
      </div>
    </section>
  );
}

function MedicineRow({ m, onChange, onRemove }: { m: DraftMedicine; onChange: (m: DraftMedicine) => void; onRemove: () => void }) {
  return (
    <div className="space-y-2 rounded-lg border border-dashed p-2">
    <div className="grid grid-cols-[1fr_5.5rem_1fr_4.5rem_auto] gap-2">
      <input aria-label="Medicine" placeholder="e.g. Amoxicillin" className={fieldClass} value={m.name} onChange={(e) => onChange({ ...m, name: e.target.value })} />
      <input aria-label="Dose" placeholder="e.g. 1 tablet" className={fieldClass} value={m.dose ?? ""} onChange={(e) => onChange({ ...m, dose: e.target.value || undefined })} />
      <select aria-label="How often" className={fieldClass} value={m.frequency ?? ""} onChange={(e) => onChange({ ...m, frequency: (e.target.value || undefined) as Frequency | undefined })}>
        <option value="">How often</option>
        {freqs.map((f) => (
          <option key={f.value} value={f.value}>{f.label}</option>
        ))}
      </select>
      <input aria-label="Days" type="number" min={1} placeholder="e.g. 7" className={fieldClass} value={m.durationDays ?? ""} onChange={(e) => onChange({ ...m, durationDays: e.target.value ? Number(e.target.value) : undefined })} />
      <button aria-label="Remove medicine" onClick={onRemove} className="p-2"><Trash2 className="size-4" /></button>
    </div>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <input aria-label="Form / route" placeholder="Form / route, e.g. Oral suspension" maxLength={80} className={fieldClass} value={m.route ?? ""} onChange={(e) => onChange({ ...m, route: e.target.value || undefined })} />
      <input aria-label="Indication" placeholder="Indication, e.g. Ear infection" maxLength={160} className={fieldClass} value={m.indication ?? ""} onChange={(e) => onChange({ ...m, indication: e.target.value || undefined })} />
    </div>
    </div>
  );
}

function Sent({ pet, visit, onAgain }: { pet: Pet; visit: Visit; onAgain: () => void }) {
  const data = useData();
  const phone = pet.ownerPhone?.replace(/\D/g, "");
  const { data: token } = useQuery({ queryKey: ["handoff", visit.id], queryFn: () => data.createHandoff(visit.id).catch(() => null) });
  const link = token ? `${window.location.origin}/share/${token}` : `${window.location.origin}/owner`;
  const msg = `Hi${pet.ownerName ? ` ${pet.ownerName}` : ""}, here is ${pet.name}'s visit summary and care plan: ${link}`;
  return (
    <section className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <Card className="space-y-3 p-6 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-pill-sage text-primary"><Check className="size-7" aria-hidden /></div>
        <h1 className="font-display text-2xl font-black text-[#1b3b2b]">Saved</h1>
        <p className="text-sm text-muted-foreground">
          {pet.ownerLinked ? `Sent to ${pet.ownerName ?? "the owner"} in the Pawfolio app.` : "Send the summary to the owner on WhatsApp."}
        </p>
        {phone && (
          <a href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110">
            {pet.ownerLinked ? "Also send on WhatsApp" : "Send on WhatsApp"}
          </a>
        )}
      </Card>
      <div className="flex gap-2">
        <Button variant="soft" className="flex-1" onClick={onAgain}>New visit</Button>
        <Link to={`/clinic/patients/${pet.id}`} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border bg-card text-sm font-semibold hover:bg-secondary">Patient record</Link>
      </div>
    </section>
  );
}
