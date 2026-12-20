import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button, Field, fieldClass, Sheet } from "@/components/kit";
import type { PetPatch } from "@/data/client";
import { localDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ageText, missingFields, parseBirthDate, type MissingField } from "@/shared/profile";
import type { Pet } from "@/shared/schemas";

const SPECIES: Pet["species"][] = ["dog", "cat", "bird", "rabbit", "other"];

/** Shown inside the empty field so nobody has to guess what goes there. */
const NUDGE_EXAMPLE: Partial<Record<MissingField["key"], string>> = {
  ownerPhone: "e.g. 0300 1234567",
  ownerName: "e.g. Ayesha Khan",
  breed: "e.g. Labrador Retriever",
  birthDate: "e.g. 14 May 2024",
  microchip: "e.g. 985112345678901",
};

function Choice<T extends string | boolean>({ value, options, onChange }: { value: T | undefined | null; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn("min-h-10 min-w-16 flex-1 rounded-lg border text-sm font-medium transition", value === o.v ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function usePetSave(petId: string) {
  const data = useData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: PetPatch) => data.updatePet(petId, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["snapshot"] });
      void qc.invalidateQueries({ queryKey: ["patients"] });
      void qc.invalidateQueries({ queryKey: ["pet", petId] });
    },
  });
}

/** One-tap fixes for the details a profile is still missing. Each one saves on its own, in two clicks. */
export function MissingNudges({ pet }: { pet: Pet }) {
  const save = usePetSave(pet.id);
  const [open, setOpen] = useState<MissingField["key"] | null>(null);
  const [text, setText] = useState("");
  const [hint, setHint] = useState<string>();
  const missing = missingFields(pet).slice(0, 5);
  if (missing.length === 0) return null;

  const commit = (patch: PetPatch) => save.mutate(patch, { onSuccess: () => { setOpen(null); setText(""); setHint(undefined); } });
  const textSave = (key: MissingField["key"]) => {
    const v = text.trim();
    if (!v) return;
    if (key === "birthDate") {
      // Only a full date: an age ("3 years") is never saved as a birth date.
      const born = parseBirthDate(v, localDay());
      if (!born) return setHint("Enter the full date of birth (day, month and year), or leave it for now.");
      return commit({ birthDate: born, dobIsApprox: false });
    }
    commit({ [key]: v } as PetPatch);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Add:</span>
        {missing.map((m) => (
          <button key={m.key} type="button" onClick={() => { setOpen(open === m.key ? null : m.key); setText(""); setHint(undefined); }}
            className={cn("inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-medium transition hover:bg-secondary", open === m.key && "border-primary bg-secondary")}>
            <Plus className="size-3" aria-hidden /> {m.label}
          </button>
        ))}
      </div>
      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary p-3">
          {open === "sex" ? (
            <Choice value={pet.sex} options={[{ v: "male", label: "Male" }, { v: "female", label: "Female" }]} onChange={(v) => commit({ sex: v })} />
          ) : open === "neutered" ? (
            <Choice value={pet.neutered} options={[{ v: true, label: pet.sex === "female" ? "Spayed" : "Neutered" }, { v: false, label: "Not yet" }]} onChange={(v) => commit({ neutered: v })} />
          ) : (
            <>
              <input
                autoFocus
                type={open === "birthDate" ? "date" : "text"}
                max={open === "birthDate" ? localDay() : undefined}
                className={cn(fieldClass, "min-w-48 flex-1")}
                value={text}
                onChange={(e) => { setText(e.target.value); setHint(undefined); }}
                onKeyDown={(e) => e.key === "Enter" && textSave(open)}
                placeholder={NUDGE_EXAMPLE[open] ?? "e.g. Bruno"}
                inputMode={open === "ownerPhone" ? "tel" : "text"}
                aria-label={missing.find((m) => m.key === open)?.label}
              />
              <Button className="min-h-10" loading={save.isPending} disabled={!text.trim()} onClick={() => textSave(open)}>Save</Button>
            </>
          )}
        </div>
      )}
      {hint && <p role="alert" className="text-xs text-destructive">{hint}</p>}
      {save.error && <p role="alert" className="text-xs text-destructive">{(save.error as Error).message}</p>}
    </div>
  );
}

function ListField({ label, items, onChange, disabled, example }: { label: string; items: string[]; onChange: (v: string[]) => void; disabled?: boolean; example: string }) {
  const [v, setV] = useState("");
  const add = () => {
    if (v.trim()) {
      onChange([...items, v.trim()]);
      setV("");
    }
  };
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex flex-wrap gap-2">
        {items.length === 0 && <span className="text-sm text-muted-foreground">None.</span>}
        {items.map((t, i) => (
          <span key={t + i} className="inline-flex items-center gap-1.5 rounded-full bg-warn/30 px-3 py-1 text-sm">
            {t}
            {!disabled && <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><X className="size-3.5" /></button>}
          </span>
        ))}
      </div>
      {!disabled && (
        <div className="flex gap-2">
          <input className={fieldClass} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder={example} aria-label={`Add to ${label}`} />
          <Button type="button" variant="soft" onClick={add}>Add</Button>
        </div>
      )}
    </div>
  );
}

/** Full edit sheet. Allergies and conditions are for vets (and owners); the database enforces it, the form explains it. */
export function EditPetSheet({ pet, open, onClose }: { pet: Pet; open: boolean; onClose: () => void }) {
  const { role } = useClinic();
  const isVet = role === "vet";
  const save = usePetSave(pet.id);
  const [f, setF] = useState(() => ({
    name: pet.name,
    species: pet.species,
    breed: pet.breed ?? "",
    sex: pet.sex ?? null,
    neutered: pet.neutered ?? null,
    dob: pet.birthDate && !pet.dobIsApprox ? pet.birthDate : "",
    colorMarkings: pet.colorMarkings ?? "",
    microchip: pet.microchip ?? "",
    ownerName: pet.ownerName ?? "",
    ownerPhone: pet.ownerPhone ?? "",
    ownerWhatsapp: pet.ownerWhatsapp ?? "",
    conditions: pet.conditions ?? [],
    allergies: pet.allergies,
    reviewed: !!pet.allergiesReviewedAt,
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = () => {
    const patch: PetPatch = {
      name: f.name.trim() || pet.name,
      species: f.species,
      breed: f.breed,
      sex: f.sex,
      neutered: f.neutered,
      colorMarkings: f.colorMarkings,
      microchip: f.microchip,
      ownerName: f.ownerName,
      ownerPhone: f.ownerPhone,
      ownerWhatsapp: f.ownerWhatsapp,
    };
    // Only an exact date of birth is saved (an estimate from an age is never made).
    if (f.dob && (f.dob !== pet.birthDate || pet.dobIsApprox)) {
      patch.birthDate = f.dob;
      patch.dobIsApprox = false;
    }
    if (isVet) {
      patch.conditions = f.conditions;
      patch.allergies = f.allergies;
      if (f.reviewed) patch.allergiesReviewed = true;
    }
    save.mutate(patch, { onSuccess: onClose });
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Edit ${pet.name}`}>
      <div className="space-y-4">
        <Field label="Name"><input placeholder="e.g. Bruno" className={fieldClass} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <div className="space-y-1"><div className="text-xs font-medium text-muted-foreground">Species</div>
          <Choice value={f.species} options={SPECIES.map((s) => ({ v: s, label: s[0].toUpperCase() + s.slice(1) }))} onChange={(v) => set("species", v)} /></div>
        <Field label="Breed"><input placeholder="e.g. Labrador Retriever" className={fieldClass} value={f.breed} onChange={(e) => set("breed", e.target.value)} /></Field>
        <div className="space-y-1"><div className="text-xs font-medium text-muted-foreground">Sex</div>
          <Choice value={f.sex} options={[{ v: "male", label: "Male" }, { v: "female", label: "Female" }]} onChange={(v) => set("sex", v)} /></div>
        <div className="space-y-1"><div className="text-xs font-medium text-muted-foreground">Neutered / spayed</div>
          <Choice value={f.neutered} options={[{ v: true, label: "Yes" }, { v: false, label: "No" }]} onChange={(v) => set("neutered", v)} /></div>
        <Field label={`Exact date of birth${pet.birthDate && !pet.dobIsApprox ? ` (age today: ${ageText(pet.birthDate, localDay())})` : ""}`}>
          <input type="date" max={localDay()} className={fieldClass} value={f.dob} onChange={(e) => set("dob", e.target.value)} />
          <span className="block text-xs text-muted-foreground">
            {pet.dobIsApprox
              ? "Not recorded: the saved date was an estimate from an age. Enter the exact date to show the age on reports."
              : "Gives the exact age on visit reports. Leave it empty if the date is not known."}
          </span>
        </Field>
        <Field label="Colour or markings"><input placeholder="e.g. Golden with a white chest" className={fieldClass} value={f.colorMarkings} onChange={(e) => set("colorMarkings", e.target.value)} /></Field>
        <Field label="Microchip"><input placeholder="e.g. 985112345678901" className={fieldClass} value={f.microchip} onChange={(e) => set("microchip", e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Owner name"><input placeholder="e.g. Ayesha Khan" className={fieldClass} value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} /></Field>
          <Field label="Owner phone"><input placeholder="e.g. 0300 1234567" className={fieldClass} inputMode="tel" value={f.ownerPhone} onChange={(e) => set("ownerPhone", e.target.value)} /></Field>
        </div>
        <Field label="WhatsApp (if different from the phone)"><input placeholder="e.g. 0300 1234567" className={fieldClass} inputMode="tel" value={f.ownerWhatsapp} onChange={(e) => set("ownerWhatsapp", e.target.value)} /></Field>

        <div className="space-y-3 rounded-xl border p-3">
          <div className="text-sm font-semibold">Safety</div>
          {!isVet && <p className="text-xs text-muted-foreground">Only a vet can change allergies and conditions.</p>}
          <ListField label="Allergies" example="e.g. Penicillin" items={f.allergies} disabled={!isVet} onChange={(v) => set("allergies", v)} />
          {isVet && f.allergies.length === 0 && (
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={f.reviewed} onChange={(e) => set("reviewed", e.target.checked)} /> No known allergies (checked with the owner)</label>
          )}
          <ListField label="Chronic conditions" example="e.g. Diabetes" items={f.conditions} disabled={!isVet} onChange={(v) => set("conditions", v)} />
        </div>

        {save.error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{(save.error as Error).message}</p>}
        <Button className="w-full" loading={save.isPending} onClick={submit}>Save changes</Button>
      </div>
    </Sheet>
  );
}
