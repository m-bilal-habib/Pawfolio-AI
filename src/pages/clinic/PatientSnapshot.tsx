import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowLeft, FileText, Sparkles } from "lucide-react";
import { useData } from "@/app/providers";
import { Card, Pill, ProvenanceBadge } from "@/components/kit";
import { daysUntil, formatDay } from "@/lib/dates";

export default function PatientSnapshot() {
  const { petId = "" } = useParams();
  const data = useData();
  const { data: snap, isLoading } = useQuery({ queryKey: ["snapshot", petId], queryFn: () => data.patientSnapshot(petId) });
  // Separate from the record: a slow or failing AI never blocks the page.
  const ai = useQuery({ queryKey: ["previsit", petId], queryFn: () => data.previsitSummary(petId), retry: false, staleTime: 5 * 60_000 });

  if (isLoading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!snap) return <p className="p-6 text-sm text-muted-foreground">Patient not found.</p>;
  const { pet, activeCare, vaccines, documents, weights, upcomingVisit } = snap;
  const phone = pet.ownerPhone?.replace(/\D/g, "");

  return (
    <section className="max-w-5xl space-y-5 p-6">
      <Link to="/clinic/patients" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="size-4" /> Patients
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{pet.name}</h1>
          <p className="text-sm capitalize text-muted-foreground">
            {[pet.breed ?? pet.species, pet.sex, pet.weightKg && `${pet.weightKg} kg`].filter(Boolean).join(" · ")}
          </p>
          <p className="text-sm text-muted-foreground">{[pet.ownerName, pet.ownerPhone].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex gap-2">
          {pet.ownerPhone && (
            <a href={`tel:${pet.ownerPhone}`} className="inline-flex min-h-10 items-center rounded-lg border bg-secondary px-4 text-sm font-medium">
              Call owner
            </a>
          )}
          {phone && (
            <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg border bg-secondary px-4 text-sm font-medium">
              WhatsApp
            </a>
          )}
          <Link to={`/clinic/scribe?pet=${pet.id}${upcomingVisit ? `&visit=${upcomingVisit.id}` : ""}`} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:brightness-110">
            Record visit
          </Link>
        </div>
      </div>

      {pet.allergies.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-warn/30 px-4 py-3 text-sm font-medium">
          <AlertTriangle className="size-4" aria-hidden /> Allergies: {pet.allergies.join(", ")}
        </div>
      )}

      {upcomingVisit?.notesForDoctor && (
        <Card>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Owner's note for this visit</div>
          <p className="text-sm">{upcomingVisit.notesForDoctor}</p>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-info" aria-hidden />
          <h2 className="font-semibold">Since last visit</h2>
          <Pill tone="neutral">AI draft, check sources</Pill>
        </div>
        {ai.isLoading && <p className="text-sm text-muted-foreground">Reading the records…</p>}
        {ai.isError && <p className="text-sm text-muted-foreground">The AI summary is unavailable right now. The record below is complete.</p>}
        {ai.data && ai.data.points.length === 0 && <p className="text-sm text-muted-foreground">Nothing new since the last visit.</p>}
        <ul className="space-y-1.5 text-sm">
          {(ai.data?.points ?? []).map((p) => (
            <li key={p.text} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-info" />
              <span>
                {p.text}
                {p.entryId && <span className="ml-1.5 rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">source</span>}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="font-semibold">Active medicines</h2>
          {activeCare.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
          {activeCare.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-medium">{c.title}</span>
                <span className="text-muted-foreground"> {c.dose}</span>
              </div>
              <ProvenanceBadge value={c.provenance} />
            </div>
          ))}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Vaccines</h2>
          {vaccines.length === 0 && <p className="text-sm text-muted-foreground">None recorded.</p>}
          {vaccines.map((v) => {
            const left = v.dueOn ? daysUntil(v.dueOn) : null;
            return (
              <div key={v.id} className="flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">{v.title}</div>
                  <div className="text-xs text-muted-foreground">Given {formatDay(v.occurredOn)}</div>
                </div>
                {left !== null && <Pill tone={left < 0 ? "warn" : left <= 30 ? "tan" : "sage"}>{left < 0 ? `Overdue ${-left}d` : left <= 30 ? `Due in ${left}d` : `Due ${formatDay(v.dueOn!, { month: "short", year: "numeric" })}`}</Pill>}
              </div>
            );
          })}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Weight</h2>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weights} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDay(d, { month: "short" })} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <Tooltip formatter={(v) => [`${v} kg`, "Weight"]} labelFormatter={(d) => formatDay(String(d))} />
                <Line type="monotone" dataKey="kg" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Documents</h2>
          {documents.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
          {documents.map((d) => (
            <div key={d.id} className="flex items-center gap-2 text-sm">
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              <span className="flex-1">{d.title}</span>
              <span className="text-xs text-muted-foreground">{formatDay(d.occurredOn)}</span>
            </div>
          ))}
        </Card>
      </div>
    </section>
  );
}
