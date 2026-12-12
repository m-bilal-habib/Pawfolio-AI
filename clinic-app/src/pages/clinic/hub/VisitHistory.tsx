import { useMemo } from "react";
import { CalendarClock, Syringe } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { Pill } from "@/components/kit";
import { VisitDocActions } from "@/components/VisitDocActions";
import type { PatientProfile } from "@/data/client";
import { formatDay } from "@/lib/dates";
import { env } from "@/lib/env";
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
 * who examined, the assessment, medicines, follow-up and vaccine tags, and the SOAP PDF.
 */
export function VisitHistory({ profile }: { profile: PatientProfile }) {
  const { clinicName } = useClinic();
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
                {visit.verification === "awaiting_vet" && <Pill tone="tan">Awaiting vet</Pill>}
              </div>
              {visit.reason && <p className="mt-1 text-sm">{visit.reason}</p>}
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Assessment: </span>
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
                      {v.dueOn ? `, due ${formatDay(v.dueOn, { day: "numeric", month: "short" })}` : ""}
                    </span>
                  ))}
                </div>
              )}
              <VisitDocActions
                className="mt-3"
                allowPrint
                input={{
                  audience: "clinic",
                  clinic: { name: clinicName, phone: env.clinicPhone || undefined },
                  pet: profile.pet,
                  visit,
                  care: profile.care,
                  vaccines: profile.vaccines,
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
