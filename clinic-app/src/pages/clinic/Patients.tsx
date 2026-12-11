import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Search } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, Field, fieldClass, Pill, Sheet } from "@/components/kit";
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
  const { data: pets = [], isFetching } = useQuery({ queryKey: ["patients", dq], queryFn: () => data.searchPatients(dq) });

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

      <div className="space-y-2">
        {pets.length === 0 && !isFetching && (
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
                  {p.name} <span className="text-sm font-normal capitalize text-muted-foreground">{p.breed ?? p.species}</span>
                </div>
                <div className="text-sm text-muted-foreground">{[p.ownerName, p.ownerPhone].filter(Boolean).join(" · ")}</div>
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
