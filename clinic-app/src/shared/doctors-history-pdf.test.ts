import { describe, expect, it, vi } from "vitest";
import { describeRouteError } from "@/components/RouteError";
import { clearReloadGuard, installPreloadRecovery, isChunkLoadError, lazyWithRetry, reloadOnce } from "@/lib/lazy-retry";
import { pdfSafe, renderSoapPdf } from "@/lib/soap-pdf";
import { defaultExaminer, doctorDisplayName, doctorKey, matchDoctor } from "./doctors";
import type { CareItem, Doctor, Pet, Visit } from "./schemas";
import { buildSoapPdfModel, prescriptionRow, soapFileName } from "./soap-pdf";
import { visitNumberOf, visitSequence } from "./visit-history";

const CLINIC = "11111111-1111-4111-8111-111111111111";
const PET = "22222222-2222-4222-8222-222222222222";
const id = () => crypto.randomUUID();
const doc = (name: string): Doctor => ({ id: id(), clinicId: CLINIC, name, active: true });

describe("doctor names", () => {
  it("matches the database key: titles, case and spacing do not matter", () => {
    expect(doctorKey("Dr. Salim")).toBe("salim");
    expect(doctorKey("dr salim")).toBe("salim");
    expect(doctorKey("Doctor  SALIM ")).toBe("salim");
    expect(doctorKey("Dr.")).toBeNull();
    expect(doctorKey(undefined)).toBeNull();
  });
  it("shows names with the title once", () => {
    expect(doctorDisplayName("salim")).toBe("Dr. Salim");
    expect(doctorDisplayName("Dr. Ali Khan")).toBe("Dr. Ali Khan");
  });
  it("matches what the scribe heard to a registered doctor, allowing a small slip", () => {
    const salim = doc("Dr. Salim"), ali = doc("Dr. Ali");
    expect(matchDoctor("doctor salim", [salim, ali])?.id).toBe(salim.id);
    expect(matchDoctor("Dr. Saleem", [salim, ali])?.id).toBe(salim.id);
    expect(matchDoctor("Dr. Ahmed", [salim, ali])).toBeUndefined();
    expect(matchDoctor("", [salim])).toBeUndefined();
  });
  it("never guesses between two close names", () => {
    expect(matchDoctor("Dr. Ali", [doc("Dr. Alia"), doc("Dr. Alii")])).toBeUndefined();
  });
});

describe("who examined the pet (default choice on save)", () => {
  const salim = doc("Dr. Salim"), ali = doc("Dr. Ali");
  it("prefers the doctor named in the recording", () => {
    expect(defaultExaminer({ heard: "Dr Ali", doctors: [salim, ali], onDutyId: salim.id })).toEqual({ kind: "doctor", id: ali.id });
  });
  it("registers a new doctor heard in the recording", () => {
    expect(defaultExaminer({ heard: "Dr. Nadia", doctors: [salim], onDutyId: salim.id })).toEqual({ kind: "new", name: "Dr. Nadia" });
  });
  it("falls back to the session's doctor, then the doctor on duty, then none", () => {
    expect(defaultExaminer({ doctors: [salim, ali], sessionDoctorId: ali.id, onDutyId: salim.id })).toEqual({ kind: "doctor", id: ali.id });
    expect(defaultExaminer({ doctors: [salim, ali], onDutyId: salim.id })).toEqual({ kind: "doctor", id: salim.id });
    expect(defaultExaminer({ doctors: [], onDutyId: "gone" })).toEqual({ kind: "none" });
  });
});

const visit = (over: Partial<Visit>): Visit => ({ id: id(), petId: PET, clinicId: CLINIC, status: "done", createdAt: "2026-12-01T05:00:00Z", ...over });

describe("visit sequence", () => {
  it("numbers completed visits #1, #2 ... in the order they happened", () => {
    const a = visit({ createdAt: "2026-11-01T05:00:00Z" });
    const b = visit({ createdAt: "2026-12-01T05:00:00Z" });
    const c = visit({ createdAt: "2026-12-01T09:00:00Z" });
    const req = visit({ status: "requested", createdAt: "2026-10-01T05:00:00Z" });
    const seq = visitSequence([c, req, b, a]);
    expect(seq.map((x) => [x.visit.id, x.number])).toEqual([[a.id, 1], [b.id, 2], [c.id, 3]]);
    expect(visitNumberOf([c, b, a], c.id)).toBe(3);
    expect(visitNumberOf([c, req], req.id)).toBeUndefined();
    expect(visitSequence([])).toEqual([]);
  });
});

const pet = (over: Partial<Pet> = {}): Pet => ({ id: PET, name: "Oreo", species: "dog", allergies: [], ownerLinked: false, ...over });
const med = (over: Partial<CareItem>): CareItem => ({
  id: id(), petId: PET, type: "medicine", title: "Amoxicillin", provenance: "clinic_verified", active: true, remind: true,
  rule: { kind: "scheduled", times: ["08:00", "20:00"], startDate: "2026-12-10", durationDays: 7 }, ...over,
});

describe("visit report PDF", () => {
  it("fills the four prescription columns", () => {
    expect(prescriptionRow(med({ dose: "250 mg" }))).toEqual(["Amoxicillin", "250 mg", "2", "7"]);
    expect(prescriptionRow(med({ rule: { kind: "as_needed" } }))).toEqual(["Amoxicillin", "-", "Only when needed", "-"]);
    expect(prescriptionRow(med({ rule: { kind: "instruction" }, instructions: "BD" }))).toEqual(["Amoxicillin", "-", "Twice a day", "-"]);
    expect(prescriptionRow(med({ rule: { kind: "instruction" }, instructions: "Give until finished" }))).toEqual(["Amoxicillin", "-", "As directed", "Until finished"]);
  });
  it("names the file safely", () => {
    expect(soapFileName("Oreo / Jr", "2026-12-12", 3)).toBe("Oreo-Jr-visit-3-2026-12-12.pdf");
    expect(soapFileName("***", "2026-12-12")).toBe("pet-visit-2026-12-12.pdf");
  });

  it("builds and draws a full record: doctor, owner contact, clinical notes, prescriptions", () => {
    const v = visit({
      reason: "Skin check", examinedByName: "Dr. Salim",
      soap: { subjective: "Itchy for a week", objective: "Red patches", assessment: "Allergic dermatitis", plan: "Cream and recheck" },
      summary: { whatHappened: { en: "Skin allergy." }, homeCare: ["Keep dry"], careItemIds: [], nextVisitOn: "2026-12-24", savedAt: "2026-12-10T06:00:00Z" },
    });
    const m = buildSoapPdfModel({
      audience: "clinic", clinic: { name: "My Clinic", phone: "042 111 2233" }, visitNumber: 2,
      pet: pet({ ownerName: "Ayesha", ownerPhone: "0300 1234567", ownerWhatsapp: "0321 7654321", weightKg: 21, allergies: ["Chicken"] }),
      visit: v, care: [med({ dose: "250 mg", visitId: v.id })], vaccines: [],
    });
    expect(m.examinedBy).toBe("Dr. Salim");
    expect(m.owner).toEqual([["Owner", "Ayesha"], ["Phone", "0300 1234567"], ["WhatsApp", "0321 7654321"]]);
    expect(m.prescriptionHeader).toEqual(["Medicine Name", "Dose per Time", "Doses per Day", "Duration (Days)"]);
    expect(m.prescriptions).toEqual([["Amoxicillin", "250 mg", "2", "7"]]);
    expect(m.soap.map((s) => s.label)).toEqual(["History / Symptoms", "Examination Findings", "Diagnosis / Assessment", "Treatment Plan"]);

    const bytes = renderSoapPdf(m).output();
    expect(bytes.startsWith("%PDF")).toBe(true);
    // PDF strings escape parentheses, so the label is stored as Duration \(Days\).
    for (const t of ["Dr. Salim", "Medicine Name", "Doses per Day", "Duration \\(Days\\)", "Amoxicillin", "Visit #2", "Allergic dermatitis"]) {
      expect(bytes, t).toContain(t);
    }
  });

  it("handles a brand-new pet with a bare visit (no summary, notes, owner or doctor)", () => {
    const m = buildSoapPdfModel({ audience: "owner", clinic: { name: "My Clinic" }, pet: pet(), visit: visit({}), care: [], vaccines: [] });
    expect(m.soap).toEqual([]);
    expect(m.prescriptions).toEqual([]);
    expect(m.owner).toEqual([]);
    expect(m.examinedBy).toBeUndefined();
    expect(renderSoapPdf(m).output().startsWith("%PDF")).toBe(true);
  });

  it("replaces characters the PDF font cannot draw instead of failing", () => {
    expect(pdfSafe("Dr. Salim — “ok” · 5")).not.toMatch(/[—“”]/);
    expect(pdfSafe(null)).toBe("");
    expect(pdfSafe("کتا")).not.toMatch(/[؀-ۿ]/);
  });
});

describe("stale files after a deploy", () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  it("recognises the browsers' chunk errors", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: /clinic-app/assets/PatientHub-x.js"))).toBe(true);
    expect(isChunkLoadError({ name: "ChunkLoadError" })).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
  it("reloads once, then not again within 10 seconds (no reload loop)", () => {
    const s = store(), reload = vi.fn();
    expect(reloadOnce(s, reload, 1_000)).toBe(true);
    expect(reloadOnce(s, reload, 5_000)).toBe(false);
    expect(reloadOnce(s, reload, 12_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
    clearReloadGuard(s);
    expect(reloadOnce(s, reload, 12_500)).toBe(true);
    expect(reloadOnce(null, reload)).toBe(false);
  });
  it("lazyWithRetry passes other errors on, and a second stale failure too", async () => {
    await expect(lazyWithRetry(() => Promise.reject(new Error("boom")), () => true)()).rejects.toThrow("boom");
    const stale = new TypeError("Failed to fetch dynamically imported module");
    await expect(lazyWithRetry(() => Promise.reject(stale), () => false)()).rejects.toBe(stale);
    await expect(lazyWithRetry(() => Promise.resolve(42), () => true)()).resolves.toBe(42);
  });
  it("installPreloadRecovery handles vite:preloadError", () => {
    let handler: ((e: Event) => void) | undefined;
    const target = { addEventListener: (_: string, h: (e: Event) => void) => void (handler = h) } as unknown as Window;
    const reloader = vi.fn(() => true);
    installPreloadRecovery(target, reloader);
    const ev = { preventDefault: vi.fn() } as unknown as Event;
    handler!(ev);
    expect(reloader).toHaveBeenCalledOnce();
    expect(ev.preventDefault).toHaveBeenCalled();
  });
  it("explains errors in plain words", () => {
    expect(describeRouteError(new TypeError("Failed to fetch dynamically imported module")).stale).toBe(true);
    expect(describeRouteError(new Error("x"))).toMatchObject({ title: "Something went wrong", stale: false });
  });
});
