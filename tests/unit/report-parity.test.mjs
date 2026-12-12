// The clinic app and the owner app are built separately, so the visit-report rules live in two files:
// clinic-app/src/shared/{clinical-notes,profile/age,clinic-profile}.ts and mobile/src/report.ts.
// This test feeds both the same inputs so the two copies cannot drift apart.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as clinicNotes from "../../clinic-app/src/shared/clinical-notes.ts";
import * as clinicAge from "../../clinic-app/src/shared/profile/age.ts";
import * as clinicProfile from "../../clinic-app/src/shared/clinic-profile.ts";
import * as owner from "../../mobile/src/report.ts";

const sameFor = (name, a, b, inputs) => {
  for (const args of inputs) assert.deepEqual(b(...args), a(...args), `${name}(${JSON.stringify(args)})`);
};

describe("owner and clinic report rules match", () => {
  it("title and note headings", () => {
    assert.equal(owner.REPORT_TITLE, clinicNotes.REPORT_TITLE);
    assert.deepEqual(owner.NOTE_SECTIONS, clinicNotes.NOTE_SECTIONS);
  });

  it("exact age", () => {
    const days = ["2026-12-13", "2025-02-28", "2028-02-29", "2026-03-01", "2026-01-05"];
    const births = [undefined, "", "bad", "2024-02-29", "2026-01-31", "2025-09-11", "2025-12-20", "2027-01-01", "2026-12-13"];
    const inputs = days.flatMap((d) => births.flatMap((b) => [[b, d], [b, d, true]]));
    sameFor("exactAge", clinicAge.exactAge, owner.exactAge, inputs.map(([b, d]) => [b, d]));
    sameFor("ageText", clinicAge.ageText, owner.ageText, inputs);
  });

  it("follow-up dedupe", () => {
    const sentences = [
      "Recheck in 10 days.", "Return in 7 days for suture removal.", "Come back if it gets worse.", "Follow-up on 20 December 2026.",
      "Keep the ear dry.", "Revisit after 2 weeks", "Recheck ear in 10 days", "", "Please return to the clinic in one week.",
    ];
    sameFor("isFollowUpOnly", clinicNotes.isFollowUpOnly, owner.isFollowUpOnly, sentences.map((s) => [s]));
    sameFor("dropFollowUpRepeats", clinicNotes.dropFollowUpRepeats, owner.dropFollowUpRepeats, [[sentences, true], [sentences, false], [[], true]]);
    const plans = ["Meloxicam for 5 days, rest. Recheck in a week.", "Ear drops twice a day.\nFollow-up on 20 December 2026.", "", "Return in 7 days for suture removal."];
    sameFor("stripFollowUpSentences", clinicNotes.stripFollowUpSentences, owner.stripFollowUpSentences, plans.flatMap((p) => [[p, true], [p, false]]));
  });

  it("plain prescription words", () => {
    const codes = ["BD", "bid", " TDS ", "qid", "SOS", "PRN", "OD", "after food", "", undefined, null];
    sameFor("plainFrequency", clinicNotes.plainFrequency, owner.plainFrequency, codes.map((c) => [c]));
  });

  it("clinic header lines", () => {
    const clinics = [
      { name: "C" },
      { name: "C", addressLine: "45 Mall Road, Lahore", city: "Lahore" },
      { name: "C", addressLine: "12 Main Blvd", city: "Lahore", phone: "042 111 2233", whatsapp: "042-111-2233", email: "a@b.pk", website: "https://b.pk/", registrationNo: "PVMC-1" },
      { name: "C", phone: "042 111 2233", whatsapp: "0300 1234567", hours: "9 to 5" },
      { name: "C", city: "Karachi", website: "http://www.x.pk/clinic" },
    ];
    sameFor("clinicAddress", clinicProfile.clinicAddress, owner.clinicAddress, clinics.map((c) => [c]));
    sameFor("clinicHeaderLines", clinicProfile.clinicHeaderLines, owner.clinicHeaderLines, clinics.map((c) => [c]));
  });

  it("report dates", () => {
    assert.equal(owner.formatReportDay("2026-12-23"), "23 December 2026");
    assert.equal(owner.formatReportDay("2026-12-23", true), "Wed, 23 December 2026");
  });
});
