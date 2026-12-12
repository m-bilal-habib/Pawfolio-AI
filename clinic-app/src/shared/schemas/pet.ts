import { z } from "zod";
import { Id, IsoDate, Species } from "./common";

export const Pet = z.object({
  id: Id,
  name: z.string().min(1),
  species: Species,
  breed: z.string().optional(),
  sex: z.enum(["male", "female"]).optional(),
  birthDate: IsoDate.optional(),
  photoUrl: z.url().optional(),
  weightKg: z.number().positive().optional(),
  allergies: z.array(z.string()).default([]),
  microchip: z.string().optional(),
  ownerName: z.string().optional(),
  /** Patients are found by owner phone + pet name; no owner account is required. */
  ownerPhone: z.string().optional(),
  /** True once the owner has claimed the pet in the app (visits then sync directly). */
  ownerLinked: z.boolean().default(false),
  neutered: z.boolean().optional(),
  colorMarkings: z.string().optional(),
  /** Chronic conditions. Only a vet or the owner can change these. */
  conditions: z.array(z.string()).optional(),
  ownerWhatsapp: z.string().optional(),
  /** True when the birth date was estimated from an age ("3 years 4 months"). */
  dobIsApprox: z.boolean().optional(),
  /** Set when someone confirmed the allergy list, including "no known allergies". */
  allergiesReviewedAt: z.string().optional(),
  identitySource: z.enum(["scribe", "quick_visit", "slip", "walk_in", "owner"]).optional(),
  /** Day of the latest completed visit, and who examined (kept current by the database). */
  lastVisitOn: IsoDate.optional(),
  lastDoctorName: z.string().optional(),
});
export type Pet = z.infer<typeof Pet>;

/** No households: the unit is the pet and the people caring for it. */
export const PetMember = z.object({
  petId: Id,
  userId: Id,
  role: z.enum(["owner", "caregiver"]),
  displayName: z.string().min(1),
});
export type PetMember = z.infer<typeof PetMember>;

export const Clinic = z.object({
  id: Id,
  name: z.string().min(1),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
});
export type Clinic = z.infer<typeof Clinic>;
