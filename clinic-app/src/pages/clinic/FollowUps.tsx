import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Pill as PillIcon, Syringe, type LucideIcon } from "lucide-react";
import { useData } from "@/app/providers";
import { Card, EmptyState, ErrorState, PageHeader, Pill, SkeletonList } from "@/components/kit";
import { daysUntil, formatDay } from "@/lib/dates";

function DueLabel({ day }: { day: string }) {
  const left = daysUntil(day);
  return <Pill tone={left < 0 ? "rose" : left <= 7 ? "amber" : "sage"}>{left < 0 ? `Overdue ${-left}d` : left === 0 ? "Today" : `In ${left}d`}</Pill>;
}

function Section({ icon: Icon, title, count, children }: { icon: LucideIcon; title: string; count?: number; children: React.ReactNode }) {
  return (
    <Card className="space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#1b3b2b]">
        <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
        {count ? <Pill tone="sage">{count}</Pill> : null}
      </h2>
      {children}
    </Card>
  );
}

export default function FollowUps() {
  const data = useData();
  const { data: f, isLoading, isError, refetch } = useQuery({ queryKey: ["follow-ups"], queryFn: () => data.followUps() });

  return (
    <section className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Follow-ups" subtitle="Rechecks and vaccines coming up, and how well home medicines are being given." />
      {isLoading ? (
        <SkeletonList rows={4} label="Loading follow-ups" />
      ) : isError || !f ? (
        <ErrorState message="Could not load follow-ups." onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Section icon={CalendarCheck} title="Rechecks, next 30 days" count={f.rechecks.length}>
              {f.rechecks.length === 0 ? (
                <EmptyState title="No rechecks due">Rechecks set in visit notes appear here.</EmptyState>
              ) : (
                <ul className="divide-y">
                  {f.rechecks.map((r) => (
                    <li key={r.petId + r.date} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <Link to={`/clinic/patients/${r.petId}`} className="font-semibold hover:underline">{r.petName}</Link>
                        <div className="truncate text-xs text-muted-foreground">{r.reason} · {formatDay(r.date)}</div>
                      </div>
                      <DueLabel day={r.date} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section icon={Syringe} title="Vaccines due, next 30 days" count={f.vaccinesDue.length}>
              {f.vaccinesDue.length === 0 ? (
                <EmptyState title="No vaccines due">Next-due dates from recorded vaccines appear here.</EmptyState>
              ) : (
                <ul className="divide-y">
                  {f.vaccinesDue.map((v) => (
                    <li key={v.petId + v.vaccine} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <Link to={`/clinic/patients/${v.petId}`} className="font-semibold hover:underline">{v.petName}</Link>
                        <div className="truncate text-xs text-muted-foreground">{v.vaccine} · {formatDay(v.dueOn)}</div>
                      </div>
                      <DueLabel day={v.dueOn} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <Section icon={PillIcon} title="Doses logged, last 7 days">
            {f.adherence.length === 0 ? (
              <EmptyState title="No active schedules">When owners log home medicines in the Pawfolio app, their progress shows here.</EmptyState>
            ) : (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {f.adherence.map((a) => {
                  const pct = Math.round((a.given / a.expected) * 100);
                  return (
                    <li key={a.petId} className="space-y-1.5">
                      <div className="flex justify-between text-sm">
                        <Link to={`/clinic/patients/${a.petId}`} className="font-semibold hover:underline">{a.petName}</Link>
                        <span className="text-muted-foreground">{a.given} of {a.expected}</span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label={`${a.petName}: doses given`} aria-valuemin={0} aria-valuemax={a.expected} aria-valuenow={a.given}>
                        <div className={pct < 60 ? "h-full rounded-full bg-[#e3a54a]" : "h-full rounded-full bg-primary"} style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </>
      )}
    </section>
  );
}
