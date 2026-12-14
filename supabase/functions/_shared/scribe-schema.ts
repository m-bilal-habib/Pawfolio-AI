// The one contract between the React app and the scribe Edge Function.
// Pure zod, no runtime imports besides zod, so both Vite and Deno can load it.
import { z } from "zod";

const Confidence = z.enum(["high", "medium", "low"]);
const text = z.string().default("");
const optText = z.string().optional();
const optNum = z.number().optional();

export const ScribeSoapDraft = z.object({
  transcript: z
    .array(
      z.object({
        speaker: z.enum(["vet", "owner", "unknown"]).default("unknown"),
        start_sec: optNum,
        text: z.string(),
      }),
    )
    .default([]),

  patient_detection: z
    .object({
      pet_name: optText,
      species: optText,
      breed: optText,
      sex: optText,
      age_or_dob_text: optText,
      weight_kg: optNum,
      owner_name: optText,
      owner_phone: optText,
      /** The examining vet, only when a name is said ("Dr. Salim"). The clinic matches it to a doctor profile. */
      examining_doctor_name: optText,
      is_possible_first_visit: z.boolean().default(false),
    })
    .default({ is_possible_first_visit: false }),

  soap: z
    .object({
      subjective: text, // chief complaint, history from owner, symptoms, duration
      objective: text, // vitals, weight, temperature, physical exam findings
      assessment: text, // only what the vet said; never a diagnosis from the AI
      plan: text, // treatments, tests, home care, follow-up as stated by the vet
    })
    .default({ subjective: "", objective: "", assessment: "", plan: "" }),

  visit_summary: z
    .object({
      purpose_one_liner: text,
      what_happened_en: text,
      what_happened_ur: text,
      home_care_en: text,
      home_care_ur: text,
    })
    .default({ purpose_one_liner: "", what_happened_en: "", what_happened_ur: "", home_care_en: "", home_care_ur: "" }),

  extracted_actions: z
    .object({
      medications: z
        .array(
          z.object({
            name: z.string(),
            dose_text: optText,
            route: optText,
            // What it is for, only as the vet said it ("for the eye infection").
            indication: optText,
            times_per_day: optNum,
            times: z.array(z.string()).optional(), // ["08:00", "20:00"]
            duration_days: optNum,
            as_needed: z.boolean().optional(),
            until_finished: z.boolean().optional(),
            instructions_en: optText,
            instructions_ur: optText,
            confidence: Confidence.default("medium"),
            needs_check: z.boolean().optional(),
          }),
        )
        .default([]),
      follow_up: z
        .object({
          requested: z.boolean().default(false),
          raw_phrase: optText, // "revisit after 10 days"
          in_days: optNum,
          explicit_date: optText, // YYYY-MM-DD, only if stated as a full date
          reason: optText,
          confidence: Confidence.optional(),
        })
        .nullable()
        .default(null),
      vaccinations: z
        .array(
          z.object({
            vaccine_name: z.string(),
            status: z.enum(["administered_today", "mentioned_history", "due_soon"]).default("mentioned_history"),
            date_given: optText,
            next_due_in_days: optNum,
            next_due_date: optText,
            lot_or_notes: optText,
            confidence: Confidence.default("medium"),
          }),
        )
        .default([]),
      tests_ordered: z.array(z.object({ name: z.string(), notes: optText })).default([]),
      allergies_or_alerts: z.array(z.string()).default([]),
    })
    .default({ medications: [], follow_up: null, vaccinations: [], tests_ordered: [], allergies_or_alerts: [] }),

  missing_or_unclear_fields: z.array(z.string()).default([]),
});

export type ScribeSoapDraft = z.infer<typeof ScribeSoapDraft>;
export type ScribeMedication = ScribeSoapDraft["extracted_actions"]["medications"][number];
export type ScribeVaccination = ScribeSoapDraft["extracted_actions"]["vaccinations"][number];

export const SCRIBE_STATUS = ["uploaded", "processing", "ready", "failed", "saved"] as const;
export type ScribeStatus = (typeof SCRIBE_STATUS)[number];

export const emptyScribeDraft = (): ScribeSoapDraft => ScribeSoapDraft.parse({});
