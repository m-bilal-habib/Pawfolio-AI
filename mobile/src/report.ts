// Pure report rules for the owner app (no React Native imports, so node --test runs them directly). They are the same
// rules as the clinic app's (clinic-app/src/shared/clinical-notes.ts, profile/age.ts, clinic-profile.ts), kept in this
// separate bundle on purpose; tests/unit/report-parity.test.mjs checks both give identical results.

export const REPORT_TITLE = 'Veterinary Visit Summary & Prescription';

export type NoteKey = 'subjective' | 'objective' | 'assessment' | 'plan';

/** The clinical note under plain headings. The database keeps the four fields; people never see the acronym. */
export const NOTE_SECTIONS: readonly { key: NoteKey; label: string }[] = [
  { key: 'subjective', label: 'History / Symptoms' },
  { key: 'objective', label: 'Examination Findings' },
  { key: 'assessment', label: 'Diagnosis / Assessment' },
  { key: 'plan', label: 'Treatment Plan' },
];

// ------------------------------------------------------------- exact age

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;
const parseDay = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

/** Whole years, months and days from birth to a day (born 29 Feb: a year older on 28 Feb in other years). */
export function exactAge(birthDate: string | undefined | null, onDay: string): { years: number; months: number; days: number } | null {
  const b = parseDay(birthDate ?? '');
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

const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "1 year, 3 months, 2 days"; an estimated birth date gives "1 year, 3 months (estimated)"; none gives "Not recorded". */
export function ageText(birthDate: string | undefined | null, onDay: string, estimated = false): string {
  const a = exactAge(birthDate, onDay);
  if (!a) return 'Not recorded';
  if (estimated) {
    const parts = [a.years && unit(a.years, 'year'), a.months && unit(a.months, 'month')].filter(Boolean);
    return `${parts.length ? parts.join(', ') : 'Under 1 month'} (estimated)`;
  }
  const parts = [a.years && unit(a.years, 'year'), a.months && unit(a.months, 'month'), a.days && unit(a.days, 'day')].filter(Boolean);
  return parts.length ? parts.join(', ') : '0 days';
}

// ------------------------------------------------------------- follow-up written more than once

const SCHEDULE_WORD = /\b(re-?check(?:-?up)?|re-?visit|follow[\s-]?up|come back|coming back|return(?:ing)?|next (?:visit|appointment|check(?:-?up)?)|review)\b/i;
const CONDITIONAL = /\b(if|unless|in case|should|sooner|earlier|immediately|urgent(?:ly)?|emergency|worse|worsen(?:s|ing)?|not better|no better|does not improve|doesn't improve)\b/i;
const FILLER = new RegExp(
  [
    're-?check(?:-?up)?', 're-?visit', 'follow[\\s-]?up', 'come back', 'coming back', 'return(?:ing)?', 'next', 'visit', 'appointment',
    'check(?:-?up)?', 'review', 'please', 'kindly', 'bring', 'the', 'a', 'an', 'pet', 'dog', 'cat', 'him', 'her', 'it', 'them', 'to', 'for',
    'in', 'on', 'at', 'after', 'within', 'about', 'around', 'approximately', 'again', 'clinic', 'here', 'us', 'scheduled', 'booked',
    'is', 'are', 'be', 'will', 'we', 'you', 'need(?:s|ed)?', 'to', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'fourteen', 'twenty', 'thirty', 'days?', 'weeks?', 'months?', 'time', 'date', 'monday', 'tuesday', 'wednesday',
    'thursday', 'friday', 'saturday', 'sunday', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'january', 'february', 'march', 'april',
    'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug',
    'sep', 'sept', 'oct', 'nov', 'dec', 'of', 'and', 'or', 'then', 'st', 'nd', 'rd', 'th',
  ]
    .map((w) => `\\b${w}\\b`)
    .join('|'),
  'gi',
);

/** True when a sentence only schedules the return visit (no purpose, no condition). */
export function isFollowUpOnly(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || !SCHEDULE_WORD.test(s) || CONDITIONAL.test(s)) return false;
  return s.replace(FILLER, ' ').replace(/\d+/g, ' ').replace(/[^\p{L}]+/gu, ' ').trim().length === 0;
}

export function dropFollowUpRepeats(lines: readonly string[], hasFollowUp: boolean): string[] {
  const clean = lines.map((l) => (typeof l === 'string' ? l.trim() : '')).filter(Boolean);
  return hasFollowUp ? clean.filter((l) => !isFollowUpOnly(l)) : clean;
}

export function stripFollowUpSentences(text: string, hasFollowUp: boolean): string {
  const t = (text ?? '').trim();
  if (!hasFollowUp || !t) return t;
  return t
    .split(/\n/)
    .map((line) => (line.match(/[^.!?]+[.!?]*\s*/g) ?? [line]).filter((s) => !isFollowUpOnly(s)).join('').trim())
    .filter(Boolean)
    .join('\n');
}

// ------------------------------------------------------------- prescription shorthand

const FREQUENCY_WORDS: Record<string, string> = {
  od: 'Once a day', sid: 'Once a day', bd: 'Twice a day', bid: 'Twice a day', tds: 'Three times a day', tid: 'Three times a day',
  qid: 'Four times a day', qds: 'Four times a day', sos: 'Only when needed', prn: 'Only when needed', until_finished: 'Until finished',
};

/** "BD" -> "Twice a day". Any other text is returned unchanged. */
export function plainFrequency(text: string | null | undefined): string {
  const t = String(text ?? '').trim();
  return FREQUENCY_WORDS[t.toLowerCase()] ?? t;
}

// ------------------------------------------------------------- clinic header

export type ClinicDetails = {
  name: string;
  addressLine?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  website?: string | null;
  registrationNo?: string | null;
  hours?: string | null;
};

const clean = (s: string | null | undefined) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** "12 Main Boulevard, Gulberg III, Lahore" (the city is not repeated when the address ends with it). */
export function clinicAddress(p: ClinicDetails): string {
  const address = clean(p.addressLine).replace(/[,\s]+$/, '');
  const city = clean(p.city);
  if (!address) return city;
  if (!city || address.toLowerCase().endsWith(city.toLowerCase())) return address;
  return `${address}, ${city}`;
}

/** The lines under the clinic name on a report. */
export function clinicHeaderLines(p: ClinicDetails): string[] {
  const wa = clean(p.whatsapp);
  const phone = clean(p.phone);
  const site = clean(p.website).replace(/^https?:\/\//i, '').replace(/\/$/, '');
  return [
    clinicAddress(p),
    [phone && `Tel ${phone}`, wa && wa.replace(/\D/g, '') !== phone.replace(/\D/g, '') && `WhatsApp ${wa}`].filter(Boolean).join('  |  '),
    [clean(p.email), site].filter(Boolean).join('  |  '),
    clean(p.registrationNo) ? `Reg. No. ${clean(p.registrationNo)}` : '',
  ].filter(Boolean);
}

// ------------------------------------------------------------- report dates

const parseLocal = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** "13 December 2026" or "Sun, 13 December 2026": the same format as the clinic's reports. */
export function formatReportDay(iso: string, weekday = false): string {
  return new Intl.DateTimeFormat('en-GB', { ...(weekday ? { weekday: 'short' as const } : {}), day: 'numeric', month: 'long', year: 'numeric' }).format(parseLocal(iso));
}
