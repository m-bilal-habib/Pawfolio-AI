import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useData } from "@/app/providers";
import { Card, Pill } from "@/components/kit";
import { daysUntil, formatDay } from "@/lib/dates";

function DueLabel({ day }: { day: string }) {
  const left = daysUntil(day);
  return <Pill tone={left < 0 ? "warn" : left <= 7 ? "tan" : "neutral"}>{left < 0 ? `Overdue ${-left}d` : left === 0 ? "Today" : `In ${left}d`}</Pill>;
}

export default function FollowUps() {
  const data = useData();
  const { data: f, isLoading } = useQuery({ queryKey: ["follow-ups"], queryFn: () => data.followUps() });
  if (isLoading || !f) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;

  return (
    <section className="max-w-4xl space-y-6 p-6">
      <h1 className="text-lg font-semibold">Follow-ups</h1>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold">Rechecks, next 30 days</h2>
          {f.rechecks.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
          {f.rechecks.map((r) => (
            <div key={r.petId + r.date} className="flex items-center justify-between text-sm">
              <div>
                <Link to={`/clinic/patients/${r.petId}`} className="font-medium hover:underline">{r.petName}</Link>
                <div className="text-xs text-muted-foreground">{r.reason} · {formatDay(r.date)}</div>
              </div>
              <DueLabel day={r.date} />
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Vaccines due, next 30 days</h2>
          {f.vaccinesDue.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
          {f.vaccinesDue.map((v) => (
            <div key={v.petId + v.vaccine} className="flex items-center justify-between text-sm">
              <div>
                <Link to={`/clinic/patients/${v.petId}`} className="font-medium hover:underline">{v.petName}</Link>
                <div className="text-xs text-muted-foreground">{v.vaccine} · {formatDay(v.dueOn)}</div>
              </div>
              <DueLabel day={v.dueOn} />
            </div>
          ))}
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-semibold">Doses logged, last 7 days</h2>
        {f.adherence.length === 0 && <p className="text-sm text-muted-foreground">No active schedules.</p>}
        {f.adherence.map((a) => {
          const pct = Math.round((a.given / a.expected) * 100);
          return (
            <div key={a.petId} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="font-medium">{a.petName}</span>
                <span className="text-muted-foreground">{a.given} of {a.expected}</span>
              </div>
              <div className="h-2 rounded-full bg-border">
                <div className="h-2 rounded-full bg-sage-deep" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </Card>
    </section>
  );
}
