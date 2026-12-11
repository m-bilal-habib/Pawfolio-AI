import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, FileText } from "lucide-react";
import { useData } from "@/app/providers";
import { Pill, ProvenanceBadge } from "@/components/kit";
import { daysUntil, formatDay } from "@/lib/dates";
import type { Pet, Visit } from "@/shared/schemas";
import { OwnerContact } from "./OwnerContact";

/** What the vet needs before the patient walks in. Read-only; no AI call. */
export function PreVisitCard({ visit, pet, message }: { visit: Visit; pet: Pet; message?: string }) {
  const data = useData();
  const { data: info, isLoading } = useQuery({ queryKey: ["pre-visit", pet.id], queryFn: () => data.preVisitInfo(pet.id) });

  return (
    <div className="space-y-3 text-sm">
      {visit.notesForDoctor && (
        <div className="rounded-lg bg-secondary p-3">
          <div className="mb-0.5 text-xs font-medium text-muted-foreground">Note for doctor</div>
          {visit.notesForDoctor}
        </div>
      )}
      {pet.allergies.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-warn/30 px-3 py-2 font-medium">
          <AlertTriangle className="size-4" aria-hidden /> Allergies: {pet.allergies.join(", ")}
        </div>
      )}
      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {info && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Vaccines</div>
            {info.vaccines.length === 0 && <p className="text-muted-foreground">None recorded.</p>}
            {info.vaccines.map((v) => {
              const left = v.dueOn ? daysUntil(v.dueOn) : null;
              return (
                <div key={v.id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    {v.title} <ProvenanceBadge value={v.provenance} />
                  </span>
                  {left !== null && <Pill tone={left < 0 ? "warn" : left <= 30 ? "tan" : "sage"}>{left < 0 ? `Overdue ${-left}d` : left <= 30 ? `Due in ${left}d` : `Due ${formatDay(v.dueOn!, { month: "short", year: "numeric" })}`}</Pill>}
                </div>
              );
            })}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Documents</div>
            {info.documents.length === 0 && <p className="text-muted-foreground">None uploaded.</p>}
            {info.documents.map((d) => (
              <div key={d.id} className="flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" aria-hidden />
                <span className="flex-1">{d.title}</span>
                <span className="text-xs text-muted-foreground">{formatDay(d.occurredOn)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {info && <p className="text-xs text-muted-foreground">{info.lastVisitOn ? `Last visit ${formatDay(info.lastVisitOn)}` : "No previous visit here."}</p>}
      <OwnerContact pet={pet} message={message} />
    </div>
  );
}
