import { formatReportDay, formatReportTime } from "@/lib/dates";
import { ageText } from "../profile";
import { MED_COLUMNS } from "../medicine-columns";
import { clinicHeaderLines } from "../clinic-profile";
import { dropFollowUpRepeats, frequencyCodeWords, NOTE_SECTIONS, REPORT_TITLE, stripFollowUpSentences } from "../clinical-notes";
import type { CareItem } from "../schemas";
import { visitDay, visitMedicines, visitVaccines, type VisitDocInput } from "../visit-document";

/**
 * Everything the visit report PDF ("Veterinary Visit Summary & Prescription") shows, as plain values. Pure (no PDF library, no DOM), so it is tested on its
 * own and the renderer only lays it out. Only what is in the saved record is shown; nothing is invented.
 */
export interface SoapPdfModel {
  fileName: string;
  title: string;
  clinicName: string;
  /** Address, phones, email and website, registration number: one line each, from the clinic profile. */
  clinicLines: string[];
  /** "13 December 2026, 4:30 pm": the one place the visit date is printed. */
  visitDate: string;
  visitNumber?: number;
  examinedBy?: string;
  /** "Clinic-verified" or "Awaiting vet sign-off". */
  status: string;
  reason?: string;
  pet: [string, string][];
  owner: [string, string][];
  allergies: string[];
  /** The clinical note under plain headings (History / Symptoms, Examination Findings, ...). */
  soap: { label: string; text: string }[];
  /** Plain-language summary for the owner copy (and when there is no clinical note). */
  summary?: string;
  homeCare: string[];
  prescriptionHeader: string[];
  prescriptions: string[][];
  /** The one place the follow-up date is printed. */
  followUp?: string;
  /** Vaccines from this visit and when the next dose is due (they were given on the visit date). */
  vaccines: { name: string; due: string }[];
  tests: string[];
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** One prescription row in the four columns: Medicine Name, Dose per Time, Doses per Day, Duration (Days). */
export function prescriptionRow(c: CareItem): string[] {
  const r = c.rule;
  const perDay =
    r.kind === "scheduled" ? String(r.times.length) : r.kind === "as_needed" ? "Only when needed" : frequencyCodeWords(c.instructions) ?? "As directed";
  const untilFinished = /until (it is )?finished/i.test(c.instructions ?? "");
  const days = r.kind === "scheduled" && r.durationDays ? String(r.durationDays) : untilFinished ? "Until finished" : "-";
  return [c.title, c.dose?.trim() || "-", perDay, days];
}

/** Safe file name: "Oreo-visit-3-2026-12-12.pdf". */
export function soapFileName(petName: string, day: string, visitNumber?: number): string {
  const base = petName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "pet";
  return `${base}-${visitNumber ? `visit-${visitNumber}` : "visit"}-${day}.pdf`;
}

export function buildSoapPdfModel(i: VisitDocInput): SoapPdfModel {
  const { pet, visit, clinic } = i;
  const day = visitDay(visit);
  const s = visit.summary;
  const owner = i.audience === "owner";
  const hasFollowUp = !!s?.nextVisitOn;
  const sex = pet.sex ? `${cap(pet.sex)}${pet.neutered === undefined ? "" : pet.neutered ? (pet.sex === "female" ? ", spayed" : ", neutered") : ""}` : undefined;
  const kv = (rows: [string, string | undefined | null][]) => rows.filter((r): r is [string, string] => !!r[1]);
  const at = visitTime(visit);

  const soap = visit.soap
    ? NOTE_SECTIONS.map(({ key, label }) => {
        const raw = visit.soap?.[key] ?? "";
        const text = key === "plan" ? stripFollowUpSentences(raw, hasFollowUp) : raw.trim();
        return { label, text: text || "Not recorded" };
      })
    : [];

  return {
    fileName: soapFileName(pet.name, day, i.visitNumber),
    title: REPORT_TITLE,
    clinicName: clinic.name,
    clinicLines: clinicHeaderLines(clinic),
    visitDate: `${formatReportDay(day)}${at ? `, ${at}` : ""}`,
    visitNumber: i.visitNumber,
    examinedBy: visit.examinedByName,
    status: visit.verification === "awaiting_vet" ? "Awaiting vet sign-off" : "Clinic-verified",
    reason: visit.reason,
    pet: kv([
      ["Name", pet.name],
      ["Species", [cap(pet.species), pet.breed].filter(Boolean).join(", ")],
      ["Sex", sex ?? "Not recorded"],
      ["Age", ageText(pet.birthDate, day, pet.dobIsApprox)],
      ["Weight", pet.weightKg ? `${pet.weightKg} kg` : undefined],
      ["Microchip", pet.microchip],
    ]),
    owner: kv([
      ["Owner", pet.ownerName],
      ["Phone", pet.ownerPhone],
      ["WhatsApp", pet.ownerWhatsapp && pet.ownerWhatsapp !== pet.ownerPhone ? pet.ownerWhatsapp : undefined],
    ]),
    allergies: pet.allergies ?? [],
    soap,
    summary: owner || !soap.length ? s?.whatHappened?.en?.trim() || undefined : undefined,
    homeCare: dropFollowUpRepeats(s?.homeCare ?? [], hasFollowUp),
    prescriptionHeader: MED_COLUMNS.map((c) => c.label),
    prescriptions: visitMedicines(i.care, visit).map(prescriptionRow),
    followUp: s?.nextVisitOn ? formatReportDay(s.nextVisitOn, true) : undefined,
    vaccines: visitVaccines(i.vaccines, visit).map((v) => ({
      name: v.title,
      due: v.dueOn ? formatReportDay(v.dueOn) : "No due date recorded",
    })),
    tests: (s?.tests ?? []).filter(Boolean),
  };
}

/** Clinic-local time of the visit ("4:30 pm") from the confirmed appointment, else when the visit was saved. */
function visitTime(v: VisitDocInput["visit"]): string | undefined {
  const iso = v.confirmedFor ?? v.summary?.savedAt;
  return iso ? formatReportTime(iso) : undefined;
}
