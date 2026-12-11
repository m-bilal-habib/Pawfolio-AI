import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useData } from "@/app/providers";
import { Button, Field, fieldClass } from "@/components/kit";
import { digitsOf, phoneKey } from "@/lib/phone";
import { Species, type Pet } from "@/shared/schemas";

const FormSchema = z.object({
  name: z.string().trim().min(1, "Add the pet's name"),
  species: Species,
  ownerName: z.string().trim().optional(),
  ownerPhone: z.string().refine((v) => digitsOf(v).length >= 7, "Enter the owner's phone number"),
});
type Values = z.infer<typeof FormSchema>;

/**
 * Register a pet held by the clinic. No owner account is needed: the owner is found by phone,
 * and gets the record over WhatsApp. Possible duplicates are shown, never blocked.
 */
export function PatientForm({
  defaults,
  onCreated,
  onOpenExisting,
}: {
  defaults?: Partial<Values>;
  onCreated: (pet: Pet) => void;
  onOpenExisting: (pet: Pet) => void;
}) {
  const data = useData();
  const qc = useQueryClient();
  const { register, handleSubmit, watch, formState } = useForm<Values>({
    resolver: zodResolver(FormSchema),
    defaultValues: { name: "", species: "dog", ownerName: "", ownerPhone: "", ...defaults },
  });
  const phone = watch("ownerPhone");
  const name = watch("name").trim().toLowerCase();

  const { data: sameOwner = [] } = useQuery({
    queryKey: ["dupes", phoneKey(phone)],
    enabled: digitsOf(phone).length >= 7,
    queryFn: () => data.searchPatients(phone),
  });
  // Same owner phone; stronger hint when the pet name also matches.
  const dupes = sameOwner.filter((p) => phoneKey(p.ownerPhone ?? "") === phoneKey(phone));
  const sameName = (p: Pet) => !!name && (p.name.toLowerCase() === name || p.name.toLowerCase().startsWith(name));

  const create = useMutation({
    mutationFn: (v: Values) => data.createPatient({ ...v, ownerName: v.ownerName || undefined }),
    onSuccess: (pet) => {
      qc.invalidateQueries({ queryKey: ["patients"] });
      onCreated(pet);
    },
  });

  return (
    <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-3">
      <Field label="Owner phone" error={formState.errors.ownerPhone?.message}>
        <input placeholder="e.g. 0300 1234567" inputMode="tel" autoComplete="off" className={fieldClass} {...register("ownerPhone")} />
      </Field>
      {dupes.length > 0 && (
        <div className="space-y-1.5 rounded-lg bg-warn/20 p-3 text-xs">
          <div className="font-medium">Already in your records for this number</div>
          {dupes.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2">
              <span>
                {p.name} <span className="text-muted-foreground">{p.ownerName}</span>
                {sameName(p) && <b className="ml-1.5">· same name</b>}
              </span>
              <button type="button" onClick={() => onOpenExisting(p)} className="font-medium underline">
                Open
              </button>
            </div>
          ))}
        </div>
      )}
      <Field label="Pet name" error={formState.errors.name?.message}>
        <input placeholder="e.g. Bruno" className={fieldClass} {...register("name")} />
      </Field>
      <Field label="Species">
        <select className={fieldClass} {...register("species")}>
          <option value="dog">Dog</option>
          <option value="cat">Cat</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <Field label="Owner name (optional)">
        <input placeholder="e.g. Ayesha Khan" className={fieldClass} {...register("ownerName")} />
      </Field>
      {create.error && <p className="text-xs text-destructive">{(create.error as Error).message}</p>}
      <Button type="submit" className="w-full" disabled={create.isPending}>
        Add patient
      </Button>
    </form>
  );
}
