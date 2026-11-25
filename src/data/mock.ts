import { env } from "@/lib/env";
import { addDays, localDay } from "@/lib/dates";
import { doseKey, dosesForDay } from "@/shared/care-engine";
import type {
  CalendarEvent,
  CareItem,
  CitedAnswer,
  DoseLog,
  HealthEntry,
  Pet,
  Visit,
  WeightPoint,
} from "@/shared/schemas";
import type { DataClient, QueueRow } from "./client";

const CLINIC_ID = "clinic-1";
const nowIso = () => new Date().toISOString();
const CLINICAL = /\b(dose|dosage|how much|how many|diagnos\w*|what (disease|illness)|can i give|should i give|is it safe)\b/i;

export function createMockClient(): DataClient {
  const today = localDay();

  const pets: Pet[] = [
    { id: "pet-milo", name: "Milo", species: "dog", breed: "Labrador", sex: "male", weightKg: 24.5, allergies: ["Penicillin"] },
    { id: "pet-luna", name: "Luna", species: "cat", breed: "Persian", sex: "female", weightKg: 3.8, allergies: [] },
  ];

  const careItems: CareItem[] = [
    {
      id: "care-1", petId: "pet-milo", type: "medicine", title: "Amoxicillin", dose: "1 tablet",
      rule: { kind: "scheduled", times: ["08:00", "14:00", "20:00"], startDate: today, durationDays: 7 },
      visitId: "v-0", provenance: "clinic_verified", active: true, remind: true,
    },
    {
      id: "care-2", petId: "pet-milo", type: "instruction", title: "Ear cleaner",
      instructions: "Every other day, until finished",
      rule: { kind: "instruction" }, visitId: "v-0", provenance: "clinic_verified", active: true, remind: true,
    },
  ];

  const entries: HealthEntry[] = [
    { id: "e-1", petId: "pet-milo", kind: "vaccine", title: "Rabies", occurredOn: "2026-03-10", dueOn: addDays(today, 18), provenance: "clinic_verified" },
    { id: "e-2", petId: "pet-milo", kind: "vaccine", title: "DHPP booster", occurredOn: "2026-05-02", dueOn: "2027-05-02", provenance: "from_document" },
    { id: "e-3", petId: "pet-milo", kind: "visit", title: "Ear infection check", detail: "Left ear, antibiotics started", occurredOn: "2026-10-02", provenance: "clinic_verified", visitId: "v-0" },
    { id: "e-4", petId: "pet-milo", kind: "document", title: "Blood test report", occurredOn: "2026-10-02", provenance: "from_document" },
    { id: "e-5", petId: "pet-milo", kind: "medicine", title: "Amoxicillin", detail: "1 tablet, 3 times a day, 7 days", occurredOn: "2026-10-02", provenance: "clinic_verified", visitId: "v-0" },
  ];

  const weights: WeightPoint[] = [
    { date: "2026-03-10", kg: 22.9 },
    { date: "2026-07-14", kg: 23.8 },
    { date: "2026-10-02", kg: 24.5 },
  ];

  const visits: Visit[] = [
    {
      id: "v-0", petId: "pet-milo", clinicId: CLINIC_ID, status: "done", reason: "Ear infection",
      createdAt: "2026-10-02T09:00:00+00:00",
      summary: {
        whatHappened: {
          en: "Milo has an infection in his left ear. The vet cleaned it and started antibiotics.",
          ur: "میلو کے بائیں کان میں انفیکشن تھا۔ ڈاکٹر نے کان صاف کیا اور اینٹی بائیوٹک شروع کی۔",
        },
        homeCare: ["Give Amoxicillin as scheduled for 7 days", "Clean the ear every other day", "Keep ears dry, no baths this week"],
        careItemIds: ["care-1", "care-2"],
        nextVisitOn: addDays(today, 6),
        savedAt: "2026-10-02T09:40:00+00:00",
      },
    },
    { id: "v-1", petId: "pet-milo", clinicId: CLINIC_ID, status: "confirmed", reason: "Ear recheck", token: 7, confirmedFor: `${today}T17:30:00${env.tzOffset}`, createdAt: nowIso() },
    { id: "v-2", petId: "pet-luna", clinicId: CLINIC_ID, status: "checked_in", reason: "Vaccination", token: 6, createdAt: nowIso() },
  ];

  const logs: DoseLog[] = [];
  let seq = 100;

  const activeQueue = () =>
    visits
      .filter((v) => ["confirmed", "checked_in", "in_room"].includes(v.status))
      .sort((a, b) => (a.token ?? 0) - (b.token ?? 0));

  const petOf = (id: string) => pets.find((p) => p.id === id)!;

  return {
    listPets: async () => pets,
    getPet: async (id) => pets.find((p) => p.id === id) ?? null,

    todayDoses: async (petId, day) =>
      careItems
        .filter((c) => c.petId === petId)
        .flatMap((c) => dosesForDay(c, day))
        .map((slot) => ({ slot, log: logs.find((l) => doseKey(l) === doseKey(slot)) }))
        .sort((a, b) => a.slot.scheduledFor.localeCompare(b.slot.scheduledFor)),

    logDose: async (input) => {
      const existing = logs.find((l) => doseKey(l) === doseKey(input));
      if (existing) return existing;
      const log: DoseLog = { ...input, id: `log-${++seq}`, loggedAt: nowIso() };
      logs.push(log);
      return log;
    },

    listCareItems: async (petId) => careItems.filter((c) => c.petId === petId),

    setReminder: async (id, remind) => {
      const item = careItems.find((c) => c.id === id);
      if (item) item.remind = remind;
    },

    calendarEvents: async (petId, from, to) => {
      const out: CalendarEvent[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        for (const c of careItems.filter((x) => x.petId === petId)) {
          if (dosesForDay(c, d).length) out.push({ date: d, kind: "dose", label: c.title });
        }
      }
      for (const e of entries.filter((x) => x.petId === petId && x.dueOn && x.dueOn >= from && x.dueOn <= to)) {
        out.push({ date: e.dueOn!, kind: "vaccine", label: `${e.title} due` });
      }
      for (const v of visits.filter((x) => x.petId === petId)) {
        const day = v.confirmedFor?.slice(0, 10);
        if (day && day >= from && day <= to && v.status !== "done") out.push({ date: day, kind: "visit", label: v.reason ?? "Visit" });
        const next = v.summary?.nextVisitOn;
        if (next && next >= from && next <= to) out.push({ date: next, kind: "followup", label: "Recheck visit" });
      }
      return out;
    },

    timeline: async (petId, kinds) =>
      entries
        .filter((e) => e.petId === petId && (!kinds?.length || kinds.includes(e.kind)))
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),

    weightSeries: async () => weights,

    addEntry: async (input) => {
      const { fileName, ...rest } = input;
      const entry: HealthEntry = {
        ...rest,
        id: `e-${++seq}`,
        provenance: fileName ? "from_document" : "owner_added",
        detail: rest.detail ?? fileName,
      };
      entries.push(entry);
      return entry;
    },

    listVisits: async (petId) => visits.filter((v) => v.petId === petId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    getVisit: async (id) => visits.find((v) => v.id === id) ?? null,

    requestVisit: async (input) => {
      const visit: Visit = { id: `v-${++seq}`, clinicId: CLINIC_ID, status: "requested", createdAt: nowIso(), ...input };
      visits.push(visit);
      return visit;
    },

    myQueue: async (petId) => {
      const mine = visits.find((v) => v.petId === petId && ["requested", "confirmed", "checked_in", "in_room"].includes(v.status));
      if (!mine) return null;
      const idx = activeQueue().findIndex((v) => v.id === mine.id);
      return { visit: mine, position: idx >= 0 ? idx + 1 : undefined };
    },

    createShareLink: async (petId, ttlHours) => ({
      id: `s-${++seq}`,
      petId,
      token: crypto.randomUUID().replace(/-/g, ""),
      expiresAt: new Date(Date.now() + ttlHours * 3_600_000).toISOString(),
    }),

    ask: async (petId, question): Promise<CitedAnswer> => {
      if (CLINICAL.test(question)) {
        return { text: "I can't advise on diagnosis or doses. Please ask your clinic.", citations: [], refused: "clinical_advice" };
      }
      const words = question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
      const hits = entries
        .filter((e) => e.petId === petId)
        .filter((e) => words.some((w) => `${e.title} ${e.detail ?? ""} ${e.kind}`.toLowerCase().includes(w)))
        .slice(0, 3);
      if (!hits.length) return { text: `I couldn't find that in ${petOf(petId).name}'s records.`, citations: [] };
      return {
        text: hits
          .map((e) => `${e.title} on ${e.occurredOn}${e.dueOn ? `, next due ${e.dueOn}` : ""}.`)
          .join(" "),
        citations: hits.map((e) => ({ entryId: e.id, label: `${e.title}, ${e.occurredOn}` })),
      };
    },

    clinicQueue: async (): Promise<QueueRow[]> => {
      const q = activeQueue();
      const rows = visits
        .filter((v) => ["requested", "confirmed", "checked_in", "in_room"].includes(v.status))
        .map((visit) => ({ visit, pet: petOf(visit.petId), queuePosition: q.findIndex((x) => x.id === visit.id) + 1 || undefined }));
      return rows;
    },

    setVisitStatus: async (id, status) => {
      const v = visits.find((x) => x.id === id);
      if (!v) throw new Error("Visit not found");
      v.status = status;
      if (status === "confirmed" && !v.token) v.token = Math.max(0, ...visits.map((x) => x.token ?? 0)) + 1;
      return v;
    },
  };
}
