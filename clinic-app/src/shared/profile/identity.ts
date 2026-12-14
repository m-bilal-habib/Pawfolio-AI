import type { Pet } from "../schemas";
import type { ScribeSoapDraft } from "../scribe";
import { parseBirthDate } from "./age";
import { guessSpecies } from "./names";

/** Identity facts that can fill a profile. Mirrors the apply_pet_identity RPC. */
export interface PetIdentity {
  breed?: string;
  sex?: "male" | "female";
  birth_date?: string;
  dob_is_approx?: boolean;
  neutered?: boolean;
  color_markings?: string;
  owner_name?: string;
  owner_phone?: string;
  owner_whatsapp?: string;
  microchip?: string;
  source?: "scribe" | "quick_visit" | "slip" | "walk_in";
}

const clean = (s?: string | null) => (s ?? "").trim() || undefined;

function sexOf(s?: string): "male" | "female" | undefined {
  const t = (s ?? "").trim().toLowerCase();
  if (/^(m|male|boy|he)\b/.test(t)) return "male";
  if (/^(f|female|girl|she)\b/.test(t)) return "female";
  return undefined;
}

/** Everything about the pet that was said in the consultation. Nothing is guessed. */
export function identityFromDetection(det: ScribeSoapDraft["patient_detection"], today: string, source: PetIdentity["source"] = "scribe"): PetIdentity {
  // Only a full date of birth is kept. A spoken age ("about 2 years") is not a date and is never turned into one.
  const born = parseBirthDate(det.age_or_dob_text, today);
  const out: PetIdentity = {
    breed: clean(det.breed),
    sex: sexOf(det.sex),
    birth_date: born ?? undefined,
    dob_is_approx: born ? false : undefined,
    owner_name: clean(det.owner_name),
    owner_phone: clean(det.owner_phone),
    source,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as PetIdentity;
}

export function speciesFromDetection(det: ScribeSoapDraft["patient_detection"]): Pet["species"] {
  return guessSpecies(det.species) ?? "other";
}

/**
 * Only what the profile does not have yet. Existing values are never overwritten. For a pet linked to an owner's
 * Pawfolio account the owner's own details are the identity, so owner name, phone and WhatsApp are never filled
 * from a consultation (the database applies the same rule in apply_pet_identity, migration 0022).
 */
export function identityAdds(pet: Pet | null | undefined, id: PetIdentity): PetIdentity {
  if (!pet) return id;
  const adds: PetIdentity = {};
  if (!pet.breed && id.breed) adds.breed = id.breed;
  if (!pet.sex && id.sex) adds.sex = id.sex;
  // An exact date replaces a missing one or an old estimate.
  if ((!pet.birthDate || pet.dobIsApprox) && id.birth_date && id.dob_is_approx === false) {
    adds.birth_date = id.birth_date;
    adds.dob_is_approx = false;
  }
  if (pet.neutered === undefined && id.neutered !== undefined) adds.neutered = id.neutered;
  if (!pet.colorMarkings && id.color_markings) adds.color_markings = id.color_markings;
  if (!pet.ownerLinked) {
    if (!pet.ownerName && id.owner_name) adds.owner_name = id.owner_name;
    if (!pet.ownerPhone && id.owner_phone) adds.owner_phone = id.owner_phone;
    if (!pet.ownerWhatsapp && id.owner_whatsapp) adds.owner_whatsapp = id.owner_whatsapp;
  }
  if (!pet.microchip && id.microchip) adds.microchip = id.microchip;
  if (id.source) adds.source = id.source;
  return adds;
}

const LABEL: Record<string, string> = {
  breed: "Breed",
  sex: "Sex",
  birth_date: "Born",
  neutered: "Neutered",
  color_markings: "Colour",
  owner_name: "Owner",
  owner_phone: "Owner phone",
  owner_whatsapp: "WhatsApp",
  microchip: "Microchip",
};

/** Lines for the save preview: "Breed: Labrador", "Born: 2023-07-30". */
export function describeIdentity(id: PetIdentity): string[] {
  return Object.entries(id)
    .filter(([k, v]) => k in LABEL && v !== undefined)
    .map(([k, v]) => {
      if (k === "neutered") return `${LABEL[k]}: ${v ? "yes" : "no"}`;
      return `${LABEL[k]}: ${v}`;
    });
}
