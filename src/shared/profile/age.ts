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

/** "3y 4m", "8 months", "5 weeks". Used on the profile header. */
export function ageLabel(birthDate: string | undefined, today: string): string | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 0) return null;
  if (months < 2) {
    const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
    return `${Math.max(0, Math.floor(days / 7))}w`;
  }
  const years = Math.floor(months / 12);
  months -= years * 12;
  return years ? `${years}y${months ? ` ${months}m` : ""}` : `${months}m`;
}
