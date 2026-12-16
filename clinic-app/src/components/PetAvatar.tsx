import { cn } from "@/lib/utils";
import type { Pet } from "@/shared/schemas";

const SPECIES: Record<Pet["species"], { emoji: string; tint: string }> = {
  dog: { emoji: "🐶", tint: "bg-[#fcebcf]" },
  cat: { emoji: "🐱", tint: "bg-[#e0edf6]" },
  bird: { emoji: "🐦", tint: "bg-[#e3efdf]" },
  rabbit: { emoji: "🐰", tint: "bg-[#fbe3de]" },
  other: { emoji: "🐾", tint: "bg-[#e8f0e3]" },
};

/** The pet's photo, or its species in a soft tinted circle when there is no photo. */
export function PetAvatar({ pet, className }: { pet: Pick<Pet, "name" | "species" | "photoUrl">; className?: string }) {
  const look = SPECIES[pet.species] ?? SPECIES.other;
  if (pet.photoUrl) {
    return <img src={pet.photoUrl} alt="" className={cn("size-12 shrink-0 rounded-2xl object-cover", className)} loading="lazy" />;
  }
  return (
    <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-2xl text-2xl", look.tint, className)}>
      {look.emoji}
    </span>
  );
}
