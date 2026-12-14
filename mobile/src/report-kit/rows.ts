// The report's input straight from database rows (visits, pets, care_items, health_entries, weights and the
// visit_report_header() result). The owner app builds its report with it; tests/unit/report-parity.test.mjs checks it
// gives the same report as the clinic app's own mapping. Part of the shared report kit (see rules.ts).
import type { ReportDoctor, ReportInput } from "./model.ts";
import { localDayOf, weightOn, type MedicineRule, type ReportClinic } from "./rules.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** visit_report_header().clinic as the report's clinic. */
export function clinicFromHeader(c: Row | null | undefined): ReportClinic {
  return {
    name: str(c?.name) ?? "",
    tagline: str(c?.tagline),
    addressLine: str(c?.address_line),
    city: str(c?.city),
    phone: str(c?.phone),
    whatsapp: str(c?.whatsapp),
    email: str(c?.email),
    website: str(c?.website),
    hours: str(c?.hours),
    registrationNo: str(c?.registration_no),
    clinicCode: str(c?.clinic_code),
    reportUrdu: c?.report_urdu !== false,
  };
}

/** visit_report_header().doctor as the report's doctor, or null when the visit has no doctor profile. */
export function doctorFromHeader(d: Row | null | undefined): ReportDoctor | null {
  if (!d || !str(d.name)) return null;
  return {
    name: d.name,
    urduName: str(d.urdu_name),
    urduDetails: str(d.urdu_details),
    qualifications: str(d.qualifications),
    specialization: str(d.specialization),
    designation: str(d.designation),
    registrationNo: str(d.registration_no),
  };
}

/** The visit's day: when it was saved, else the appointment, else when it was created (device time zone). */
export function reportVisitDay(v: Row): string {
  return localDayOf(new Date(v.summary?.savedAt ?? v.confirmed_for ?? v.created_at));
}

/** The visit's medicines: care items it created (summary.careItemIds) or linked to it. */
export function visitMedicineRows(care: readonly Row[], v: Row): Row[] {
  const ids = new Set(list(v.summary?.careItemIds));
  return care.filter((c) => c.type === "medicine" && (ids.has(c.id) || c.visit_id === v.id));
}

/** The visit's vaccines; entries saved before visits were linked fall back to the same day. */
export function visitVaccineRows(entries: readonly Row[], v: Row): Row[] {
  const day = reportVisitDay(v);
  const mine = entries.filter((x) => x.kind === "vaccine" && x.visit_id === v.id);
  return mine.length ? mine : entries.filter((x) => x.kind === "vaccine" && !x.visit_id && x.occurred_on === day);
}

export function reportInputFromRows(i: {
  /** visit_report_header(p_visit). */
  header: Row;
  visit: Row;
  pet: Row;
  care: readonly Row[];
  /** health_entries of the pet (vaccines are picked here). */
  entries: readonly Row[];
  /** weights rows: { date, kg }. */
  weights: readonly Row[];
  number?: number;
  printedAt: Date;
}): ReportInput {
  const v = i.visit;
  const s: Row = v.summary ?? {};
  const day = reportVisitDay(v);
  const soap = v.soap && typeof v.soap === "object" ? (v.soap as Row) : null;
  return {
    clinic: clinicFromHeader(i.header?.clinic),
    doctor: doctorFromHeader(i.header?.doctor),
    examinedByName: str(v.examined_by_name) ?? str(i.header?.examined_by_name),
    pet: {
      name: str(i.pet?.name) ?? "",
      species: str(i.pet?.species),
      breed: str(i.pet?.breed),
      sex: str(i.pet?.sex),
      neutered: typeof i.pet?.neutered === "boolean" ? i.pet.neutered : undefined,
      birthDate: str(i.pet?.birth_date),
      dobIsApprox: i.pet?.dob_is_approx ?? undefined,
      allergies: list(i.pet?.allergies),
    },
    weightKg: weightOn(i.weights.map((w) => ({ date: String(w.date), kg: Number(w.kg) })), day),
    owner: { name: str(i.pet?.owner_name), phone: str(i.pet?.owner_phone) },
    visit: {
      id: v.id,
      day,
      at: v.confirmed_for ?? s.savedAt ?? v.created_at,
      reason: str(v.reason),
      notes: soap
        ? { subjective: str(soap.subjective) ?? "", objective: str(soap.objective) ?? "", assessment: str(soap.assessment) ?? "", plan: str(soap.plan) ?? "" }
        : undefined,
      summaryEn: str(s.whatHappened?.en),
      summaryUr: str(s.whatHappened?.ur),
      homeCare: list(s.homeCare),
      homeCareUr: list(s.homeCareUr),
      nextVisitOn: str(s.nextVisitOn),
      tests: list(s.tests),
      verified: v.verification !== "awaiting_vet",
      number: i.number,
    },
    medicines: visitMedicineRows(i.care, v).map((c) => ({
      name: String(c.title ?? ""),
      dose: str(c.dose),
      route: str(c.route),
      indication: str(c.indication),
      instructions: str(c.instructions),
      rule: (c.rule as MedicineRule | null) ?? undefined,
    })),
    vaccines: visitVaccineRows(i.entries, v).map((x) => ({ name: String(x.title ?? ""), dueOn: str(x.due_on) })),
    printedAt: i.printedAt,
  };
}
