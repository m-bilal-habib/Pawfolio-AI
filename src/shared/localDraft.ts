import { parseVisitText } from "./draft-parser";
import { ScribeSoapDraft, type ScribeMedication, type ScribeVaccination } from "./scribe";

/**
 * Turns the local VoxSOAP output (Whisper transcript + Qwen SOAP sections) into the shared ScribeSoapDraft.
 * The local model writes the SOAP text only. Medicines, vaccines and follow-up come from the deterministic
 * rule parser, and EVERY extracted value is flagged for the vet to check. Nothing here is saved to a record.
 */

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30,
};

/** "for seven days" becomes "for 7 days" so the parser can read it. */
export const numberWordsToDigits = (s: string) =>
  s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty)\b/gi, (w) => String(NUMBER_WORDS[w.toLowerCase()]));

const PER_DAY: Record<string, number> = { OD: 1, BD: 2, TDS: 3, QID: 4 };

function followUpDays(text: string): { phrase: string; days: number } | null {
  const m = text.match(/(recheck|review|follow.?up|come back|next visit)[^.\n]*?\b(?:in|after)\s+(\d+)\s*(day|week|month)s?/i);
  if (!m) return null;
  const n = Number(m[2]);
  const days = m[3].toLowerCase() === "week" ? n * 7 : m[3].toLowerCase() === "month" ? n * 30 : n;
  return { phrase: m[0].trim(), days };
}

export interface LocalDraftInput {
  transcript: string;
  sections?: { subjective?: string; objective_text?: string; assessment?: string; plan?: string };
  reviewHint?: string;
  unsupportedNumbers?: string[];
  unsupportedMeds?: string[];
}

/** The local model lists all 23 exam parameters; keep only the ones actually stated. */
const statedOnly = (objective: string) =>
  objective
    .split("\n")
    .filter((l) => l.trim() && !/not mentioned/i.test(l))
    .join("\n");

export function scribeDraftFromLocal(input: LocalDraftInput): ScribeSoapDraft {
  const normalized = numberWordsToDigits(input.transcript);
  const parsed = parseVisitText(normalized);
  // The local model's Plan is already structured ("- Drug: 1 tablet, twice a day, for 7 days"), so read it first.
  // Bracketed model notes ("[Needs Confirmation ...]") are removed before parsing.
  const planText = numberWordsToDigits((input.sections?.plan ?? "").replace(/\[[^\]]*\]/g, ""));
  const fromPlan = parseVisitText(planText.replace(/^\s*-\s*/gm, "\n"));
  const medsSource = fromPlan.medicines.length ? fromPlan.medicines : parsed.medicines;
  const vaccinesSource = fromPlan.vaccines.length ? fromPlan.vaccines : parsed.vaccines;
  const allergy = input.transcript.match(/allergic to ([a-z][a-z -]{2,30}?)(?:[,.;]|$| doctor)/i) ?? input.transcript.match(/([a-z]+) allergy/i);

  const medications: ScribeMedication[] = medsSource.map((m) => ({
    name: m.name,
    dose_text: m.dose,
    times_per_day: m.frequency ? PER_DAY[m.frequency] : undefined,
    duration_days: m.durationDays,
    as_needed: m.frequency === "SOS" || undefined,
    until_finished: m.frequency === "until_finished" || undefined,
    confidence: "low",
    needs_check: true, // the local backup never claims confidence
  }));

  const given = /\b(given|gave|administered|done today)\b/i;
  const vaccinations: ScribeVaccination[] = vaccinesSource.map((v) => ({
    vaccine_name: v.name,
    status: given.test(input.transcript) ? "administered_today" : "mentioned_history",
    confidence: "low",
  }));

  const fu = followUpDays(normalized);
  const missing = [
    "Written by the local backup model, which is less accurate than the main AI. Check everything against the recording.",
    "The owner summary (English and Urdu) was not written. Please write it.",
    "Speakers are not labelled in the transcript.",
  ];
  if (input.reviewHint) missing.push(input.reviewHint);
  if (input.unsupportedNumbers?.length) missing.push(`Numbers in the SOAP draft that are not in the transcript: ${input.unsupportedNumbers.join(", ")}`);
  if (input.unsupportedMeds?.length) missing.push(`Medicine names in the SOAP draft that are not in the transcript: ${input.unsupportedMeds.join(", ")}`);
  medications.forEach((m) => {
    if (!m.dose_text) missing.push(`${m.name}: dose not found`);
    if (!m.times_per_day && !m.as_needed && !m.until_finished) missing.push(`${m.name}: how often not found`);
  });

  return ScribeSoapDraft.parse({
    transcript: input.transcript
      .split(/(?<=[.!?۔؟])\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ speaker: "unknown", text })),
    patient_detection: { weight_kg: parsed.weightKg, is_possible_first_visit: false },
    soap: {
      subjective: input.sections?.subjective ?? "",
      objective: statedOnly(input.sections?.objective_text ?? ""),
      assessment: input.sections?.assessment ?? "",
      plan: input.sections?.plan ?? "",
    },
    extracted_actions: {
      medications,
      follow_up: fu ? { requested: true, raw_phrase: fu.phrase, in_days: fu.days, confidence: "low" } : null,
      vaccinations,
      tests_ordered: [],
      allergies_or_alerts: allergy ? [`Allergy said in the consultation: ${allergy[1].trim()}`] : [],
    },
    missing_or_unclear_fields: missing,
  });
}
