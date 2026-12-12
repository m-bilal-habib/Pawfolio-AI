// Owner app: suggested times, clinical notes and visit numbers, contact checks, and the visit report PDF model.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildVisitPdfModel, contactFromRow, pdfRxRow, phoneOk, soapOf, suggestionOf, validateOwnerContact, visitNumbers, visitPdfHtml,
} from "../../mobile/src/visitDetails.ts";

const NOW = Date.parse("2026-12-12T09:00:00Z");

describe("suggestionOf", () => {
  it("returns the clinic's time and note for a pending request", () => {
    const s = suggestionOf({ status: "requested", suggested_for: "2026-12-14T10:30:00Z", decision_reason: "  Dr. Ali is free then " }, NOW);
    assert.deepEqual(s, { iso: "2026-12-14T10:30:00Z", note: "Dr. Ali is free then", expired: false });
  });
  it("marks a time in the past as expired", () => {
    assert.equal(suggestionOf({ status: "requested", suggested_for: "2026-12-11T10:00:00Z" }, NOW)?.expired, true);
  });
  it("ignores confirmed visits, missing times, blank notes and bad dates", () => {
    assert.equal(suggestionOf({ status: "confirmed", suggested_for: "2026-12-14T10:30:00Z" }, NOW), undefined);
    assert.equal(suggestionOf({ status: "requested", suggested_for: null }, NOW), undefined);
    assert.equal(suggestionOf({ status: "requested", suggested_for: "not a date" }, NOW), undefined);
    assert.equal(suggestionOf({ status: "requested", suggested_for: "2026-12-14T10:30:00Z", decision_reason: "  " }, NOW)?.note, undefined);
    assert.equal(suggestionOf(null, NOW), undefined);
  });
});

describe("soapOf", () => {
  it("keeps the four parts and drops anything else", () => {
    assert.deepEqual(soapOf({ subjective: "Itchy", objective: "", assessment: "Dermatitis", plan: "Cream", extra: 1 }), {
      subjective: "Itchy", objective: "", assessment: "Dermatitis", plan: "Cream",
    });
  });
  it("returns undefined for empty or malformed notes", () => {
    assert.equal(soapOf(null), undefined);
    assert.equal(soapOf("text"), undefined);
    assert.equal(soapOf({ subjective: " ", assessment: 5 }), undefined);
  });
});

describe("visitNumbers", () => {
  it("numbers finished visits oldest first, same day by clock time", () => {
    const n = visitNumbers([
      { id: "c", status: "completed", dateISO: "2026-12-01", time: "4:00 PM" },
      { id: "a", status: "completed", dateISO: "2026-11-02", time: "10:00 AM" },
      { id: "b", status: "completed", dateISO: "2026-12-01", time: "9:30 AM" },
      { id: "x", status: "upcoming", dateISO: "2026-10-01", time: "9:00 AM" },
      { id: "y", status: "cancelled", dateISO: "2026-10-02", time: "9:00 AM" },
    ]);
    assert.deepEqual(n, { a: 1, b: 2, c: 3 });
  });
  it("is empty when there are no finished visits", () => {
    assert.deepEqual(visitNumbers([]), {});
  });
});

describe("owner contact", () => {
  it("accepts local and international numbers like the database does", () => {
    for (const p of ["0300 1234567", "+92 300 1234567", "(042) 111-222-333"]) assert.ok(phoneOk(p), p);
    for (const p of ["12ab", "123", "1234567890123456", ""]) assert.ok(!phoneOk(p), p);
  });
  it("requires a full name and a phone; WhatsApp and address are optional", () => {
    assert.deepEqual(validateOwnerContact({ name: "Ayesha Khan", phone: "0300 1234567" }), {});
    assert.deepEqual(Object.keys(validateOwnerContact({ name: "A", phone: "12" })).sort(), ["name", "phone"]);
    assert.ok(validateOwnerContact({ name: "Ayesha", phone: "0300 1234567", whatsapp: "abc" }).whatsapp);
    assert.ok(validateOwnerContact({ name: "Ayesha", phone: "0300 1234567", address: "x".repeat(201) }).address);
  });
  it("reads the profiles row, with confirmed only after a save", () => {
    assert.equal(contactFromRow(null).confirmed, false);
    const c = contactFromRow({ display_name: "Ayesha", phone: "0300", whatsapp: null, address: null, contact_confirmed_at: "2026-12-12" });
    assert.deepEqual(c, { name: "Ayesha", phone: "0300", whatsapp: "", address: "", confirmed: true });
  });
});

describe("visit report PDF model", () => {
  const med = { name: "Amoxicillin", dose: "250 mg", frequency: "Twice daily", duration: "7 days", times: ["8:00 AM", "8:00 PM"] };
  const clinic = { name: "Green Paws Clinic", addressLine: "12 Main Boulevard, Gulberg III", city: "Lahore", phone: "042 3500 1122", email: "hello@greenpaws.pk", registrationNo: "PVMC-12345" };
  it("fills the four prescription columns in plain words", () => {
    assert.deepEqual(pdfRxRow(med), ["Amoxicillin", "250 mg", "2", "7"]);
    assert.deepEqual(pdfRxRow({ ...med, times: [], frequency: "BD" }), ["Amoxicillin", "250 mg", "Twice a day", "7"]);
    assert.deepEqual(pdfRxRow({ name: "", dose: "", frequency: "", duration: "", times: [] }), ["Medicine", "As directed", "As directed", "Until finished"]);
  });
  it("builds the owner copy: clinic details, plain headings, exact age, one follow-up date", () => {
    const m = buildVisitPdfModel({
      visit: {
        reason: "Skin check", dateISO: "2026-12-13", time: "11:00 AM", examinedBy: "Dr. Salim",
        soap: { subjective: "Itchy", objective: "Red skin", assessment: "Dermatitis", plan: "Cream twice a day. Recheck in 10 days." },
        summary: { headline: "Mild dermatitis", whatHappened: ["Mild dermatitis", "Skin checked"], medicines: [med], homeCare: [{ text: "Keep dry" }, { text: "Recheck in 10 days" }], nextVisit: { dateISO: "2026-12-23", reason: "Follow-up" } },
      },
      visitNumber: 3,
      clinic,
      pet: { name: "Bruno <3", species: "Dog", breed: "Lab", sex: "Male", weightKg: 21, allergies: ["Chicken"], birthISO: "2025-09-11" },
      owner: { name: "Ayesha", phone: "0300 1234567", whatsapp: "0300 1234567" },
      vaccinesDue: [{ name: "Rabies", dueISO: "2027-01-05" }],
    });
    assert.equal(m.fileName, "bruno-3-visit-3-2026-12-13.pdf");
    assert.equal(m.title, "Veterinary Visit Summary & Prescription");
    assert.equal(m.clinic, "Green Paws Clinic");
    assert.deepEqual(m.clinicLines, ["12 Main Boulevard, Gulberg III, Lahore", "Tel 042 3500 1122", "hello@greenpaws.pk", "Reg. No. PVMC-12345"]);
    assert.equal(m.dateLabel, "13 December 2026, 11:00 am");
    assert.equal(m.pet.age, "1 year, 3 months, 2 days");
    assert.equal(m.examinedBy, "Dr. Salim");
    assert.equal(m.owner.whatsapp, undefined, "same as phone, not repeated");
    assert.deepEqual(m.notes.map((n) => n.label), ["History / Symptoms", "Examination Findings", "Diagnosis / Assessment", "Treatment Plan"]);
    assert.equal(m.notes[3].text, "Cream twice a day.", "the follow-up is not repeated in the plan");
    assert.deepEqual(m.homeCare, ["Keep dry"], "nor in home care");
    assert.deepEqual(m.summary, ["Mild dermatitis", "Skin checked"]);
    assert.deepEqual(m.prescriptions, [["Amoxicillin", "250 mg", "2", "7"]]);
    assert.equal(m.followUp, "Wed, 23 December 2026");
    assert.deepEqual(m.vaccinesDue, ["Rabies: next dose due 5 January 2027"]);
    const html = visitPdfHtml(m);
    assert.match(html, /Veterinary Visit Summary &amp; Prescription/);
    assert.match(html, /12 Main Boulevard, Gulberg III, Lahore/);
    assert.match(html, /Visit #3/);
    assert.match(html, /Examined by:<\/b> Dr\. Salim/);
    assert.match(html, /<th>Medicine Name<\/th><th>Dose per Time<\/th><th>Doses per Day<\/th><th>Duration \(Days\)<\/th>/);
    assert.match(html, /Bruno &lt;3/, "text is escaped");
    assert.doesNotMatch(html, /Bruno <3/);
    assert.doesNotMatch(html, /SOAP|Subjective|Objective/);
    assert.equal(html.split("23 December 2026").length - 1, 1, "the follow-up date is printed once");
  });
  it("works for a visit with no summary, notes, doctor or birth date", () => {
    const m = buildVisitPdfModel({
      visit: { reason: "Walk-in", dateISO: "2026-12-10", time: "" },
      clinic: { name: "My Clinic" },
      pet: { name: "Mimi", species: "Cat", breed: "", sex: "", weightKg: 0, allergies: [], birthISO: "" },
      owner: { name: "", phone: "" },
      vaccinesDue: [],
    });
    assert.deepEqual([m.prescriptions, m.summary, m.notes, m.examinedBy, m.followUp, m.clinicLines], [[], [], [], undefined, undefined, []]);
    assert.equal(m.pet.age, "Not recorded");
    assert.equal(m.pet.details, "Cat · Sex not recorded");
    assert.equal(m.dateLabel, "10 December 2026");
    const html = visitPdfHtml(m);
    assert.doesNotMatch(html, /Examined by/);
    assert.match(html, /Not recorded/);
  });
  it("marks a birth date the clinic estimated", () => {
    const m = buildVisitPdfModel({
      visit: { reason: "Check", dateISO: "2026-12-13", time: "" },
      clinic: { name: "My Clinic" },
      pet: { name: "Mimi", species: "Cat", breed: "", sex: "Female", weightKg: 4, allergies: [], birthISO: "2023-12-13", dobIsApprox: true },
      owner: { name: "", phone: "" },
      vaccinesDue: [],
    });
    assert.equal(m.pet.age, "3 years (estimated)");
  });
});
