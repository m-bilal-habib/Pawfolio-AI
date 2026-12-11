import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarPlus, Check, ChevronLeft, ChevronRight, SkipForward } from "lucide-react";
import { useData } from "@/app/providers";
import { CURRENT_USER, usePet } from "@/app/pet-context";
import { Button, Card, Pill, Segmented } from "@/components/kit";
import { addDays, formatDay, formatTime, localDay, monthGrid, monthLabel } from "@/lib/dates";
import { env } from "@/lib/env";
import { downloadIcs } from "@/lib/ics";
import { cn } from "@/lib/utils";
import type { TodayDose } from "@/data/client";
import type { CalendarEvent, CareItem } from "@/shared/schemas";

type Tab = "today" | "calendar" | "reminders";

export default function Today() {
  const [tab, setTab] = useState<Tab>("today");
  return (
    <section className="space-y-4 p-4">
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "today", label: "Today" },
          { value: "calendar", label: "Calendar" },
          { value: "reminders", label: "Reminders" },
        ]}
      />
      {tab === "today" && <TodayTab />}
      {tab === "calendar" && <CalendarTab />}
      {tab === "reminders" && <RemindersTab />}
    </section>
  );
}

function useDoses(petId: string, day: string) {
  const data = useData();
  return useQuery({ queryKey: ["doses", petId, day], queryFn: () => data.todayDoses(petId, day) });
}

function useCareItems(petId: string) {
  const data = useData();
  return useQuery({ queryKey: ["care", petId], queryFn: () => data.listCareItems(petId) });
}

function DoseRow({ row, interactive }: { row: TodayDose; interactive: boolean }) {
  const data = useData();
  const qc = useQueryClient();
  const { slot, log } = row;
  const log$ = useMutation({
    mutationFn: (status: "given" | "skipped") =>
      data.logDose({ careItemId: slot.careItemId, scheduledFor: slot.scheduledFor, status, loggedBy: CURRENT_USER }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doses"] }),
  });
  const overdue = !log && Date.parse(slot.scheduledFor) < Date.now() - 30 * 60_000;

  return (
    <Card className={cn("space-y-3", log?.status === "given" && "bg-secondary")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium">{slot.title}</div>
          <div className="text-sm text-muted-foreground">{[slot.dose, formatTime(slot.scheduledFor)].filter(Boolean).join(" · ")}</div>
        </div>
        {overdue && <Pill tone="warn">Overdue</Pill>}
        {log && (
          <Pill tone={log.status === "given" ? "sage" : "neutral"}>
            {log.status === "given" ? "Given" : "Skipped"} by {log.loggedBy}, {formatTime(log.loggedAt)}
          </Pill>
        )}
      </div>
      {!log && interactive && (
        <div className="flex gap-2">
          <Button variant="sage" className="flex-1" disabled={log$.isPending} onClick={() => log$.mutate("given")}>
            <Check className="size-4" /> Given
          </Button>
          <Button variant="soft" className="flex-1" disabled={log$.isPending} onClick={() => log$.mutate("skipped")}>
            <SkipForward className="size-4" /> Skip
          </Button>
        </div>
      )}
    </Card>
  );
}

function TodayTab() {
  const { pet } = usePet();
  const day = localDay();
  const { data: doses, isLoading } = useDoses(pet.id, day);
  const { data: care } = useCareItems(pet.id);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const open = (doses ?? []).filter((d) => !d.log);
  const done = (doses ?? []).filter((d) => d.log);
  const now = Date.now();
  const due = open.filter((d) => Date.parse(d.slot.scheduledFor) <= now + 30 * 60_000);
  const later = open.filter((d) => !due.includes(d));
  const notes = (care ?? []).filter((c) => c.active && c.rule.kind !== "scheduled");

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{formatDay(day, { weekday: "long", day: "numeric", month: "long" })}</p>
      {!doses?.length && <Card className="text-sm text-muted-foreground">Nothing scheduled today.</Card>}
      <Group title="Due now" rows={due} interactive />
      <Group title="Later today" rows={later} interactive />
      <Group title="Done" rows={done} interactive={false} />
      {notes.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">Also</h2>
          {notes.map((c) => (
            <Card key={c.id}>
              <div className="font-medium">{c.title}</div>
              <div className="text-sm text-muted-foreground">{c.instructions ?? "As needed"}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Group({ title, rows, interactive }: { title: string; rows: TodayDose[]; interactive: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.map((r) => (
        <DoseRow key={`${r.slot.careItemId}${r.slot.scheduledFor}`} row={r} interactive={interactive} />
      ))}
    </div>
  );
}

const dot: Record<CalendarEvent["kind"], string> = {
  dose: "bg-sage",
  vaccine: "bg-tan",
  visit: "bg-sage-deep",
  followup: "bg-warn",
};

function CalendarTab() {
  const data = useData();
  const { pet } = usePet();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(localDay());

  const grid = monthGrid(ym.y, ym.m);
  const from = grid.find(Boolean)!;
  const to = [...grid].reverse().find(Boolean)!;
  const { data: events = [] } = useQuery({
    queryKey: ["events", pet.id, from, to],
    queryFn: () => data.calendarEvents(pet.id, from, to),
  });
  const { data: doses = [] } = useDoses(pet.id, selected);

  const step = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const dayEvents = events.filter((e) => e.date === selected && e.kind !== "dose");

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <Button variant="ghost" aria-label="Previous month" onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <div className="font-medium">{monthLabel(ym.y, ym.m)}</div>
          <Button variant="ghost" aria-label="Next month" onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <div key={i}>{d}</div>
          ))}
          {grid.map((day, i) =>
            day ? (
              <button
                key={day}
                onClick={() => setSelected(day)}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center rounded-lg text-sm text-foreground",
                  selected === day && "bg-primary text-primary-foreground",
                  day === localDay() && selected !== day && "border border-sage-deep",
                )}
              >
                {Number(day.slice(8))}
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {[...new Set(events.filter((e) => e.date === day).map((e) => e.kind))].slice(0, 3).map((k) => (
                    <i key={k} className={cn("size-1.5 rounded-full", dot[k])} />
                  ))}
                </span>
              </button>
            ) : (
              <div key={`b${i}`} />
            ),
          )}
        </div>
      </Card>
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">{formatDay(selected, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {dayEvents.map((e) => (
          <Card key={e.kind + e.label} className="flex items-center gap-3">
            <i className={cn("size-2.5 rounded-full", dot[e.kind])} />
            {e.label}
          </Card>
        ))}
        {doses.map((r) => (
          <DoseRow key={r.slot.scheduledFor + r.slot.careItemId} row={r} interactive={selected === localDay()} />
        ))}
        {!dayEvents.length && !doses.length && <p className="text-sm text-muted-foreground">Nothing on this day.</p>}
      </div>
    </div>
  );
}

function describe(c: CareItem): string {
  const r = c.rule;
  if (r.kind === "scheduled") {
    return `${r.times.length}× a day${r.durationDays ? `, ${r.durationDays} days` : ""}`;
  }
  return r.kind === "as_needed" ? "As needed" : "Instruction";
}

function RemindersTab() {
  const data = useData();
  const qc = useQueryClient();
  const { pet } = usePet();
  const { data: care = [] } = useCareItems(pet.id);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [feed, setFeed] = useState("");
  const getFeed = useMutation({ mutationFn: () => data.calendarFeedUrl(pet.id), onSuccess: (u) => setFeed(u ?? "") });
  const toggle = useMutation({
    mutationFn: (v: { id: string; on: boolean }) => data.setReminder(v.id, v.on),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["care"] }),
  });

  const exportIcs = async () => {
    const today = localDay();
    const events = [];
    for (let i = 0; i < 14; i++) {
      const rows = await data.todayDoses(pet.id, addDays(today, i));
      for (const { slot } of rows) {
        const item = care.find((c) => c.id === slot.careItemId);
        if (item?.remind) events.push({ uid: `${slot.careItemId}-${slot.scheduledFor}`, start: slot.scheduledFor, title: `${pet.name}: ${slot.title}`, description: slot.dose });
      }
    }
    downloadIcs(`${pet.name}-care.ics`, events);
  };

  const scheduled = care.filter((c) => c.rule.kind === "scheduled");
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {scheduled.length === 0 && <Card className="text-sm text-muted-foreground">No scheduled care yet.</Card>}
        {scheduled.map((c) => (
          <Card key={c.id} className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">{c.title}</div>
              <div className="text-sm text-muted-foreground">{describe(c)}</div>
            </div>
            <button
              role="switch"
              aria-checked={c.remind}
              aria-label={`Remind me about ${c.title}`}
              onClick={() => toggle.mutate({ id: c.id, on: !c.remind })}
              className={cn("relative h-6 w-11 rounded-full transition-colors", c.remind ? "bg-sage-deep" : "bg-border")}
            >
              <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", c.remind ? "left-[22px]" : "left-0.5")} />
            </button>
          </Card>
        ))}
      </div>
      {perm !== "unsupported" && (
        <Button
          variant="soft"
          className="w-full"
          disabled={perm === "granted"}
          onClick={async () => setPerm(await Notification.requestPermission())}
        >
          <Bell className="size-4" /> {perm === "granted" ? "Notifications allowed" : perm === "denied" ? "Blocked in browser settings" : "Allow notifications"}
        </Button>
      )}
      <Button variant="soft" className="w-full" onClick={exportIcs}>
        <CalendarPlus className="size-4" /> Add to calendar (.ics)
      </Button>
      {env.dataMode === "supabase" && (
        <div className="space-y-2">
          <Button variant="soft" className="w-full" disabled={getFeed.isPending} onClick={() => getFeed.mutate()}>
            Calendar subscription link
          </Button>
          {feed && <div className="break-all rounded-lg bg-secondary p-3 text-xs">{feed}</div>}
        </div>
      )}
    </div>
  );
}
