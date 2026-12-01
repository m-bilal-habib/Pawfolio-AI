import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileText, Pill as PillIcon, Plus, Stethoscope, Syringe, type LucideIcon } from "lucide-react";
import { useData } from "@/app/providers";
import { usePet } from "@/app/pet-context";
import { Button, Card, Field, fieldClass, Pill, ProvenanceBadge, Sheet } from "@/components/kit";
import { daysUntil, formatDay, localDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import { IsoDate, NewEntryInput, type EntryKind } from "@/shared/schemas";

type Filter = "all" | "visit" | "medicine" | "vaccine" | "document";
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "visit", label: "Visits" },
  { value: "medicine", label: "Medicines" },
  { value: "vaccine", label: "Vaccines" },
  { value: "document", label: "Documents" },
];
const icons: Record<EntryKind, LucideIcon> = {
  visit: Stethoscope,
  medicine: PillIcon,
  vaccine: Syringe,
  document: FileText,
  weight: Stethoscope,
};

export default function Timeline() {
  const data = useData();
  const { pet } = usePet();
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);

  const { data: entries = [] } = useQuery({
    queryKey: ["timeline", pet.id, filter],
    queryFn: () => data.timeline(pet.id, filter === "all" ? undefined : [filter]),
  });
  const { data: weights = [] } = useQuery({ queryKey: ["weights", pet.id], queryFn: () => data.weightSeries(pet.id) });
  const { data: allVaccines = [] } = useQuery({ queryKey: ["timeline", pet.id, "vaccine"], queryFn: () => data.timeline(pet.id, ["vaccine"]) });

  return (
    <section className="space-y-4 p-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm", filter === f.value ? "border-primary bg-primary text-primary-foreground" : "bg-card")}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filter === "all" && weights.length > 1 && (
        <Card>
          <div className="mb-2 text-sm font-semibold">Weight</div>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weights} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDay(d, { month: "short" })} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <Tooltip formatter={(v) => [`${v} kg`, "Weight"]} labelFormatter={(d) => formatDay(String(d))} />
                <Line type="monotone" dataKey="kg" stroke="var(--sage-deep)" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {filter === "vaccine" && <VaccineCard entries={allVaccines} />}

      <div className="space-y-2">
        {entries.length === 0 && <Card className="text-sm text-muted-foreground">Nothing here yet.</Card>}
        {entries.map((e) => {
          const Icon = icons[e.kind];
          return (
            <Card key={e.id} className="flex gap-3">
              <div className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sage-deep">
                <Icon className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium">{e.title}</div>
                  <div className="shrink-0 text-xs text-muted-foreground">{formatDay(e.occurredOn)}</div>
                </div>
                {e.detail && <div className="text-sm text-muted-foreground">{e.detail}</div>}
                <div className="mt-2">
                  <ProvenanceBadge value={e.provenance} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <button
        aria-label="Add record"
        onClick={() => setAdding(true)}
        className="fixed bottom-20 right-[max(1rem,calc(50%-14rem+1rem))] grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-md"
      >
        <Plus className="size-6" />
      </button>
      <AddEntrySheet open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

function VaccineCard({ entries }: { entries: { id: string; title: string; occurredOn: string; dueOn?: string }[] }) {
  return (
    <Card className="space-y-2">
      <div className="text-sm font-semibold">Vaccine card</div>
      {entries.map((v) => {
        const left = v.dueOn ? daysUntil(v.dueOn) : null;
        return (
          <div key={v.id} className="flex items-center justify-between text-sm">
            <div>
              <div className="font-medium">{v.title}</div>
              <div className="text-xs text-muted-foreground">Given {formatDay(v.occurredOn)}</div>
            </div>
            {left !== null && (
              <Pill tone={left < 0 ? "warn" : left <= 30 ? "tan" : "sage"}>
                {left < 0 ? `Overdue ${-left}d` : left <= 30 ? `Due in ${left}d` : `Due ${formatDay(v.dueOn!, { month: "short", year: "numeric" })}`}
              </Pill>
            )}
          </div>
        );
      })}
    </Card>
  );
}

const FormSchema = z.object({
  kind: NewEntryInput.shape.kind,
  title: z.string().min(1, "Add a name"),
  occurredOn: IsoDate,
  dueOn: z.union([IsoDate, z.literal("")]).optional(),
  detail: z.string().optional(),
});
type FormValues = z.infer<typeof FormSchema>;

function AddEntrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const qc = useQueryClient();
  const { pet } = usePet();
  const [file, setFile] = useState<File>();
  const [note, setNote] = useState("");
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: { kind: "vaccine", title: "", occurredOn: localDay(), dueOn: "", detail: "" },
  });
  const kind = form.watch("kind");

  const save = useMutation({
    mutationFn: (v: FormValues) =>
      data.addEntry(
        NewEntryInput.parse({ petId: pet.id, kind: v.kind, title: v.title, detail: v.detail || undefined, occurredOn: v.occurredOn, dueOn: v.dueOn || undefined, fileName: file?.name }),
        file,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["timeline"] });
      form.reset();
      setFile(undefined);
      setNote("");
      onClose();
    },
  });

  /** With the backend connected, the AI fills the form from the file. The person checks and saves. */
  const onFile = async (f?: File) => {
    setFile(f);
    setNote("");
    if (!f || env.dataMode !== "supabase") return;
    setNote("Reading…");
    try {
      const [d] = await data.captureEntries(pet.id, f);
      if (!d) return setNote("Nothing readable found. Fill it in below.");
      form.setValue("kind", d.kind === "weight" ? "document" : d.kind);
      form.setValue("title", d.title);
      if (d.occurredOn) form.setValue("occurredOn", d.occurredOn);
      if (d.dueOn) form.setValue("dueOn", d.dueOn);
      if (d.fields.detail) form.setValue("detail", d.fields.detail);
      setNote(d.unreadFields.length ? "Could not read: " + d.unreadFields.join(", ") + ". Please fill these in." : "Filled from your file. Check each field.");
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add record">
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-3">
        <Field label="Type">
          <select className={fieldClass} {...form.register("kind")}>
            <option value="vaccine">Vaccine</option>
            <option value="medicine">Medicine</option>
            <option value="visit">Visit</option>
            <option value="document">Document</option>
          </select>
        </Field>
        <Field label="Name" error={form.formState.errors.title?.message}>
          <input placeholder={kind === "vaccine" ? "e.g. Rabies" : kind === "medicine" ? "e.g. Amoxicillin" : kind === "visit" ? "e.g. Ear checkup" : "e.g. Blood test report"} className={fieldClass} {...form.register("title")} />
        </Field>
        <Field label="Date" error={form.formState.errors.occurredOn?.message}>
          <input type="date" className={fieldClass} {...form.register("occurredOn")} />
        </Field>
        {kind === "vaccine" && (
          <Field label="Next due (optional)">
            <input type="date" className={fieldClass} {...form.register("dueOn")} />
          </Field>
        )}
        <Field label="Note (optional)">
          <input placeholder="e.g. Given at City Vet, booster in 1 year" className={fieldClass} {...form.register("detail")} />
        </Field>
        <Field label="Photo or PDF (optional)">
          <input type="file" accept="image/*,application/pdf" className={fieldClass} onChange={(e) => void onFile(e.target.files?.[0])} />
          {note && <span className="block text-xs text-muted-foreground">{note}</span>}
        </Field>
        <Button type="submit" className="w-full" disabled={save.isPending}>
          Save
        </Button>
      </form>
    </Sheet>
  );
}
