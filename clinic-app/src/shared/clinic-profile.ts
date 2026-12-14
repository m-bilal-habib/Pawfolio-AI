import { z } from "zod";

/**
 * The clinic's own details: shown in the workspace, on every printed visit report and to pet owners. The rules here
 * mirror the database (migration 0025: check_clinic_profile and clinics.profile_missing), which checks everything
 * again on save, so the form and the server always agree.
 */
export interface ClinicProfile {
  name: string;
  addressLine?: string;
  city?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  hours?: string;
  website?: string;
  registrationNo?: string;
  /** Letterhead line under the clinic name ("Veterinary Clinic & Pet Hospital"). */
  tagline?: string;
  /** The clinic's own ID / registration code ("VC-1024"), printed as "Clinic ID". */
  clinicCode?: string;
  /** False: visit reports leave out the Urdu summary. */
  reportUrdu?: boolean;
}

/** Required fields, in form order. The same keys the database returns in clinics.profile_missing. */
export const CLINIC_REQUIRED = ["name", "address", "city", "phone", "email"] as const;
export type ClinicField = (typeof CLINIC_REQUIRED)[number];
export const CLINIC_FIELD_LABEL: Record<ClinicField, string> = {
  name: "clinic name",
  address: "address",
  city: "city",
  phone: "phone number",
  email: "email",
};

const clean = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, " ").trim();

/** Same rule as public.phone_is_valid: digits, spaces, + ( ) -, with 7 to 15 digits. */
export const phoneOk = (p: string) => /^[0-9+()\-\s]{7,24}$/.test(p) && p.replace(/\D/g, "").length >= 7 && p.replace(/\D/g, "").length <= 15;

/** Same rule as public.email_is_valid. */
export const emailOk = (e: string) => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(e) && e.length <= 120;

/** "greenpaws.pk" -> "https://greenpaws.pk" (same as public.normalize_website). Empty stays empty. */
export function normalizeWebsite(s: string | null | undefined): string {
  const v = clean(s);
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export const websiteOk = (url: string) => url.length <= 200 && /^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?(\/\S*)?$/i.test(url);

const optional = (max: number, message: string) =>
  z
    .string()
    .optional()
    .transform((v) => clean(v))
    .refine((v) => v.length <= max, message);

/** The clinic profile form. Messages match the server's. */
export const ClinicProfileInput = z.object({
  name: z
    .string()
    .transform(clean)
    .refine((v) => v.length >= 2 && v.length <= 120, "Enter the clinic name (2 to 120 characters)."),
  addressLine: z
    .string()
    .transform(clean)
    .refine((v) => v.length >= 5 && v.length <= 200, "Enter the clinic address (street and area, 5 to 200 characters)."),
  city: z
    .string()
    .transform(clean)
    .refine((v) => v.length >= 2 && v.length <= 80, "Enter the city (2 to 80 characters)."),
  phone: z.string().transform(clean).refine(phoneOk, "Enter the clinic phone number (7 to 15 digits)."),
  email: z
    .string()
    .transform((v) => clean(v).toLowerCase())
    .refine(emailOk, "Enter a valid clinic email address."),
  whatsapp: optional(24, "Enter a WhatsApp number with 7 to 15 digits, or leave it empty.").refine(
    (v) => !v || phoneOk(v),
    "Enter a WhatsApp number with 7 to 15 digits, or leave it empty.",
  ),
  hours: optional(120, "Keep the opening hours under 120 characters."),
  website: z
    .string()
    .optional()
    .transform(normalizeWebsite)
    .refine((v) => !v || websiteOk(v), "Enter a website like greenpaws.pk, or leave it empty."),
  registrationNo: optional(60, "Keep the registration number under 60 characters."),
  tagline: optional(120, "Keep the tagline under 120 characters."),
  clinicCode: optional(40, "Keep the clinic ID under 40 characters."),
  /** Optional attending vet: becomes a doctor profile (same rules as "Add Doctor Profile"). */
  doctor: optional(60, "Keep the doctor's name under 60 characters.").refine(
    (v) => !v || v.replace(/^(dr\.?|doctor)\s*/i, "").trim().length >= 2,
    "Enter the doctor's name, or leave it empty.",
  ),
});
export type ClinicProfileValues = z.input<typeof ClinicProfileInput>;
export type ClinicProfileClean = z.output<typeof ClinicProfileInput>;
export type ClinicProfileErrors = Partial<Record<keyof ClinicProfileValues, string>>;

/** Checks the form. Returns the cleaned values, or one message per field. */
export function checkClinicProfile(
  values: ClinicProfileValues,
): { ok: true; data: ClinicProfileClean } | { ok: false; errors: ClinicProfileErrors } {
  const r = ClinicProfileInput.safeParse(values);
  if (r.success) return { ok: true, data: r.data };
  const errors: ClinicProfileErrors = {};
  for (const issue of r.error.issues) {
    const k = issue.path[0] as keyof ClinicProfileValues;
    if (k && !errors[k]) errors[k] = issue.message;
  }
  return { ok: false, errors };
}

/** Required fields that are empty or invalid (mirror of clinics.profile_missing, used without a backend). */
export function missingClinicFields(p: ClinicProfile): ClinicField[] {
  const out: ClinicField[] = [];
  if (clean(p.name).length < 2) out.push("name");
  if (clean(p.addressLine).length < 5) out.push("address");
  if (clean(p.city).length < 2) out.push("city");
  if (!p.phone || !phoneOk(p.phone)) out.push("phone");
  if (!p.email || !emailOk(p.email)) out.push("email");
  return out;
}

/** "address, city and email" for a sentence. */
export function listMissing(fields: readonly ClinicField[]): string {
  const words = fields.map((f) => CLINIC_FIELD_LABEL[f]);
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

// Address and header lines come from the shared report kit, so the apps and the printed report agree.
export { clinicAddress, clinicHeaderLines } from "./report-kit/rules.ts";

/** Database row (clinics) to profile. */
export function clinicFromRow(r: {
  name?: string | null;
  address_line?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  hours?: string | null;
  website?: string | null;
  registration_no?: string | null;
  tagline?: string | null;
  clinic_code?: string | null;
  report_urdu?: boolean | null;
}): ClinicProfile {
  const v = (s: string | null | undefined) => clean(s) || undefined;
  return {
    name: clean(r.name),
    addressLine: v(r.address_line),
    city: v(r.city),
    phone: v(r.phone),
    whatsapp: v(r.whatsapp),
    email: v(r.email),
    hours: v(r.hours),
    website: v(r.website),
    registrationNo: v(r.registration_no),
    tagline: v(r.tagline),
    clinicCode: v(r.clinic_code),
    reportUrdu: r.report_urdu !== false,
  };
}

/** The profile as form values (empty strings for the inputs). */
export function profileToValues(p: ClinicProfile, fallbackEmail?: string): ClinicProfileValues {
  return {
    name: p.name ?? "",
    addressLine: p.addressLine ?? "",
    city: p.city ?? "",
    phone: p.phone ?? "",
    email: p.email ?? fallbackEmail ?? "",
    whatsapp: p.whatsapp ?? "",
    hours: p.hours ?? "",
    website: p.website ?? "",
    registrationNo: p.registrationNo ?? "",
    tagline: p.tagline ?? "",
    clinicCode: p.clinicCode ?? "",
    doctor: "",
  };
}

/** Arguments shared by create_clinic and update_clinic_profile (empty optional values are left out: the database stores null). */
export function profileRpcArgs(d: ClinicProfileClean) {
  const n = (s: string) => s || undefined;
  return {
    p_name: d.name,
    p_address: d.addressLine,
    p_city: d.city,
    p_phone: d.phone,
    p_email: d.email,
    p_whatsapp: n(d.whatsapp),
    p_hours: n(d.hours),
    p_website: n(d.website),
    p_registration: n(d.registrationNo),
    p_doctor: n(d.doctor),
  };
}

/**
 * update_clinic_profile also takes the letterhead tagline and the clinic ID. They are always sent: an empty value
 * clears the field (the database keeps the old value only when the argument is left out).
 */
export function profileUpdateArgs(clinicId: string, d: ClinicProfileClean) {
  return { p_clinic: clinicId, ...profileRpcArgs(d), p_tagline: d.tagline ?? "", p_clinic_code: d.clinicCode ?? "" };
}
