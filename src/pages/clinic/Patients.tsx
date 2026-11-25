import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useData } from "@/app/providers";
import { Card, fieldClass, Pill } from "@/components/kit";

export default function Patients() {
  const data = useData();
  const [q, setQ] = useState("");
  const { data: pets = [] } = useQuery({ queryKey: ["patients", q], queryFn: () => data.searchPatients(q) });

  return (
    <section className="max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold">Patients</h1>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Owner phone, owner or pet name" className={`${fieldClass} pl-9`} />
      </div>
      <div className="space-y-2">
        {pets.length === 0 && <Card className="text-sm text-muted-foreground">No match. Start a Quick Visit to add a new patient.</Card>}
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
    </section>
  );
}
