import { phoneKey } from "@/lib/phone";
import type { Pet } from "../schemas";
import { guessSpecies, nameSimilarity } from "./names";

export interface Detected {
  name?: string;
  species?: string;
  phone?: string;
}

export type GuardResult =
  /** Same owner, same pet: safe to link without asking. */
  | { kind: "same_pet"; pet: Pet; score: number }
  /** Not sure. The vet decides. Never links or creates silently. */
  | { kind: "ask"; reason: "same_owner_other_pet" | "similar_name" | "no_name"; candidates: Pet[] }
  | { kind: "new" };

const SAME_PET = 0.8;
const SIMILAR_NO_PHONE = 0.9;

/** Two species conflict only when both are known and different. "other" and unknown never conflict. */
function speciesOk(petSpecies: Pet["species"], said?: string): boolean {
  const g = guessSpecies(said);
  if (!g || g === "other" || petSpecies === "other") return true;
  return g === petSpecies;
}

/**
 * Duplicate guard for a pet heard in a consultation. The old rule linked to the owner's only pet whenever the
 * phone matched, so a second pet ("Luna" next to "Bruno") would have been saved onto the wrong record.
 * Now the name has to agree too, and anything unclear is a question for the vet.
 */
export function classifyMatch(d: Detected, pool: Pet[]): GuardResult {
  const key = d.phone ? phoneKey(d.phone) : "";
  const sameOwner = key.length >= 7 ? pool.filter((p) => p.ownerPhone && phoneKey(p.ownerPhone) === key) : [];

  if (sameOwner.length > 0) {
    if (!d.name?.trim()) return { kind: "ask", reason: "no_name", candidates: sameOwner };
    const scored = sameOwner
      .map((p) => ({ p, s: nameSimilarity(d.name!, p.name) }))
      .filter((x) => x.s >= SAME_PET && speciesOk(x.p.species, d.species))
      .sort((a, b) => b.s - a.s);
    if (scored.length === 1) return { kind: "same_pet", pet: scored[0].p, score: scored[0].s };
    if (scored.length > 1) return { kind: "ask", reason: "similar_name", candidates: scored.map((x) => x.p) };
    return { kind: "ask", reason: "same_owner_other_pet", candidates: sameOwner };
  }

  // No phone match: only a near-identical name of the same species is worth a question. A pet whose recorded owner
  // phone differs from the one just heard belongs to someone else, however alike the names ("Bruno" is common).
  if (d.name?.trim()) {
    const otherOwner = (p: Pet) => key.length >= 7 && Boolean(p.ownerPhone) && phoneKey(p.ownerPhone!) !== key;
    const similar = pool.filter(
      (p) => !otherOwner(p) && nameSimilarity(d.name!, p.name) >= SIMILAR_NO_PHONE && speciesOk(p.species, d.species),
    );
    if (similar.length > 0) return { kind: "ask", reason: "similar_name", candidates: similar };
  }
  return { kind: "new" };
}

/**
 * How a candidate is shown when the vet must choose. Two patients called "Bruno" must never look the same, so the
 * owner is always part of the label: their name and the last 4 digits of the phone, or that the owner has the app.
 */
export function candidateLabel(p: Pet): string {
  const tail = p.ownerPhone ? phoneKey(p.ownerPhone).slice(-4) : "";
  const owner = [p.ownerName?.trim(), tail && `phone …${tail}`].filter(Boolean).join(", ");
  const who = owner || (p.ownerLinked ? "owner on Pawfolio" : "owner not recorded");
  return `${p.name} (${p.species}) · ${who}`;
}
