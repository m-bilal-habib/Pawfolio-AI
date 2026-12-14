import { z } from "zod";
import { Id, IsoDate } from "./common";
import { CareItem } from "./care";
import { HealthEntry, WeightPoint } from "./records";
import { Pet } from "./pet";
import { Visit } from "./visit";

export const Frequency = z.enum(["OD", "BD", "TDS", "QID", "SOS", "until_finished"]);
export type Frequency = z.infer<typeof Frequency>;

export const DraftMedicine = z.object({
  name: z.string(),
  dose: z.string().optional(),
  /** Form / route ("Oral suspension", "Eye drops, right eye"). */
  route: z.string().max(80).optional(),
  /** What it is for. */
  indication: z.string().max(160).optional(),
  frequency: Frequency.optional(),
  durationDays: z.number().int().positive().optional(),
});
export type DraftMedicine = z.infer<typeof DraftMedicine>;

export const DraftVaccine = z.object({ name: z.string(), dueOn: IsoDate.optional() });
export type DraftVaccine = z.infer<typeof DraftVaccine>;

/** Editable draft. Missing fields warn, they never block Save & Send. */
export const VisitDraft = z.object({
  whatHappened: z.string(),
  homeCare: z.array(z.string()),
  medicines: z.array(DraftMedicine),
  vaccines: z.array(DraftVaccine),
  weightKg: z.number().positive().optional(),
  nextVisitOn: IsoDate.optional(),
});
export type VisitDraft = z.infer<typeof VisitDraft>;

export const SaveVisitInput = z.object({ petId: Id, visitId: Id.optional(), draft: VisitDraft });
export type SaveVisitInput = z.infer<typeof SaveVisitInput>;

export const NewPatientInput = z.object({
  name: z.string().min(1),
  species: Pet.shape.species,
  ownerName: z.string().optional(),
  ownerPhone: z.string().min(5),
});
export type NewPatientInput = z.infer<typeof NewPatientInput>;

export const PreVisitSummary = z.object({
  /** AI-drafted points, each tied to a record so the vet can check the source. */
  points: z.array(z.object({ text: z.string(), entryId: Id.optional() })),
});
export type PreVisitSummary = z.infer<typeof PreVisitSummary>;

export const PatientSnapshot = z.object({
  pet: Pet,
  activeCare: z.array(CareItem),
  vaccines: z.array(HealthEntry),
  documents: z.array(HealthEntry),
  weights: z.array(WeightPoint),
  upcomingVisit: Visit.optional(),
  summary: PreVisitSummary,
});
export type PatientSnapshot = z.infer<typeof PatientSnapshot>;

export interface FollowUps {
  rechecks: { petId: string; petName: string; date: string; reason: string }[];
  vaccinesDue: { petId: string; petName: string; vaccine: string; dueOn: string }[];
  /** Last 7 days. */
  adherence: { petId: string; petName: string; expected: number; given: number }[];
}

/** A doctor working at the clinic. One clinic login is shared; whoever is examining picks their profile. */
export const Doctor = z.object({
  id: Id,
  clinicId: Id,
  name: z.string().min(2),
  /** False once archived (kept because visits are linked to the profile). */
  active: z.boolean(),
  /** For the report letterhead. All optional. */
  urduName: z.string().optional(),
  urduDetails: z.string().optional(),
  qualifications: z.string().optional(),
  specialization: z.string().optional(),
  designation: z.string().optional(),
  registrationNo: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Doctor = z.infer<typeof Doctor>;
