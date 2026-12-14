import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, fieldClass, Pill } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { livePoll, useVisitsRealtime } from "@/hooks/useVisitsRealtime";
import { formatDay, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { petIdentityLine } from "@/shared/profile";
import type { QueueRow } from "@/data/client";
import type { VisitStatus } from "@/shared/schemas";
import { PreVisitCard } from "./PreVisitCard";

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
  no_show: "No-show",
};

/** Value for <input type="datetime-local"> in the browser's local time. */
const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function Queue() {
  const data = useData();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  useVisitsRealtime([["clinic-queue"]]);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["clinic-queue"],
    queryFn: () => data.clinicQueue(),
    refetchInterval: livePoll,
  });
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: VisitStatus; confirmedFor?: string }) =>
      data.setVisitStatus(v.id, v.status, { confirmedFor: v.confirmedFor }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clinic-queue"] }),
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; decline: string } | { id: string; suggest: string; note: string }) =>
      "decline" in v ? data.declineVisit(v.id, v.decline) : data.suggestVisitTime(v.id, v.suggest, v.note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clinic-queue"] }),
  });
  const failure = (setStatus.error ?? decide.error) as Error | null;

  const requests = rows.filter((r) => r.visit.status === "requested");
  const queue = rows.filter((r) => r.visit.status !== "requested").sort((a, b) => (a.visit.token ?? 0) - (b.visit.token ?? 0));

  if (isLoading) return <PawLoader label="Loading the queue" />;

  return (
    <section className="space-y-4 p-6">
      {failure && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {failure.message}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
        <div className="space-y-3">
          <h1 className="text-lg font-semibold">Requests {requests.length > 0 && <Pill tone="warn">{requests.length}</Pill>}</h1>
          {requests.length === 0 && <Card className="text-sm text-muted-foreground">No new requests.</Card>}
          {requests.map((row) => (
            <RequestCard
              key={row.visit.id}
              row={row}
              busy={setStatus.isPending || decide.isPending}
              onConfirm={(confirmedFor) => setStatus.mutate({ id: row.visit.id, status: "confirmed", confirmedFor })}
              onDecline={(reason) => decide.mutate({ id: row.visit.id, decline: reason })}
              onSuggest={(time, note) => decide.mutate({ id: row.visit.id, suggest: time, note })}
            />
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
                  <th className="px-4 py-2.5 font-medium">Time</th>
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
                  <QueueLine
                    key={r.visit.id}
                    row={r}
                    expanded={open === r.visit.id}
                    onToggle={() => setOpen(open === r.visit.id ? null : r.visit.id)}
                    busy={setStatus.isPending}
                    onStatus={(status) => setStatus.mutate({ id: r.visit.id, status })}
                  />
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </section>
  );
}

function RequestCard({
  row: { visit, pet },
  busy,
  onConfirm,
  onDecline,
  onSuggest,
}: {
  row: QueueRow;
  busy: boolean;
  onConfirm: (confirmedFor?: string) => void;
  onDecline: (reason: string) => void;
  onSuggest: (time: string, note: string) => void;
}) {
  const [mode, setMode] = useState<"confirm" | "suggest" | "decline" | null>(null);
  const [suggestTime, setSuggestTime] = useState("");
  const [text, setText] = useState(visit.decisionReason ?? "");
  const [time, setTime] = useState(toLocalInput(visit.requestedFor));
  const [showDetails, setShowDetails] = useState(false);

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-medium">
            {pet.name} <span className="text-sm font-normal text-muted-foreground">{petIdentityLine(pet)}</span>
          </div>
          <div className="text-sm text-muted-foreground">{[pet.ownerName, pet.ownerPhone].filter(Boolean).join(" · ")}</div>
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
      {visit.notesForDoctor && !showDetails && (
        <div className="rounded-lg bg-secondary p-3 text-sm">
          <div className="mb-0.5 text-xs font-medium text-muted-foreground">Note for doctor</div>
          {visit.notesForDoctor}
        </div>
      )}
      {showDetails && <PreVisitCard visit={visit} pet={pet} message={`Hi, this is about ${pet.name}'s visit request.`} />}
      <button type="button" onClick={() => setShowDetails((v) => !v)} className="text-xs font-medium text-muted-foreground underline">
        {showDetails ? "Hide details" : "Details, vaccines, documents"}
      </button>

      {visit.suggestedFor && mode === null && (
        <div className="rounded-lg bg-secondary p-3 text-sm">
          <div className="text-xs font-medium text-muted-foreground">Waiting for the owner</div>
          You suggested {formatDay(visit.suggestedFor.slice(0, 10), { day: "numeric", month: "short" })} at {formatTime(visit.suggestedFor)}.
          They can accept it in the app or ask for another time. You can still confirm the original time below.
        </div>
      )}

      {mode === "confirm" && (
        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Appointment time</span>
            <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
          </label>
          <div className="flex gap-2">
            <Button className="flex-1" loading={busy} onClick={() => onConfirm(time ? new Date(time).toISOString() : undefined)}>
              Confirm and assign token
            </Button>
            <Button variant="soft" disabled={busy} onClick={() => setMode(null)}>
              Back
            </Button>
          </div>
        </div>
      )}

      {mode === "suggest" && (
        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Suggested time</span>
            <input type="datetime-local" value={suggestTime} onChange={(e) => setSuggestTime(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Note for the owner (optional)</span>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} className={fieldClass} placeholder="e.g. The doctor is in surgery at that time" />
          </label>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              loading={busy}
              disabled={!suggestTime}
              onClick={() => onSuggest(new Date(suggestTime).toISOString(), text)}
            >
              Send suggestion
            </Button>
            <Button variant="soft" disabled={busy} onClick={() => setMode(null)}>
              Back
            </Button>
          </div>
        </div>
      )}

      {mode === "decline" && (
        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Reason (the owner will see this)</span>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} className={fieldClass} placeholder="e.g. The clinic is closed that day" />
          </label>
          <div className="flex gap-2">
            <Button className="flex-1" loading={busy} disabled={!text.trim()} onClick={() => onDecline(text)}>
              Decline request
            </Button>
            <Button variant="soft" disabled={busy} onClick={() => setMode(null)}>
              Back
            </Button>
          </div>
        </div>
      )}

      {mode === null && (
        <div className="flex flex-wrap gap-2">
          <Button className="flex-1" disabled={busy} onClick={() => setMode("confirm")}>
            Confirm
          </Button>
          <Button variant="soft" disabled={busy} onClick={() => { setText(""); setSuggestTime(toLocalInput(visit.suggestedFor ?? visit.requestedFor)); setMode("suggest"); }}>
            Suggest time
          </Button>
          <Button variant="soft" disabled={busy} onClick={() => { setText(""); setMode("decline"); }}>
            Decline
          </Button>
        </div>
      )}
    </Card>
  );
}

function QueueLine({
  row: { visit, pet },
  expanded,
  onToggle,
  busy,
  onStatus,
}: {
  row: QueueRow;
  expanded: boolean;
  onToggle: () => void;
  busy: boolean;
  onStatus: (s: VisitStatus) => void;
}) {
  const step = next[visit.status];
  const canNoShow = visit.status === "confirmed" || visit.status === "checked_in";
  return (
    <Fragment>
      <tr className="border-t">
        <td className="px-4 py-3 text-lg font-semibold text-sage-deep">{visit.token ?? "–"}</td>
        <td className="px-4 py-3">
          <button type="button" onClick={onToggle} className="flex items-center gap-1.5 text-left font-medium hover:underline" aria-expanded={expanded}>
            {pet.name}
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden />
          </button>
          <div className="text-xs text-muted-foreground">{pet.ownerName}</div>
          {visit.examinedByName ? (
            <div className="text-xs font-medium text-primary">Examined by {visit.examinedByName}</div>
          ) : pet.lastDoctorName ? (
            <div className="text-xs text-muted-foreground">Last seen by {pet.lastDoctorName}</div>
          ) : null}
        </td>
        <td className="px-4 py-3 text-muted-foreground">{visit.confirmedFor ? formatTime(visit.confirmedFor) : "–"}</td>
        <td className="px-4 py-3">
          <Pill tone={visit.status === "in_room" ? "sage" : visit.status === "checked_in" ? "tan" : "neutral"}>{statusLabel[visit.status]}</Pill>
        </td>
        <td className="px-4 py-3">
          <div className="flex justify-end gap-2">
            {step && (
              <Button variant="soft" className="min-h-9" disabled={busy} onClick={() => onStatus(step.to)}>
                {step.label}
              </Button>
            )}
            {canNoShow && (
              <Button variant="ghost" className="min-h-9" disabled={busy} onClick={() => onStatus("no_show")}>
                No-show
              </Button>
            )}
            {visit.status === "in_room" && (
              <>
                <Link to={`/clinic/quick-visit?pet=${pet.id}&visit=${visit.id}`} className="self-center text-xs text-muted-foreground underline">
                  Type instead
                </Link>
                <Link to={`/clinic/scribe?pet=${pet.id}&visit=${visit.id}`} className="inline-flex min-h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:brightness-110">
                  Record visit
                </Link>
              </>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="border-t bg-secondary/40">
          <td colSpan={5} className="px-4 py-4">
            <PreVisitCard
              visit={visit}
              pet={pet}
              message={visit.token ? `Hi, your visit for ${pet.name} is token ${visit.token}${visit.confirmedFor ? ` at ${formatTime(visit.confirmedFor)}` : ""}.` : undefined}
            />
          </td>
        </tr>
      )}
    </Fragment>
  );
}
