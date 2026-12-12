import { formatDay, localDay } from "@/lib/dates";
import { ageLabel } from "../profile";
import { MED_COLUMNS } from "../medicine-columns";
import type { CareItem } from "../schemas";
import { visitDay, visitMedicines, visitVaccines, type VisitDocInput } from "../visit-document";

/**
 * Everything the SOAP & Prescription PDF shows, as plain values. Pure (no PDF library, no DOM), so it is tested on its
 * own and the renderer only lays it out. Only what is in the saved record is shown; nothing is invented.
 */
export interface SoapPdfModel {
  fileName: string;
  clinicName: string;
  clinicPhone?: string;
  visitDate: string;
  visitNumber?: number;
  examinedBy?: string;
  /** "Clinic-verified" or "Awaiting vet sign-off". */
  status: string;
  reason?: string;
  pet: [string, string][];
  owner: [string, string][];
  allergies: string[];
  soap: { label: string; text: string }[];
  /** Plain-language summary for the owner copy (and when there is no SOAP note). */
  summary?: string;
  homeCare: string[];
  prescriptionHeader: string[];
  prescriptions: string[][];
  followUp?: string;
  vaccines: { name: string; given: string; due: string }[];
  tests: string[];
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** One prescription row in the four columns: Medicine Name, Dose per Time, Doses per Day, Duration (Days). */
export function prescriptionRow(c: CareItem): string[] {
  const r = c.rule;
  const perDay = r.kind === "scheduled" ? String(r.times.length) : r.kind === "as_needed" ? "As needed" : "As directed";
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
  const today = localDay();
  const s = visit.summary;
  const owner = i.audience === "owner";
  const age = pet.birthDate ? `${pet.dobIsApprox ? "About " : ""}${ageLabel(pet.birthDate, today)}` : undefined;
  const sex = pet.sex ? `${cap(pet.sex)}${pet.neutered === undefined ? "" : pet.neutered ? (pet.sex === "female" ? ", spayed" : ", neutered") : ""}` : undefined;
  const kv = (rows: [string, string | undefined | null][]) => rows.filter((r): r is [string, string] => !!r[1]);

  const soap = visit.soap
    ? (
        [
          ["Subjective", visit.soap.subjective],
          ["Objective", visit.soap.objective],
          ["Assessment", visit.soap.assessment],
          ["Plan", visit.soap.plan],
        ] as const
      ).map(([label, text]) => ({ label, text: text?.trim() || "Not recorded" }))
    : [];

  return {
    fileName: soapFileName(pet.name, day, i.visitNumber),
    clinicName: clinic.name,
    clinicPhone: clinic.phone,
    visitDate: formatDay(day, { day: "numeric", month: "long", year: "numeric" }),
    visitNumber: i.visitNumber,
    examinedBy: visit.examinedByName,
    status: visit.verification === "awaiting_vet" ? "Awaiting vet sign-off" : "Clinic-verified",
    reason: visit.reason,
    pet: kv([
      ["Name", pet.name],
      ["Species", [cap(pet.species), pet.breed].filter(Boolean).join(", ")],
      ["Sex", sex],
      ["Age", age],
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
    homeCare: (s?.homeCare ?? []).filter((x) => typeof x === "string" && x.trim()),
    prescriptionHeader: MED_COLUMNS.map((c) => c.label),
    prescriptions: visitMedicines(i.care, visit).map(prescriptionRow),
    followUp: s?.nextVisitOn ? formatDay(s.nextVisitOn, { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : undefined,
    vaccines: visitVaccines(i.vaccines, visit).map((v) => ({
      name: v.title,
      given: formatDay(v.occurredOn),
      due: v.dueOn ? formatDay(v.dueOn) : "-",
    })),
    tests: (s?.tests ?? []).filter(Boolean),
  };
}
