import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowLeft, ChevronDown, Info, Mic, MessageCircle, Pencil, Phone, Sparkles } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, Pill } from "@/components/kit";
import { PetAvatar } from "@/components/PetAvatar";
import { env } from "@/lib/env";
import { daysUntil, formatDay, localDay } from "@/lib/dates";
import { toInternational } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { hasEnded } from "@/shared/care-engine";
import { ageText, petIdentityLine, profileAlerts, vaccineStatus } from "@/shared/profile";
import { AskPanel } from "./AskPanel";
import { EditPetSheet, MissingNudges } from "./EditPet";
import { Feed, OpenDocument } from "./Feed";
import { PassportButton } from "./Passport";
import { VisitHistory } from "./VisitHistory";

function Tile({ label, value, sub, tone = "neutral" }: { label: string; value: string; sub?: string; tone?: "neutral" | "warn" | "good" }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-card", tone === "warn" && "border-destructive/40")}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-xl leading-tight font-black text-forest">{value}</div>
      {sub && <div className={cn("mt-0.5 text-xs", tone === "warn" ? "font-medium text-destructive" : "text-muted-foreground")}>{sub}</div>}
    </div>
  );
}

export default function PatientHub() {
  const { petId = "" } = useParams();
  const data = useData();
  const [editing, setEditing] = useState(false);
  const [briefOpen, setBriefOpen] = useState(true);
  const [highlight, setHighlight] = useState<string>();

  const { data: profile, isLoading } = useQuery({ queryKey: ["snapshot", petId, "hub"], queryFn: () => data.patientProfile(petId) });
  // Separate from the record: a slow or failing AI never blocks the page.
  const ai = useQuery({ queryKey: ["previsit", petId], queryFn: () => data.previsitSummary(petId), retry: false, staleTime: 5 * 60_000 });

  if (isLoading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!profile) return <p className="p-6 text-sm text-muted-foreground">Patient not found.</p>;

  const { pet } = profile;
  const today = localDay();
  const alerts = profileAlerts({ pet, weights: profile.weights, vaccines: profile.vaccines, care: profile.care, adherence: profile.adherence, tests: profile.tests, today });
  const otherAlerts = alerts.filter((a) => a.kind !== "allergy" || a.level !== "danger");
  const vacc = vaccineStatus(profile.vaccines, today, profile.nextVisit);
  const activeMeds = profile.care.filter((c) => c.type === "medicine" && c.active && !hasEnded(c, today));
  const w = [...profile.weights].sort((a, b) => a.date.localeCompare(b.date));
  const lastW = w[w.length - 1];
  const prevW = w[w.length - 2];
  const wDelta = lastW && prevW ? lastW.kg - prevW.kg : undefined;
  const wPct = lastW && prevW ? (wDelta! / prevW.kg) * 100 : 0;
  const adh = profile.adherence.expected >= 4 ? Math.round((profile.adherence.given / profile.adherence.expected) * 100) : undefined;
  const intl = toInternational(pet.ownerWhatsapp || pet.ownerPhone || "", env.defaultCountryCode);
  const upcoming = profile.nextVisit;
  const docs = profile.timeline.filter((e) => e.kind === "document" && e.documentId).slice(0, 4);

  // Only an exact date of birth gives an age; an old estimate counts as not recorded.
  const exactDob = pet.birthDate && !pet.dobIsApprox ? pet.birthDate : undefined;
  const meta = [petIdentityLine(pet), exactDob ? ageText(exactDob, today) : undefined, pet.colorMarkings]
    .filter((m): m is string => Boolean(m))
    // First letter only: CSS capitalize would turn the age into "1 Year, 3 Months".
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1));

  const jump = (id: string) => {
    setHighlight(id);
    document.getElementById(`entry-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <Link to="/clinic/patients" className="inline-flex items-center gap-1 rounded-lg text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Patients
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border bg-gradient-to-br from-ivory to-mint p-5 shadow-card">
        <div className="flex min-w-0 items-start gap-4">
        <PetAvatar pet={pet} className="size-16 rounded-3xl text-4xl" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl font-black text-forest">{pet.name}</h1>
            <Pill tone={pet.ownerLinked ? "sage" : "tan"}>{pet.ownerLinked ? "Claimed by owner" : "Clinic-held"}</Pill>
          </div>
          <p className="text-sm text-muted-foreground">{meta.join(" · ") || "Details not recorded yet"}</p>
          {!exactDob && (
            <p className="text-sm text-muted-foreground">
              DOB / Age: Not recorded ·{" "}
              <button type="button" onClick={() => setEditing(true)} className="tap cursor-pointer font-medium text-primary underline-offset-2 hover:underline">Add exact DOB</button>
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {[pet.ownerName, pet.ownerPhone, pet.ownerWhatsapp && pet.ownerWhatsapp !== pet.ownerPhone ? `WhatsApp ${pet.ownerWhatsapp}` : null].filter(Boolean).join(" · ") ||
              "Owner contact not recorded"}
          </p>
          {pet.lastVisitOn && (
            <p className="text-xs text-muted-foreground">
              Last visit {formatDay(pet.lastVisitOn, { day: "numeric", month: "short", year: "numeric" })}
              {pet.lastDoctorName ? ` · ${pet.lastDoctorName}` : ""}
            </p>
          )}
          {pet.microchip && <p className="text-xs text-muted-foreground">Microchip {pet.microchip}</p>}
        </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {pet.ownerPhone && (
            <a href={`tel:${pet.ownerPhone}`} aria-label="Call owner" className="inline-flex min-h-10 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-semibold transition hover:bg-secondary">
              <Phone className="size-4" /> Call
            </a>
          )}
          {intl && (
            <a href={`https://wa.me/${intl}`} target="_blank" rel="noreferrer" aria-label="WhatsApp owner" className="inline-flex min-h-10 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-semibold transition hover:bg-secondary">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          )}
          <PassportButton pet={pet} />
          <Button variant="soft" onClick={() => setEditing(true)}><Pencil className="size-4" /> Edit</Button>
          <Link to={`/clinic/scribe?pet=${pet.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px hover:brightness-110 motion-reduce:transform-none">
            <Mic className="size-4" /> Start scribe visit
          </Link>
        </div>
      </header>

      <MissingNudges pet={pet} />

      {pet.allergies.length > 0 && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-destructive/30 bg-pill-rose px-4 py-3 text-sm font-semibold text-pill-rose-ink">
          <AlertTriangle className="size-4 shrink-0" aria-hidden /> Allergies: {pet.allergies.join(", ")}
        </div>
      )}

      {otherAlerts.length > 0 && (
        <ul className="space-y-1.5">
          {otherAlerts.map((a) => (
            <li key={a.id} className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-sm", a.level === "warn" ? "bg-pill-amber text-pill-amber-ink" : "bg-secondary text-muted-foreground")}>
              {a.level === "warn" ? <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0" aria-hidden />}
              {a.text}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Weight"
          value={lastW ? `${lastW.kg} kg` : pet.weightKg ? `${pet.weightKg} kg` : "Not recorded"}
          sub={wDelta === undefined ? undefined : `${wDelta > 0 ? "+" : ""}${wDelta.toFixed(1)} kg since ${formatDay(prevW!.date, { day: "numeric", month: "short" })}`}
          tone={Math.abs(wPct) >= 10 ? "warn" : "neutral"}
        />
        <Tile
          label="Active medicines"
          value={String(activeMeds.length)}
          sub={activeMeds.length === 0 ? "None" : adh === undefined ? activeMeds.map((m) => m.title).slice(0, 2).join(", ") : `${adh}% doses logged this week`}
          tone={adh !== undefined && adh < 60 ? "warn" : "neutral"}
        />
        <Tile
          label="Vaccines"
          value={{ overdue: "Overdue", due_soon: "Due soon", up_to_date: "Up to date", booked: "Booked", none: "None recorded" }[vacc.status]}
          sub={
            [
              vacc.worst ? `${vacc.worst.title}, ${vacc.worst.days < 0 ? `${-vacc.worst.days}d overdue` : `in ${vacc.worst.days}d`}` : undefined,
              vacc.booked ? `${vacc.booked.reason ?? "Vaccination"} booked ${formatDay(vacc.booked.on, { day: "numeric", month: "short" })}` : undefined,
            ]
              .filter(Boolean)
              .join(" · ") || undefined
          }
          tone={vacc.status === "overdue" ? "warn" : "neutral"}
        />
        <Tile
          label="Next visit"
          value={upcoming ? formatDay(upcoming.on, { day: "numeric", month: "short" }) : "Not scheduled"}
          sub={upcoming ? `${upcoming.reason ?? "Follow-up"}${daysUntil(upcoming.on, today) === 0 ? " · today" : ` · in ${daysUntil(upcoming.on, today)}d`}` : undefined}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-3">
            <button type="button" onClick={() => setBriefOpen((o) => !o)} aria-expanded={briefOpen} className="flex min-h-10 w-full cursor-pointer items-center gap-2 text-left">
              <Sparkles className="size-4 text-info" aria-hidden />
              <h2 className="flex-1 font-semibold">Pre-visit brief</h2>
              <Pill tone="neutral">AI draft, check sources</Pill>
              <ChevronDown className={cn("size-4 transition", briefOpen && "rotate-180")} aria-hidden />
            </button>
            {briefOpen && (
              <>
                {ai.isLoading && <p className="text-sm text-muted-foreground">Reading the records… (up to 25 seconds)</p>}
                {ai.isError && (
                  <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>The AI brief is unavailable right now ({(ai.error as Error).message}). The record below is complete.</span>
                    <Button variant="soft" loading={ai.isFetching} onClick={() => ai.refetch()}>Retry</Button>
                  </div>
                )}
                {ai.data && ai.data.points.length === 0 && <p className="text-sm text-muted-foreground">Nothing new since the last visit.</p>}
                <ul className="space-y-1.5 text-sm">
                  {(ai.data?.points ?? []).map((p) => (
                    <li key={p.text} className="flex gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-info" />
                      <span>
                        {p.text}
                        {p.entryId && <button type="button" onClick={() => jump(p.entryId!)} className="tap ml-1.5 cursor-pointer rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground hover:underline">source</button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
          <Card><VisitHistory profile={profile} /></Card>
          <Card><Feed profile={profile} highlight={highlight} /></Card>
        </div>

        <div className="space-y-4">
          <AskPanel pet={pet} onCite={jump} />
          <Card className="space-y-2">
            <h2 className="font-semibold">Weight</h2>
            {w.length < 2 ? (
              <p className="text-sm text-muted-foreground">{w.length === 1 ? "One reading so far. A trend appears after the next." : "No weights recorded."}</p>
            ) : (
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={w} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d: string) => formatDay(d, { day: "numeric", month: "short" })} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <Tooltip formatter={(v) => [`${v} kg`, "Weight"]} labelFormatter={(d) => formatDay(String(d))} />
                    <Line type="monotone" dataKey="kg" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold">Recent documents</h2>
            {docs.length === 0 && <p className="text-sm text-muted-foreground">No uploads yet.</p>}
            {docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2">
                <OpenDocument documentId={d.documentId!}>{d.title}</OpenDocument>
                <span className="text-xs text-muted-foreground">{formatDay(d.occurredOn, { day: "numeric", month: "short" })}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>

      {editing && <EditPetSheet key={pet.id + (pet.allergiesReviewedAt ?? "")} pet={pet} open onClose={() => setEditing(false)} />}
    </section>
  );
}
