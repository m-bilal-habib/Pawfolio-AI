import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  HeartPulse,
  Mic,
  PawPrint,
  Phone,
  Stethoscope,
  Syringe,
  UserPlus,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useData } from "@/app/providers";
import { useClinic } from "@/app/clinic-context";
import { useDoctor } from "@/app/doctor-context";
import { Card, EmptyState, ErrorState, Pill, Skeleton, SkeletonList, type Tone } from "@/components/kit";
import { BrandMascot } from "@/components/BrandMark";
import { PetAvatar } from "@/components/PetAvatar";
import { useClinicAlerts, useClinicQueue, useFollowUps } from "@/hooks/useClinicSignals";
import { daysUntil, formatDay, formatTime, localDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ageText } from "@/shared/profile/age";
import type { ClinicActivity } from "@/data/client";
import type { Pet, VisitStatus } from "@/shared/schemas";

export const greetingFor = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

const SPECIES_NAME: Record<Pet["species"], string> = { dog: "Dog", cat: "Cat", bird: "Bird", rabbit: "Rabbit", other: "Pet" };
/** "Cat · 1 year, 3 months, 2 days" from an exact birth date only; otherwise species and breed. */
export function petLine(pet: Pet, today: string): string {
  const age = pet.birthDate && !pet.dobIsApprox ? ageText(pet.birthDate, today) : undefined;
  return [SPECIES_NAME[pet.species], age ?? pet.breed].filter(Boolean).join(" · ");
}

const STATUS: Partial<Record<VisitStatus, { text: string; tone: Tone }>> = {
  confirmed: { text: "Confirmed", tone: "sage" },
  checked_in: { text: "Waiting", tone: "amber" },
  in_room: { text: "In room", tone: "sky" },
};

export default function Dashboard() {
  const data = useData();
  const clinic = useClinic();
  const { doctor, openPicker } = useDoctor();
  const today = localDay();
  const queue = useClinicQueue();
  const follow = useFollowUps();
  const alerts = useClinicAlerts();
  const activity = useQuery({ queryKey: ["clinic-activity", clinic.clinicId], queryFn: () => data.clinicActivity() });
  const mine = useQuery({ queryKey: ["patients", "doctor", doctor?.id], queryFn: () => data.doctorPetIds(doctor!.id), enabled: !!doctor });

  const greeting = greetingFor(new Date().getHours());
  const appointments = (queue.data ?? [])
    .filter((r) => r.visit.status !== "requested")
    .sort((a, b) => (a.visit.token ?? 999) - (b.visit.token ?? 999));
  const rechecksSoon = (follow.data?.rechecks ?? []).filter((r) => daysUntil(r.date) <= 0).length;
  const rechecksWeek = (follow.data?.rechecks ?? []).filter((r) => daysUntil(r.date) <= 7).length;
  const vaccinesSoon = (follow.data?.vaccinesDue ?? []).filter((v) => daysUntil(v.dueOn) <= 7).length;

  return (
    <section className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      {/* Greeting */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-ivory via-[#f7f4ea] to-accent p-6 shadow-card sm:p-8">
          <div className="relative z-10 max-w-xl pr-20 sm:pr-44">
            <h1 className="font-display text-[clamp(28px,4vw,44px)] leading-[1.05] font-black text-forest">
              {greeting}
              {doctor ? (
                <>
                  ,<br />
                  {doctor.name}!
                </>
              ) : (
                "!"
              )}{" "}
              <span aria-hidden>👋</span>
            </h1>
            <p className="mt-2 text-base text-muted-foreground">Here's what's happening at {clinic.clinicName} today.</p>
            {!doctor && (
              <button type="button" onClick={openPicker} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:brightness-105">
                <Stethoscope className="size-4" aria-hidden /> Choose who is examining
              </button>
            )}
          </div>
          <BrandMascot className="pointer-events-none absolute -right-3 -bottom-4 w-24 sm:-right-4 sm:-bottom-6 sm:w-52" />
        </div>
        <AlertsCard alerts={alerts} />
      </div>

      {/* Numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          to="/clinic/follow-ups"
          icon={CalendarDays}
          label="Follow-ups"
          value={follow.isLoading ? undefined : rechecksSoon}
          note={follow.isError ? "Could not load" : rechecksSoon ? "Due today or overdue" : `${rechecksWeek} due this week`}
          noteTone={rechecksSoon ? "text-pill-amber-ink" : "text-primary"}
        />
        <StatCard
          to="/clinic/follow-ups"
          icon={Syringe}
          label="Vaccines"
          value={follow.isLoading ? undefined : vaccinesSoon}
          note={follow.isError ? "Could not load" : "Due within 7 days"}
          noteTone={vaccinesSoon ? "text-pill-amber-ink" : "text-primary"}
        />
        <StatCard
          to="/clinic/patients"
          icon={PawPrint}
          label={doctor ? "My Patients" : "Patients"}
          value={doctor ? mine.data?.length : activity.data?.patients}
          note={doctor ? `${activity.data?.patients ?? "…"} in the clinic` : "In this clinic"}
          noteTone="text-muted-foreground"
        />
      </div>

      {/* Today */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <CardTitle icon={CalendarDays} title="Today's appointments" to="/clinic/queue" linkText="View all" />
          {queue.isLoading ? (
            <SkeletonList rows={3} label="Loading today's appointments" />
          ) : queue.isError ? (
            <ErrorState onRetry={() => void queue.refetch()} />
          ) : appointments.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-5" aria-hidden />} title="No appointments today" action={<Link to="/clinic/quick-visit" className="text-sm font-semibold text-primary underline">Start a quick visit</Link>}>
              Confirmed bookings and walk-in tokens appear here.
            </EmptyState>
          ) : (
            <ul className="@container divide-y">
              {appointments.slice(0, 5).map(({ visit, pet }) => {
                const s = STATUS[visit.status];
                return (
                  <li key={visit.id} className="flex items-center gap-3 py-3">
                    <PetAvatar pet={pet} className="size-11" />
                    <Link to={`/clinic/patients/${pet.id}`} className="min-w-20 flex-1 rounded-lg hover:underline">
                      <span className="block truncate font-semibold">
                        {visit.token ? <span className="mr-1.5 text-primary">#{visit.token}</span> : null}
                        {pet.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{petLine(pet, today)}</span>
                    </Link>
                    {/* Time and reason only when the card is wide enough: in a narrow column they squeezed the pet's name to "…". */}
                    <span className="hidden min-w-0 text-right text-xs text-muted-foreground @md:block">
                      {visit.confirmedFor ? formatTime(visit.confirmedFor) : "Walk-in"}
                      {visit.reason && <span className="block max-w-32 truncate">{visit.reason}</span>}
                    </span>
                    {s && <Pill tone={s.tone}>{s.text}</Pill>}
                    {pet.ownerPhone ? (
                      <a href={`tel:${pet.ownerPhone}`} aria-label={`Call ${pet.ownerName ?? "the owner"} about ${pet.name}`} className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest text-white transition hover:brightness-110">
                        <Phone className="size-4" aria-hidden />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <RecordCard />

        <Card className="p-5 lg:col-span-2 xl:col-span-1">
          <CardTitle icon={Zap} title="Quick actions" />
          <div className="grid grid-cols-2 gap-3">
            <QuickAction to="/clinic/patients?new=1" icon={UserPlus} label="Add patient" />
            <QuickAction to="/clinic/scribe" icon={FilePlus2} label="Write visit notes" />
            <QuickAction to="/clinic/queue" icon={ClipboardList} label="Queue & requests" />
            <QuickAction to="/clinic/patients" icon={HeartPulse} label="Patients & Ask Pawfolio" />
          </div>
        </Card>
      </div>

      {/* Week */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <CardTitle icon={BarChart3} title="Clinic overview" extra={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground">Last 7 days</span>} />
          {activity.isLoading ? (
            <Skeleton className="h-64" />
          ) : activity.isError || !activity.data ? (
            <ErrorState onRetry={() => void activity.refetch()} />
          ) : (
            <div className="space-y-3">
              <VisitsChart days={activity.data.days} />
              <div className="grid grid-cols-3 gap-2">
                <Tally icon={PawPrint} value={activity.data.days.reduce((n, d) => n + d.visits, 0)} label="Visits" />
                <Tally icon={Syringe} value={activity.data.vaccinations} label="Vaccinations" />
                <Tally icon={AlertCircle} value={alerts.alerts.length} label="Open alerts" tone="text-pill-rose-ink" />
              </div>
            </div>
          )}
        </Card>
        <TodayCard activity={activity.data} />
      </div>
    </section>
  );
}

function CardTitle({ icon: Icon, title, to, linkText, extra }: { icon: LucideIcon; title: string; to?: string; linkText?: string; extra?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-2 font-display text-lg font-extrabold text-forest">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
      </h2>
      {to && (
        <Link to={to} className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold whitespace-nowrap text-primary hover:underline">
          {linkText} <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
      {extra}
    </div>
  );
}

function StatCard({ to, icon: Icon, label, value, note, noteTone }: { to: string; icon: LucideIcon; label: string; value?: number; note: string; noteTone: string }) {
  return (
    <Link to={to} className="lift group flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card">
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-accent text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-muted-foreground">{label}</span>
        <span className="block font-display text-3xl leading-tight font-black text-forest">{value ?? <Skeleton className="mt-1 h-7 w-10" />}</span>
        <span className={cn("block truncate text-xs font-semibold", noteTone)}>{note}</span>
      </span>
      <ArrowRight className="size-5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
    </Link>
  );
}

function AlertsCard({ alerts }: { alerts: ReturnType<typeof useClinicAlerts> }) {
  const [all, setAll] = useState(false);
  const list = all ? alerts.alerts : alerts.alerts.slice(0, 3);
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-forest">
          <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
            <AlertCircle className="size-4" aria-hidden />
          </span>
          Clinic alerts
        </h2>
        {alerts.alerts.length > 3 && (
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 text-sm font-semibold whitespace-nowrap text-primary hover:underline">
            {all ? "Show fewer" : `View all ${alerts.alerts.length}`} <ArrowRight className={cn("size-4 transition", all && "-rotate-90")} aria-hidden />
          </button>
        )}
      </div>
      {alerts.isLoading ? (
        <SkeletonList rows={2} label="Loading alerts" />
      ) : alerts.isError ? (
        <ErrorState message="Could not load alerts." onRetry={alerts.retry} />
      ) : list.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-pill-sage px-3 py-3 text-sm font-medium text-pill-sage-ink">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> All caught up. Nothing needs you right now.
        </p>
      ) : (
        <ul className="space-y-1">
          {list.map((a) => (
            <li key={a.id}>
              <Link to={a.to} className="flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-secondary">
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-white",
                    a.tone === "rose" ? "bg-alert" : a.tone === "amber" ? "bg-[#d48a1c]" : a.tone === "sky" ? "bg-info" : "bg-primary",
                  )}
                  aria-hidden
                >
                  {a.tone === "sage" ? <CheckCircle2 className="size-3.5" /> : <AlertCircle className="size-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{a.title}</span>
                  {a.detail && <span className="block truncate text-xs text-muted-foreground">{a.detail}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecordCard() {
  const navigate = useNavigate();
  return (
    <Card className="flex flex-col p-5">
      <CardTitle icon={Mic} title="Start recording" />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-3">
        <div className="flex items-center gap-5 text-primary/70">
          <span className="wave-bars flex h-10 items-center gap-1" aria-hidden>
            {[16, 28, 20, 34, 18].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </span>
          <button
            type="button"
            onClick={() => navigate("/clinic/scribe")}
            aria-label="Start recording a consultation"
            className="mic-halo grid size-24 cursor-pointer place-items-center rounded-full bg-primary text-white shadow-lift transition hover:-translate-y-0.5 hover:brightness-105 active:scale-95"
          >
            <Mic className="relative size-10" aria-hidden />
          </button>
          <span className="wave-bars flex h-10 items-center gap-1" aria-hidden>
            {[18, 34, 20, 28, 16].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">Tap to record your consultation</p>
      </div>
    </Card>
  );
}

function QuickAction({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <Link to={to} className="lift flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border bg-surface p-3 text-center text-sm font-semibold text-forest">
      <Icon className="size-6 text-primary" aria-hidden />
      {label}
    </Link>
  );
}

function Tally({ icon: Icon, value, label, tone = "text-forest" }: { icon: LucideIcon; value: number; label: string; tone?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#f3f7ef] px-2 py-3 text-center">
      <Icon className="size-5 text-primary" aria-hidden />
      <span className={cn("font-display text-2xl font-black", tone)}>{value}</span>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

/** Completed visits per day as a soft area chart (SVG, no chart library). The table below it is for screen readers. */
export function VisitsChart({ days }: { days: ClinicActivity["days"] }) {
  const W = 520;
  const H = 180;
  // Right padding leaves room for the centred "Today" label under the last point (it was cut off at the edge).
  const pad = { l: 28, r: 24, t: 14, b: 26 };
  const max = Math.max(4, ...days.map((d) => d.visits));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, days.length - 1);
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const points = days.map((d, i) => `${x(i)},${y(d.visits)}`);
  const total = days.reduce((n, d) => n + d.visits, 0);
  const weekday = (day: string) => formatDay(day, { weekday: "short" });
  const ticks = useMemo(() => [0, 1, 2, 3, 4].map((k) => k * step), [step]);

  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Completed visits in the last 7 days: ${total} in total.`}>
        <defs>
          <linearGradient id="visits-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#2c6e49" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2c6e49" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e5e8df" strokeDasharray={t ? "3 4" : undefined} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#56665b">
              {t}
            </text>
          </g>
        ))}
        <path d={`M${x(0)},${y(0)} L${points.join(" L")} L${x(days.length - 1)},${y(0)} Z`} fill="url(#visits-fill)" />
        <polyline points={points.join(" ")} fill="none" stroke="#2c6e49" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {days.map((d, i) => (
          <g key={d.day}>
            <circle cx={x(i)} cy={y(d.visits)} r={i === days.length - 1 ? 5 : 3.5} fill={i === days.length - 1 ? "#fff" : "#2c6e49"} stroke="#2c6e49" strokeWidth="2" />
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#56665b">
              {i === days.length - 1 ? "Today" : weekday(d.day)}
            </text>
          </g>
        ))}
      </svg>
      <table className="sr-only">
        <caption>Completed visits per day</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{formatDay(d.day)}</th>
              <td>{d.visits}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function TodayCard({ activity }: { activity?: ClinicActivity }) {
  const seen = activity?.seenToday ?? 0;
  const total = seen + (activity?.waitingToday ?? 0);
  const pct = total ? Math.round((seen / total) * 100) : 0;
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-ivory to-accent p-5 shadow-card">
      <h2 className="font-display text-2xl leading-tight font-black text-forest">
        Healthy pets,
        <br />
        happy lives <span aria-hidden>💚</span>
      </h2>
      <p className="mt-2 max-w-[15rem] text-sm text-muted-foreground">
        {activity ? (total ? `Seen today: ${seen} of ${total} patients.` : "No patients in today's queue yet.") : "Loading today's progress…"}
      </p>
      {total > 0 && (
        <div className="mt-3 h-2.5 max-w-[15rem] overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={seen} aria-label="Patients seen today">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
      )}
      <Link to="/clinic/queue" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-forest px-4 text-sm font-semibold text-white hover:brightness-110">
        Open today's queue <ArrowRight className="size-4" aria-hidden />
      </Link>
      <BrandMascot className="pointer-events-none absolute -right-3 -bottom-4 w-24 sm:w-36" />
    </div>
  );
}
