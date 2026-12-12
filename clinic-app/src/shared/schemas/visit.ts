import { z } from "zod";
import { Id, IsoDate, IsoDateTime } from "./common";

/** One status drives the token, confirmed appointment, queue and summary. */
export const VisitStatus = z.enum([
  "requested",
  "confirmed",
  "checked_in",
  "in_room",
  "done",
  "cancelled",
  "no_show",
]);
export type VisitStatus = z.infer<typeof VisitStatus>;

export const VisitSummary = z.object({
  whatHappened: z.object({ en: z.string(), ur: z.string().optional() }),
  homeCare: z.array(z.string()).default([]),
  /** Care items created by Save & Send; powers "link to schedule". */
  careItemIds: z.array(Id).default([]),
  nextVisitOn: IsoDate.optional(),
  /** Urdu care lines and ordered tests, written by the scribe pipelines. */
  homeCareUr: z.array(z.string()).optional(),
  tests: z.array(z.string()).optional(),
  savedAt: IsoDateTime,
});
export type VisitSummary = z.infer<typeof VisitSummary>;

export const Visit = z.object({
  id: Id,
  petId: Id,
  clinicId: Id,
  status: VisitStatus,
  reason: z.string().optional(),
  /** Owner's note for the doctor, sent ahead of arrival. */
  notesForDoctor: z.string().optional(),
  requestedFor: IsoDateTime.optional(),
  confirmedFor: IsoDateTime.optional(),
  /** Another time the clinic proposed for a pending request. The owner accepts it or asks for a different one. */
  suggestedFor: IsoDateTime.optional(),
  /** Why a request was declined, or a note sent with a suggested time. */
  decisionReason: z.string().optional(),
  token: z.number().int().positive().optional(),
  summary: VisitSummary.optional(),
  /** SOAP note written by the scribe. */
  soap: z.object({ subjective: z.string(), objective: z.string(), assessment: z.string(), plan: z.string() }).optional(),
  /** "awaiting_vet" until a vet verifies a staff-saved visit. */
  verification: z.enum(["verified", "awaiting_vet"]).optional(),
  /** The clinic's doctor profile who examined the pet (one clinic login, many doctors). */
  doctorId: Id.optional(),
  /** "Dr. Salim": copied from the doctor profile by the database. */
  examinedByName: z.string().optional(),
  createdAt: IsoDateTime,
});
export type Visit = z.infer<typeof Visit>;

export const VisitRequestInput = z.object({
  petId: Id,
  reason: z.string().max(200).optional(),
  notesForDoctor: z.string().max(1000).optional(),
  requestedFor: IsoDateTime.optional(),
});
export type VisitRequestInput = z.infer<typeof VisitRequestInput>;
