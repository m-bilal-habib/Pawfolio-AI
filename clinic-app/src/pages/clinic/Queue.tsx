import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ChevronDown, Inbox, ListOrdered, Search } from "lucide-react";
import { useData } from "@/app/providers";
import { useClinic } from "@/app/clinic-context";
import { Button, Card, EmptyState, ErrorState, fieldClass, PageHeader, Pill, SkeletonList, type Tone } from "@/components/kit";
import { PetAvatar } from "@/components/PetAvatar";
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

const statusTone: Partial<Record<VisitStatus, Tone>> = { confirmed: "sage", checked_in: "amber", in_room: "sky" };

/** Queue rows whose pet, owner, phone (3+ digits) or token match the search. */
export function matchesQueue(row: QueueRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const digits = s.replace(/\D/g, "");
  const { pet, visit } = row;
  return (
    pet.name.toLowerCase().includes(s) ||
    (pet.ownerName ?? "").toLowerCase().includes(s) ||
    (digits.length >= 3 && (pet.ownerPhone ?? "").replace(/\D/g, "").includes(digits)) ||
    (visit.token != null && (String(visit.token) === s.replace(/^#/, "")))
  );
}

export default function Queue() {
  const data = useData();
  const clinic = useClinic();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useVisitsRealtime([["clinic-queue"], ["clinic-activity"]]);

  const activity = useQuery({ queryKey: ["clinic-activity", clinic.clinicId], queryFn: () => data.clinicActivity() });
  const { data: rows = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["clinic-queue"],
    queryFn: () => data.clinicQueue(),
    refetchInterval: livePoll,
  });
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: VisitStatus; confirmedFor?: string }) =>
      data.setVisitStatus(v.id, v.status, { confirmedFor: v.confirmedFor }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["clinic-queue"] });
      void qc.invalidateQueries({ queryKey: ["clinic-activity"] });
    },
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; decline: string } | { id: string; suggest: string; note: string }) =>
      "decline" in v ? data.declineVisit(v.id, v.decline) : data.suggestVisitTime(v.id, v.suggest, v.note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clinic-queue"] }),
  });
  const failure = (setStatus.error ?? decide.error) as Error | null;

  const requests = rows.filter((r) => r.visit.status === "requested");
  const queue = rows
    .filter((r) => r.visit.status !== "requested")
    .sort((a, b) => (a.visit.token ?? 0) - (b.visit.token ?? 0));
  const shown = queue.filter((r) => matchesQueue(r, q));
  const seen = activity.data?.seenToday ?? 0;
  const total = seen + queue.length;

  return (
    <section className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Queue & Requests" subtitle="Answer booking requests and move today's patients through the clinic." />
      {failure && (
        <p role="alert" className="rounded-2xl border border-destructive/30 bg-pill-rose px-4 py-2.5 text-sm text-pill-rose-ink">
          {failure.message}
        </p>
      )}
      {isError ? (
        <ErrorState message="Could not load the queue." onRetry={() => void refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)]">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-forest">
              <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
                <Inbox className="size-4" aria-hidden />
              </span>
              Incoming requests {requests.length > 0 && <Pill tone="amber">{requests.length}</Pill>}
            </h2>
            {isLoading ? (
              <SkeletonList rows={2} label="Loading requests" />
            ) : requests.length === 0 ? (
              <EmptyState icon={<Inbox className="size-5" aria-hidden />} title="No new requests">
                Booking requests from owners in the Pawfolio app appear here as they arrive.
              </EmptyState>
            ) : (
              requests.map((row) => (
                <RequestCard
                  key={row.visit.id}
                  row={row}
                  busy={setStatus.isPending || decide.isPending}
                  onConfirm={(confirmedFor) => setStatus.mutate({ id: row.visit.id, status: "confirmed", confirmedFor })}
                  onDecline={(reason) => decide.mutate({ id: row.visit.id, decline: reason })}
                  onSuggest={(time, note) => decide.mutate({ id: row.visit.id, suggest: time, note })}
                />
              ))
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-forest">
                <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
                  <ListOrdered className="size-4" aria-hidden />
                </span>
                Today's queue
              </h2>
              <label className="relative w-full sm:w-64">
                <span className="sr-only">Search today's queue</span>
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or token" className={cn(fieldClass, "pl-9")} />
              </label>
            </div>
            <Card className="overflow-hidden p-0">
              {isLoading ? (
                <div className="p-4">
                  <SkeletonList rows={3} label="Loading the queue" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[40rem] text-sm">
                    <thead className="bg-[#f3f7ef] text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">Token</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Patient</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Time</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                        <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                            {q ? `No one in today's queue matches "${q}".` : "The queue is empty. Confirmed bookings and walk-ins get a token here."}
                          </td>
                        </tr>
                      )}
                      {shown.map((r) => (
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
                </div>
              )}
            </Card>
            <Card className="flex flex-wrap items-center gap-4 p-4">
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
                <CalendarClock className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-forest">
                  Patients seen today{" "}
                  <span className="text-primary">{activity.data ? `${seen} of ${total}` : "…"}</span>
                </div>
                <div
                  className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-secondary"
                  role="progressbar"
                  aria-label="Patients seen today"
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={seen}
                >
                  <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${total ? Math.round((seen / total) * 100) : 0}%` }} />
                </div>
              </div>
              <span className="text-xs text-muted-foreground">{queue.length} still in the queue</span>
            </Card>
          </div>
        </div>
      )}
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
      <div className="flex items-start gap-3">
        <PetAvatar pet={pet} className="size-11" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {pet.name} <span className="text-sm font-normal text-muted-foreground">{petIdentityLine(pet)}</span>
          </div>
          <div className="text-sm text-muted-foreground">{[pet.ownerName, pet.ownerPhone].filter(Boolean).join(" · ")}</div>
        </div>
        {visit.requestedFor && (
          <div className="shrink-0 rounded-xl bg-secondary px-2.5 py-1.5 text-right text-xs font-medium text-muted-foreground">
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
      <button type="button" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails} className="tap cursor-pointer self-start text-xs font-semibold text-primary underline">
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
            Accept
          </Button>
          <Button variant="soft" disabled={busy} onClick={() => { setText(""); setSuggestTime(toLocalInput(visit.suggestedFor ?? visit.requestedFor)); setMode("suggest"); }}>
            Suggest another time
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => { setText(""); setMode("decline"); }}>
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
  const [completing, setCompleting] = useState(false);
  return (
    <Fragment>
      <tr className="border-t align-middle transition-colors hover:bg-surface">
        <td className="px-4 py-3">
          <span className="grid size-9 place-items-center rounded-xl bg-accent font-display text-base font-black text-primary">{visit.token ?? "–"}</span>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-3">
            <PetAvatar pet={pet} className="size-10 shrink-0 text-xl" />
            <div className="min-w-[11rem]">
          <button type="button" onClick={onToggle} className="tap flex cursor-pointer items-center gap-1.5 text-left font-semibold hover:underline" aria-expanded={expanded}>
            {pet.name}
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden />
          </button>
          <div className="text-xs text-muted-foreground">{[pet.ownerName, visit.reason].filter(Boolean).join(" · ")}</div>
          {visit.examinedByName ? (
            <div className="text-xs font-medium text-primary">Examined by {visit.examinedByName}</div>
          ) : pet.lastDoctorName ? (
            <div className="text-xs text-muted-foreground">Last seen by {pet.lastDoctorName}</div>
          ) : null}
            </div>
          </div>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{visit.confirmedFor ? formatTime(visit.confirmedFor) : "Walk-in"}</td>
        <td className="px-4 py-3">
          <Pill tone={statusTone[visit.status] ?? "neutral"}>{statusLabel[visit.status]}</Pill>
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {step && (
              <Button variant={step.to === "in_room" ? "primary" : "soft"} className="whitespace-nowrap" disabled={busy} onClick={() => onStatus(step.to)}>
                {step.label}
              </Button>
            )}
            {canNoShow && (
              <Button variant="ghost" className="whitespace-nowrap" disabled={busy} onClick={() => onStatus("no_show")}>
                No-show
              </Button>
            )}
            {visit.status === "in_room" && !completing && (
              <>
                <Link to={`/clinic/quick-visit?pet=${pet.id}&visit=${visit.id}`} className="tap text-xs font-medium whitespace-nowrap text-muted-foreground underline">
                  Type instead
                </Link>
                <Link to={`/clinic/scribe?pet=${pet.id}&visit=${visit.id}`} className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold whitespace-nowrap text-primary-foreground transition hover:brightness-110">
                  Record visit
                </Link>
                <Button variant="soft" className="whitespace-nowrap" disabled={busy} onClick={() => setCompleting(true)}>
                  Complete
                </Button>
              </>
            )}
            {visit.status === "in_room" && completing && (
              <span className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-pill-amber px-2 py-1">
                <span className="text-xs font-medium text-pill-amber-ink">Close without visit notes?</span>
                <Button disabled={busy} onClick={() => onStatus("done")}>
                  Yes, complete
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setCompleting(false)}>
                  Back
                </Button>
              </span>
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
