import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, ListChecks } from "lucide-react";
import { useData } from "@/app/providers";
import { usePet } from "@/app/pet-context";
import { Button, Card, ClinicContact, Segmented } from "@/components/kit";
import { VisitDocActions } from "@/components/VisitDocActions";
import { daysUntil, formatDay, localDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";
import type { VisitDocInput } from "@/shared/visit-document";

const remindKey = (id: string) => `pawfolio.nextVisitReminder.${id}`;
function readRemind(id: string): boolean {
  try {
    return localStorage.getItem(remindKey(id)) !== "off";
  } catch {
    return true;
  }
}

export default function VisitSummary() {
  const { visitId = "" } = useParams();
  const data = useData();
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [remind, setRemind] = useState(() => readRemind(visitId));

  const { data: visit, isLoading } = useQuery({ queryKey: ["visit", visitId], queryFn: () => data.getVisit(visitId) });
  const petId = visit?.petId;
  const { pet } = usePet();
  const { data: care = [] } = useQuery({
    queryKey: ["care", petId],
    queryFn: () => data.listCareItems(petId!),
    enabled: !!petId,
  });
  const { data: vaccines = [] } = useQuery({
    queryKey: ["timeline", petId, "vaccine"],
    queryFn: () => data.timeline(petId!, ["vaccine"]),
    enabled: !!petId,
  });
  const docInput = useMemo<VisitDocInput | null>(
    () => (visit && visit.summary && pet.id === visit.petId ? { audience: "owner", clinic: { name: env.clinicName, phone: env.clinicPhone || undefined }, pet, visit, care, vaccines } : null),
    [visit, pet, care, vaccines],
  );

  if (isLoading) return <p className="p-4 text-sm text-muted-foreground">Loading…</p>;
  const summary = visit?.summary;
  if (!visit || !summary) {
    return (
      <section className="space-y-3 p-4">
        <BackLink />
        <Card className="text-sm text-muted-foreground">No summary for this visit yet.</Card>
      </section>
    );
  }

  const linked = care.filter((c) => summary.careItemIds.includes(c.id));
  const hasUr = !!summary.whatHappened.ur || !!summary.homeCareUr?.length;
  const careLines = lang === "ur" && summary.homeCareUr?.length ? summary.homeCareUr : summary.homeCare;
  const left = summary.nextVisitOn ? daysUntil(summary.nextVisitOn) : null;

  const toggle = () => {
    const next = !remind;
    setRemind(next);
    try {
      localStorage.setItem(remindKey(visit.id), next ? "on" : "off");
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="space-y-4 p-4">
      <BackLink />
      <div>
        <h1 className="text-xl font-semibold">{visit.reason ?? "Visit"}</h1>
        <p className="text-sm text-muted-foreground">{formatDay(localDay(new Date(summary.savedAt ?? visit.createdAt)))}</p>
      </div>
      {docInput && <VisitDocActions input={docInput} />}

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">What happened</h2>
          {hasUr && (
            <div className="w-32">
              <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "EN" }, { value: "ur", label: "اردو" }]} />
            </div>
          )}
        </div>
        <p dir={lang === "ur" ? "rtl" : "ltr"} className="text-sm leading-relaxed">
          {lang === "ur" ? summary.whatHappened.ur : summary.whatHappened.en}
        </p>
      </Card>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">What to do at home</h2>
        {careLines.map((t) => (
          <Card key={t} dir={lang === "ur" ? "rtl" : "ltr"} className="text-sm">{t}</Card>
        ))}
        {summary.tests && summary.tests.length > 0 && (
          <Card className="text-sm">
            <div className="mb-1 text-xs font-medium text-muted-foreground">Tests ordered</div>
            {summary.tests.join(", ")}
          </Card>
        )}
      </div>

      {linked.length > 0 && (
        <Link to="/app/today">
          <Card className="flex items-center gap-3 bg-secondary">
            <ListChecks className="size-5 text-sage-deep" aria-hidden />
            <div className="flex-1">
              <div className="font-medium">View schedule</div>
              <div className="text-sm text-muted-foreground">{linked.map((c) => c.title).join(", ")}</div>
            </div>
          </Card>
        </Link>
      )}

      {summary.nextVisitOn && (
        <Card className="flex items-center gap-3">
          <CalendarClock className="size-5 text-sage-deep" aria-hidden />
          <div className="flex-1">
            <div className="text-xs text-muted-foreground">Next visit</div>
            <div className="font-medium">
              {formatDay(summary.nextVisitOn)}
              {left !== null && left >= 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">in {left} days</span>}
            </div>
          </div>
          <button
            role="switch"
            aria-checked={remind}
            aria-label="Remind me about the next visit"
            onClick={toggle}
            className={cn("relative h-6 w-11 rounded-full transition-colors", remind ? "bg-sage-deep" : "bg-border")}
          >
            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-all", remind ? "left-[22px]" : "left-0.5")} />
          </button>
        </Card>
      )}

      <ClinicContact message="Hi, I have a question about my pet's last visit." />
      <Button variant="ghost" className="w-full" onClick={() => window.history.back()}>
        Back
      </Button>
    </section>
  );
}

function BackLink() {
  return (
    <Link to="/app/visits" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <ArrowLeft className="size-4" /> Visits
    </Link>
  );
}
