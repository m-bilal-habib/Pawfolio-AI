import type { Doctor } from "./schemas";

/**
 * The same key the database uses (public.doctor_name_key): no "Dr."/"Doctor" title, lower case, letters and digits
 * only. "Dr. Salim", "dr salim" and "Doctor  SALIM" are one doctor. Null when nothing is left.
 */
export function doctorKey(name: string | null | undefined): string | null {
  const k = String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/^(dr\.?|doctor)\s*/, "")
    .replace(/[^a-z0-9؀-ۿ]+/g, "");
  return k || null;
}

/** "salim" -> "Dr. Salim" (first letters capitalised only when typed all lower case). */
export function doctorDisplayName(name: string): string {
  const bare = name.trim().replace(/\s+/g, " ").replace(/^(dr\.?|doctor)\s*/i, "").trim();
  const nice = bare === bare.toLowerCase() ? bare.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : bare;
  return nice ? `Dr. ${nice}` : "";
}

/** Levenshtein distance, for near-misses in a transcript ("Saleem" vs "Salim"). */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/**
 * The clinic's doctor a spoken name refers to: an exact key match first, then a close spelling (at most one edit for
 * short names, two for longer ones) when exactly one doctor is that close. Never guesses between two doctors.
 */
export function matchDoctor(heard: string | null | undefined, doctors: Doctor[]): Doctor | undefined {
  const key = doctorKey(heard);
  if (!key) return undefined;
  const exact = doctors.find((d) => doctorKey(d.name) === key);
  if (exact) return exact;
  const limit = key.length <= 5 ? 1 : 2;
  const close = doctors.filter((d) => {
    const k = doctorKey(d.name);
    return !!k && Math.abs(k.length - key.length) <= limit && distance(k, key) <= limit;
  });
  return close.length === 1 ? close[0] : undefined;
}

/** Who the Scribe visit is saved under. */
export type ExaminerChoice = { kind: "doctor"; id: string } | { kind: "new"; name: string } | { kind: "none" };

/**
 * The default "Examined by" for a Scribe recording:
 *  1. a doctor named in the recording who is already a profile at this clinic;
 *  2. a doctor named in the recording who is not a profile yet (added when the visit is saved);
 *  3. the doctor chosen on the recording, then the doctor on duty;
 *  4. nobody.
 */
export function defaultExaminer(input: { heard?: string | null; doctors: Doctor[]; sessionDoctorId?: string | null; onDutyId?: string | null }): ExaminerChoice {
  const { heard, doctors } = input;
  const match = matchDoctor(heard, doctors);
  if (match) return { kind: "doctor", id: match.id };
  const display = heard ? doctorDisplayName(heard) : "";
  if (doctorKey(display) && display.length <= 60) return { kind: "new", name: display };
  for (const id of [input.sessionDoctorId, input.onDutyId]) {
    if (id && doctors.some((d) => d.id === id)) return { kind: "doctor", id };
  }
  return { kind: "none" };
}
