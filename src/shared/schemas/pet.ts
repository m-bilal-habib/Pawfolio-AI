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
