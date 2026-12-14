// Visit-report kit, shared by the clinic app (clinic-app/src/shared/report-kit) and the owner app
// (mobile/src/report-kit). The two folders hold byte-identical files; tests/unit/report-parity.test.mjs fails if
// they differ, so both apps always print the same report. Pure TypeScript: no React, no DOM, no app imports.

/** The report's title. Never "SOAP". */
export const REPORT_TITLE = "Veterinary Patient Report & Visit Summary";

export type NoteKey = "subjective" | "objective" | "assessment" | "plan";

/** The clinical note under plain headings. The database keeps four fields; people never see the acronym. */
export const NOTE_SECTIONS: readonly { key: NoteKey; label: string }[] = [
  { key: "subjective", label: "History / Symptoms" },
  { key: "objective", label: "Examination Findings" },
  { key: "assessment", label: "Diagnosis / Assessment" },
  { key: "plan", label: "Treatment Plan" },
];

export const NOT_RECORDED = "Not recorded";

// ------------------------------------------------------------------ exact age

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12
const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;

/** "2026-12-13" -> [2026, 12, 13]; null for anything that is not a real calendar day. */
export function parseDay(s: string | null | undefined): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null;
  return [y, mo, d];
}

/**
 * Exact calendar age on a given day: whole years, then whole months, then days. A birthday on the 29th, 30th or 31st
 * falls on the last day of shorter months (born 29 Feb: a year older on 28 Feb in other years). Null when the birth
 * date is missing, unreadable or after the day.
 */
export function exactAge(birthDate: string | undefined | null, onDay: string): { years: number; months: number; days: number } | null {
  const b = parseDay(birthDate);
  const t = parseDay(onDay);
  if (!b || !t) return null;
  const [by, bm, bd] = b;
  const [ty, tm, td] = t;
  if (dayNumber(ty, tm, td) < dayNumber(by, bm, bd)) return null;
  const anniversary = (k: number) => {
    const y = by + Math.floor((bm - 1 + k) / 12);
    const m = ((bm - 1 + k) % 12) + 1;
    return [y, m, Math.min(bd, daysIn(y, m))] as const;
  };
  let months = (ty - by) * 12 + (tm - bm);
  let a = anniversary(months);
  if (dayNumber(...a) > dayNumber(ty, tm, td)) a = anniversary(--months);
  return { years: Math.floor(months / 12), months: months % 12, days: dayNumber(ty, tm, td) - dayNumber(...a) };
}

const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The age counted to a day: "1 year, 3 months, 2 days" (zero parts left out; "0 days" on the birth day).
 * Only an exact date of birth gives an age. A birth date that was estimated from a spoken age, a missing one or an
 * unreadable one gives "Not recorded": the report never guesses.
 */
export function ageText(birthDate: string | undefined | null, onDay: string, estimated = false): string {
  if (estimated) return NOT_RECORDED;
  const a = exactAge(birthDate, onDay);
  if (!a) return NOT_RECORDED;
  const parts = [a.years && unit(a.years, "year"), a.months && unit(a.months, "month"), a.days && unit(a.days, "day")].filter(Boolean);
  return parts.length ? parts.join(", ") : "0 days";
}

/** The exact date of birth to show, or undefined when none was recorded (an estimate counts as none). */
export function exactBirthDate(birthDate: string | undefined | null, estimated?: boolean | null): string | undefined {
  return !estimated && parseDay(birthDate) ? String(birthDate).slice(0, 10) : undefined;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_ALIASES: Record<string, number> = Object.fromEntries(
  MONTHS.flatMap((m, i) => [[m, i + 1], [m.slice(0, 3), i + 1], ...(m === "september" ? [["sept", 9]] : [])]),
);

/**
 * A full date of birth written or spoken as a date: "2024-03-12", "12 March 2024", "March 12, 2024", "12/03/2024"
 * (day first, as written in Pakistan). Ages ("2 years", "born in 2023") are not dates and give null.
 */
export function parseBirthDate(text: string | undefined | null, today: string): string | null {
  const t = (text ?? "").trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  if (!t) return null;
  const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  let found: [number, number, number] | null = null;
  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t);
  const dmy = /\b(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})\b/.exec(t);
  const mdy = /\b([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(t);
  const slash = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/.exec(t);
  if (iso) found = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy && MONTH_ALIASES[dmy[2]]) found = [Number(dmy[3]), MONTH_ALIASES[dmy[2]], Number(dmy[1])];
  else if (mdy && MONTH_ALIASES[mdy[1]]) found = [Number(mdy[3]), MONTH_ALIASES[mdy[1]], Number(mdy[2])];
  else if (slash) found = [Number(slash[3]), Number(slash[2]), Number(slash[1])];
  if (!found) return null;
  const s = ymd(...found);
  const day = parseDay(s);
  const now = parseDay(today);
  if (!day || !now || dayNumber(...day) > dayNumber(...now) || found[0] < 1980) return null;
  return s;
}

// ------------------------------------------------------------------ follow-up written more than once
// The follow-up date has its own place on a report. A sentence in home care or the treatment plan that only repeats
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
  return s.replace(FILLER, " ").replace(/\d+/g, " ").replace(/[^\p{L}]+/gu, " ").trim().length === 0;
}

/** Home-care lines without the ones that only repeat the follow-up date (when the visit has one). */
export function dropFollowUpRepeats(lines: readonly string[], hasFollowUp: boolean): string[] {
  const clean = lines.map((l) => (typeof l === "string" ? l.trim() : "")).filter(Boolean);
  return hasFollowUp ? clean.filter((l) => !isFollowUpOnly(l)) : clean;
}

/** A note with the sentences that only repeat the follow-up date taken out (when the visit has one). */
export function stripFollowUpSentences(text: string, hasFollowUp: boolean): string {
  const t = (text ?? "").trim();
  if (!hasFollowUp || !t) return t;
  return t
    .split(/\n/)
    .map((line) => (line.match(/[^.!?]+[.!?]*\s*/g) ?? [line]).filter((s) => !isFollowUpOnly(s)).join("").trim())
    .filter(Boolean)
    .join("\n");
}

// ------------------------------------------------------------------ prescription words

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

/** 1 -> "Once a day", 2 -> "Twice a day", 3 -> "Three times a day", 6 -> "6 times a day". */
export function timesADay(n: number): string {
  const words = ["", "Once a day", "Twice a day", "Three times a day", "Four times a day", "Five times a day"];
  return words[n] ?? `${n} times a day`;
}

export type MedicineRule =
  | { kind: "scheduled"; times: readonly string[]; durationDays?: number | null }
  | { kind: "as_needed" }
  | { kind: "instruction" };

export interface ReportMedicine {
  name: string;
  dose?: string | null;
  route?: string | null;
  indication?: string | null;
  instructions?: string | null;
  rule?: MedicineRule | null;
}

const UNTIL_FINISHED = /\buntil (it is |the course is )?finished\b/i;

/**
 * "1 ml, twice a day, for 7 days. Give with food." from what the clinic saved. Exact dose, plain-English frequency
 * and duration; parts that were not recorded are left out, and nothing at all gives "Not recorded".
 */
export function dosageText(m: ReportMedicine): string {
  const r = m.rule ?? { kind: "instruction" };
  const instructions = String(m.instructions ?? "").replace(/\s+/g, " ").trim();
  const code = frequencyCodeWords(instructions);
  const frequency = r.kind === "scheduled" && r.times.length ? timesADay(r.times.length) : r.kind === "as_needed" ? "Only when needed" : code;
  const days = r.kind === "scheduled" && r.durationDays && r.durationDays > 0 ? `for ${unit(r.durationDays, "day")}` : undefined;
  const untilFinished = !days && (UNTIL_FINISHED.test(instructions) || instructions.toLowerCase() === "until_finished") ? "until finished" : undefined;
  const lead = [m.dose?.trim(), frequency && (m.dose?.trim() ? frequency.toLowerCase() : frequency), days ?? untilFinished].filter(Boolean).join(", ");
  const rest = code || /^until (it is |the course is )?finished\.?$/i.test(instructions) || instructions.toLowerCase() === "until_finished" ? "" : instructions;
  // With a dose line in front, the instruction is its own sentence: "1 ml, twice a day, for 7 days. Give with food."
  const tail = lead && rest && !/[.!?]$/.test(rest) ? `${rest}.` : rest;
  const text = [lead && `${lead[0].toUpperCase()}${lead.slice(1)}`, tail].filter(Boolean).join(lead && tail ? ". " : "");
  return text || NOT_RECORDED;
}

// ------------------------------------------------------------------ clinic letterhead

export interface ReportClinic {
  name: string;
  tagline?: string | null;
  addressLine?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  website?: string | null;
  hours?: string | null;
  /** PVMC registration number of the clinic. */
  registrationNo?: string | null;
  /** The clinic's own ID / registration code ("VC-1024"). */
  clinicCode?: string | null;
  /** False: reports leave out the Urdu summary (Clinic settings). */
  reportUrdu?: boolean | null;
}

export const clean = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, " ").trim();

/** "12 Main Boulevard, Gulberg III, Lahore" (the city is not repeated when the address already ends with it). */
export function clinicAddress(p: Pick<ReportClinic, "addressLine" | "city">): string {
  const address = clean(p.addressLine).replace(/[,\s]+$/, "");
  const city = clean(p.city);
  if (!address) return city;
  if (!city || address.toLowerCase().endsWith(city.toLowerCase())) return address;
  return `${address}, ${city}`;
}

const digits = (s: string) => s.replace(/\D/g, "");

/** The contact line under the letterhead: Address, Cell, WhatsApp (when different), Hours, Email, Website. */
export function clinicContact(p: ReportClinic): { label: string; value: string }[] {
  const phone = clean(p.phone);
  const wa = clean(p.whatsapp);
  const site = clean(p.website).replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const items: [string, string][] = [
    ["Address", clinicAddress(p)],
    ["Cell", phone],
    ["WhatsApp", wa && digits(wa) !== digits(phone) ? wa : ""],
    ["Hours", clean(p.hours)],
    ["Email", clean(p.email)],
    ["Website", site],
  ];
  return items.filter(([, v]) => v).map(([label, value]) => ({ label, value }));
}

/** The lines under the clinic name in the apps: address, phones, email and website, registration number. */
export function clinicHeaderLines(p: ReportClinic): string[] {
  const wa = clean(p.whatsapp);
  const phone = clean(p.phone);
  const site = clean(p.website).replace(/^https?:\/\//i, "").replace(/\/$/, "");
  return [
    clinicAddress(p),
    [phone && `Tel ${phone}`, wa && digits(wa) !== digits(phone) && `WhatsApp ${wa}`].filter(Boolean).join("  |  "),
    [clean(p.email), site].filter(Boolean).join("  |  "),
    clean(p.registrationNo) ? `PVMC Reg. # ${clean(p.registrationNo)}` : "",
  ].filter(Boolean);
}

// ------------------------------------------------------------------ report dates
// Written out by hand (no Intl): the same text in every browser, in Node and on phones.

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "December 13, 2026", or "Sunday, December 13, 2026". Unreadable input is returned as it was. */
export function formatReportDay(day: string, weekday = false): string {
  const d = parseDay(day);
  if (!d) return String(day ?? "");
  const [y, m, dd] = d;
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
  return `${weekday ? `${wd}, ` : ""}${MONTH_NAMES[m - 1]} ${dd}, ${y}`;
}

/** "5:43 PM" in the device's time zone (the clinic's or the owner's own clock). */
export function formatReportTime(iso: string | Date): string {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-12-13" for a moment, in the device's time zone. */
export function localDayOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "4.15 kg", "12 kg"; nothing for a missing or impossible weight. */
export function weightText(kg: number | null | undefined): string | undefined {
  if (typeof kg !== "number" || !Number.isFinite(kg) || kg <= 0) return undefined;
  return `${Number(kg.toFixed(2))} kg`;
}

/** The weight recorded on the visit day, else the latest one before it. */
export function weightOn(weights: readonly { date: string; kg: number }[] | undefined, day: string): number | undefined {
  const before = (weights ?? []).filter((w) => w.date.slice(0, 10) <= day && w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  return before.length ? before[before.length - 1].kg : undefined;
}
