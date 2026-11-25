import { doseKey, dosesForDay } from "@/shared/care-engine";
import type {
  CareItem,
  DoseLog,
  HealthEntry,
  Pet,
  Visit,
  WeightPoint,
} from "@/shared/schemas";
import type { DataClient, QueueRow } from "./client";

const CLINIC_ID = "clinic-1";
const today = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");

export function createMockClient(): DataClient {
  const pets: Pet[] = [
    { id: "pet-milo", name: "Milo", species: "dog", breed: "Labrador", sex: "male", weightKg: 24.5, allergies: ["Penicillin"] },
    { id: "pet-luna", name: "Luna", species: "cat", breed: "Persian", sex: "female", weightKg: 3.8, allergies: [] },
  ];

  const careItems: CareItem[] = [
    {
      id: "care-1",
      petId: "pet-milo",
      type: "medicine",
      title: "Amoxicillin",
      dose: "1 tablet",
      rule: { kind: "scheduled", times: ["08:00", "20:00"], startDate: today(), durationDays: 7 },
      provenance: "clinic_verified",
      active: true,
    },
    {
      id: "care-2",
      petId: "pet-milo",
      type: "instruction",
      title: "Ear cleaner",
      instructions: "Until finished",
      rule: { kind: "instruction" },
      provenance: "clinic_verified",
      active: true,
    },
  ];

  const entries: HealthEntry[] = [
    { id: "e-1", petId: "pet-milo", kind: "vaccine", title: "Rabies", occurredOn: "2026-03-10", provenance: "clinic_verified" },
    { id: "e-2", petId: "pet-milo", kind: "visit", title: "Ear infection check", occurredOn: "2026-10-02", provenance: "clinic_verified" },
    { id: "e-3", petId: "pet-milo", kind: "document", title: "Blood test report", occurredOn: "2026-10-02", provenance: "from_document" },
  ];

  const weights: WeightPoint[] = [
    { date: "2026-03-10", kg: 22.9 },
    { date: "2026-07-14", kg: 23.8 },
    { date: "2026-10-02", kg: 24.5 },
  ];

  const visits: Visit[] = [
    { id: "v-1", petId: "pet-milo", clinicId: CLINIC_ID, status: "confirmed", reason: "Ear recheck", token: 7, createdAt: nowIso() },
  ];

  const logs: DoseLog[] = [];

  const queueFor = (): QueueRow[] => {
    const active = visits.filter((v) => ["confirmed", "checked_in", "in_room", "requested"].includes(v.status));
    return active.map((visit, i) => ({
      visit,
      pet: pets.find((p) => p.id === visit.petId)!,
      queuePosition: visit.status === "requested" ? undefined : i + 1,
    }));
  };

  return {
    listPets: async () => pets,
    getPet: async (id) => pets.find((p) => p.id === id) ?? null,

    todayDoses: async (petId, day) =>
      careItems
        .filter((c) => c.petId === petId)
        .flatMap((c) => dosesForDay(c, day))
        .map((slot) => ({ slot, log: logs.find((l) => doseKey(l) === doseKey(slot)) })),

    logDose: async (input) => {
      const existing = logs.find((l) => doseKey(l) === doseKey(input));
      if (existing) return existing;
      const log: DoseLog = { ...input, id: `log-${logs.length + 1}`, loggedAt: nowIso() };
      logs.push(log);
      return log;
    },

    listCareItems: async (petId) => careItems.filter((c) => c.petId === petId),

    timeline: async (petId, kinds) =>
      entries
        .filter((e) => e.petId === petId && (!kinds?.length || kinds.includes(e.kind)))
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),

    weightSeries: async () => weights,

    listVisits: async (petId) => visits.filter((v) => v.petId === petId),
    getVisit: async (id) => visits.find((v) => v.id === id) ?? null,

    requestVisit: async (input) => {
      const visit: Visit = {
        id: `v-${visits.length + 1}`,
        clinicId: CLINIC_ID,
        status: "requested",
        createdAt: nowIso(),
        ...input,
      };
      visits.push(visit);
      return visit;
    },

    clinicQueue: async () => queueFor(),

    setVisitStatus: async (id, status) => {
      const v = visits.find((x) => x.id === id);
      if (!v) throw new Error("Visit not found");
      v.status = status;
      if (status === "confirmed" && !v.token) v.token = Math.max(0, ...visits.map((x) => x.token ?? 0)) + 1;
      return v;
    },
  };
}
