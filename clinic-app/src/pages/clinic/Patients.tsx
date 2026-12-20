import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, History, Link2, Mic, PawPrint, Plus, Search } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, EmptyState, ErrorState, Field, fieldClass, PageHeader, Pill, Segmented, Sheet, SkeletonList } from "@/components/kit";
import { PetAvatar } from "@/components/PetAvatar";
import { useClinic } from "@/app/clinic-context";
import { localDay } from "@/lib/dates";
import { ageText } from "@/shared/profile/age";
import type { Pet } from "@/shared/schemas";
import { useDoctor } from "@/app/doctor-context";
import { formatDay } from "@/lib/dates";
import { petIdentityLine } from "@/shared/profile";
import { PatientForm } from "./PatientForm";

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function Patients() {
  const data = useData();
  const clinic = useClinic();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  // ?new=1 and ?link=1 open the sheets directly (from the dashboard and Quick Visit).
  const [adding, setAdding] = useState(params.get("new") === "1");
  const [linking, setLinking] = useState(params.get("link") === "1");
  useEffect(() => {
    if (params.has("new") || params.has("link")) setParams({}, { replace: true });
  }, [params, setParams]);
  const dq = useDebounced(q);
  const { data: all = [], isFetching, isLoading, isError, refetch } = useQuery({ queryKey: ["patients", dq], queryFn: () => data.searchPatients(dq) });
  const activity = useQuery({ queryKey: ["clinic-activity", clinic.clinicId], queryFn: () => data.clinicActivity() });
  // "My cases": pets the doctor on duty has examined. The record itself is shared by every doctor of the clinic.
  const { doctor } = useDoctor();
  const [scope, setScope] = useState<"mine" | "all">("all");
  const mine = useQuery({
    queryKey: ["patients", "doctor", doctor?.id],
    queryFn: () => data.doctorPetIds(doctor!.id),
    enabled: !!doctor,
  });
  const showMine = scope === "mine" && !!doctor;
  const pets = showMine ? all.filter((p) => mine.data?.includes(p.id)) : all;
  const today = localDay();

  return (
    <section className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Patients"
        subtitle="Every pet this clinic can open. Records are shared by all the clinic's doctors."
        actions={
          <>
            <Button variant="soft" onClick={() => setLinking(true)}>
              <Link2 className="size-4" /> Add from link
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" /> New patient
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search patients by owner phone, pet or owner name</span>
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by phone, pet or owner, e.g. 0300 1234567 or Bruno"
            className={`${fieldClass} h-12 pl-10`}
            aria-busy={isFetching}
          />
        </label>
        {doctor && (
          <Segmented
            label="Which patients"
            value={scope}
            onChange={setScope}
            options={[
              { value: "mine", label: <>My Cases ({doctor.name}){mine.data ? <span className="ml-1.5 rounded-full bg-black/10 px-1.5 text-xs">{mine.data.length}</span> : null}</> },
              { value: "all", label: <>All Clinic Patients{activity.data ? <span className="ml-1.5 rounded-full bg-black/10 px-1.5 text-xs">{activity.data.patients}</span> : null}</> },
            ]}
          />
        )}
      </div>

      <div>
        {(isLoading || (showMine && mine.isLoading)) && <SkeletonList rows={4} label={showMine ? "Loading your cases" : "Loading patients"} />}
        {isError && <ErrorState message="Could not load patients." onRetry={() => void refetch()} />}
        {showMine && mine.isError && <ErrorState message="Could not load your cases. Showing nothing until it works." onRetry={() => void mine.refetch()} />}
        {showMine && mine.isSuccess && !isLoading && pets.length === 0 && (
          <EmptyState icon={<PawPrint className="size-5" aria-hidden />} title={dq ? "No match in your cases" : "No cases yet"}>
            {dq ? `None of ${doctor!.name}'s cases match "${dq}".` : `${doctor!.name} has no saved visits yet. All Clinic Patients shows everyone.`}
          </EmptyState>
        )}
        {!showMine && !isLoading && !isError && pets.length === 0 && !isFetching && (
          <EmptyState
            icon={<PawPrint className="size-5" aria-hidden />}
            title={dq ? `No match for "${dq}"` : "No patients yet"}
            action={
              <Button variant="soft" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add as new patient
              </Button>
            }
          >
            {dq ? "Check the number or name, or register the pet." : "Add one, or add a pet from an owner's share link."}
          </EmptyState>
        )}
        {!isLoading && !isError && !(showMine && !mine.isSuccess) && pets.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pets.map((p) => (
              <PatientCard key={p.id} pet={p} today={today} mineName={doctor?.name} />
            ))}
          </ul>
        )}
        {!isLoading && all.length >= 30 && <p className="mt-3 text-center text-xs text-muted-foreground">Showing the first 30. Search to find anyone else.</p>}
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="New patient">
        <PatientForm
          defaults={/\d{4,}/.test(q) ? { ownerPhone: q } : { name: q }}
          onCreated={(p) => navigate(`/clinic/patients/${p.id}`)}
          onOpenExisting={(p) => navigate(`/clinic/patients/${p.id}`)}
        />
      </Sheet>
      <LinkSheet open={linking} onClose={() => setLinking(false)} />
    </section>
  );
}

function PatientCard({ pet: p, today, mineName }: { pet: Pet; today: string; mineName?: string }) {
  // Only an exact date of birth gives an age; an estimate counts as not recorded.
  const age = p.birthDate && !p.dobIsApprox ? ageText(p.birthDate, today) : undefined;
  return (
    <li className="lift flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <PetAvatar pet={p} className="size-14 text-3xl" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link to={`/clinic/patients/${p.id}`} className="tap truncate font-display text-lg font-extrabold text-forest hover:underline">
              {p.name}
            </Link>
            {p.ownerLinked ? <Pill tone="sage">On Pawfolio</Pill> : <Pill>WhatsApp only</Pill>}
          </div>
          <div className="text-sm text-muted-foreground">{[petIdentityLine(p), age].filter(Boolean).join(" · ")}</div>
          <div className="truncate text-sm text-muted-foreground">{[p.ownerName, p.ownerPhone].filter(Boolean).join(" · ") || "Owner not recorded"}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {p.lastVisitOn ? (
              <>
                Last visit {formatDay(p.lastVisitOn, { day: "numeric", month: "short", year: "numeric" })}
                {p.lastDoctorName && <> · <span className={mineName && p.lastDoctorName === mineName ? "font-semibold text-primary" : ""}>{p.lastDoctorName}</span></>}
              </>
            ) : (
              "No visits yet"
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Link to={`/clinic/patients/${p.id}`} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border bg-card px-3 text-sm font-semibold hover:bg-secondary">
          <History className="size-4" aria-hidden /> View history
        </Link>
        <Link to={`/clinic/quick-visit?pet=${p.id}`} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border bg-card px-3 text-sm font-semibold hover:bg-secondary">
          <FileText className="size-4" aria-hidden /> Add record
        </Link>
        <Link to={`/clinic/scribe?pet=${p.id}`} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:brightness-110">
          <Mic className="size-4" aria-hidden /> Scribe
        </Link>
      </div>
    </li>
  );
}

/** "Add to my clinic": paste an owner's share link to keep ongoing access to their pet. */
function LinkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const add = useMutation({
    mutationFn: () => data.addPetToClinic(value),
    onSuccess: (pet) => {
      qc.invalidateQueries({ queryKey: ["patients"] });
      setValue("");
      onClose();
      navigate(`/clinic/patients/${pet.id}`);
    },
  });
  return (
    <Sheet open={open} onClose={onClose} title="Add from share link">
      <div className="space-y-3">
        <Field label="Owner's Pawfolio link">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Paste the link, e.g. https://…/share/AbC123xyz" className={fieldClass} />
        </Field>
        {add.error && <p role="alert" className="text-xs text-destructive">{(add.error as Error).message}</p>}
        <Button className="w-full" disabled={!value.trim() || add.isPending} onClick={() => add.mutate()}>
          Add to my clinic
        </Button>
      </div>
    </Sheet>
  );
}
