import { afterEach, describe, expect, it, vi } from "vitest";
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
  profileUpdateArgs,
} from "./clinic-profile";
import { dropFollowUpRepeats, frequencyCodeWords, isFollowUpOnly, plainFrequency, REPORT_TITLE, stripFollowUpSentences } from "./clinical-notes";
import { ageText, exactAge } from "./profile";
import type { CareItem, HealthEntry, Pet, Visit } from "./schemas";
import { buildVisitReportFor, reportInputOf, visitReportPage } from "./visit-document";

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
  it("never shows an age from an estimated birth date", () => {
    expect(ageText("2025-09-11", "2026-12-13", true)).toBe("Not recorded");
    expect(ageText("2026-12-01", "2026-12-13", true)).toBe("Not recorded");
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
    // Updating always sends the letterhead fields, so clearing them works.
    expect(profileUpdateArgs("c1", { ...r.data, tagline: "", clinicCode: "VC-1" })).toMatchObject({ p_clinic: "c1", p_tagline: "", p_clinic_code: "VC-1" });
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
    const r = checkClinicProfile({ ...good, hours: "x".repeat(121), registrationNo: "y".repeat(61), tagline: "t".repeat(121), clinicCode: "c".repeat(41) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["clinicCode", "hours", "registrationNo", "tagline"]);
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
    expect(clinicAddress({ addressLine: "45 Mall Road, Lahore", city: "Lahore" })).toBe("45 Mall Road, Lahore");
    expect(clinicHeaderLines({ name: "C", addressLine: "12 Main Blvd", city: "Lahore", phone: "042 111 2233", whatsapp: "042-111-2233", email: "a@b.pk", website: "https://b.pk/", registrationNo: "PVMC-1" })).toEqual([
      "12 Main Blvd, Lahore",
      "Tel 042 111 2233",
      "a@b.pk  |  b.pk",
      "PVMC Reg. # PVMC-1",
    ]);
    expect(clinicHeaderLines({ name: "C" })).toEqual([]);
  });
  it("maps database rows and pre-fills the form with the sign-in email", () => {
    const p = clinicFromRow({ name: "My Clinic", phone: null, city: " Lahore ", registration_no: "", tagline: " Pet care ", clinic_code: null, report_urdu: null });
    expect(p).toEqual({
      name: "My Clinic", city: "Lahore", addressLine: undefined, phone: undefined, whatsapp: undefined, email: undefined, hours: undefined,
      website: undefined, registrationNo: undefined, tagline: "Pet care", clinicCode: undefined, reportUrdu: true,
    });
    expect(clinicFromRow({ name: "C", report_urdu: false }).reportUrdu).toBe(false);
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
  const DOCTOR = {
    id: id(), clinicId: CLINIC_ID, name: "Dr. Salim", active: true, urduName: "ڈاکٹر سلیم",
    qualifications: "D.V.M., R.V.M.P. (PVMC)", specialization: "Small Animal Medicine & Surgery", registrationNo: "RVMP-2231",
  };
  const input = (over: Record<string, unknown> = {}) => {
    const v = sampleVisit();
    return {
      clinic: { ...CLINIC, tagline: "Compassionate care", clinicCode: "VC-1024" },
      pet: pet({ species: "cat", breed: "Persian", sex: "male", neutered: false, birthDate: "2025-09-11", ownerName: "Ayesha", ownerPhone: "0300 1234567", allergies: ["Penicillin"] }),
      visit: { ...v, doctorId: DOCTOR.id },
      care: [{ ...med(v.id), route: "Oral", indication: "Ear infection" }],
      vaccines: [vaccine(v.id)],
      weights: [{ date: "2026-11-01", kg: 4.1 }, { date: "2026-12-13", kg: 4.15 }, { date: "2026-12-20", kg: 4.4 }],
      doctor: DOCTOR,
      visitNumber: 3,
      ...over,
    };
  };

  it("fills every field from the saved records, with exact age, species and breed, and the weight on the visit day", () => {
    const i = input();
    const r = buildVisitReportFor(i, new Date("2026-12-14T10:00:00"));
    const v = i.visit;
    expect(r.title).toBe(REPORT_TITLE);
    expect(r.title).toBe("Veterinary Patient Report & Visit Summary");
    expect(r.ref).toBe(v.id.replace(/-/g, "").slice(0, 8).toUpperCase());
    expect(r.clinic).toMatchObject({ name: "Green Paws Clinic", tagline: "Compassionate care", regNo: "PVMC-12345", clinicId: "VC-1024" });
    expect(r.doctor).toEqual({
      name: "Dr. Salim", urduName: "ڈاکٹر سلیم", urduDetails: undefined,
      lines: ["D.V.M., R.V.M.P. (PVMC)", "Small Animal Medicine & Surgery", "PVMC Reg. # RVMP-2231"],
    });
    expect(Object.fromEntries(r.patient.map((x) => [x.label, x.value]))).toEqual({
      "Patient Name": "Oreo",
      "Species / Breed": "Cat · Persian",
      "Sex / Age": "Male, intact / 1 year, 3 months, 2 days",
      "Body Weight": "4.15 kg",
      "Owner / Phone": "Ayesha · 0300 1234567",
    });
    expect(Object.fromEntries(r.visit.map((x) => [x.label, x.value]))).toMatchObject({ "Visit Date": "December 13, 2026", Consultant: "Dr. Salim" });
    expect(r.allergies).toEqual(["Penicillin"]);
    expect(r.reason).toBe("Head shaking for 3 days");
    expect(r.examination).toBe("Red ear canal");
    expect(r.diagnosis).toBe("Otitis externa");
    expect(r.plan).toBe("Ear drops twice a day.");
    expect(r.treatmentHeader).toEqual(["Medication / Item", "Form / Route", "Indication", "Dosage & Instructions"]);
    expect(r.treatment).toEqual([["Amoxicillin", "Oral", "Ear infection", "250 mg, twice a day, for 7 days"]]);
    expect(r.homeCare).toEqual(["Keep the ear dry", "Come back if it gets worse"]);
    expect(r.vaccines).toEqual([{ name: "Rabies", due: "Next dose December 13, 2027" }]);
    expect(r.followUp).toBe("Next visit: Wednesday, December 23, 2026.");
    expect(r.printedOn).toBe("December 14, 2026");
    expect(r.signature).toEqual({ name: "Dr. Salim", label: "Veterinarian Signature & Clinic Stamp" });
    expect(r.fileName).toBe("Oreo-visit-3-2026-12-13.pdf");
    expect(JSON.stringify(r)).not.toMatch(/SOAP|Subjective|Objective|About |estimated|\[X+\]/i);
  });

  it("says Not recorded instead of guessing, and never shows an estimated age", () => {
    const bare = buildVisitReportFor(input({ pet: pet(), weights: [], doctor: null, care: [], vaccines: [] }));
    const p = Object.fromEntries(bare.patient.map((x) => [x.label, x.value]));
    expect(p["Sex / Age"]).toBe("Not recorded");
    expect(p["Body Weight"]).toBe("Not recorded");
    expect(p["Owner / Phone"]).toBe("Not recorded");
    expect(p["Species / Breed"]).toBe("Dog");
    expect(bare.doctor).toBeUndefined();
    // Without a profile the saved name is still the consultant and signature.
    expect(bare.signature.name).toBe("Dr. Salim");
    const est = buildVisitReportFor(input({ pet: pet({ sex: "female", neutered: true, birthDate: "2025-12-13", dobIsApprox: true }) }));
    expect(est.patient.find((x) => x.label === "Sex / Age")?.value).toBe("Female, spayed / Not recorded");
  });

  it("still builds the report for a visit whose saved summary has no owner text", () => {
    const v = sampleVisit();
    const partial = { ...v, summary: { savedAt: v.summary!.savedAt } } as unknown as Visit;
    const i = reportInputOf(input({ visit: partial }) as never);
    expect(i.visit.summaryEn).toBeUndefined();
    expect(i.visit.summaryUr).toBeUndefined();
    expect(() => buildVisitReportFor(input({ visit: partial }))).not.toThrow();
  });

  it("uses only the doctor profile linked to the visit", () => {
    const other = { ...input().doctor, id: id(), name: "Dr. Other" };
    expect(reportInputOf(input({ doctor: other }) as never).doctor).toBeNull();
  });

  it("adds the Urdu summary only when one was saved and the clinic prints it", () => {
    const v = sampleVisit();
    const withUr = { ...v, summary: { ...v.summary!, whatHappened: { en: "Ear infection.", ur: "کان میں انفیکشن ہے۔" }, homeCareUr: ["کان خشک رکھیں"] } };
    const r = buildVisitReportFor(input({ visit: withUr }));
    expect(r.urdu).toEqual({ heading: "معائنے اور علاج کا اردو خلاصہ", paragraphs: ["کان میں انفیکشن ہے۔", "• کان خشک رکھیں"] });
    expect(buildVisitReportFor(input({ visit: withUr, clinic: { ...CLINIC, reportUrdu: false } })).urdu).toBeUndefined();
    expect(buildVisitReportFor(input()).urdu).toBeUndefined();
  });

  afterEach(() => vi.useRealTimers());

  it("builds the printable page from the same report, escaped and without scripts", () => {
    // The page also prints today's date; pin the clock to another day so the visit date is counted alone.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-15T09:00:00Z"));
    const r = buildVisitReportFor(input({ pet: pet({ name: "<b>Oreo</b>" }) }));
    const html = visitReportPage(r, "https://app.test/font.ttf");
    for (const t of ["Veterinary Patient Report &amp; Visit Summary", "Green Paws Clinic", "PVMC Reg. #", "VC-1024", "Clinical Assessment &amp; Findings",
      "Prescribed Treatment &amp; Care Plan", "Form / Route", "Indication", "Dosage &amp; Instructions", "Veterinarian Signature &amp; Clinic Stamp", "&lt;b&gt;Oreo&lt;/b&gt;"]) {
      expect(html, t).toContain(t);
    }
    expect(html).not.toMatch(/<script|<b>Oreo/i);
    expect(html.split("December 23, 2026").length - 1).toBe(1);
  });
});
