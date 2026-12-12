import { describe, expect, it } from "vitest";
import { renderSoapPdf } from "@/lib/soap-pdf";
import {
  checkClinicProfile,
  clinicAddress,
  clinicFromRow,
  clinicHeaderLines,
  listMissing,
  missingClinicFields,
  normalizeWebsite,
  profileRpcArgs,
  profileToValues,
} from "./clinic-profile";
import { dropFollowUpRepeats, frequencyCodeWords, isFollowUpOnly, NOTE_SECTIONS, plainFrequency, REPORT_TITLE, stripFollowUpSentences } from "./clinical-notes";
import { ageText, exactAge } from "./profile";
import type { CareItem, HealthEntry, Pet, Visit } from "./schemas";
import { buildSoapPdfModel } from "./soap-pdf";
import { buildVisitDocument } from "./visit-document";

const CLINIC_ID = "11111111-1111-4111-8111-111111111111";
const PET = "22222222-2222-4222-8222-222222222222";
const id = () => crypto.randomUUID();

describe("exact age", () => {
  it("counts whole years, months and days to the given day", () => {
    expect(exactAge("2025-09-11", "2026-12-13")).toEqual({ years: 1, months: 3, days: 2 });
    expect(ageText("2025-09-11", "2026-12-13")).toBe("1 year, 3 months, 2 days");
  });
  it("leaves out zero parts", () => {
    expect(ageText("2024-12-13", "2026-12-13")).toBe("2 years");
    expect(ageText("2025-12-11", "2026-12-13")).toBe("1 year, 2 days");
    expect(ageText("2026-10-13", "2026-12-13")).toBe("2 months");
    expect(ageText("2026-12-06", "2026-12-13")).toBe("7 days");
    expect(ageText("2026-12-13", "2026-12-13")).toBe("0 days");
    expect(ageText("2025-11-12", "2026-12-13")).toBe("1 year, 1 month, 1 day");
  });
  it("handles leap days and month ends", () => {
    // Born 29 Feb: a year older on 28 Feb in a non-leap year, and again on 29 Feb in a leap year.
    expect(exactAge("2024-02-29", "2025-02-28")).toEqual({ years: 1, months: 0, days: 0 });
    expect(exactAge("2024-02-29", "2025-02-27")).toEqual({ years: 0, months: 11, days: 29 });
    expect(exactAge("2024-02-29", "2028-02-29")).toEqual({ years: 4, months: 0, days: 0 });
    expect(exactAge("2024-02-29", "2025-03-01")).toEqual({ years: 1, months: 0, days: 1 });
    // Born on the 31st: the monthly step lands on the last day of shorter months.
    expect(exactAge("2026-01-31", "2026-03-01")).toEqual({ years: 0, months: 1, days: 1 });
    expect(exactAge("2026-01-31", "2026-02-28")).toEqual({ years: 0, months: 1, days: 0 });
    // Across a year end.
    expect(exactAge("2025-12-20", "2026-01-05")).toEqual({ years: 0, months: 0, days: 16 });
  });
  it("is counted to the visit day, not today", () => {
    expect(ageText("2025-01-10", "2026-01-09")).toBe("11 months, 30 days");
    expect(ageText("2025-01-10", "2026-01-10")).toBe("1 year");
  });
  it("says Not recorded when there is no usable birth date", () => {
    expect(ageText(undefined, "2026-12-13")).toBe("Not recorded");
    expect(ageText("", "2026-12-13")).toBe("Not recorded");
    expect(ageText("not a date", "2026-12-13")).toBe("Not recorded");
    expect(ageText("2027-01-01", "2026-12-13")).toBe("Not recorded"); // born after the visit: a data error
    expect(exactAge("2027-01-01", "2026-12-13")).toBeNull();
  });
  it("shows an estimated birth date in years and months, never days or 'About'", () => {
    expect(ageText("2025-09-11", "2026-12-13", true)).toBe("1 year, 3 months (estimated)");
    expect(ageText("2026-12-01", "2026-12-13", true)).toBe("Under 1 month (estimated)");
    expect(ageText("2025-09-11", "2026-12-13", true)).not.toMatch(/about/i);
  });
});

describe("follow-up written more than once", () => {
  it("recognises sentences that only schedule the return visit", () => {
    for (const s of ["Recheck in 10 days.", "Follow-up visit scheduled for 20 December 2026.", "Come back on Sat, 20 Dec.", "Revisit after 2 weeks", "Please return to the clinic in one week."]) {
      expect(isFollowUpOnly(s), s).toBe(true);
    }
  });
  it("keeps anything with a purpose or a condition", () => {
    for (const s of ["Return in 7 days for suture removal.", "Come back if it gets worse.", "Recheck sooner if vomiting continues.", "Recheck ear in 10 days", "Keep the ear dry."]) {
      expect(isFollowUpOnly(s), s).toBe(false);
    }
  });
  it("drops repeats from home care only when a follow-up date is set", () => {
    const lines = ["Give the tablet after food", "Recheck in 10 days", "  ", "Come back if the ear swells"];
    expect(dropFollowUpRepeats(lines, true)).toEqual(["Give the tablet after food", "Come back if the ear swells"]);
    expect(dropFollowUpRepeats(lines, false)).toEqual(["Give the tablet after food", "Recheck in 10 days", "Come back if the ear swells"]);
  });
  it("strips repeat sentences from the treatment plan and keeps the rest as written", () => {
    expect(stripFollowUpSentences("Meloxicam for 5 days, rest. Recheck in a week.", true)).toBe("Meloxicam for 5 days, rest.");
    expect(stripFollowUpSentences("Ear drops twice a day.\nFollow-up on 20 December 2026.", true)).toBe("Ear drops twice a day.");
    expect(stripFollowUpSentences("Meloxicam. Recheck in a week.", false)).toBe("Meloxicam. Recheck in a week.");
    expect(stripFollowUpSentences("", true)).toBe("");
  });
});

describe("plain words for prescription shorthand", () => {
  it("turns codes into words and leaves other text alone", () => {
    expect(plainFrequency("BD")).toBe("Twice a day");
    expect(plainFrequency(" tds ")).toBe("Three times a day");
    expect(plainFrequency("SOS")).toBe("Only when needed");
    expect(plainFrequency("after food")).toBe("after food");
    expect(plainFrequency(undefined)).toBe("");
    expect(frequencyCodeWords("QID")).toBe("Four times a day");
    expect(frequencyCodeWords("Give until finished")).toBeUndefined();
  });
});

describe("clinic profile", () => {
  const good = {
    name: "  Green   Paws Clinic ",
    addressLine: "12 Main Boulevard, Gulberg III",
    city: "Lahore",
    phone: "+92 42 3500 1122",
    email: "Hello@GreenPaws.PK",
    whatsapp: "",
    hours: "Mon to Sat, 10 am to 8 pm",
    website: "greenpaws.pk",
    registrationNo: "",
    doctor: "salim",
  };
  it("cleans valid input the same way the server does", () => {
    const r = checkClinicProfile(good);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.name).toBe("Green Paws Clinic");
    expect(r.data.email).toBe("hello@greenpaws.pk");
    expect(r.data.website).toBe("https://greenpaws.pk");
    expect(profileRpcArgs(r.data)).toEqual({
      p_name: "Green Paws Clinic", p_address: "12 Main Boulevard, Gulberg III", p_city: "Lahore", p_phone: "+92 42 3500 1122",
      p_email: "hello@greenpaws.pk", p_whatsapp: undefined, p_hours: "Mon to Sat, 10 am to 8 pm", p_website: "https://greenpaws.pk",
      p_registration: undefined, p_doctor: "salim",
    });
  });
  it("names every invalid field with the server's message", () => {
    const r = checkClinicProfile({ ...good, name: "A", addressLine: "x", city: "", phone: "12", email: "nope", whatsapp: "abc", website: "not a site", doctor: "Dr." });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["addressLine", "city", "doctor", "email", "name", "phone", "website", "whatsapp"]);
    expect(r.errors.email).toBe("Enter a valid clinic email address.");
    expect(r.errors.phone).toBe("Enter the clinic phone number (7 to 15 digits).");
  });
  it("rejects over-long optional fields", () => {
    const r = checkClinicProfile({ ...good, hours: "x".repeat(121), registrationNo: "y".repeat(61) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["hours", "registrationNo"]);
  });
  it("lists missing required fields like the database column", () => {
    expect(missingClinicFields({ name: "My Clinic" })).toEqual(["address", "city", "phone", "email"]);
    expect(missingClinicFields({ name: "My Clinic", addressLine: "12 Main Blvd", city: "Lahore", phone: "042 3500 1122", email: "a@b.pk" })).toEqual([]);
    expect(listMissing(["address", "city", "email"])).toBe("address, city and email");
    expect(listMissing(["phone"])).toBe("phone number");
  });
  it("normalises websites", () => {
    expect(normalizeWebsite("greenpaws.pk")).toBe("https://greenpaws.pk");
    expect(normalizeWebsite("http://x.pk")).toBe("http://x.pk");
    expect(normalizeWebsite("  ")).toBe("");
  });
  it("prints the header lines without repeating the city or the same number twice", () => {
    expect(clinicAddress({ name: "C", addressLine: "45 Mall Road, Lahore", city: "Lahore" })).toBe("45 Mall Road, Lahore");
    expect(clinicHeaderLines({ name: "C", addressLine: "12 Main Blvd", city: "Lahore", phone: "042 111 2233", whatsapp: "042-111-2233", email: "a@b.pk", website: "https://b.pk/", registrationNo: "PVMC-1" })).toEqual([
      "12 Main Blvd, Lahore",
      "Tel 042 111 2233",
      "a@b.pk  |  b.pk",
      "Reg. No. PVMC-1",
    ]);
    expect(clinicHeaderLines({ name: "C" })).toEqual([]);
  });
  it("maps database rows and pre-fills the form with the sign-in email", () => {
    const p = clinicFromRow({ name: "My Clinic", phone: null, city: " Lahore ", registration_no: "" });
    expect(p).toEqual({ name: "My Clinic", city: "Lahore", addressLine: undefined, phone: undefined, whatsapp: undefined, email: undefined, hours: undefined, website: undefined, registrationNo: undefined });
    expect(profileToValues(p, "vet@clinic.pk").email).toBe("vet@clinic.pk");
  });
});

// ------------------------------------------------------------------ the report itself
const pet = (over: Partial<Pet> = {}): Pet => ({ id: PET, name: "Oreo", species: "dog", allergies: [], ownerLinked: false, ...over });
const visit = (over: Partial<Visit>): Visit => ({ id: id(), petId: PET, clinicId: CLINIC_ID, status: "done", createdAt: "2026-12-13T05:00:00Z", ...over });
const med = (visitId: string): CareItem => ({
  id: id(), petId: PET, visitId, type: "medicine", title: "Amoxicillin", dose: "250 mg", provenance: "clinic_verified", active: true, remind: true,
  rule: { kind: "scheduled", times: ["08:00", "20:00"], startDate: "2026-12-13", durationDays: 7 },
});
const vaccine = (visitId: string): HealthEntry => ({ id: id(), petId: PET, visitId, kind: "vaccine", title: "Rabies", occurredOn: "2026-12-13", dueOn: "2027-12-13", provenance: "clinic_verified" });
const CLINIC = { name: "Green Paws Clinic", addressLine: "12 Main Boulevard, Gulberg III", city: "Lahore", phone: "+92 42 3500 1122", email: "hello@greenpaws.pk", registrationNo: "PVMC-12345" };

function sampleVisit() {
  return visit({
    reason: "Ear check",
    examinedByName: "Dr. Salim",
    soap: { subjective: "Head shaking for 3 days", objective: "Red ear canal", assessment: "Otitis externa", plan: "Ear drops twice a day. Recheck in 10 days." },
    summary: { whatHappened: { en: "Ear infection." }, homeCare: ["Keep the ear dry", "Recheck in 10 days", "Come back if it gets worse"], careItemIds: [], nextVisitOn: "2026-12-23", savedAt: "2026-12-13T11:30:00Z" },
  });
}

describe("visit report", () => {
  it("uses the clinic's real details, plain headings, the exact age and one follow-up date", () => {
    const v = sampleVisit();
    const m = buildSoapPdfModel({
      audience: "clinic", clinic: CLINIC, visitNumber: 3,
      pet: pet({ birthDate: "2025-09-11", sex: "male", ownerName: "Ayesha", ownerPhone: "0300 1234567" }),
      visit: v, care: [med(v.id)], vaccines: [vaccine(v.id)],
    });
    expect(m.title).toBe(REPORT_TITLE);
    expect(m.clinicName).toBe("Green Paws Clinic");
    expect(m.clinicLines).toEqual(["12 Main Boulevard, Gulberg III, Lahore", "Tel +92 42 3500 1122", "hello@greenpaws.pk", "Reg. No. PVMC-12345"]);
    expect(m.soap.map((s) => s.label)).toEqual(NOTE_SECTIONS.map((s) => s.label));
    expect(m.soap.find((s) => s.label === "Treatment Plan")?.text).toBe("Ear drops twice a day.");
    expect(m.homeCare).toEqual(["Keep the ear dry", "Come back if it gets worse"]);
    expect(m.pet).toContainEqual(["Age", "1 year, 3 months, 2 days"]);
    expect(m.visitDate).toMatch(/^13 December 2026, \d{1,2}:\d{2} (am|pm)$/);
    expect(m.followUp).toBe("Wed, 23 December 2026");
    expect(m.vaccines).toEqual([{ name: "Rabies", due: "13 December 2027" }]);
    expect(JSON.stringify(m)).not.toMatch(/SOAP|Subjective|Objective|About /);

    const bytes = renderSoapPdf(m).output();
    expect(bytes.startsWith("%PDF")).toBe(true);
    for (const t of ["VETERINARY VISIT SUMMARY & PRESCRIPTION", "Green Paws Clinic", "12 Main Boulevard, Gulberg III, Lahore", "hello@greenpaws.pk", "Reg. No. PVMC-12345", "History / Symptoms", "Treatment Plan", "Wed, 23 December 2026"]) {
      expect(bytes, t).toContain(t);
    }
    expect(bytes).not.toContain("SOAP");
    expect(bytes).not.toContain("Veterinary clinic");
    // The follow-up date is printed once.
    expect(bytes.split("23 December 2026").length - 1).toBe(1);
  });

  it("says Not recorded for a pet without a birth date or sex, and marks an estimate", () => {
    const v = sampleVisit();
    const bare = buildSoapPdfModel({ audience: "clinic", clinic: CLINIC, pet: pet(), visit: v, care: [], vaccines: [] });
    expect(bare.pet).toContainEqual(["Age", "Not recorded"]);
    expect(bare.pet).toContainEqual(["Sex", "Not recorded"]);
    const est = buildSoapPdfModel({ audience: "clinic", clinic: CLINIC, pet: pet({ birthDate: "2025-12-13", dobIsApprox: true }), visit: v, care: [], vaccines: [] });
    expect(est.pet).toContainEqual(["Age", "1 year (estimated)"]);
  });

  it("builds the printable page the same way", () => {
    const v = sampleVisit();
    const doc = buildVisitDocument({ audience: "clinic", clinic: CLINIC, pet: pet({ birthDate: "2025-09-11" }), visit: v, care: [med(v.id)], vaccines: [vaccine(v.id)], visitNumber: 3 });
    for (const t of ["Veterinary Visit Summary &amp; Prescription", "12 Main Boulevard, Gulberg III, Lahore", "Reg. No. PVMC-12345", "History / Symptoms", "Examination Findings", "Diagnosis / Assessment", "Treatment Plan", "1 year, 3 months, 2 days", "Next dose due"]) {
      expect(doc.html, t).toContain(t);
    }
    expect(doc.html).not.toMatch(/SOAP|Veterinary clinic|About \d/);
    expect(doc.html.split("23 December 2026").length - 1).toBe(1);
    expect(doc.html).not.toContain("Recheck in 10 days");
    expect(doc.html).toContain("Come back if it gets worse");
  });
});
