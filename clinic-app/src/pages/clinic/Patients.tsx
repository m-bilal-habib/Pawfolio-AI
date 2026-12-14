import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Search } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, Field, fieldClass, Pill, Segmented, Sheet } from "@/components/kit";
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
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const dq = useDebounced(q);
  const { data: all = [], isFetching } = useQuery({ queryKey: ["patients", dq], queryFn: () => data.searchPatients(dq) });
  // "My cases": pets the doctor on duty has examined. The record itself is shared by every doctor of the clinic.
  const { doctor } = useDoctor();
  const [scope, setScope] = useState<"mine" | "all">("all");
  const mine = useQuery({
    queryKey: ["patients", "doctor", doctor?.id],
    queryFn: () => data.doctorPetIds(doctor!.id),
    enabled: !!doctor && scope === "mine",
  });
  const showMine = scope === "mine" && !!doctor;
  const pets = showMine ? all.filter((p) => mine.data?.includes(p.id)) : all;

  return (
    <section className="max-w-3xl space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Patients</h1>
        <div className="flex gap-2">
          <Button variant="soft" className="min-h-9" onClick={() => setLinking(true)}>
            <Link2 className="size-4" /> Add from link
          </Button>
          <Button className="min-h-9" onClick={() => setAdding(true)}>
            <Plus className="size-4" /> New patient
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. 0300 1234567 or Bruno"
          className={`${fieldClass} pl-9`}
          aria-busy={isFetching}
        />
      </div>

      {doctor && (
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: "mine", label: `My Cases (${doctor.name})` },
            { value: "all", label: "All Clinic Patients" },
          ]}
        />
      )}

      <div className="space-y-2">
        {showMine && mine.isLoading && <p className="text-sm text-muted-foreground">Loading your cases…</p>}
        {showMine && mine.isError && <p role="alert" className="text-sm text-destructive">Could not load your cases. Showing nothing until it works; try again.</p>}
        {showMine && mine.isSuccess && pets.length === 0 && (
          <Card className="text-sm text-muted-foreground">
            {dq ? `None of ${doctor!.name}'s cases match "${dq}".` : `${doctor!.name} has no saved visits yet. All Clinic Patients shows everyone.`}
          </Card>
        )}
        {!showMine && pets.length === 0 && !isFetching && (
          <Card className="space-y-2 text-sm text-muted-foreground">
            <p>{dq ? `No match for "${dq}".` : "No patients yet. Add one, or add a pet from an owner's share link."}</p>
            <Button variant="soft" className="min-h-9" onClick={() => setAdding(true)}>
              <Plus className="size-4" /> Add as new patient
            </Button>
          </Card>
        )}
        {pets.map((p) => (
          <Link key={p.id} to={`/clinic/patients/${p.id}`}>
            <Card className="mb-2 flex items-center justify-between hover:bg-secondary">
              <div>
                <div className="font-medium">
                  {p.name} <span className="text-sm font-normal text-muted-foreground">{petIdentityLine(p)}</span>
                </div>
                <div className="text-sm text-muted-foreground">{[p.ownerName, p.ownerPhone].filter(Boolean).join(" · ")}</div>
                {p.lastVisitOn && (
                  <div className="text-xs text-muted-foreground">
                    Last visit {formatDay(p.lastVisitOn, { day: "numeric", month: "short" })}
                    {p.lastDoctorName && <> · <span className={doctor && p.lastDoctorName === doctor.name ? "font-medium text-primary" : ""}>{p.lastDoctorName}</span></>}
                  </div>
                )}
              </div>
              {p.ownerLinked ? <Pill tone="sage">On Pawfolio</Pill> : <Pill>WhatsApp only</Pill>}
            </Card>
          </Link>
        ))}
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
        {add.error && <p className="text-xs text-destructive">{(add.error as Error).message}</p>}
        <Button className="w-full" disabled={!value.trim() || add.isPending} onClick={() => add.mutate()}>
          Add to my clinic
        </Button>
      </div>
    </Sheet>
  );
}
