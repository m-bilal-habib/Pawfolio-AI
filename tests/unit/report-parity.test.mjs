// The clinic app and the owner app are built separately, so each has its own copy of the shared report kit
// (clinic-app/src/shared/report-kit and mobile/src/report-kit). This test keeps the two copies byte-identical and
// checks that the clinic's mapping (its own records) and the owner's mapping (database rows) give the same report.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as clinicNotes from "../../clinic-app/src/shared/clinical-notes.ts";
import * as clinicAge from "../../clinic-app/src/shared/profile/age.ts";
import * as clinicProfile from "../../clinic-app/src/shared/clinic-profile.ts";
import { buildVisitReportFor, visitReportPage } from "../../clinic-app/src/shared/visit-document/index.ts";
import * as owner from "../../mobile/src/report.ts";
import { visitReportHtml } from "../../mobile/src/report-kit/html.ts";
import { buildVisitReport } from "../../mobile/src/report-kit/model.ts";
import { reportInputFromRows } from "../../mobile/src/report-kit/rows.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const CLINIC_KIT = join(root, "clinic-app/src/shared/report-kit");
const OWNER_KIT = join(root, "mobile/src/report-kit");

const sameFor = (name, a, b, inputs) => {
  for (const args of inputs) assert.deepEqual(b(...args), a(...args), `${name}(${JSON.stringify(args)})`);
};

describe("one report kit in both apps", () => {
  it("the two copies are byte-identical", () => {
    const files = readdirSync(CLINIC_KIT).sort();
    assert.deepEqual(readdirSync(OWNER_KIT).sort(), files, "same files in both kits");
    assert.ok(files.length >= 8);
    for (const f of files) assert.ok(readFileSync(join(CLINIC_KIT, f)).equals(readFileSync(join(OWNER_KIT, f))), `${f} differs: copy clinic-app/src/shared/report-kit/${f} to mobile/src/report-kit/`);
  });

  it("the Scribe schema copies are identical", () => {
    const a = readFileSync(join(root, "supabase/functions/_shared/scribe-schema.ts"));
    const b = readFileSync(join(root, "clinic-app/supabase/functions/_shared/scribe-schema.ts"));
    assert.ok(a.equals(b), "copy supabase/functions/_shared/scribe-schema.ts to clinic-app/supabase/functions/_shared/");
  });
});

describe("owner and clinic report rules match", () => {
  it("title and note headings", () => {
    assert.equal(owner.REPORT_TITLE, "Veterinary Patient Report & Visit Summary");
    assert.equal(owner.REPORT_TITLE, clinicNotes.REPORT_TITLE);
    assert.deepEqual(owner.NOTE_SECTIONS, clinicNotes.NOTE_SECTIONS);
  });

  it("exact age, and never an age from an estimate", () => {
    const days = ["2026-12-13", "2025-02-28", "2028-02-29", "2026-03-01", "2026-01-05"];
    const births = [undefined, "", "bad", "2024-02-29", "2026-01-31", "2025-09-11", "2025-12-20", "2027-01-01", "2026-12-13"];
    const inputs = days.flatMap((d) => births.flatMap((b) => [[b, d], [b, d, true]]));
    sameFor("exactAge", clinicAge.exactAge, owner.exactAge, inputs.map(([b, d]) => [b, d]));
    sameFor("ageText", clinicAge.ageText, owner.ageText, inputs);
    for (const [b, d] of inputs) assert.equal(owner.ageText(b, d, true), "Not recorded");
  });

  it("follow-up dedupe and plain prescription words", () => {
    const sentences = ["Recheck in 10 days.", "Return in 7 days for suture removal.", "Come back if it gets worse.", "Keep the ear dry.", "", "Please return to the clinic in one week."];
    sameFor("isFollowUpOnly", clinicNotes.isFollowUpOnly, owner.isFollowUpOnly, sentences.map((s) => [s]));
    sameFor("dropFollowUpRepeats", clinicNotes.dropFollowUpRepeats, owner.dropFollowUpRepeats, [[sentences, true], [sentences, false], [[], true]]);
    const plans = ["Meloxicam for 5 days, rest. Recheck in a week.", "Ear drops twice a day.\nFollow-up on 20 December 2026.", ""];
    sameFor("stripFollowUpSentences", clinicNotes.stripFollowUpSentences, owner.stripFollowUpSentences, plans.flatMap((p) => [[p, true], [p, false]]));
    sameFor("plainFrequency", clinicNotes.plainFrequency, owner.plainFrequency, ["BD", " TDS ", "SOS", "after food", "", undefined, null].map((c) => [c]));
  });

  it("clinic address lines", () => {
    const clinics = [
      { name: "C" },
      { name: "C", addressLine: "45 Mall Road, Lahore", city: "Lahore" },
      { name: "C", addressLine: "12 Main Blvd", city: "Lahore", phone: "042 111 2233", whatsapp: "042-111-2233", email: "a@b.pk", website: "https://b.pk/", registrationNo: "PVMC-1" },
    ];
    sameFor("clinicAddress", clinicProfile.clinicAddress, owner.clinicAddress, clinics.map((c) => [c]));
    sameFor("clinicHeaderLines", clinicProfile.clinicHeaderLines, owner.clinicHeaderLines, clinics.map((c) => [c]));
    assert.equal(owner.formatReportDay("2026-12-23", true), "Wednesday, December 23, 2026");
  });
});

// ------------------------------------------------------------------ the same visit, both ways
const VISIT_ID = "1d5736e9-1111-4111-8111-111111111111";
const PET_ID = "22222222-2222-4222-8222-222222222222";
const CLINIC_ID = "33333333-3333-4333-8333-333333333333";
const DOCTOR_ID = "44444444-4444-4444-8444-444444444444";
const MED_ID = "55555555-5555-4555-8555-555555555555";
const OLD_MED = "66666666-6666-4666-8666-666666666666";
const summary = {
  whatHappened: { en: "Upper respiratory infection.", ur: "اوریو کو زکام ہے۔ دوا دن میں دو بار دیں۔" },
  homeCare: ["Keep Oreo warm", "Recheck in 7 days"],
  homeCareUr: ["اوریو کو گرم رکھیں"],
  careItemIds: [MED_ID],
  nextVisitOn: "2026-12-19",
  tests: ["CBC"],
  savedAt: "2026-12-12T12:43:00Z",
};
const soap = { subjective: "Sneezing for 2 days", objective: "Mild fever (39.4 °C)", assessment: "Upper respiratory infection", plan: "Antibiotics and eye drops. Recheck in 7 days." };
const rule = { kind: "scheduled", times: ["08:00", "20:00"], startDate: "2026-12-12", durationDays: 7 };

// As the database returns them (owner app).
const rows = {
  header: {
    clinic: { name: "GreenPaws Veterinary Clinic", tagline: "Compassionate care", address_line: "12 Main Boulevard, Gulberg III", city: "Lahore", phone: "0300-1234567",
      whatsapp: null, email: "hello@greenpaws.pk", hours: "10:00 AM – 9:00 PM", website: "greenpaws.pk", registration_no: "PVMC-4471", clinic_code: "VC-1024", report_urdu: true, timezone: "Asia/Karachi" },
    doctor: { name: "Dr. Saleem Akhtar", urdu_name: "ڈاکٹر سلیم اختر", urdu_details: "ڈی وی ایم (PVMC)", qualifications: "D.V.M.", specialization: "Small Animal Medicine", designation: null, registration_no: "RVMP-2231" },
    examined_by_name: "Dr. Saleem Akhtar",
  },
  visit: { id: VISIT_ID, pet_id: PET_ID, clinic_id: CLINIC_ID, status: "done", reason: "Sneezing", confirmed_for: null, created_at: "2026-12-12T12:00:00Z", summary, soap, verification: "verified", doctor_id: DOCTOR_ID, examined_by_name: "Dr. Saleem Akhtar" },
  pet: { id: PET_ID, name: "Oreo", species: "cat", breed: "Persian", sex: "male", neutered: false, birth_date: "2025-09-11", dob_is_approx: false, allergies: ["Penicillin"], owner_name: "Ayesha Khan", owner_phone: "0321-7654321" },
  care: [
    { id: MED_ID, pet_id: PET_ID, type: "medicine", title: "Amoxicillin-clavulanate", dose: "1 ml", route: "Oral suspension", indication: "Infection", instructions: "Give with food", rule, visit_id: null },
    { id: OLD_MED, pet_id: PET_ID, type: "medicine", title: "Old medicine", dose: null, route: null, indication: null, instructions: null, rule: { kind: "as_needed" }, visit_id: "99999999-9999-4999-8999-999999999999" },
  ],
  entries: [{ id: "77777777-7777-4777-8777-777777777777", pet_id: PET_ID, kind: "vaccine", title: "Rabies", occurred_on: "2026-12-12", due_on: "2027-12-12", visit_id: VISIT_ID }],
  weights: [{ date: "2026-11-01", kg: 4.1 }, { date: "2026-12-12", kg: 4.15 }, { date: "2026-12-30", kg: 4.4 }],
};

// As the clinic app holds them (its data layer maps the same rows).
const clinicInput = {
  clinic: { name: "GreenPaws Veterinary Clinic", tagline: "Compassionate care", addressLine: "12 Main Boulevard, Gulberg III", city: "Lahore", phone: "0300-1234567",
    email: "hello@greenpaws.pk", hours: "10:00 AM – 9:00 PM", website: "greenpaws.pk", registrationNo: "PVMC-4471", clinicCode: "VC-1024", reportUrdu: true },
  doctor: { id: DOCTOR_ID, clinicId: CLINIC_ID, name: "Dr. Saleem Akhtar", active: true, urduName: "ڈاکٹر سلیم اختر", urduDetails: "ڈی وی ایم (PVMC)", qualifications: "D.V.M.", specialization: "Small Animal Medicine", registrationNo: "RVMP-2231" },
  pet: { id: PET_ID, name: "Oreo", species: "cat", breed: "Persian", sex: "male", neutered: false, birthDate: "2025-09-11", dobIsApprox: false, allergies: ["Penicillin"], ownerName: "Ayesha Khan", ownerPhone: "0321-7654321", ownerLinked: true },
  visit: { id: VISIT_ID, petId: PET_ID, clinicId: CLINIC_ID, status: "done", reason: "Sneezing", createdAt: "2026-12-12T12:00:00Z", summary, soap, verification: "verified", doctorId: DOCTOR_ID, examinedByName: "Dr. Saleem Akhtar" },
  care: [
    { id: MED_ID, petId: PET_ID, type: "medicine", title: "Amoxicillin-clavulanate", dose: "1 ml", route: "Oral suspension", indication: "Infection", instructions: "Give with food", rule, provenance: "clinic_verified", active: true, remind: true },
    { id: OLD_MED, petId: PET_ID, type: "medicine", title: "Old medicine", rule: { kind: "as_needed" }, visitId: "99999999-9999-4999-8999-999999999999", provenance: "clinic_verified", active: true, remind: true },
  ],
  vaccines: [{ id: "77777777-7777-4777-8777-777777777777", petId: PET_ID, kind: "vaccine", title: "Rabies", occurredOn: "2026-12-12", dueOn: "2027-12-12", visitId: VISIT_ID, provenance: "clinic_verified" }],
  weights: [{ date: "2026-11-01", kg: 4.1 }, { date: "2026-12-12", kg: 4.15 }, { date: "2026-12-30", kg: 4.4 }],
  visitNumber: 3,
};

describe("the clinic's report and the owner's report are the same document", () => {
  const printedAt = new Date(2026, 11, 13, 9, 0);
  const clinicReport = buildVisitReportFor(clinicInput, printedAt);
  const ownerReport = buildVisitReport(reportInputFromRows({ ...rows, number: 3, printedAt }));

  it("same values", () => {
    assert.deepEqual(ownerReport, clinicReport);
    const p = Object.fromEntries(ownerReport.patient.map((x) => [x.label, x.value]));
    assert.equal(p["Species / Breed"], "Cat · Persian");
    assert.equal(p["Sex / Age"], "Male, intact / 1 year, 3 months, 1 day");
    assert.equal(p["Body Weight"], "4.15 kg");
    assert.deepEqual(ownerReport.treatment, [["Amoxicillin-clavulanate", "Oral suspension", "Infection", "1 ml, twice a day, for 7 days. Give with food."]]);
    assert.equal(ownerReport.urdu?.heading, "معائنے اور علاج کا اردو خلاصہ");
    assert.doesNotMatch(JSON.stringify(ownerReport), /\[X+\]|SOAP|estimated|About \d/i);
  });

  it("same printable page", () => {
    assert.equal(visitReportHtml(ownerReport), visitReportPage(clinicReport));
  });

  it("an estimated birth date reads Not recorded in both", () => {
    const c = buildVisitReportFor({ ...clinicInput, pet: { ...clinicInput.pet, dobIsApprox: true } }, printedAt);
    const o = buildVisitReport(reportInputFromRows({ ...rows, pet: { ...rows.pet, dob_is_approx: true }, number: 3, printedAt }));
    assert.deepEqual(o, c);
    assert.equal(o.patient.find((x) => x.label === "Sex / Age").value, "Male, intact / Not recorded");
  });
});
