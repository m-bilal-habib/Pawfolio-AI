import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, ChevronRight } from "lucide-react";
import { useData } from "@/app/providers";
import { usePet } from "@/app/pet-context";
import { Button, Card, ClinicContact, Field, fieldClass, Pill, Sheet } from "@/components/kit";
import { formatDay, formatTime, localDay } from "@/lib/dates";
import { livePoll, useVisitsRealtime } from "@/hooks/useVisitsRealtime";
import { cn } from "@/lib/utils";
import type { VisitStatus } from "@/shared/schemas";

const steps: { status: VisitStatus; label: string }[] = [
  { status: "requested", label: "Requested" },
  { status: "confirmed", label: "Confirmed" },
  { status: "checked_in", label: "Checked in" },
  { status: "in_room", label: "In room" },
];

export default function Visits() {
  const data = useData();
  const { pet } = usePet();
  const [booking, setBooking] = useState(false);
  useVisitsRealtime([["queue", pet.id], ["visits", pet.id]]);
  const { data: queue } = useQuery({ queryKey: ["queue", pet.id], queryFn: () => data.myQueue(pet.id), refetchInterval: livePoll });
  const { data: visits = [] } = useQuery({ queryKey: ["visits", pet.id], queryFn: () => data.listVisits(pet.id), refetchInterval: livePoll });
  const past = visits.filter((v) => v.status === "done");

  const stepIdx = queue ? steps.findIndex((s) => s.status === queue.visit.status) : -1;

  return (
    <section className="space-y-4 p-4">
      {queue && (queue.visit.status === "cancelled" || queue.visit.status === "no_show") ? (
        <Card className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-medium">{queue.visit.reason ?? "Visit"}</div>
            <Pill tone="warn">{queue.visit.status === "no_show" ? "Missed" : "Declined"}</Pill>
          </div>
          <p className="text-sm text-muted-foreground">
            {queue.visit.status === "no_show" ? "The clinic marked this visit as missed. You can book a new time." : "The clinic could not fit this request in. Please book another time or call the clinic."}
          </p>
          <ClinicContact message={`Hi, I'd like to rebook a visit for ${pet.name}.`} />
        </Card>
      ) : queue ? (
        <Card className="space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-sm text-muted-foreground">{queue.visit.reason ?? "Visit"}</div>
              {queue.visit.confirmedFor && <div className="text-sm">{formatDay(queue.visit.confirmedFor.slice(0, 10))}, {formatTime(queue.visit.confirmedFor)}</div>}
            </div>
            {queue.visit.token && (
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Token</div>
                <div className="text-3xl font-semibold leading-none text-sage-deep">{queue.visit.token}</div>
              </div>
            )}
          </div>
          {queue.position !== undefined && (
            <Pill tone="sage">{queue.position === 1 ? "You're next" : `${queue.position - 1} ahead of you`}</Pill>
          )}
          <ol className="grid grid-cols-4 gap-1">
            {steps.map((s, i) => (
              <li key={s.status} className="text-center text-xs">
                <div className={cn("mb-1 h-1.5 rounded-full", i <= stepIdx ? "bg-sage-deep" : "bg-border")} />
                <span className={i <= stepIdx ? "font-medium" : "text-muted-foreground"}>{s.label}</span>
              </li>
            ))}
          </ol>
          <ClinicContact message={`Hi, this is about ${pet.name}'s visit${queue.visit.token ? ` (token ${queue.visit.token})` : ""}.`} />
        </Card>
      ) : (
        <Card className="space-y-3 text-center">
          <p className="text-sm text-muted-foreground">No upcoming visit.</p>
        </Card>
      )}

      <Button className="w-full" variant={queue ? "soft" : "primary"} onClick={() => setBooking(true)}>
        <CalendarPlus className="size-4" /> Book a visit
      </Button>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Past visits</h2>
        {past.length === 0 && <p className="text-sm text-muted-foreground">No past visits.</p>}
        {past.map((v) => (
          <Link key={v.id} to={`/app/visits/${v.id}`}>
            <Card className="mb-2 flex items-center justify-between">
              <div>
                <div className="font-medium">{v.reason ?? "Visit"}</div>
                <div className="text-sm text-muted-foreground">{formatDay(localDay(new Date(v.summary?.savedAt ?? v.createdAt)))}</div>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Card>
          </Link>
        ))}
      </div>

      <BookSheet open={booking} onClose={() => setBooking(false)} />
    </section>
  );
}

interface BookValues {
  reason: string;
  when: string;
  notes: string;
}

function BookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const qc = useQueryClient();
  const { pet } = usePet();
  const { register, handleSubmit, reset } = useForm<BookValues>({ defaultValues: { reason: "", when: "", notes: "" } });
  const book = useMutation({
    mutationFn: (v: BookValues) =>
      data.requestVisit({
        petId: pet.id,
        reason: v.reason || undefined,
        notesForDoctor: v.notes || undefined,
        requestedFor: v.when ? new Date(v.when).toISOString() : undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue"] });
      qc.invalidateQueries({ queryKey: ["visits"] });
      reset();
      onClose();
    },
  });

  return (
    <Sheet open={open} onClose={onClose} title={`Book a visit for ${pet.name}`}>
      <form onSubmit={handleSubmit((v) => book.mutate(v))} className="space-y-3">
        <Field label="Reason">
          <input className={fieldClass} placeholder="e.g. Checkup, vaccine, limping" {...register("reason")} />
        </Field>
        <Field label="Preferred time (optional)">
          <input type="datetime-local" className={fieldClass} {...register("when")} />
        </Field>
        <Field label="Notes for the doctor (optional)">
          <textarea placeholder="e.g. He has been scratching his ear since yesterday." rows={3} className={fieldClass} {...register("notes")} />
        </Field>
        <Button type="submit" className="w-full" disabled={book.isPending}>
          Send request
        </Button>
      </form>
    </Sheet>
  );
}
