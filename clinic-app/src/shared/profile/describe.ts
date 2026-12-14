import { speciesBreed } from "../report-kit/model.ts";

/**
 * "Cat · Persian · Male · Intact": species with breed, then sex and neuter status, only as recorded (nothing is
 * guessed). Used in every list and header, and the same words as the visit report.
 */
export function petIdentityLine(p: { species?: string | null; breed?: string | null; sex?: string | null; neutered?: boolean | null }): string {
  const parts = [speciesBreed(p.species, p.breed)];
  if (p.sex === "male" || p.sex === "female") parts.push(p.sex === "male" ? "Male" : "Female");
  if (p.neutered === true) parts.push(p.sex === "female" ? "Spayed" : "Neutered");
  else if (p.neutered === false) parts.push("Intact");
  return parts.join(" · ");
}
