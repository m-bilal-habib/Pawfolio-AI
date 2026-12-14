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
 *  2. a doctor named in the recording who is not a profile yet (added when the visit is saved; only for the clinic
 *     admin, who alone can add doctor profiles);
 *  3. the doctor chosen on the recording, then the doctor on duty;
 *  4. nobody.
 */
export function defaultExaminer(input: { heard?: string | null; doctors: Doctor[]; sessionDoctorId?: string | null; onDutyId?: string | null; canAdd?: boolean }): ExaminerChoice {
  const { heard, doctors } = input;
  const match = matchDoctor(heard, doctors);
  if (match) return { kind: "doctor", id: match.id };
  const display = heard ? doctorDisplayName(heard) : "";
  if (input.canAdd !== false && doctorKey(display) && display.length <= 60) return { kind: "new", name: display };
  for (const id of [input.sessionDoctorId, input.onDutyId]) {
    if (id && doctors.some((d) => d.id === id)) return { kind: "doctor", id };
  }
  return { kind: "none" };
}

// ------------------------------------------------------------------ duplicate and typo guard

/** Sound-alike key: "Saleem" and "Salim" give "slm"; "Faisal" and "Faysal" give "fsl". */
export function doctorSoundKey(name: string | null | undefined): string | null {
  const k = doctorKey(name);
  if (!k || /[؀-ۿ]/.test(k)) return k;
  const s = k
    .replace(/ph/g, "f")
    .replace(/ck|q/g, "k")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
  // First letter, then the consonants (vowels and "y" spelled differently are the usual slips).
  return s[0] + s.slice(1).replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
}

/**
 * Doctors already on the list whose name is the same or close to `name` ("Dr. Saleem" vs "Dr. Salim"), so the
 * clinic edits or merges instead of adding a duplicate. Archived profiles count too.
 */
export function similarDoctors(name: string, doctors: Doctor[], excludeId?: string): Doctor[] {
  const key = doctorKey(name);
  const sound = doctorSoundKey(name);
  if (!key) return [];
  return doctors.filter((d) => {
    if (d.id === excludeId) return false;
    const k = doctorKey(d.name);
    if (!k) return false;
    if (k === key) return true;
    const limit = Math.min(k.length, key.length) <= 5 ? 1 : 2;
    return distance(k, key) <= limit || (!!sound && sound.length >= 2 && doctorSoundKey(d.name) === sound);
  });
}

/** Letterhead details of a doctor profile, checked like save_clinic_doctor (migration 0026). */
export interface DoctorProfileInput {
  name: string;
  urduName?: string;
  urduDetails?: string;
  qualifications?: string;
  specialization?: string;
  designation?: string;
  registrationNo?: string;
}
export type DoctorProfileErrors = Partial<Record<keyof DoctorProfileInput, string>>;

const URDU = /[؀-ۿ]/;
const tidy = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function checkDoctorProfile(v: DoctorProfileInput): { ok: true; data: Required<DoctorProfileInput> } | { ok: false; errors: DoctorProfileErrors } {
  const data = {
    name: doctorDisplayName(tidy(v.name)),
    urduName: tidy(v.urduName),
    urduDetails: tidy(v.urduDetails),
    qualifications: tidy(v.qualifications),
    specialization: tidy(v.specialization),
    designation: tidy(v.designation),
    registrationNo: tidy(v.registrationNo),
  };
  const e: DoctorProfileErrors = {};
  const bare = data.name.replace(/^Dr\.\s*/, "");
  if (bare.length < 2 || data.name.length > 60) e.name = "Enter the doctor's name (2 to 60 characters).";
  if (data.urduName && (!URDU.test(data.urduName) || data.urduName.length > 60)) e.urduName = "Write the Urdu name in Urdu script (up to 60 characters), or leave it empty.";
  if (data.urduDetails && (!URDU.test(data.urduDetails) || data.urduDetails.length > 160)) e.urduDetails = "Write the Urdu line in Urdu script (up to 160 characters), or leave it empty.";
  if (data.qualifications.length > 120) e.qualifications = "Keep the qualifications under 120 characters.";
  if (data.specialization.length > 120) e.specialization = "Keep the specialization under 120 characters.";
  if (data.designation.length > 80) e.designation = "Keep the designation under 80 characters.";
  if (data.registrationNo.length > 60) e.registrationNo = "Keep the registration number under 60 characters.";
  return Object.keys(e).length ? { ok: false, errors: e } : { ok: true, data };
}
