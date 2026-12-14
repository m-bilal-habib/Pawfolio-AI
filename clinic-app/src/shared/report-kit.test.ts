// The shared report kit (src/shared/report-kit, copied byte for byte into the owner app).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inflateSync } from "node:zlib";
import * as fontkitModule from "@pdf-lib/fontkit";
import { PDFDocument, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { baseDirection, visualRuns } from "./report-kit/bidi.ts";
import { code128Length, code128Values, code128Widths } from "./report-kit/code128.ts";
import { buildVisitReport, doctorName, reportNeedsUrduFont, sexText, speciesBreed, URDU_HEADING, visitRef, type ReportInput } from "./report-kit/model.ts";
import { renderVisitReportPdf } from "./report-kit/pdf.ts";
import { qrMatrix } from "./report-kit/qr.ts";
import { dosageText, formatReportDay, formatReportTime, parseBirthDate, weightOn, weightText } from "./report-kit/rules.ts";

const FONT = readFileSync(resolve(__dirname, "../../node_modules/@expo-google-fonts/noto-naskh-arabic/400Regular/NotoNaskhArabic_400Regular.ttf"));
const fontkit = ((fontkitModule as unknown as { default?: unknown }).default ?? fontkitModule) as {
  create(b: Uint8Array): { layout(t: string, f?: unknown, s?: string, l?: string, d?: string): { glyphs: { id: number }[] } };
};

describe("Code 128 barcode", () => {
  it("encodes the visit ref with start B, a mod-103 check and stop", () => {
    // "AB": start B (104), A=33, B=34; check = (104 + 33*1 + 34*2) % 103 = 102.
    expect(code128Values("AB")).toEqual([104, 33, 34, 102, 106]);
    const w = code128Widths("1D5736E9");
    // Every symbol is 11 modules, the stop is 13.
    expect(w.reduce((a, b) => a + b, 0)).toBe(11 * (8 + 2) + 13);
    expect(code128Length("1D5736E9")).toBe(11 * (8 + 2) + 13);
    expect(w.length % 2).toBe(1); // starts and ends with a bar
  });
});

describe("QR code", () => {
  it("is a square matrix with the three finder patterns", () => {
    const m = qrMatrix("1D5736E9");
    expect(m.length).toBeGreaterThanOrEqual(21);
    expect(m.every((r) => r.length === m.length)).toBe(true);
    const n = m.length;
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      expect(m[r][c] && m[r + 6][c + 6] && m[r + 3][c + 3]).toBe(true);
      expect(m[r + 1][c + 1]).toBe(false);
    }
  });
});

describe("exact date of birth only", () => {
  const today = "2026-12-13";
  it("reads full dates in the usual forms (day first for slashes)", () => {
    expect(parseBirthDate("2024-03-12", today)).toBe("2024-03-12");
    expect(parseBirthDate("12 March 2024", today)).toBe("2024-03-12");
    expect(parseBirthDate("March 12th, 2024", today)).toBe("2024-03-12");
    expect(parseBirthDate("12/03/2024", today)).toBe("2024-03-12");
  });
  it("never turns an age or a partial date into a birth date", () => {
    for (const t of ["2 years", "about 3 years old", "born in 2023", "March 2024", "6 months", "", null, undefined]) {
      expect(parseBirthDate(t, today), String(t)).toBeNull();
    }
  });
  it("refuses impossible dates", () => {
    expect(parseBirthDate("31/02/2024", today)).toBeNull();
    expect(parseBirthDate("2027-01-01", today)).toBeNull();
    expect(parseBirthDate("1975-01-01", today)).toBeNull();
  });
});

describe("report wording", () => {
  it("writes dosage in plain words from the saved rule", () => {
    expect(dosageText({ name: "A", dose: "1 ml", rule: { kind: "scheduled", times: ["08:00", "20:00"], durationDays: 7 }, instructions: "Give with food" }))
      .toBe("1 ml, twice a day, for 7 days. Give with food.");
    expect(dosageText({ name: "A", rule: { kind: "as_needed" } })).toBe("Only when needed");
    expect(dosageText({ name: "A", rule: { kind: "instruction" }, instructions: "BD" })).toBe("Twice a day");
    expect(dosageText({ name: "A" })).toBe("Not recorded");
  });
  it("formats days, times and weights the same everywhere (no Intl)", () => {
    expect(formatReportDay("2026-12-13")).toBe("December 13, 2026");
    expect(formatReportDay("2026-12-13", true)).toBe("Sunday, December 13, 2026");
    expect(formatReportTime(new Date(2026, 11, 13, 17, 43))).toBe("5:43 PM");
    expect(formatReportTime(new Date(2026, 11, 13, 0, 5))).toBe("12:05 AM");
    expect(weightText(4.15)).toBe("4.15 kg");
    expect(weightText(0)).toBeUndefined();
    expect(weightOn([{ date: "2026-12-01", kg: 4 }, { date: "2026-12-20", kg: 5 }], "2026-12-13")).toBe(4);
    expect(weightOn([{ date: "2026-12-20", kg: 5 }], "2026-12-13")).toBeUndefined();
  });
  it("names species, sex and the doctor without guessing", () => {
    expect(speciesBreed("cat", "Persian")).toBe("Cat · Persian");
    expect(speciesBreed("dog", "")).toBe("Dog");
    expect(sexText("male", true)).toBe("Male, neutered");
    expect(sexText("female", true)).toBe("Female, spayed");
    expect(sexText("male", false)).toBe("Male, intact");
    expect(sexText("male", undefined)).toBe("Male");
    expect(sexText(undefined, true)).toBe("Not recorded");
    expect(doctorName("salim")).toBe("Dr. Salim");
    expect(doctorName("Dr Salim")).toBe("Dr. Salim");
    expect(doctorName(" ")).toBeUndefined();
    expect(doctorName("Dr.")).toBeUndefined();
    expect(doctorName("Dr. Ali Khan")).toBe("Dr. Ali Khan");
    expect(visitRef("1d5736e9-0000-4000-8000-000000000000")).toBe("1D5736E9");
  });
});

describe("right-to-left text", () => {
  it("keeps Latin and numbers in reading order inside an Urdu line", () => {
    const line = "ڈی وی ایم (PVMC) 2024";
    expect(baseDirection(line)).toBe("rtl");
    const runs = visualRuns(line, "rtl");
    // Visual order, left to right: the number and the Latin run come first, the Urdu last.
    expect(runs.map((r) => r.rtl)).toContain(true);
    const latin = runs.filter((r) => !r.rtl).map((r) => r.text.trim()).filter(Boolean);
    expect(latin.join(" ")).toMatch(/2024/);
    expect(latin.join(" ")).toMatch(/PVMC/);
    expect(runs.findIndex((r) => r.text.includes("2024"))).toBeLessThan(runs.findIndex((r) => r.text.includes("PVMC")));
    expect(baseDirection("Dr. Salim")).toBe("ltr");
  });
  it("has every Urdu letter of the report in the bundled font (no empty boxes)", () => {
    const font = fontkit.create(FONT);
    const sample = `${URDU_HEADING} ڈاکٹر سلیم اختر، ٹھیک ہے۔ گھر میں آرام کریں۔ ۱۲۳ ڑ ں ے ۓ ۂ ھ ئ ؤ`;
    const run = font.layout(sample, undefined, "arab", undefined, "rtl");
    expect(run.glyphs.filter((g) => g.id === 0)).toEqual([]);
  });
});

// ------------------------------------------------------------------ the PDF
const INPUT: ReportInput = {
  clinic: { name: "GreenPaws Veterinary Clinic", tagline: "Compassionate care", addressLine: "12 Main Boulevard", city: "Lahore", phone: "0300-1234567", registrationNo: "PVMC-4471", clinicCode: "VC-1024" },
  doctor: { name: "Dr. Saleem Akhtar", urduName: "ڈاکٹر سلیم اختر", qualifications: "D.V.M." },
  pet: { name: "Oreo", species: "cat", breed: "Persian", sex: "male", neutered: false, birthDate: "2025-09-11", allergies: ["Penicillin"] },
  weightKg: 4.15,
  owner: { name: "Ayesha Khan", phone: "0321-7654321" },
  visit: {
    id: "1d5736e9-1111-4111-8111-111111111111", day: "2026-12-12", at: "2026-12-12T12:43:00Z", reason: "Sneezing",
    notes: { subjective: "Sneezing for 2 days", objective: "Mild fever", assessment: "Upper respiratory infection", plan: "Antibiotics" },
    summaryUr: "اوریو کو زکام ہے۔ دوا دن میں دو بار دیں۔", homeCare: ["Keep warm"], nextVisitOn: "2026-12-19", number: 3,
  },
  medicines: [{ name: "Amoxicillin-clavulanate (oral suspension)", dose: "1 ml", route: "Oral", indication: "Infection", rule: { kind: "scheduled", times: ["08:00", "20:00"], durationDays: 7 } }],
  vaccines: [{ name: "Rabies", dueOn: "2027-12-12" }],
  printedAt: new Date(2026, 11, 13, 9, 0),
};

/** All text the PDF draws with the standard fonts (pdf-lib writes it as hex strings in compressed content streams). */
async function pdfText(bytes: Uint8Array): Promise<{ pages: number; text: string }> {
  const doc = await PDFDocument.load(bytes);
  let text = "";
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    let raw: Uint8Array;
    try {
      raw = inflateSync(obj.contents);
    } catch {
      continue;
    }
    const src = Buffer.from(raw).toString("latin1");
    for (const m of src.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) text += Buffer.from(m[1], "hex").toString("latin1") + "\n";
  }
  return { pages: doc.getPageCount(), text };
}

describe("visit report PDF", () => {
  it("draws the full report as real text with the Urdu summary", async () => {
    const report = buildVisitReport(INPUT);
    expect(reportNeedsUrduFont(report)).toBe(true);
    const bytes = await renderVisitReportPdf(report, { urduFont: FONT });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const { pages, text } = await pdfText(bytes);
    expect(pages).toBeLessThanOrEqual(2);
    for (const t of ["GREENPAWS VETERINARY CLINIC", "VETERINARY PATIENT REPORT & VISIT SUMMARY", "Dr. Saleem Akhtar", "Oreo", "Cat · Persian", "4.15 kg",
      "1D5736E9", "December 12, 2026", "Medication / Item", "Form / Route", "Indication", "Dosage & Instructions", "Penicillin",
      "Saturday, December 19, 2026", "Veterinarian Signature & Clinic Stamp", "Printed on: December 13, 2026"]) {
      expect(text, t).toContain(t);
    }
    expect(text).not.toMatch(/SOAP|\?{2,}|\[X+\]/);
  });

  it("works without an Urdu summary and refuses to drop Urdu silently", async () => {
    const plain = buildVisitReport({ ...INPUT, doctor: null, visit: { ...INPUT.visit, summaryUr: null } });
    expect(reportNeedsUrduFont(plain)).toBe(false);
    const { pages } = await pdfText(await renderVisitReportPdf(plain));
    expect(pages).toBeGreaterThanOrEqual(1);
    await expect(renderVisitReportPdf(buildVisitReport(INPUT))).rejects.toThrow(/Urdu font/);
  });

  it("keeps long notes readable across pages with the page numbers and ref", async () => {
    const long = "The patient was examined carefully. ".repeat(600);
    const r = buildVisitReport({ ...INPUT, visit: { ...INPUT.visit, notes: { ...INPUT.visit.notes, objective: long } } });
    const { pages, text } = await pdfText(await renderVisitReportPdf(r, { urduFont: FONT }));
    expect(pages).toBeGreaterThan(2);
    expect(text).toContain(`Page 1 of ${pages}`);
    expect(text).toContain("Ref 1D5736E9");
  });
});
