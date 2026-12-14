import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArchiveRestore, GitMerge, Pencil, Plus, Trash2 } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useOptionalDoctor } from "@/app/doctor-context";
import { useData } from "@/app/providers";
import { Button, Card, Field, fieldClass, Pill, Sheet } from "@/components/kit";
import { formatReportDay } from "@/shared/report-kit/rules.ts";
import { checkDoctorProfile, similarDoctors, type DoctorProfileErrors, type DoctorProfileInput } from "@/shared/doctors";
import type { Doctor } from "@/shared/schemas";
import { LetterheadPreview } from "./LetterheadPreview";

type Usage = Record<string, { visits: number; lastVisit?: string }>;

/**
 * Clinic settings → Doctors & Profiles. The clinic admin adds, edits, merges, deletes and restores doctor profiles
 * (the database checks every change: migration 0026). Everyone else sees the list read-only.
 */
export function DoctorsManager() {
  const clinic = useClinic();
  const data = useData();
  const qc = useQueryClient();
  const onDuty = useOptionalDoctor();
  const canEdit = clinic.isAdmin && !clinic.isDemo;
  const all = useQuery({ queryKey: ["doctors", clinic.clinicId, "all"], queryFn: () => data.listDoctors({ includeArchived: true }) });
  const usage = useQuery({ queryKey: ["doctors", clinic.clinicId, "usage"], queryFn: () => data.doctorUsage() });
  const [editing, setEditing] = useState<Doctor | "new" | null>(null);
  const [merging, setMerging] = useState<Doctor | null>(null);
  const [deleting, setDeleting] = useState<Doctor | null>(null);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  const doctors = all.data ?? [];
  const active = doctors.filter((d) => d.active);
  const archived = doctors.filter((d) => !d.active);
  const used: Usage = usage.data ?? {};
  // A doctor change can rename visits, so everything that shows visits reloads.
  const refresh = () => qc.invalidateQueries();

  const restore = async (d: Doctor) => {
    setError(undefined);
    try {
      await data.restoreDoctor(d.id);
      setNotice(`${d.name} is back on the "Who's examining?" list.`);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">Doctors & Profiles</h2>
          <p className="text-sm text-muted-foreground">
            Each doctor's name, Urdu name and qualifications print on the reports of the visits they examined.
          </p>
        </div>
        {canEdit && <Button onClick={() => { setNotice(undefined); setEditing("new"); }}><Plus className="size-4" /> Add doctor</Button>}
      </Card>

      {!canEdit && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
          {clinic.isDemo ? "Demo clinics are sample data and cannot be changed." : "Only a clinic admin can add, change or remove doctor profiles."}
        </p>
      )}
      {notice && <p role="status" className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {all.isLoading && <p className="text-sm text-muted-foreground">Loading doctors…</p>}
      {all.isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not load the doctors: {(all.error as Error).message}{" "}
          <button type="button" className="underline" onClick={() => all.refetch()}>Try again</button>
        </p>
      )}
      {all.isSuccess && active.length === 0 && (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          No doctor profiles yet.{canEdit ? " Add the first one so reports show who examined each pet." : ""}
        </p>
      )}

      <ul className="space-y-2">
        {active.map((d) => (
          <li key={d.id}>
            <DoctorRow d={d} usage={used[d.id]} onDuty={onDuty?.doctor?.id === d.id}>
              {canEdit && (
                <>
                  <Button variant="soft" onClick={() => { setNotice(undefined); setEditing(d); }} aria-label={`Edit ${d.name}`}><Pencil className="size-4" /> Edit</Button>
                  {active.length > 1 && <Button variant="soft" onClick={() => setMerging(d)} aria-label={`Merge ${d.name} into another profile`}><GitMerge className="size-4" /> Merge</Button>}
                  <Button variant="soft" onClick={() => setDeleting(d)} aria-label={`Delete ${d.name}`}><Trash2 className="size-4" /> Delete</Button>
                </>
              )}
            </DoctorRow>
          </li>
        ))}
      </ul>

      {archived.length > 0 && (
        <details className="rounded-xl border p-3">
          <summary className="cursor-pointer text-sm font-medium">Archived doctors ({archived.length})</summary>
          <p className="mt-1 text-xs text-muted-foreground">Kept because visits are linked to them. They are not offered for new visits.</p>
          <ul className="mt-2 space-y-2">
            {archived.map((d) => (
              <li key={d.id}>
                <DoctorRow d={d} usage={used[d.id]}>
                  {canEdit && <Button variant="soft" onClick={() => restore(d)}><ArchiveRestore className="size-4" /> Restore</Button>}
                </DoctorRow>
              </li>
            ))}
          </ul>
        </details>
      )}

      {editing && (
        <DoctorForm
          doctor={editing === "new" ? undefined : editing}
          all={doctors}
          onOpen={(d) => setEditing(d)}
          onClose={() => setEditing(null)}
          onSaved={async (d, isNew) => {
            setEditing(null);
            setNotice(isNew ? `${d.name} was added.` : `${d.name} was saved. Their visits and reports use the new details.`);
            await refresh();
          }}
        />
      )}
      {merging && (
        <MergeSheet
          from={merging}
          choices={active.filter((d) => d.id !== merging.id)}
          usage={used}
          onClose={() => setMerging(null)}
          onMerged={async (msg, keptId) => {
            // The merged-away profile was on duty here: the kept profile takes over, so nothing breaks.
            const wasOnDuty = onDuty?.doctor?.id === merging.id;
            if (wasOnDuty) onDuty?.choose(keptId);
            setMerging(null);
            setNotice(wasOnDuty ? `${msg} It is now the doctor on duty on this device.` : msg);
            await refresh();
          }}
        />
      )}
      {deleting && (
        <DeleteSheet
          doctor={deleting}
          visits={used[deleting.id]?.visits ?? 0}
          onClose={() => setDeleting(null)}
          onDone={async (msg) => {
            // The deleted profile was on duty here: forget it, so the next page asks who is examining.
            const wasOnDuty = onDuty?.doctor?.id === deleting.id;
            if (wasOnDuty) onDuty?.forget();
            setDeleting(null);
            setNotice(wasOnDuty ? `${msg} Choose who is on duty when you leave this page.` : msg);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function DoctorRow({ d, usage, onDuty, children }: { d: Doctor; usage?: { visits: number; lastVisit?: string }; onDuty?: boolean; children?: React.ReactNode }) {
  const details = [d.qualifications, d.specialization, d.designation].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-xl border bg-card p-3">
      <div className="min-w-0 flex-1 basis-60 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{d.name}</span>
          {d.urduName && <span dir="rtl" lang="ur" className="text-sm">{d.urduName}</span>}
          {onDuty && <Pill tone="sage">On duty here</Pill>}
          {!d.active && <Pill tone="tan">Archived</Pill>}
        </div>
        {details && <div className="text-xs text-muted-foreground">{details}</div>}
        {d.registrationNo && <div className="text-xs text-muted-foreground">PVMC Reg. # {d.registrationNo}</div>}
        <div className="text-xs text-muted-foreground">
          {usage?.visits ? `${usage.visits} visit${usage.visits === 1 ? "" : "s"}${usage.lastVisit ? ` · last on ${formatReportDay(usage.lastVisit)}` : ""}` : "No visits yet"}
        </div>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function DoctorForm({ doctor, all, onOpen, onClose, onSaved }: {
  doctor?: Doctor;
  all: Doctor[];
  onOpen: (d: Doctor) => void;
  onClose: () => void;
  onSaved: (d: Doctor, isNew: boolean) => void;
}) {
  const data = useData();
  const clinic = useClinic();
  const [v, setV] = useState<DoctorProfileInput>({
    name: doctor?.name ?? "",
    urduName: doctor?.urduName ?? "",
    urduDetails: doctor?.urduDetails ?? "",
    qualifications: doctor?.qualifications ?? "",
    specialization: doctor?.specialization ?? "",
    designation: doctor?.designation ?? "",
    registrationNo: doctor?.registrationNo ?? "",
  });
  const [errors, setErrors] = useState<DoctorProfileErrors>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // The typo guard: names close to this one, shown once before saving.
  const [similar, setSimilar] = useState<Doctor[] | null>(null);

  const set = (k: keyof DoctorProfileInput) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
    if (k === "name") setSimilar(null);
  };

  const save = async (e?: FormEvent, confirmed = false) => {
    e?.preventDefault();
    const r = checkDoctorProfile(v);
    if (!r.ok) return setErrors(r.errors);
    const renamed = !doctor || r.data.name !== doctor.name;
    if (renamed && !confirmed) {
      const close = similarDoctors(r.data.name, all, doctor?.id);
      if (close.length) return setSimilar(close);
    }
    setBusy(true);
    setError(undefined);
    try {
      const saved = await data.saveDoctor({ ...r.data, id: doctor?.id });
      onSaved(saved, !doctor);
    } catch (err) {
      setError((err as Error).message || "Could not save the doctor. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const input = (k: keyof DoctorProfileInput, props: Record<string, unknown> = {}) => (
    <input value={v[k] ?? ""} onChange={set(k)} aria-invalid={errors[k] ? true : undefined} className={`${fieldClass} ${errors[k] ? "border-destructive" : ""}`} {...props} />
  );

  return (
    <Sheet open onClose={onClose} title={doctor ? `Edit ${doctor.name}` : "Add doctor"}>
      <form onSubmit={save} noValidate className="space-y-3">
        <Field label="Name *" error={errors.name}>{input("name", { autoFocus: true, maxLength: 60, placeholder: "e.g. Dr. Saleem Akhtar" })}</Field>
        <Field label="Name in Urdu" error={errors.urduName}>{input("urduName", { dir: "rtl", lang: "ur", maxLength: 60, placeholder: "ڈاکٹر سلیم اختر" })}</Field>
        <Field label="Qualifications" error={errors.qualifications}>{input("qualifications", { maxLength: 120, placeholder: "e.g. D.V.M., R.V.M.P. (PVMC)" })}</Field>
        <Field label="Specialization" error={errors.specialization}>{input("specialization", { maxLength: 120, placeholder: "e.g. Small Animal Medicine & Surgery" })}</Field>
        <Field label="Designation" error={errors.designation}>{input("designation", { maxLength: 80, placeholder: "e.g. Consultant Veterinary Officer" })}</Field>
        <Field label="PVMC registration no." error={errors.registrationNo}>{input("registrationNo", { maxLength: 60, placeholder: "e.g. RVMP-2231" })}</Field>
        <Field label="Qualifications in Urdu (one line)" error={errors.urduDetails}>{input("urduDetails", { dir: "rtl", lang: "ur", maxLength: 160, placeholder: "ڈی وی ایم، آر وی ایم پی (PVMC)" })}</Field>

        <LetterheadPreview
          clinic={clinic.profile}
          doctor={{ id: doctor?.id ?? "new", clinicId: clinic.clinicId, active: true, ...checkName(v) }}
        />

        {similar && similar.length > 0 && (
          <div role="alert" className="space-y-2 rounded-lg border border-warn bg-warn/15 p-3 text-sm">
            <p className="flex items-start gap-2 font-medium">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {similar.length === 1 ? `${similar[0].name} is already on the list.` : `Similar names are already on the list: ${similar.map((d) => d.name).join(", ")}.`}
            </p>
            <p className="text-muted-foreground">If it is the same doctor, edit that profile instead (or merge the two later), so visits stay under one name.</p>
            <div className="flex flex-wrap gap-2">
              {similar.map((d) => (
                <Button key={d.id} type="button" variant="soft" onClick={() => onOpen(d)}>Edit {d.name}</Button>
              ))}
              <Button type="button" variant="soft" loading={busy} onClick={() => save(undefined, true)}>{doctor ? "Save anyway" : "Add anyway"}</Button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>{doctor ? "Save doctor" : "Add doctor"}</Button>
      </form>
    </Sheet>
  );
}

/** The preview's doctor while typing (the name with "Dr." as it will be saved). */
function checkName(v: DoctorProfileInput): Omit<Doctor, "id" | "clinicId" | "active"> {
  const r = checkDoctorProfile({ ...v, name: v.name || "Doctor name" });
  const d = r.ok ? r.data : { ...v, name: v.name || "Doctor name" };
  return {
    name: d.name,
    urduName: d.urduName || undefined,
    urduDetails: d.urduDetails || undefined,
    qualifications: d.qualifications || undefined,
    specialization: d.specialization || undefined,
    designation: d.designation || undefined,
    registrationNo: d.registrationNo || undefined,
  };
}

function MergeSheet({ from, choices, usage, onClose, onMerged }: {
  from: Doctor;
  choices: Doctor[];
  usage: Usage;
  onClose: () => void;
  onMerged: (message: string, keptId: string) => void;
}) {
  const data = useData();
  const close = similarDoctors(from.name, choices);
  const [into, setInto] = useState<string>(close[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const target = choices.find((d) => d.id === into);
  const n = usage[from.id]?.visits ?? 0;

  const merge = async () => {
    if (!target) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await data.mergeDoctors(from.id, target.id);
      onMerged(`${from.name} was merged into ${target.name}: ${r.visits} visit${r.visits === 1 ? "" : "s"} moved.`, target.id);
    } catch (e) {
      setError((e as Error).message || "Could not merge. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={`Merge ${from.name}`}>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Use this when one doctor was added twice (for example "Dr. Salim" and "Dr. Saleem"). {from.name}'s {n} visit{n === 1 ? "" : "s"} move to the doctor you keep, then {from.name} is removed. Empty details on the kept profile are filled from {from.name}.
        </p>
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-muted-foreground">Keep this doctor</legend>
          {choices.map((d) => (
            <label key={d.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="radio" name="merge-into" value={d.id} checked={into === d.id} onChange={() => setInto(d.id)} className="size-4" />
              <span className="flex-1 font-medium">{d.name}</span>
              {close.some((c) => c.id === d.id) && <Pill tone="tan">Similar name</Pill>}
              <span className="text-xs text-muted-foreground">{usage[d.id]?.visits ?? 0} visits</span>
            </label>
          ))}
        </fieldset>
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button className="w-full" disabled={!target} loading={busy} onClick={merge}>
          {target ? `Merge into ${target.name}` : "Choose the doctor to keep"}
        </Button>
      </div>
    </Sheet>
  );
}

function DeleteSheet({ doctor, visits, onClose, onDone }: { doctor: Doctor; visits: number; onClose: () => void; onDone: (message: string) => void }) {
  const data = useData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await data.deleteDoctor(doctor.id);
      onDone(r === "deleted"
        ? `${doctor.name} was deleted.`
        : `${doctor.name} has visits, so the profile was archived: it stays on those reports and is no longer offered for new visits.`);
    } catch (e) {
      setError((e as Error).message || "Could not delete. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open onClose={onClose} title={`Delete ${doctor.name}?`}>
      <div className="space-y-3 text-sm">
        {visits > 0 ? (
          <p>
            {doctor.name} examined {visits} visit{visits === 1 ? "" : "s"}. The profile will be <b>archived</b>, not deleted: those reports keep the name, and it leaves the "Who's examining?" list. To combine it with another profile, use Merge instead.
          </p>
        ) : (
          <p>{doctor.name} has no visits. The profile will be <b>deleted permanently</b>. This cannot be undone.</p>
        )}
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button variant="soft" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" loading={busy} onClick={run}>{visits > 0 ? "Archive" : "Delete"}</Button>
        </div>
      </div>
    </Sheet>
  );
}
