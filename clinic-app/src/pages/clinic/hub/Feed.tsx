import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, Pill as PillIcon, Stethoscope, Syringe, Upload } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button, Field, Pill, ProvenanceBadge, Segmented, fieldClass } from "@/components/kit";
import { VisitDocActions } from "@/components/VisitDocActions";
import type { PatientProfile } from "@/data/client";
import { daysUntil, formatDay, localDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { hasEnded } from "@/shared/care-engine";
import type { HealthEntry } from "@/shared/schemas";
import type { VisitDocInput } from "@/shared/visit-document";
import { visitNumberOf } from "@/shared/visit-history";

type Tab = "timeline" | "soap" | "meds" | "vaccines" | "docs";

const kindIcon = { visit: Stethoscope, medicine: PillIcon, vaccine: Syringe, weight: Stethoscope, document: FileText } as const;

const Empty = ({ children }: { children: string }) => <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;

export function OpenDocument({ documentId, children }: { documentId: string; children: string }) {
  const data = useData();
  const open = useMutation({
    mutationFn: () => data.documentUrl(documentId),
    onSuccess: (url) => url && window.open(url, "_blank", "noopener"),
  });
  return (
    <button type="button" onClick={() => open.mutate()} disabled={open.isPending} className="text-left text-sm font-medium underline-offset-2 hover:underline disabled:opacity-60">
      {open.isPending ? "Opening…" : children}
      {open.isSuccess && !open.data && <span className="ml-2 text-xs font-normal text-muted-foreground">(not available)</span>}
    </button>
  );
}

function Timeline({ entries, highlight }: { entries: HealthEntry[]; highlight?: string }) {
  if (entries.length === 0) return <Empty>No history yet. The first visit fills this in.</Empty>;
  return (
    <ol className="divide-y">
      {entries.map((e) => {
        const Icon = kindIcon[e.kind] ?? Stethoscope;
        return (
          <li key={e.id} id={`entry-${e.id}`} className={`flex gap-3 py-3 ${highlight === e.id ? "-mx-2 rounded-lg bg-secondary px-2" : ""}`}>
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {e.documentId ? <OpenDocument documentId={e.documentId}>{e.title}</OpenDocument> : <span className="text-sm font-medium">{e.title}</span>}
                <ProvenanceBadge value={e.provenance} />
              </div>
              {e.detail && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{e.detail}</p>}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{formatDay(e.occurredOn, { day: "numeric", month: "short" })}</span>
          </li>
        );
      })}
    </ol>
  );
}

const SOAP_LABEL = { subjective: "S", objective: "O", assessment: "A", plan: "P" } as const;

function Soap({ profile }: { profile: PatientProfile }) {
  const { clinicName } = useClinic();
  const visits = profile.visits;
  const withNotes = visits.filter((v) => v.soap || v.summary);
  if (withNotes.length === 0) return <Empty>No SOAP notes yet. Record a visit with the scribe.</Empty>;
  const docFor = (v: (typeof visits)[number]): VisitDocInput => ({
    audience: "clinic",
    clinic: { name: clinicName, phone: env.clinicPhone || undefined },
    pet: profile.pet,
    visit: v,
    care: profile.care,
    vaccines: profile.vaccines,
    visitNumber: visitNumberOf(visits, v.id),
  });
  return (
    <div className="space-y-4">
      {withNotes.map((v) => (
        <details key={v.id} className="rounded-xl border p-3" open={v === withNotes[0]}>
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-medium">
            {formatDay(v.createdAt.slice(0, 10))}
            <span className="font-normal text-muted-foreground">{v.reason}</span>
            {v.examinedByName && <Pill tone="sage">Examined by {v.examinedByName}</Pill>}
            {v.verification === "awaiting_vet" && <Pill tone="tan">Awaiting vet</Pill>}
          </summary>
          {v.soap ? (
            <dl className="mt-3 space-y-2 text-sm">
              {(Object.keys(SOAP_LABEL) as (keyof typeof SOAP_LABEL)[]).map((k) => (
                <div key={k} className="grid grid-cols-[1.5rem_1fr] gap-2">
                  <dt className="font-semibold text-muted-foreground">{SOAP_LABEL[k]}</dt>
                  <dd className="whitespace-pre-line">{v.soap![k] || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{v.summary?.whatHappened?.en || "No notes were saved for this visit."}</p>
          )}
          <VisitDocActions className="mt-3" input={docFor(v)} allowPrint />
        </details>
      ))}
    </div>
  );
}

function Meds({ care }: { care: PatientProfile["care"] }) {
  const today = localDay();
  const meds = care.filter((c) => c.type === "medicine");
  if (meds.length === 0) return <Empty>No medicines recorded.</Empty>;
  const live = meds.filter((c) => c.active && !hasEnded(c, today));
  const past = meds.filter((c) => !live.includes(c));
  const row = (c: (typeof meds)[number], ended: boolean) => (
    <li key={c.id} className={`flex items-center justify-between gap-2 py-2.5 text-sm ${ended ? "opacity-60" : ""}`}>
      <div className="min-w-0">
        <span className="font-medium">{c.title}</span>
        <span className="text-muted-foreground"> {c.dose}</span>
        {c.instructions && <div className="truncate text-xs text-muted-foreground">{c.instructions}</div>}
      </div>
      <ProvenanceBadge value={c.provenance} />
    </li>
  );
  return (
    <div>
      <ul className="divide-y">{live.map((c) => row(c, false))}</ul>
      {past.length > 0 && (
        <>
          <div className="mt-3 text-xs font-medium text-muted-foreground">Finished or stopped</div>
          <ul className="divide-y">{past.map((c) => row(c, true))}</ul>
        </>
      )}
    </div>
  );
}

function Vaccines({ vaccines }: { vaccines: HealthEntry[] }) {
  if (vaccines.length === 0) return <Empty>No vaccines recorded.</Empty>;
  return (
    <ul className="divide-y">
      {vaccines.map((v) => {
        const left = v.dueOn ? daysUntil(v.dueOn) : null;
        return (
          <li key={v.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
            <div>
              <div className="font-medium">{v.title}</div>
              <div className="text-xs text-muted-foreground">Given {formatDay(v.occurredOn)}</div>
            </div>
            <div className="flex items-center gap-2">
              <ProvenanceBadge value={v.provenance} />
              {left !== null && <Pill tone={left < 0 ? "warn" : left <= 30 ? "tan" : "sage"}>{left < 0 ? `Overdue ${-left}d` : left <= 30 ? `Due in ${left}d` : `Due ${formatDay(v.dueOn!, { month: "short", year: "numeric" })}`}</Pill>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type DocKind = "test_report" | "prescription" | "vaccine_card" | "other";

/** Upload a lab report / file for this patient. It reaches the owner's app (Documents) straight away. */
function UploadReport({ petId, tests }: { petId: string; tests: PatientProfile["tests"] }) {
  const data = useData();
  const qc = useQueryClient();
  const open = tests.filter((t) => t.status === "ordered");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DocKind>("test_report");
  const [testId, setTestId] = useState("");
  const [shown, setShown] = useState(false);
  const save = useMutation({
    mutationFn: () => data.uploadClinicReport({ petId, title: title || file!.name, kind, testOrderId: testId || undefined }, file!),
    onSuccess: () => {
      setFile(null);
      setTitle("");
      setTestId("");
      setShown(false);
      void qc.invalidateQueries({ queryKey: ["snapshot", petId] });
      void qc.invalidateQueries({ queryKey: ["timeline"] });
    },
  });
  if (!shown) {
    return (
      <Button type="button" variant="soft" onClick={() => setShown(true)} className="mb-2 w-full">
        <Upload className="size-4" aria-hidden /> Upload a report
      </Button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (file) save.mutate();
      }}
      className="mb-3 space-y-3 rounded-xl border bg-secondary/40 p-3"
    >
      <Field label="File (PDF or photo, up to 15 MB)">
        <input
          type="file"
          accept="application/pdf,image/*"
          required
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
          }}
          className="block w-full text-sm"
        />
      </Field>
      <Field label="Title the owner will see">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Blood test (CBC)" className={fieldClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <select value={kind} onChange={(e) => setKind(e.target.value as DocKind)} className={fieldClass}>
            <option value="test_report">Test report</option>
            <option value="prescription">Prescription</option>
            <option value="vaccine_card">Vaccine card</option>
            <option value="other">Other</option>
          </select>
        </Field>
        {open.length > 0 && (
          <Field label="Result for a test order (optional)">
            <select value={testId} onChange={(e) => setTestId(e.target.value)} className={fieldClass}>
              <option value="">Not linked</option>
              {open.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {save.error && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {(save.error as Error).message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending} disabled={!file} className="flex-1">
          {save.isPending ? "Uploading…" : "Upload and share with owner"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setShown(false)}>Cancel</Button>
      </div>
    </form>
  );
}

function Docs({ petId, entries, tests }: { petId: string; entries: HealthEntry[]; tests: PatientProfile["tests"] }) {
  const docs = entries.filter((e) => e.kind === "document");
  const upload = env.dataMode === "supabase" ? <UploadReport petId={petId} tests={tests} /> : null;
  if (docs.length === 0 && tests.length === 0) return <>{upload}<Empty>No lab results or documents yet.</Empty></>;
  return (
    <>
    {upload}
    <ul className="divide-y">
      {tests.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
          {t.resultDocumentId ? <OpenDocument documentId={t.resultDocumentId}>{t.name}</OpenDocument> : <span className="font-medium">{t.name}</span>}
          <Pill tone={t.status === "ordered" ? "tan" : "sage"}>{t.status === "ordered" ? "Ordered" : t.status === "resulted" ? "Result in" : t.status}</Pill>
        </li>
      ))}
      {docs.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-2 py-2.5">
          {d.documentId ? <OpenDocument documentId={d.documentId}>{d.title}</OpenDocument> : <span className="text-sm font-medium">{d.title}</span>}
          <div className="flex items-center gap-2"><ProvenanceBadge value={d.provenance} /><span className="text-xs text-muted-foreground">{formatDay(d.occurredOn, { day: "numeric", month: "short" })}</span></div>
        </li>
      ))}
    </ul>
    </>
  );
}

export function Feed({ profile, highlight }: { profile: PatientProfile; highlight?: string }) {
  const [tab, setTab] = useState<Tab>("timeline");
  const docCount = profile.timeline.filter((e) => e.kind === "document").length + profile.tests.length;
  return (
    <div className="space-y-3">
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "timeline", label: "Timeline" },
          { value: "soap", label: "SOAP" },
          { value: "meds", label: "Meds" },
          { value: "vaccines", label: "Vaccines" },
          { value: "docs", label: docCount ? `Labs (${docCount})` : "Labs" },
        ]}
      />
      <div role="tabpanel">
        {tab === "timeline" && <Timeline entries={profile.timeline} highlight={highlight} />}
        {tab === "soap" && <Soap profile={profile} />}
        {tab === "meds" && <Meds care={profile.care} />}
        {tab === "vaccines" && <Vaccines vaccines={profile.vaccines} />}
        {tab === "docs" && <Docs petId={profile.pet.id} entries={profile.timeline} tests={profile.tests} />}
      </div>
    </div>
  );
}
