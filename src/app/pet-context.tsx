import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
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

  if (!pets) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  if (!pet) return <div className="p-6 text-sm text-muted-foreground">No pets yet.</div>;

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
