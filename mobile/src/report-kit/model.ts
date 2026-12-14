// The visit report as plain values: what the PDF and the printable page show, built only from saved records.
// Nothing is invented; a value that was not recorded reads "Not recorded". Part of the shared report kit (rules.ts).
import { code128Widths } from "./code128.ts";
import { qrMatrix } from "./qr.ts";
import {
  ageText,
  clean,
  clinicContact,
  dosageText,
  dropFollowUpRepeats,
  formatReportDay,
  formatReportTime,
  localDayOf,
  NOT_RECORDED,
  REPORT_TITLE,
  stripFollowUpSentences,
  weightText,
  type ReportClinic,
  type ReportMedicine,
} from "./rules.ts";

export interface ReportDoctor {
  name: string;
  urduName?: string | null;
  urduDetails?: string | null;
  qualifications?: string | null;
  specialization?: string | null;
  designation?: string | null;
  registrationNo?: string | null;
}

export interface ReportInput {
  clinic: ReportClinic;
  /** The examining doctor's profile, when the visit is linked to one. */
  doctor?: ReportDoctor | null;
  /** The name saved on the visit ("Dr. Salim"), used when there is no profile. */
  examinedByName?: string | null;
  pet: {
    name: string;
    species?: string | null;
    breed?: string | null;
    sex?: string | null;
    neutered?: boolean | null;
    birthDate?: string | null;
    dobIsApprox?: boolean | null;
    allergies?: readonly string[] | null;
  };
  /** The weight on the visit day (or the latest before it). */
  weightKg?: number | null;
  owner: { name?: string | null; phone?: string | null };
  visit: {
    id: string;
    /** The visit day, "2026-12-12". */
    day: string;
    /** When the visit took place (appointment or save time), for "Report Time". */
    at?: string | null;
    reason?: string | null;
    notes?: Partial<Record<"subjective" | "objective" | "assessment" | "plan", string | null>> | null;
    summaryEn?: string | null;
    summaryUr?: string | null;
    homeCare?: readonly string[] | null;
    homeCareUr?: readonly string[] | null;
    nextVisitOn?: string | null;
    tests?: readonly string[] | null;
    /** False while a staff-saved visit waits for a vet's sign-off. */
    verified?: boolean;
    /** Position in the pet's history at this clinic (Visit #1 is the first), for the file name. */
    number?: number;
  };
  medicines: readonly ReportMedicine[];
  vaccines: readonly { name: string; dueOn?: string | null }[];
  printedAt: Date;
}

export type LabelValue = { label: string; value: string };

export interface VisitReport {
  fileName: string;
  title: string;
  /** "1D5736E9": the visit's reference, also in the barcode and QR code. */
  ref: string;
  clinic: { name: string; tagline?: string; regNo?: string; clinicId?: string; contact: LabelValue[] };
  doctor?: { name: string; lines: string[]; urduName?: string; urduDetails?: string };
  patient: LabelValue[];
  visit: LabelValue[];
  /** "Awaiting vet sign-off" while a staff-saved visit is not verified. */
  status?: string;
  allergies: string[];
  reason: string;
  examination: string;
  diagnosis?: string;
  plan?: string;
  tests: string[];
  vaccines: { name: string; due: string }[];
  treatmentHeader: [string, string, string, string];
  treatment: [string, string, string, string][];
  homeCare: string[];
  /** The Urdu summary (paragraphs, right to left), when one was saved and the clinic prints it. */
  urdu?: { heading: string; paragraphs: string[] };
  followUp: string;
  printedOn: string;
  signature: { name?: string; label: string };
  /** Code 128 bar/space widths in modules. */
  barcode: number[];
  /** QR modules for the "RECORD" box. */
  qr: boolean[][];
}

export const URDU_HEADING = "معائنے اور علاج کا اردو خلاصہ";
export const TREATMENT_HEADER: [string, string, string, string] = ["Medication / Item", "Form / Route", "Indication", "Dosage & Instructions"];
export const SIGNATURE_LABEL = "Veterinarian Signature & Clinic Stamp";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const text = (s: string | null | undefined) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

/** "1D5736E9" from the visit id. */
export function visitRef(id: string): string {
  return String(id ?? "").replace(/[^0-9a-f]/gi, "").slice(0, 8).toUpperCase();
}

/** "Dr. Saleem" (a name saved without the title gets it; one typed all in lower case gets capitals). */
export function doctorName(name: string | null | undefined): string | undefined {
  const bare = clean(name).replace(/^(dr\.?|doctor)(\s+|$)/i, "").trim();
  if (!bare) return undefined;
  const nice = bare === bare.toLowerCase() ? bare.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : bare;
  return `Dr. ${nice}`;
}

/** "Cat · Persian"; the species alone when no breed is saved. */
export function speciesBreed(species: string | null | undefined, breed: string | null | undefined): string {
  return [cap(clean(species)), clean(breed)].filter(Boolean).join(" · ") || NOT_RECORDED;
}

/** "Male, neutered" / "Female, spayed" / "Male, intact" / "Male"; "Not recorded" without a sex. */
export function sexText(sex: string | null | undefined, neutered: boolean | null | undefined): string {
  const s = clean(sex).toLowerCase();
  if (s !== "male" && s !== "female") return NOT_RECORDED;
  const word = cap(s);
  if (neutered === true) return `${word}, ${s === "female" ? "spayed" : "neutered"}`;
  if (neutered === false) return `${word}, intact`;
  return word;
}

/** "Oreo-visit-3-2026-12-12.pdf". */
export function reportFileName(petName: string, day: string, visitNumber?: number): string {
  const base = String(petName ?? "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "pet";
  return `${base}-${visitNumber ? `visit-${visitNumber}` : "visit"}-${day}.pdf`;
}

export function buildVisitReport(i: ReportInput): VisitReport {
  const { pet, visit, clinic } = i;
  const ref = visitRef(visit.id);
  const notes = visit.notes ?? {};
  const hasNotes = Object.values(notes).some((v) => text(v));
  const hasFollowUp = !!visit.nextVisitOn;
  const consultant = doctorName(i.doctor?.name) ?? doctorName(i.examinedByName);
  const at = visit.at ? formatReportTime(visit.at) : "";
  const sex = sexText(pet.sex, pet.neutered);
  const age = ageText(pet.birthDate, visit.day, !!pet.dobIsApprox);
  const owner = [clean(i.owner.name), clean(i.owner.phone)].filter(Boolean).join(" · ");

  const doctor = i.doctor && consultant
    ? {
        name: consultant,
        lines: [clean(i.doctor.qualifications), clean(i.doctor.specialization), clean(i.doctor.designation), clean(i.doctor.registrationNo) && `PVMC Reg. # ${clean(i.doctor.registrationNo)}`]
          .filter((l): l is string => !!l),
        urduName: clean(i.doctor.urduName) || undefined,
        urduDetails: clean(i.doctor.urduDetails) || undefined,
      }
    : undefined;

  const reason = hasNotes ? text(notes.subjective) || text(visit.reason) : text(visit.reason);
  const examination = hasNotes ? text(notes.objective) : text(visit.summaryEn);
  const diagnosis = text(notes.assessment) || undefined;
  const plan = stripFollowUpSentences(text(notes.plan), hasFollowUp) || undefined;

  const urduText = text(visit.summaryUr);
  const urduCare = (visit.homeCareUr ?? []).map(text).filter(Boolean);
  const urdu = clinic.reportUrdu !== false && (urduText || urduCare.length)
    ? { heading: URDU_HEADING, paragraphs: [...urduText.split("\n").map(text).filter(Boolean), ...urduCare.map((l) => `• ${l}`)] }
    : undefined;

  return {
    fileName: reportFileName(pet.name, visit.day, visit.number),
    title: REPORT_TITLE,
    ref,
    clinic: {
      name: clean(clinic.name) || "Clinic",
      tagline: clean(clinic.tagline) || undefined,
      regNo: clean(clinic.registrationNo) || undefined,
      clinicId: clean(clinic.clinicCode) || undefined,
      contact: clinicContact(clinic),
    },
    doctor,
    patient: [
      { label: "Patient Name", value: clean(pet.name) || NOT_RECORDED },
      { label: "Species / Breed", value: speciesBreed(pet.species, pet.breed) },
      { label: "Sex / Age", value: sex === NOT_RECORDED && age === NOT_RECORDED ? NOT_RECORDED : `${sex} / ${age}` },
      { label: "Body Weight", value: weightText(i.weightKg) ?? NOT_RECORDED },
      { label: "Owner / Phone", value: owner || NOT_RECORDED },
    ],
    visit: [
      { label: "Visit Ref No.", value: ref || NOT_RECORDED },
      { label: "Visit Date", value: formatReportDay(visit.day) },
      { label: "Report Time", value: at || NOT_RECORDED },
      { label: "Consultant", value: consultant ?? NOT_RECORDED },
    ],
    status: visit.verified === false ? "Awaiting vet sign-off" : undefined,
    allergies: (pet.allergies ?? []).map(clean).filter(Boolean),
    reason: reason || NOT_RECORDED,
    examination: examination || NOT_RECORDED,
    diagnosis,
    plan,
    tests: (visit.tests ?? []).map(clean).filter(Boolean),
    vaccines: i.vaccines
      .filter((v) => clean(v.name))
      .map((v) => ({ name: clean(v.name), due: v.dueOn ? `Next dose ${formatReportDay(v.dueOn)}` : "No next dose date recorded" })),
    treatmentHeader: TREATMENT_HEADER,
    treatment: i.medicines
      .filter((m) => clean(m.name))
      .map((m) => [clean(m.name), clean(m.route) || "—", clean(m.indication) || "—", dosageText(m)]),
    homeCare: dropFollowUpRepeats((visit.homeCare ?? []).map(text), hasFollowUp),
    urdu,
    followUp: visit.nextVisitOn
      ? `Next visit: ${formatReportDay(visit.nextVisitOn, true)}.`
      : "No follow-up visit was booked at this visit.",
    printedOn: formatReportDay(localDayOf(i.printedAt)),
    signature: { name: consultant, label: SIGNATURE_LABEL },
    barcode: code128Widths(ref),
    qr: qrMatrix(ref),
  };
}

/** True when anything on the report is in Arabic script (Urdu), so the renderer needs the Urdu font. */
export function reportNeedsUrduFont(r: VisitReport): boolean {
  return /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(JSON.stringify({ ...r, barcode: 0, qr: 0 }));
}
