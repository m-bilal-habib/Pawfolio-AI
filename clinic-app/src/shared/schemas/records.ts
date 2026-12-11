import { z } from "zod";
import { Id, IsoDate, IsoDateTime, Provenance } from "./common";

export const EntryKind = z.enum(["visit", "medicine", "vaccine", "weight", "document"]);
export type EntryKind = z.infer<typeof EntryKind>;

export const HealthEntry = z.object({
  id: Id,
  petId: Id,
  kind: EntryKind,
  title: z.string().min(1),
  detail: z.string().optional(),
  occurredOn: IsoDate,
  provenance: Provenance,
  /** Vaccines: when the next shot is due. */
  dueOn: IsoDate.optional(),
  visitId: Id.optional(),
  documentId: Id.optional(),
});
export type HealthEntry = z.infer<typeof HealthEntry>;

/** Manual entry from the owner. Provenance is always set by the client, never by the form. */
export const NewEntryInput = z.object({
  petId: Id,
  kind: z.enum(["visit", "medicine", "vaccine", "document"]),
  title: z.string().min(1),
  detail: z.string().optional(),
  occurredOn: IsoDate,
  dueOn: IsoDate.optional(),
  fileName: z.string().optional(),
});
export type NewEntryInput = z.infer<typeof NewEntryInput>;

export const CalendarEvent = z.object({
  date: IsoDate,
  kind: z.enum(["dose", "vaccine", "visit", "followup"]),
  label: z.string(),
});
export type CalendarEvent = z.infer<typeof CalendarEvent>;

export const WeightPoint = z.object({ date: IsoDate, kg: z.number().positive() });
export type WeightPoint = z.infer<typeof WeightPoint>;

/** What the AI returns. A person edits it; nothing is saved until they tap Save. */
export const HealthEntryDraft = z.object({
  kind: EntryKind,
  title: z.string(),
  occurredOn: IsoDate.optional(),
  dueOn: IsoDate.optional(),
  fields: z.record(z.string(), z.string()).default({}),
  /** Fields the model could not read; the UI highlights them for correction. */
  unreadFields: z.array(z.string()).default([]),
});
export type HealthEntryDraft = z.infer<typeof HealthEntryDraft>;

export const PetDocument = z.object({
  id: Id,
  petId: Id,
  kind: z.enum(["test_report", "prescription", "vaccine_card", "other"]),
  fileName: z.string(),
  storagePath: z.string(),
  uploadedBy: z.enum(["owner", "clinic"]),
  createdAt: IsoDateTime,
});
export type PetDocument = z.infer<typeof PetDocument>;

export const ShareLink = z.object({
  id: Id,
  petId: Id,
  token: z.string().min(16),
  expiresAt: IsoDateTime,
});
export type ShareLink = z.infer<typeof ShareLink>;

export const CitedAnswer = z.object({
  text: z.string(),
  citations: z.array(z.object({ entryId: Id, label: z.string() })).default([]),
  /** Set when the question asks for diagnosis or dosing; the UI shows clinic contact buttons. */
  refused: z.enum(["clinical_advice"]).optional(),
});
export type CitedAnswer = z.infer<typeof CitedAnswer>;
