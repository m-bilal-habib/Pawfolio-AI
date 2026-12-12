/**
 * Words used on visit reports and in the workspace for the clinical note. The database and the AI keep the note in
 * four fields (subjective, objective, assessment, plan); people see plain clinical headings instead of the acronym.
 * The owner app has the same headings (mobile/src/visitDetails.ts); tests/unit/report-parity.test.mjs keeps them equal.
 */
export const REPORT_TITLE = "Veterinary Visit Summary & Prescription";

export type NoteKey = "subjective" | "objective" | "assessment" | "plan";

export const NOTE_SECTIONS: readonly { key: NoteKey; label: string }[] = [
  { key: "subjective", label: "History / Symptoms" },
  { key: "objective", label: "Examination Findings" },
  { key: "assessment", label: "Diagnosis / Assessment" },
  { key: "plan", label: "Treatment Plan" },
];

export const NOTE_LABEL: Record<NoteKey, string> = Object.fromEntries(NOTE_SECTIONS.map((s) => [s.key, s.label])) as Record<NoteKey, string>;

// ------------------------------------------------------------------ follow-up written more than once
// The follow-up date has its own place on a report. A sentence in Home care or the Treatment plan that only repeats
// "come back in 10 days" / "recheck on 20 December" is left out there. Anything more (a purpose such as "for suture
// removal", or advice that depends on a condition such as "come back if it gets worse") is kept as written.

const SCHEDULE_WORD = /\b(re-?check(?:-?up)?|re-?visit|follow[\s-]?up|come back|coming back|return(?:ing)?|next (?:visit|appointment|check(?:-?up)?)|review)\b/i;
const CONDITIONAL = /\b(if|unless|in case|should|sooner|earlier|immediately|urgent(?:ly)?|emergency|worse|worsen(?:s|ing)?|not better|no better|does not improve|doesn't improve)\b/i;
const FILLER = new RegExp(
  [
    "re-?check(?:-?up)?", "re-?visit", "follow[\\s-]?up", "come back", "coming back", "return(?:ing)?", "next", "visit", "appointment",
    "check(?:-?up)?", "review", "please", "kindly", "bring", "the", "a", "an", "pet", "dog", "cat", "him", "her", "it", "them", "to", "for",
    "in", "on", "at", "after", "within", "about", "around", "approximately", "again", "clinic", "here", "us", "scheduled", "booked",
    "is", "are", "be", "will", "we", "you", "need(?:s|ed)?", "to", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "fourteen", "twenty", "thirty", "days?", "weeks?", "months?", "time", "date", "monday", "tuesday", "wednesday",
    "thursday", "friday", "saturday", "sunday", "mon", "tue", "wed", "thu", "fri", "sat", "sun", "january", "february", "march", "april",
    "may", "june", "july", "august", "september", "october", "november", "december", "jan", "feb", "mar", "apr", "jun", "jul", "aug",
    "sep", "sept", "oct", "nov", "dec", "of", "and", "or", "then", "st", "nd", "rd", "th",
  ]
    .map((w) => `\\b${w}\\b`)
    .join("|"),
  "gi",
);

/** True when a sentence only schedules the return visit (no purpose, no condition). */
export function isFollowUpOnly(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || !SCHEDULE_WORD.test(s) || CONDITIONAL.test(s)) return false;
  const rest = s
    .replace(FILLER, " ")
    .replace(/\d+/g, " ")
    .replace(/[^\p{L}]+/gu, " ")
    .trim();
  return rest.length === 0;
}

/** Home-care lines without the ones that only repeat the follow-up (only when a follow-up date is set). */
export function dropFollowUpRepeats(lines: readonly string[], hasFollowUp: boolean): string[] {
  const clean = lines.map((l) => (typeof l === "string" ? l.trim() : "")).filter(Boolean);
  return hasFollowUp ? clean.filter((l) => !isFollowUpOnly(l)) : clean;
}

/** A note paragraph without sentences that only repeat the follow-up (only when a follow-up date is set). */
export function stripFollowUpSentences(text: string, hasFollowUp: boolean): string {
  const t = (text ?? "").trim();
  if (!hasFollowUp || !t) return t;
  return t
    .split(/\n/)
    .map((line) =>
      (line.match(/[^.!?]+[.!?]*\s*/g) ?? [line])
        .filter((sentence) => !isFollowUpOnly(sentence))
        .join("")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

// ------------------------------------------------------------------ prescription shorthand in plain words
const FREQUENCY_WORDS: Record<string, string> = {
  od: "Once a day",
  sid: "Once a day",
  bd: "Twice a day",
  bid: "Twice a day",
  tds: "Three times a day",
  tid: "Three times a day",
  qid: "Four times a day",
  qds: "Four times a day",
  sos: "Only when needed",
  prn: "Only when needed",
  until_finished: "Until finished",
};

/** "BD" -> "Twice a day"; undefined when the text is not one of the short codes. */
export function frequencyCodeWords(text: string | null | undefined): string | undefined {
  return FREQUENCY_WORDS[String(text ?? "").trim().toLowerCase()];
}

/** "BD" -> "Twice a day". Any other text is returned unchanged. */
export function plainFrequency(text: string | null | undefined): string {
  const t = String(text ?? "").trim();
  return FREQUENCY_WORDS[t.toLowerCase()] ?? t;
}
