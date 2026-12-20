import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Syringe, UserRoundPen } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useOptionalDoctor } from "@/app/doctor-context";
import { useData } from "@/app/providers";
import { Button, fieldClass, Pill } from "@/components/kit";
import { VisitDocActions } from "@/components/VisitDocActions";
import type { PatientProfile } from "@/data/client";
import { formatDay } from "@/lib/dates";
import { visitMedicines, visitVaccines } from "@/shared/visit-document";
import { visitSequence } from "@/shared/visit-history";

/** First sentence of the assessment (or the summary), so each visit reads at a glance. */
function headline(text: string | undefined): string | undefined {
  const t = text?.trim();
  if (!t) return undefined;
  const first = t.split(/(?<=[.!?])\s+/)[0];
  return first.length > 160 ? `${first.slice(0, 157)}…` : first;
}

/**
 * Every completed visit as Visit #1, #2, ... in the order they happened, shared by all doctors of the clinic:
 * who examined, the assessment, medicines, follow-up and vaccine tags, and the visit report PDF.
 */
export function VisitHistory({ profile }: { profile: PatientProfile }) {
  const clinic = useClinic();
  const seq = useMemo(() => visitSequence(profile.visits), [profile.visits]);

  return (
    <section aria-labelledby="visit-history" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="visit-history" className="font-semibold">Visit history</h2>
        <span className="text-xs text-muted-foreground">{seq.length === 0 ? "No visits yet" : `${seq.length} visit${seq.length > 1 ? "s" : ""}`}</span>
      </div>
      {seq.length === 0 && (
        <p className="rounded-xl bg-secondary px-4 py-6 text-center text-sm text-muted-foreground">
          No completed visits yet. Saved Scribe or Quick Visit notes appear here as Visit #1, #2…
        </p>
      )}
      <ol className="relative space-y-3 border-l-2 border-border pl-5">
        {seq.map(({ visit, number, day }) => {
          const meds = visitMedicines(profile.care, visit);
          const vaccines = visitVaccines(profile.vaccines, visit);
          const assessment = headline(visit.soap?.assessment) ?? headline(visit.summary?.whatHappened?.en);
          return (
            <li key={visit.id} className="relative rounded-xl border bg-card p-4">
              <span className="absolute -left-[1.95rem] top-4 grid size-6 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground" aria-hidden>
                {number}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">Visit #{number}</span>
                <span className="text-sm text-muted-foreground">{formatDay(day, { day: "numeric", month: "short", year: "numeric" })}</span>
                {visit.examinedByName ? <Pill tone="sage">Examined by {visit.examinedByName}</Pill> : <Pill>Doctor not recorded</Pill>}
                <AssignDoctor visitId={visit.id} current={visit.doctorId} named={!!visit.examinedByName} />
                {visit.verification === "awaiting_vet" && <Pill tone="tan">Awaiting vet</Pill>}
              </div>
              {visit.reason && <p className="mt-1 text-sm">{visit.reason}</p>}
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Diagnosis / Assessment: </span>
                {assessment ?? "Not recorded"}
              </p>
              {meds.length > 0 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Medicines: </span>
                  {meds.map((m) => [m.title, m.dose].filter(Boolean).join(" ")).join(", ")}
                </p>
              )}
              {(visit.summary?.nextVisitOn || vaccines.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {visit.summary?.nextVisitOn && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 text-xs text-info">
                      <CalendarClock className="size-3" aria-hidden /> Follow-up {formatDay(visit.summary.nextVisitOn, { day: "numeric", month: "short" })}
                    </span>
                  )}
                  {vaccines.map((v) => (
                    <span key={v.id} className="inline-flex items-center gap-1 rounded-full bg-sage-soft/40 px-2 py-0.5 text-xs text-sage-deep">
                      <Syringe className="size-3" aria-hidden /> {v.title}
                      {v.dueOn ? `, next dose ${formatDay(v.dueOn, { day: "numeric", month: "short", year: "numeric" })}` : ""}
                    </span>
                  ))}
                </div>
              )}
              <VisitDocActions
                className="mt-3"
                allowPrint
                input={{
                  clinic: clinic.profile,
                  pet: profile.pet,
                  visit,
                  care: profile.care,
                  vaccines: profile.vaccines,
                  weights: profile.weights,
                  visitNumber: number,
                }}
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * "Who examined?" for a saved visit: a vet or the clinic admin can set or correct it (set_visit_doctor checks the
 * same rule on the server). The report and the visit list then show the doctor.
 */
function AssignDoctor({ visitId, current, named }: { visitId: string; current?: string; named: boolean }) {
  const clinic = useClinic();
  const doctors = useOptionalDoctor();
  const data = useData();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const allowed = (clinic.role === "vet" || clinic.isAdmin) && !clinic.isDemo && !!doctors && doctors.doctors.length > 0;
  if (!allowed) return null;

  const save = async () => {
    if (!choice) return;
    setBusy(true);
    setError(undefined);
    try {
      await data.assignVisitDoctor(visitId, choice);
      setOpen(false);
      // Refresh in the background: waiting would also wait for slow queries such as the AI brief.
      void qc.invalidateQueries();
    } catch (e) {
      setError((e as Error).message || "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="tap inline-flex cursor-pointer items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
        <UserRoundPen className="size-3.5" aria-hidden /> {named ? "Change doctor" : "Assign doctor"}
      </button>
    );
  }
  return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <select aria-label="Doctor who examined" value={choice} onChange={(e) => setChoice(e.target.value)} className={`${fieldClass} w-auto min-w-44 py-1.5`}>
        <option value="">Choose the doctor…</option>
        {doctors!.doctors.map((d) => (
          <option key={d.id} value={d.id}>{d.name}</option>
        ))}
      </select>
      <Button variant="soft" loading={busy} disabled={!choice || choice === current} onClick={save}>Save</Button>
      <Button variant="soft" onClick={() => { setOpen(false); setError(undefined); }}>Cancel</Button>
      {error && <span role="alert" className="w-full text-xs text-destructive">{error}</span>}
    </span>
  );
}
