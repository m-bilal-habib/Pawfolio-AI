import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fieldClass } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import type { Pet } from "@/shared/schemas";
import { useData } from "./providers";

/** Who is logging doses. Replaced by the signed-in member in Stage 5. */
export const CURRENT_USER = "You";

interface PetCtx {
  pet: Pet;
  pets: Pet[];
  setPetId: (id: string) => void;
}

const Ctx = createContext<PetCtx | null>(null);

export function usePet(): PetCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePet must be used inside <PetProvider>");
  return v;
}

const KEY = "pawfolio.petId";
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export function PetProvider({ children }: { children: ReactNode }) {
  const data = useData();
  const { data: pets } = useQuery({ queryKey: ["pets"], queryFn: () => data.listPets() });
  const [petId, setId] = useState<string | null>(read);

  if (!pets) return <PawLoader label="Loading your pets" />;
  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  if (!pet) return <AddFirstPet />;

  const setPetId = (id: string) => {
    setId(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* storage unavailable; selection lasts for this session */
    }
  };
  return <Ctx.Provider value={{ pet, pets, setPetId }}>{children}</Ctx.Provider>;
}

/** Owner Vault works on day one: add a pet, no clinic needed. */
function AddFirstPet() {
  const data = useData();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [species, setSpecies] = useState<"dog" | "cat" | "bird" | "rabbit" | "other">("dog");
  const add = useMutation({
    mutationFn: () => data.createOwnPet({ name: name.trim(), species }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pets"] }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) add.mutate();
  };
  return (
    <form onSubmit={submit} className="m-4 space-y-3 rounded-2xl border bg-card p-4">
      <h1 className="text-lg font-semibold">Add your pet</h1>
      <input aria-label="Pet name" placeholder="e.g. Bruno" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
      <select aria-label="Species" value={species} onChange={(e) => setSpecies(e.target.value as typeof species)} className={fieldClass}>
        <option value="dog">Dog</option>
        <option value="cat">Cat</option>
        <option value="other">Other</option>
      </select>
      {add.error && <p className="text-xs text-destructive">{(add.error as Error).message}</p>}
      <button disabled={add.isPending} className="min-h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground disabled:opacity-50">
        Add
      </button>
    </form>
  );
}
