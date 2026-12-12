const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20,
};

const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : WORDS[s.toLowerCase()]);
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Turns what a vet says about age into a birth date. An exact date is kept as is. "3 years 4 months" becomes a
 * calendar date counted back from today and marked approximate, so the profile never pretends to be exact.
 */
export function parseAge(text: string | undefined | null, today: string): { birthDate: string; approx: boolean } | null {
  const t = (text ?? "").trim().toLowerCase();
  if (!t) return null;

  const iso = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return { birthDate: iso[0], approx: false };

  const born = t.match(/\b(?:born|since|in)\s+(?:in\s+)?(19\d{2}|20\d{2})\b/);
  if (born) return { birthDate: ymd(Number(born[1]), 7, 1), approx: true };

  const unit = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty)";
  const y = t.match(new RegExp(`${unit}\\s*(?:years?|yrs?|yo)\\b`));
  const mo = t.match(new RegExp(`${unit}\\s*(?:months?|mos?)\\b`));
  const w = t.match(new RegExp(`${unit}\\s*weeks?\\b`));
  const years = y ? num(y[1]) ?? 0 : 0;
  const months = mo ? num(mo[1]) ?? 0 : 0;
  const weeks = w ? num(w[1]) ?? 0 : 0;
  if (!years && !months && !weeks) return null;
  if (years > 40 || months > 600 || weeks > 520) return null;

  const [ty, tm, td] = today.split("-").map(Number);
  const d = new Date(Date.UTC(ty, tm - 1, td));
  d.setUTCMonth(d.getUTCMonth() - (years * 12 + months));
  d.setUTCDate(d.getUTCDate() - weeks * 7);
  return { birthDate: ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), approx: true };
}

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12
const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;
const parseDay = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

/**
 * Exact calendar age on a given day: whole years, then whole months, then days. A birthday on the 29th, 30th or 31st
 * falls on the last day of shorter months (born 29 Feb: a year older on 28 Feb in other years). Null when the birth
 * date is missing, unreadable or after the day.
 */
export function exactAge(birthDate: string | undefined | null, onDay: string): { years: number; months: number; days: number } | null {
  const b = parseDay(birthDate ?? "");
  const t = parseDay(onDay);
  if (!b || !t) return null;
  const [by, bm, bd] = b;
  const [ty, tm, td] = t;
  if (dayNumber(ty, tm, td) < dayNumber(by, bm, bd)) return null;
  // The k-th monthly anniversary of the birth date, with the day kept inside the month.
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
 * The age printed on reports, counted to the visit day: "1 year, 3 months, 2 days" (zero parts left out).
 * A birth date estimated from an age the vet gave ("about 3 years") is shown in years and months with "(estimated)":
 * days would be false precision. No birth date: "Not recorded".
 */
export function ageText(birthDate: string | undefined | null, onDay: string, estimated = false): string {
  const a = exactAge(birthDate, onDay);
  if (!a) return "Not recorded";
  if (estimated) {
    const parts = [a.years && unit(a.years, "year"), a.months && unit(a.months, "month")].filter(Boolean);
    return `${parts.length ? parts.join(", ") : "Under 1 month"} (estimated)`;
  }
  const parts = [a.years && unit(a.years, "year"), a.months && unit(a.months, "month"), a.days && unit(a.days, "day")].filter(Boolean);
  return parts.length ? parts.join(", ") : "0 days";
}
