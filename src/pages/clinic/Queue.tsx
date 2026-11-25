import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useData } from "@/app/providers";
import { Button, Card, Pill } from "@/components/kit";
import { formatDay, formatTime } from "@/lib/dates";
import type { QueueRow } from "@/data/client";
import type { VisitStatus } from "@/shared/schemas";

const next: Partial<Record<VisitStatus, { to: VisitStatus; label: string }>> = {
  confirmed: { to: "checked_in", label: "Check in" },
  checked_in: { to: "in_room", label: "Call in" },
};
const statusLabel: Record<VisitStatus, string> = {
  requested: "Requested",
  confirmed: "Confirmed",
  checked_in: "Waiting",
  in_room: "In room",
  done: "Done",
  cancelled: "Cancelled",
};

export default function Queue() {
  const data = useData();
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({ queryKey: ["clinic-queue"], queryFn: () => data.clinicQueue() });
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: VisitStatus }) => data.setVisitStatus(v.id, v.status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clinic-queue"] }),
  });

  const requests = rows.filter((r) => r.visit.status === "requested");
  const queue = rows.filter((r) => r.visit.status !== "requested").sort((a, b) => (a.visit.token ?? 0) - (b.visit.token ?? 0));

  return (
    <section className="grid gap-6 p-6 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3">
        <h1 className="text-lg font-semibold">Requests {requests.length > 0 && <Pill tone="warn">{requests.length}</Pill>}</h1>
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && requests.length === 0 && <Card className="text-sm text-muted-foreground">No new requests.</Card>}
        {requests.map(({ visit, pet }) => (
          <Card key={visit.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">
                  {pet.name} <span className="text-sm font-normal capitalize text-muted-foreground">{pet.breed ?? pet.species}</span>
                </div>
                <div className="text-sm text-muted-foreground">{pet.ownerName} {pet.ownerPhone && `· ${pet.ownerPhone}`}</div>
              </div>
              {visit.requestedFor && (
                <div className="text-right text-xs text-muted-foreground">
                  {formatDay(visit.requestedFor.slice(0, 10), { day: "numeric", month: "short" })}
                  <br />
                  {formatTime(visit.requestedFor)}
                </div>
              )}
            </div>
            {visit.reason && <div className="text-sm">{visit.reason}</div>}
            {visit.notesForDoctor && (
              <div className="rounded-lg bg-secondary p-3 text-sm">
                <div className="mb-0.5 text-xs font-medium text-muted-foreground">Note for doctor</div>
                {visit.notesForDoctor}
              </div>
            )}
            <div className="flex gap-2">
              <Button className="flex-1" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: visit.id, status: "confirmed" })}>
                Confirm
              </Button>
              <Button variant="soft" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: visit.id, status: "cancelled" })}>
                Decline
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Today's queue</h2>
        <Card className="overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Token</th>
                <th className="px-4 py-2.5 font-medium">Patient</th>
                <th className="px-4 py-2.5 font-medium">Reason</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    Queue is empty.
                  </td>
                </tr>
              )}
              {queue.map((r) => (
                <QueueLine key={r.visit.id} row={r} onStatus={(status) => setStatus.mutate({ id: r.visit.id, status })} />
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </section>
  );
}

function QueueLine({ row: { visit, pet }, onStatus }: { row: QueueRow; onStatus: (s: VisitStatus) => void }) {
  const step = next[visit.status];
  return (
    <tr className="border-t">
      <td className="px-4 py-3 text-lg font-semibold text-sage-deep">{visit.token ?? "–"}</td>
      <td className="px-4 py-3">
        <Link to={`/clinic/patients/${pet.id}`} className="font-medium hover:underline">
          {pet.name}
        </Link>
        <div className="text-xs text-muted-foreground">{pet.ownerName}</div>
      </td>
      <td className="px-4 py-3 text-muted-foreground">{visit.reason ?? "–"}</td>
      <td className="px-4 py-3">
        <Pill tone={visit.status === "in_room" ? "sage" : visit.status === "checked_in" ? "tan" : "neutral"}>{statusLabel[visit.status]}</Pill>
      </td>
      <td className="px-4 py-3 text-right">
        {step && (
          <Button variant="soft" className="min-h-9" onClick={() => onStatus(step.to)}>
            {step.label}
          </Button>
        )}
        {visit.status === "in_room" && (
          <Link to={`/clinic/quick-visit?pet=${pet.id}&visit=${visit.id}`} className="inline-flex min-h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            Start visit
          </Link>
        )}
      </td>
    </tr>
  );
}
