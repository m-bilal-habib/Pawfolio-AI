import { env } from "@/lib/env";
import { addDays, localDay } from "@/lib/dates";
import { looksLikePhone, phoneKey } from "@/lib/phone";
import { doseKey, dosesForDay, hasEnded, ruleFromDraft } from "@/shared/care-engine";
import type {
  CalendarEvent,
  CareItem,
  CitedAnswer,
  Doctor,
  DoseLog,
  HealthEntry,
  NewPatientInput,
  PatientSnapshot,
  Pet,
  Visit,
  WeightPoint,
} from "@/shared/schemas";
import { ScribeSoapDraft, type ScribeSession } from "@/shared/scribe";
import { checkDoctorProfile, doctorDisplayName, doctorKey } from "@/shared/doctors";
import type { DataClient, QueueRow } from "./client";

const CLINIC_ID = "clinic-1";
const nowIso = () => new Date().toISOString();
const CLINICAL = /\b(dose|dosage|how much|how many|diagnos\w*|what (disease|illness)|can i give|should i give|is it safe)\b/i;

/** Demo draft for mock mode: shows flags for missing values (no duration, no dose). */
const SAMPLE_DRAFT = (): ScribeSoapDraft =>
  ScribeSoapDraft.parse({
    transcript: [
      { speaker: "vet", start_sec: 2, text: "Assalam o alaikum. Tell me what brings Milo in today." },
      { speaker: "owner", start_sec: 7, text: "He has been shaking his head and scratching his left ear for four days." },
      { speaker: "vet", start_sec: 20, text: "Left ear is red with brown discharge. Weight is 24.5 kilos. I will clean it and start Amoxicillin twice a day." },
      { speaker: "owner", start_sec: 41, text: "He is allergic to penicillin, doctor." },
      { speaker: "vet", start_sec: 46, text: "Noted. Rabies vaccine given today. Come back for a recheck after ten days." },
    ],
    patient_detection: { pet_name: "Milo", species: "dog", weight_kg: 24.5, owner_phone: "0300 1234567", is_possible_first_visit: false },
    soap: {
      subjective: "Shaking head and scratching left ear for 4 days.",
      objective: "Weight 24.5 kg. Left ear red with brown discharge.",
      assessment: "",
      plan: "Clean ear. Start Amoxicillin twice a day. Rabies vaccine given. Recheck in 10 days.",
    },
    visit_summary: {
      purpose_one_liner: "Left ear problem",
      what_happened_en: "Milo's left ear was red with discharge. The vet cleaned it and started a medicine. His rabies vaccine was given.",
      what_happened_ur: "میلو کا بایاں کان سرخ تھا اور اس میں رطوبت تھی۔ ڈاکٹر نے کان صاف کیا اور دوا شروع کی۔ ریبیز کی ویکسین بھی لگائی گئی۔",
      home_care_en: "Give the medicine twice a day. Come back in 10 days.",
      home_care_ur: "دوا دن میں دو بار دیں۔ دس دن بعد دوبارہ آئیں۔",
    },
    extracted_actions: {
      medications: [{ name: "Amoxicillin", times_per_day: 2, confidence: "medium", needs_check: true }],
      follow_up: { requested: true, raw_phrase: "recheck after ten days", in_days: 10, reason: "Ear recheck", confidence: "high" },
      vaccinations: [{ vaccine_name: "Rabies", status: "administered_today", confidence: "high" }],
      tests_ordered: [],
      allergies_or_alerts: ["Owner says Milo is allergic to penicillin"],
    },
    missing_or_unclear_fields: ["Amoxicillin: dose and duration not stated", "Rabies: next due date not stated"],
  });

export function createMockClient(): DataClient {
  const today = localDay();

  const pets: Pet[] = [
    { id: "pet-milo", name: "Milo", species: "dog", breed: "Labrador", sex: "male", weightKg: 24.5, allergies: ["Penicillin"], ownerName: "Ayesha Khan", ownerPhone: "0300 1234567", ownerLinked: true },
    { id: "pet-luna", name: "Luna", species: "cat", breed: "Persian", sex: "female", weightKg: 3.8, allergies: [], ownerName: "Hamza Ali", ownerPhone: "0321 7654321", ownerLinked: false },
  ];

  const careItems: CareItem[] = [
    {
      id: "care-1", petId: "pet-milo", type: "medicine", title: "Amoxicillin", dose: "1 tablet",
      rule: { kind: "scheduled", times: ["08:00", "14:00", "20:00"], startDate: addDays(today, -2), durationDays: 7 },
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

  const scribeSessions: ScribeSession[] = [];
  // Demo mode only (no backend): doctor profiles kept in memory.
  const doctors: Doctor[] = [];
  const logs: DoseLog[] = [];
  let seq = 100;
  // Seed two past days of dose history (one skipped) so adherence has data.
  for (const d of [addDays(today, -2), addDays(today, -1)]) {
    dosesForDay(careItems[0], d).forEach((s, i) => {
      logs.push({ id: `log-seed-${d}-${i}`, careItemId: s.careItemId, scheduledFor: s.scheduledFor, status: d === addDays(today, -1) && i === 1 ? "skipped" : "given", loggedBy: "Ayesha", loggedAt: s.scheduledFor });
    });
  }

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

    calendarFeedUrl: async () => null,

    createOwnPet: async (input) => {
      const pet: Pet = { id: `pet-${++seq}`, allergies: [], ownerLinked: true, ...input };
      pets.push(pet);
      return pet;
    },

    createHandoff: async () => null,

    createScribeSession: async ({ durationSec, petId, visitId, visitDate, doctorId }) => {
      const s: ScribeSession = {
        doctorId,
        examinedByName: doctors.find((d) => d.id === doctorId)?.name,
        id: `scribe-${++seq}`,
        status: "processing",
        petId,
        visitId,
        visitDate: visitDate ?? localDay(),
        durationSec,
        createdAt: nowIso(),
      };
      scribeSessions.unshift(s);
      setTimeout(() => {
        s.status = "ready";
        s.draft = SAMPLE_DRAFT();
      }, 2500);
      return { ...s };
    },
    getScribeSession: async (id) => {
      const s = scribeSessions.find((x) => x.id === id);
      return s ? { ...s } : null;
    },
    listScribeSessions: async () => scribeSessions.map((s) => ({ ...s })),
    saveScribeEdits: async (id, edited, petId, doctorId) => {
      const s = scribeSessions.find((x) => x.id === id);
      if (!s) return;
      s.draftEdited = edited;
      if (doctorId !== undefined) {
        s.doctorId = doctorId ?? undefined;
        s.examinedByName = doctors.find((d) => d.id === doctorId)?.name;
      }
      if (petId !== undefined) s.petId = petId ?? undefined;
    },
    patientProfile: async (petId) => {
      const p = pets.find((x) => x.id === petId);
      if (!p) return null;
      const mine = entries.filter((e) => e.petId === petId);
      const myVisits = visits.filter((v) => v.petId === petId && v.status === "done");
      return {
        pet: { ...p },
        weights: [...weights],
        timeline: [...mine].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
        vaccines: mine.filter((e) => e.kind === "vaccine"),
        care: careItems.filter((c) => c.petId === petId),
        adherence: { expected: 14, given: 10 },
        nextVisit: myVisits.find((v) => v.summary?.nextVisitOn)?.summary?.nextVisitOn ? { on: myVisits.find((v) => v.summary?.nextVisitOn)!.summary!.nextVisitOn!, reason: "Follow-up" } : undefined,
        visits: myVisits,
        tests: [],
      };
    },
    recordingUrl: async () => null,
    documentUrl: async () => null,
    uploadClinicReport: async () => {
      throw new Error("Uploading needs the Pawfolio backend.");
    },
    updatePet: async (petId, patch) => {
      const p = pets.find((x) => x.id === petId);
      if (!p) throw new Error("Pet not found");
      const { allergiesReviewed, ...rest } = patch;
      for (const [k, v] of Object.entries(rest)) {
        if (v !== undefined) (p as Record<string, unknown>)[k] = v === null || v === "" ? undefined : v;
      }
      if (allergiesReviewed) p.allergiesReviewedAt = new Date().toISOString();
      return { ...p };
    },
    createPassport: async () => null,
    saveScribeVisit: async ({ sessionId, visitDate, plan, petId, newPet, identity }) => {
      let pid = petId;
      if (!pid && newPet) {
        const p: Pet = { id: `pet-${++seq}`, name: newPet.name, species: newPet.species, ownerName: newPet.ownerName, ownerPhone: newPet.ownerPhone, allergies: [], ownerLinked: false };
        pets.push(p);
        pid = p.id;
      }
      if (!pid) throw new Error("Choose a patient or add a new one.");
      const target = pets.find((x) => x.id === pid);
      if (target && identity) {
        target.breed ||= identity.breed;
        target.sex ||= identity.sex;
        target.birthDate ||= identity.birth_date;
        target.ownerName ||= identity.owner_name;
        target.ownerPhone ||= identity.owner_phone;
      }
      const careItemIds: string[] = [];
      for (const m of plan.medicines) {
        const id = `care-${++seq}`;
        careItems.push({ id, petId: pid, type: "medicine", title: m.name, dose: m.dose, route: m.route, indication: m.indication, instructions: m.instructions, rule: m.rule, provenance: "clinic_verified", active: true, remind: true });
        careItemIds.push(id);
        entries.push({ id: `e-${++seq}`, petId: pid, kind: "medicine", title: m.name, detail: m.detail, occurredOn: visitDate, provenance: "clinic_verified" });
      }
      for (const v of plan.vaccines) {
        entries.push({ id: `e-${++seq}`, petId: pid, kind: "vaccine", title: v.name, occurredOn: v.given_on ?? visitDate, dueOn: v.due_on, provenance: "clinic_verified" });
      }
      if (plan.weight_kg) weights.push({ date: visitDate, kg: plan.weight_kg });
      const visit: Visit = {
        id: `v-${++seq}`,
        petId: pid,
        clinicId: CLINIC_ID,
        status: "done",
        reason: plan.purpose || "Visit",
        verification: "verified",
        createdAt: nowIso(),
        summary: {
          whatHappened: { en: plan.summary.en, ur: plan.summary.ur || undefined },
          homeCare: plan.summary.home_care_en,
          homeCareUr: plan.summary.home_care_ur,
          careItemIds,
          tests: plan.test_names,
          nextVisitOn: plan.follow_up_on,
          savedAt: nowIso(),
        },
      };
      visits.push(visit);
      entries.push({ id: `e-${++seq}`, petId: pid, kind: "visit", title: visit.reason ?? "Visit", detail: plan.summary.en.slice(0, 120), occurredOn: visitDate, provenance: "clinic_verified", visitId: visit.id });
      const s = scribeSessions.find((x) => x.id === sessionId);
      if (s) {
        s.status = "saved";
        s.petId = pid;
        s.visitId = visit.id;
      }
      return visit;
    },
    verifyVisit: async (visitId) => {
      const v = visits.find((x) => x.id === visitId);
      if (!v) throw new Error("Visit not found");
      v.verification = "verified";
      return v;
    },
    listAwaitingVet: async () =>
      visits.filter((v) => v.verification === "awaiting_vet").map((v) => ({ visit: v, pet: petOf(v.petId) })),
    getScribeAudio: async () => new Blob([], { type: "audio/wav" }),
    setScribeDraft: async (id, draft) => {
      const s = scribeSessions.find((x) => x.id === id);
      if (s) {
        s.status = "ready";
        s.draft = draft;
        s.error = undefined;
      }
    },
    retryScribeSession: async (id) => {
      const s = scribeSessions.find((x) => x.id === id);
      if (s) {
        s.status = "ready";
        s.draft = SAMPLE_DRAFT();
      }
    },

    captureEntries: async () => {
      throw new Error("AI capture needs the Supabase backend.");
    },
    captureVisitDraft: async () => {
      throw new Error("AI capture needs the Supabase backend.");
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
      const mine = visits.find((v) => v.petId === petId && ["requested", "confirmed", "checked_in", "in_room", "cancelled", "no_show"].includes(v.status));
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

    clinicActivity: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const back = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
      const days = Array.from({ length: 7 }, (_, i) => back(6 - i));
      const done = visits.filter((v) => v.status === "done" && days.includes(v.createdAt.slice(0, 10)));
      return {
        days: days.map((day) => ({ day, visits: done.filter((v) => v.createdAt.slice(0, 10) === day).length })),
        vaccinations: entries.filter((e) => e.kind === "vaccine" && e.visitId && done.some((v) => v.id === e.visitId)).length,
        seenToday: done.filter((v) => v.createdAt.slice(0, 10) === today).length,
        waitingToday: visits.filter((v) => ["confirmed", "checked_in", "in_room"].includes(v.status)).length,
        patients: pets.length,
      };
    },

    clinicQueue: async (): Promise<QueueRow[]> => {
      const q = activeQueue();
      const rows = visits
        .filter((v) => ["requested", "confirmed", "checked_in", "in_room"].includes(v.status))
        .map((visit) => ({ visit, pet: petOf(visit.petId), queuePosition: q.findIndex((x) => x.id === visit.id) + 1 || undefined }));
      return rows;
    },

    searchPatients: async (q) => {
      const s = q.trim().toLowerCase();
      if (!s) return pets;
      if (looksLikePhone(s)) return pets.filter((p) => p.ownerPhone && p.ownerPhone.replace(/\D/g, "").includes(phoneKey(s)));
      return pets.filter((p) => p.name.toLowerCase().includes(s) || p.ownerName?.toLowerCase().includes(s));
    },

    recentPatients: async (limit = 12) =>
      pets
        .filter((p) => p.lastVisitOn)
        .sort((a, b) => (b.lastVisitOn ?? "").localeCompare(a.lastVisitOn ?? ""))
        .slice(0, limit),

    addPetToClinic: async () => {
      throw new Error("Adding from a share link needs the Supabase backend.");
    },

    createPatient: async (input: NewPatientInput) => {
      const pet: Pet = { id: `pet-${++seq}`, allergies: [], ownerLinked: false, ...input };
      pets.push(pet);
      return pet;
    },

    patientSnapshot: async (petId): Promise<PatientSnapshot | null> => {
      const pet = pets.find((p) => p.id === petId);
      if (!pet) return null;
      const mine = entries.filter((e) => e.petId === petId);
      const lastVisit = visits.filter((v) => v.petId === petId && v.status === "done").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      const since = lastVisit?.createdAt.slice(0, 10) ?? "";
      const points: PatientSnapshot["summary"]["points"] = [];
      if (pet.allergies.length) points.push({ text: `Allergic to ${pet.allergies.join(", ")}.` });
      const active = careItems.filter((c) => c.petId === petId && c.active);
      if (active.length) points.push({ text: `On ${active.map((c) => c.title).join(" and ")} from the last visit.`, entryId: mine.find((e) => e.kind === "medicine")?.id });
      const due = mine.filter((e) => e.kind === "vaccine" && e.dueOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))[0];
      if (due) points.push({ text: `${due.title} is next due on ${due.dueOn}.`, entryId: due.id });
      for (const e of mine.filter((x) => x.provenance === "owner_added" && x.occurredOn > since)) {
        points.push({ text: `Owner added ${e.title} on ${e.occurredOn}.`, entryId: e.id });
      }
      const upcoming = visits.find((v) => v.petId === petId && ["requested", "confirmed", "checked_in", "in_room"].includes(v.status));
      return {
        pet,
        activeCare: active.filter((c) => !hasEnded(c, localDay())),
        vaccines: mine.filter((e) => e.kind === "vaccine"),
        documents: mine.filter((e) => e.kind === "document"),
        weights,
        upcomingVisit: upcoming,
        summary: { points },
      };
    },

    previsitSummary: async (petId) => {
      const mine = entries.filter((e) => e.petId === petId && e.provenance === "owner_added");
      return { points: mine.map((e) => ({ text: `Owner added ${e.title} on ${e.occurredOn}.`, entryId: e.id })) };
    },

    saveVisit: async ({ petId, visitId, draft }) => {
      const day = localDay();
      const careItemIds: string[] = [];
      let visit = visitId ? visits.find((v) => v.id === visitId) : undefined;
      if (!visit) {
        visit = { id: `v-${++seq}`, petId, clinicId: CLINIC_ID, status: "done", createdAt: nowIso() };
        visits.push(visit);
      }
      for (const m of draft.medicines.filter((x) => x.name.trim())) {
        const id = `care-${++seq}`;
        careItems.push({
          id, petId, type: "medicine", title: m.name, dose: m.dose, route: m.route, indication: m.indication,
          rule: ruleFromDraft(m, day), visitId: visit.id, provenance: "clinic_verified", active: true, remind: true,
        });
        careItemIds.push(id);
        entries.push({ id: `e-${++seq}`, petId, kind: "medicine", title: m.name, detail: [m.dose, m.frequency, m.durationDays && `${m.durationDays} days`].filter(Boolean).join(", "), occurredOn: day, provenance: "clinic_verified", visitId: visit.id });
      }
      for (const v of draft.vaccines.filter((x) => x.name.trim())) {
        entries.push({ id: `e-${++seq}`, petId, kind: "vaccine", title: v.name, occurredOn: day, dueOn: v.dueOn, provenance: "clinic_verified", visitId: visit.id });
      }
      if (draft.weightKg) {
        weights.push({ date: day, kg: draft.weightKg });
        const pet = pets.find((p) => p.id === petId);
        if (pet) pet.weightKg = draft.weightKg;
      }
      entries.push({ id: `e-${++seq}`, petId, kind: "visit", title: visit.reason ?? "Visit", detail: draft.whatHappened.slice(0, 120), occurredOn: day, provenance: "clinic_verified", visitId: visit.id });
      visit.status = "done";
      visit.summary = {
        whatHappened: { en: draft.whatHappened },
        homeCare: draft.homeCare,
        careItemIds,
        nextVisitOn: draft.nextVisitOn,
        savedAt: nowIso(),
      };
      return visit;
    },

    followUps: async () => {
      const t = localDay();
      const horizon = addDays(t, 30);
      const petName = (id: string) => petOf(id).name;
      const rechecks = visits
        .filter((v) => v.summary?.nextVisitOn)
        .map((v) => ({ petId: v.petId, petName: petName(v.petId), date: v.summary!.nextVisitOn!, reason: v.reason ?? "Recheck" }))
        .filter((r) => r.date <= horizon)
        .sort((a, b) => a.date.localeCompare(b.date));
      const vaccinesDue = entries
        .filter((e) => e.kind === "vaccine" && e.dueOn && e.dueOn <= horizon)
        .map((e) => ({ petId: e.petId, petName: petName(e.petId), vaccine: e.title, dueOn: e.dueOn! }))
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
      const adherence = pets.flatMap((p) => {
        let expected = 0;
        let given = 0;
        for (let i = 1; i <= 7; i++) {
          for (const c of careItems.filter((x) => x.petId === p.id)) {
            for (const s of dosesForDay(c, addDays(t, -i))) {
              expected++;
              if (logs.some((l) => doseKey(l) === doseKey(s) && l.status === "given")) given++;
            }
          }
        }
        return expected ? [{ petId: p.id, petName: p.name, expected, given }] : [];
      });
      return { rechecks, vaccinesDue, adherence };
    },

    setVisitStatus: async (id, status, opts) => {
      const v = visits.find((x) => x.id === id);
      if (!v) throw new Error("Visit not found");
      if (v.status === status) return v;
      const allowed: Record<string, string[]> = {
        requested: ["confirmed", "cancelled"],
        confirmed: ["checked_in", "in_room", "cancelled", "no_show"],
        checked_in: ["in_room", "cancelled", "no_show"],
        in_room: ["done", "cancelled"],
      };
      if (!(allowed[v.status] ?? []).includes(status)) throw new Error(`Cannot change a ${v.status} visit to ${status}`);
      v.status = status;
      if (status === "confirmed") {
        if (!v.token) v.token = Math.max(0, ...visits.map((x) => x.token ?? 0)) + 1;
        v.confirmedFor = opts?.confirmedFor ?? v.confirmedFor ?? v.requestedFor;
      }
      return v;
    },

    declineVisit: async (id, reason) => {
      const v = visits.find((x) => x.id === id);
      if (!v) throw new Error("Visit not found");
      if (v.status !== "requested") throw new Error("Only a pending request can be declined");
      if (!reason.trim()) throw new Error("Please give the owner a short reason");
      v.status = "cancelled";
      v.decisionReason = reason.trim();
      return v;
    },
    suggestVisitTime: async (id, time, note) => {
      const v = visits.find((x) => x.id === id);
      if (!v) throw new Error("Visit not found");
      if (v.status !== "requested") throw new Error("Only a pending request can get a suggested time");
      v.suggestedFor = time;
      v.decisionReason = note?.trim() || undefined;
      return v;
    },

    listDoctors: async (opts) => doctors.filter((d) => opts?.includeArchived || d.active).sort((a, b) => a.name.localeCompare(b.name)),
    addDoctor: async (name) => {
      const display = doctorDisplayName(name);
      if (!doctorKey(display) || display.length > 60) throw new Error("Enter the doctor's name (2 to 60 characters)");
      const found = doctors.find((d) => doctorKey(d.name) === doctorKey(display));
      if (found) return Object.assign(found, { active: true });
      const d: Doctor = { id: `doctor-${++seq}`, clinicId: "clinic-1", name: display, active: true };
      doctors.push(d);
      return d;
    },
    setVisitDoctor: async (visitId, doctorId) => {
      const v = visits.find((x) => x.id === visitId);
      if (!v) throw new Error("Visit not found");
      v.doctorId = doctorId ?? undefined;
      v.examinedByName = doctors.find((d) => d.id === doctorId)?.name;
    },
    doctorPetIds: async (doctorId) => [...new Set(visits.filter((v) => v.doctorId === doctorId).map((v) => v.petId))],
    assignVisitDoctor: async (visitId, doctorId) => {
      const v = visits.find((x) => x.id === visitId);
      const d = doctors.find((x) => x.id === doctorId);
      if (!v) throw new Error("Visit not found");
      if (!d) throw new Error("Choose a doctor from this clinic's list.");
      v.doctorId = d.id;
      v.examinedByName = d.name;
    },
    saveDoctor: async (input) => {
      const r = checkDoctorProfile(input);
      if (!r.ok) throw new Error(Object.values(r.errors)[0]);
      const dup = doctors.find((d) => d.id !== input.id && doctorKey(d.name) === doctorKey(r.data.name));
      if (dup) throw new Error(`${r.data.name} is already on the doctor list. Edit that profile, or merge the two.`);
      const fields = {
        name: r.data.name,
        urduName: r.data.urduName || undefined,
        urduDetails: r.data.urduDetails || undefined,
        qualifications: r.data.qualifications || undefined,
        specialization: r.data.specialization || undefined,
        designation: r.data.designation || undefined,
        registrationNo: r.data.registrationNo || undefined,
      };
      if (!input.id) {
        const d: Doctor = { id: `doctor-${++seq}`, clinicId: "clinic-1", active: true, ...fields };
        doctors.push(d);
        return d;
      }
      const d = doctors.find((x) => x.id === input.id);
      if (!d) throw new Error("That doctor is not on this clinic's list.");
      Object.assign(d, fields);
      for (const v of visits) if (v.doctorId === d.id) v.examinedByName = d.name;
      return d;
    },
    mergeDoctors: async (fromId, intoId) => {
      const from = doctors.find((d) => d.id === fromId);
      const into = doctors.find((d) => d.id === intoId);
      if (!from || !into || from === into) throw new Error("Choose two different doctors from this clinic's list.");
      let n = 0;
      for (const v of visits) if (v.doctorId === fromId) { v.doctorId = intoId; v.examinedByName = into.name; n++; }
      doctors.splice(doctors.indexOf(from), 1);
      return { visits: n, sessions: 0 };
    },
    stopMedicine: async (careItemId) => {
      const item = careItems.find((x) => x.id === careItemId && x.type === "medicine");
      if (!item) throw new Error("That medicine is not on a patient of your clinic.");
      item.active = false;
      item.stoppedOn = localDay();
    },
    removeClinicRecord: async (kind, id) => {
      if (kind === "care") {
        const i = careItems.findIndex((x) => x.id === id && x.type === "medicine");
        if (i < 0) throw new Error("That record is not on a patient of your clinic.");
        careItems.splice(i, 1);
        return "removed";
      }
      const i = entries.findIndex((x) => x.id === id && ["vaccine", "weight", "medicine"].includes(x.kind));
      if (i < 0) throw new Error("That record is not on a patient of your clinic.");
      entries.splice(i, 1);
      return "removed";
    },
    deleteDoctor: async (id) => {
      const d = doctors.find((x) => x.id === id);
      if (!d) throw new Error("That doctor is not on this clinic's list.");
      if (visits.some((v) => v.doctorId === id)) {
        d.active = false;
        return "archived";
      }
      doctors.splice(doctors.indexOf(d), 1);
      return "deleted";
    },
    restoreDoctor: async (id) => {
      const d = doctors.find((x) => x.id === id);
      if (!d) throw new Error("That doctor is not on this clinic's list.");
      d.active = true;
      return d;
    },
    doctorUsage: async () => {
      const out: Record<string, { visits: number; lastVisit?: string }> = {};
      for (const v of visits) {
        if (!v.doctorId || v.status !== "done") continue;
        const day = v.createdAt.slice(0, 10);
        const u = (out[v.doctorId] ??= { visits: 0 });
        u.visits++;
        if (!u.lastVisit || day > u.lastVisit) u.lastVisit = day;
      }
      return out;
    },
    setReportUrdu: async () => {},

    preVisitInfo: async (petId) => ({
      pet: petOf(petId),
      vaccines: entries.filter((e) => e.petId === petId && e.kind === "vaccine"),
      documents: entries.filter((e) => e.petId === petId && e.kind === "document"),
      lastVisitOn: visits.filter((v) => v.petId === petId && v.status === "done").map((v) => v.createdAt.slice(0, 10)).sort().at(-1),
    }),
  };
}
