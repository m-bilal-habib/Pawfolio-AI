import { z } from "zod";
import { Id, IsoDate, IsoDateTime, Provenance } from "./common";

/** A care item stores a rule. Doses are computed from it (see care-engine), never pre-generated. */
export const CareRule = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("scheduled"),
    times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1),
    startDate: IsoDate,
    durationDays: z.number().int().positive().optional(),
  }),
  z.object({ kind: z.literal("as_needed") }),
  /** "Until finished" and free text: shown as an instruction, never a reminder. */
  z.object({ kind: z.literal("instruction") }),
]);
export type CareRule = z.infer<typeof CareRule>;

export const CareItem = z.object({
  id: Id,
  petId: Id,
  type: z.enum(["medicine", "vaccine", "instruction", "recheck"]),
  title: z.string().min(1),
  dose: z.string().optional(),
  /** Form and route as the vet said it ("Oral suspension", "Eye drops, right eye"). */
  route: z.string().optional(),
  /** What the medicine is for, only when the vet said it. */
  indication: z.string().optional(),
  instructions: z.string().optional(),
  rule: CareRule,
  visitId: Id.optional(),
  provenance: Provenance,
  active: z.boolean().default(true),
  /** Owner's reminder switch for this item. */
  remind: z.boolean().default(true),
  stoppedOn: IsoDate.optional(),
});
export type CareItem = z.infer<typeof CareItem>;

/** Unique on (careItemId, scheduledFor): a second tap returns the existing log. */
export const DoseLog = z.object({
  id: Id,
  careItemId: Id,
  scheduledFor: IsoDateTime,
  status: z.enum(["given", "skipped"]),
  loggedBy: z.string().min(1),
  loggedAt: IsoDateTime,
});
export type DoseLog = z.infer<typeof DoseLog>;

export const DoseLogInput = DoseLog.pick({
  careItemId: true,
  scheduledFor: true,
  status: true,
  loggedBy: true,
});
export type DoseLogInput = z.infer<typeof DoseLogInput>;
