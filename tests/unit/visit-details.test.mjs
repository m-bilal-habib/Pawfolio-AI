// Owner app: suggested times, clinical notes and visit numbers, and contact checks.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  contactFromRow, phoneOk, soapOf, suggestionOf, validateOwnerContact, visitNumbers,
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
