import type { ClinicProfile } from "../clinic-profile";
import { buildVisitReport, type ReportInput, type VisitReport } from "../report-kit/model.ts";
import { visitReportHtml } from "../report-kit/html.ts";
import { localDayOf, plainFrequency, weightOn } from "../report-kit/rules.ts";
import type { CareItem, Doctor, HealthEntry, Pet, Visit, WeightPoint } from "../schemas";

/**
 * One visit's "Veterinary Patient Report & Visit Summary", from saved records only. The same report (shared report
 * kit) is used by the owner app, so the clinic and the owner always see the same document.
 */
export interface VisitDocInput {
  /** The clinic's profile (Clinic settings): letterhead, contact details, report settings. */
  clinic: ClinicProfile;
  pet: Pet;
  visit: Visit;
  /** All of the pet's care items; the ones from this visit are picked here. */
  care: CareItem[];
  /** Vaccine entries; the ones from this visit are picked here. */
  vaccines: HealthEntry[];
  /** The pet's recorded weights; the one on (or latest before) the visit day is shown. */
  weights?: WeightPoint[];
  /** The examining doctor's profile, when the visit is linked to one. */
  doctor?: Doctor | null;
  /** Position in the pet's visit history at this clinic (Visit #1 is the first). */
  visitNumber?: number;
}

/** "2 times a day at 08:00, 20:00 for 7 days". Plain words, from the stored rule. */
export function scheduleText(c: CareItem): string {
  const r = c.rule;
  if (r.kind === "scheduled") {
    const n = r.times.length;
    const freq = n === 1 ? "Once a day" : `${n} times a day`;
    return `${freq} at ${r.times.join(", ")}${r.durationDays ? ` for ${r.durationDays} days` : ""}`;
  }
  if (r.kind === "as_needed") return "Only when needed";
  return plainFrequency(c.instructions) || "As directed";
}

export function visitDay(v: Visit): string {
  return localDayOf(new Date(v.summary?.savedAt ?? v.confirmedFor ?? v.createdAt));
}

export function visitMedicines(care: CareItem[], v: Visit): CareItem[] {
  const ids = new Set(v.summary?.careItemIds ?? []);
  return care.filter((c) => c.type === "medicine" && (ids.has(c.id) || c.visitId === v.id));
}

export function visitVaccines(vaccines: HealthEntry[], v: Visit): HealthEntry[] {
  const day = visitDay(v);
  const mine = vaccines.filter((x) => x.kind === "vaccine" && x.visitId === v.id);
  // Entries saved before visits were linked: fall back to the same day.
  return mine.length ? mine : vaccines.filter((x) => x.kind === "vaccine" && !x.visitId && x.occurredOn === day);
}

/** The report kit's input, from the clinic app's records. */
export function reportInputOf(i: VisitDocInput, printedAt: Date = new Date()): ReportInput {
  const v = i.visit;
  const day = visitDay(v);
  const s = v.summary;
  const d = i.doctor && i.doctor.id === v.doctorId ? i.doctor : null;
  return {
    clinic: i.clinic,
    doctor: d
      ? {
          name: d.name,
          urduName: d.urduName,
          urduDetails: d.urduDetails,
          qualifications: d.qualifications,
          specialization: d.specialization,
          designation: d.designation,
          registrationNo: d.registrationNo,
        }
      : null,
    examinedByName: v.examinedByName,
    pet: {
      name: i.pet.name,
      species: i.pet.species,
      breed: i.pet.breed,
      sex: i.pet.sex,
      neutered: i.pet.neutered,
      birthDate: i.pet.birthDate,
      dobIsApprox: i.pet.dobIsApprox,
      allergies: i.pet.allergies,
    },
    weightKg: weightOn(i.weights, day),
    owner: { name: i.pet.ownerName, phone: i.pet.ownerPhone },
    visit: {
      id: v.id,
      day,
      at: v.confirmedFor ?? s?.savedAt ?? v.createdAt,
      reason: v.reason,
      notes: v.soap,
      summaryEn: s?.whatHappened?.en,
      summaryUr: s?.whatHappened?.ur,
      homeCare: s?.homeCare,
      homeCareUr: s?.homeCareUr,
      nextVisitOn: s?.nextVisitOn,
      tests: s?.tests,
      verified: v.verification !== "awaiting_vet",
      number: i.visitNumber,
    },
    medicines: visitMedicines(i.care, v).map((c) => ({
      name: c.title,
      dose: c.dose,
      route: c.route,
      indication: c.indication,
      instructions: c.instructions,
      rule: c.rule,
    })),
    vaccines: visitVaccines(i.vaccines, v).map((x) => ({ name: x.title, dueOn: x.dueOn })),
    printedAt,
  };
}

/** The report as plain values (what the PDF and the printable page show). */
export function buildVisitReportFor(i: VisitDocInput, printedAt: Date = new Date()): VisitReport {
  return buildVisitReport(reportInputOf(i, printedAt));
}

/** The printable page. `urduFontUrl` makes the Urdu summary use the same font as the PDF. */
export function visitReportPage(r: VisitReport, urduFontUrl?: string): string {
  return visitReportHtml(r, { urduFontUrl });
}
