import type { DoseSlot } from "@/shared/care-engine";
import type { ScribeSession, ScribeSoapDraft } from "@/shared/scribe";
import type { ScribePlan } from "@/shared/pipelines";
import type {
  CalendarEvent,
  FollowUps,
  CareItem,
  CitedAnswer,
  DoseLog,
  DoseLogInput,
  EntryKind,
  HealthEntry,
  HealthEntryDraft,
  NewEntryInput,
  NewPatientInput,
  PatientSnapshot,
  Pet,
  SaveVisitInput,
  ShareLink,
  Visit,
  VisitDraft,
  VisitRequestInput,
  VisitStatus,
  WeightPoint,
} from "@/shared/schemas";

export interface TodayDose {
  slot: DoseSlot;
  log?: DoseLog;
}

export interface QueueRow {
  visit: Visit;
  pet: Pet;
  queuePosition?: number;
}

export interface PreVisitInfo {
  pet: Pet;
  vaccines: HealthEntry[];
  /** Owner- and clinic-uploaded documents. Opening them uses signed URLs (Slice 3). */
  documents: HealthEntry[];
  lastVisitOn?: string;
}

export interface MyQueue {
  visit: Visit;
  /** 1-based place in the clinic queue; undefined until the clinic confirms. */
  position?: number;
}

/**
 * Single data contract for both modes. Screens only talk to this.
 * mock.ts implements it in memory; Stage 5 adds a Supabase implementation.
 */
export interface DataClient {
  listPets(): Promise<Pet[]>;
  getPet(petId: string): Promise<Pet | null>;

  todayDoses(petId: string, day: string): Promise<TodayDose[]>;
  /** Idempotent: a repeat call for the same dose returns the existing log. */
  logDose(input: DoseLogInput): Promise<DoseLog>;
  listCareItems(petId: string): Promise<CareItem[]>;
  setReminder(careItemId: string, remind: boolean): Promise<void>;
  /** Private subscribable ICS URL, or null when the backend is not connected. */
  calendarFeedUrl(petId: string): Promise<string | null>;
  calendarEvents(petId: string, from: string, to: string): Promise<CalendarEvent[]>;

  timeline(petId: string, kinds?: EntryKind[]): Promise<HealthEntry[]>;
  weightSeries(petId: string): Promise<WeightPoint[]>;
  /** With a file, the original is stored first and the entry is marked From document. */
  addEntry(input: NewEntryInput, file?: File): Promise<HealthEntry>;

  listVisits(petId: string): Promise<Visit[]>;
  getVisit(visitId: string): Promise<Visit | null>;
  requestVisit(input: VisitRequestInput): Promise<Visit>;
  myQueue(petId: string): Promise<MyQueue | null>;

  createOwnPet(input: { name: string; species: Pet["species"] }): Promise<Pet>;

  createShareLink(petId: string, ttlHours: number): Promise<ShareLink>;
  ask(petId: string, question: string): Promise<CitedAnswer>;

  clinicQueue(): Promise<QueueRow[]>;
  searchPatients(query: string): Promise<Pet[]>;
  createPatient(input: NewPatientInput): Promise<Pet>;
  /** "Add to my clinic": accept an owner's share link (or token) and keep ongoing access. */
  addPetToClinic(tokenOrLink: string): Promise<Pet>;
  /** Fast: database only. The AI summary is separate (previsitSummary) so a slow AI never blocks the record. */
  patientSnapshot(petId: string): Promise<PatientSnapshot | null>;
  /** AI "since last visit" points with sources. May be slow or fail; callers must not wait on it. */
  previsitSummary(petId: string): Promise<{ points: { text: string; entryId?: string }[] }>;
  /** Mirrors the Stage 5 save_visit() RPC: one call writes everything and completes the visit. */
  saveVisit(input: SaveVisitInput): Promise<Visit>;
  followUps(): Promise<FollowUps>;
  /** Account-free link to the visit summary, for WhatsApp. Null when the backend is not connected. */
  createHandoff(visitId: string): Promise<string | null>;

  /** Scribe: audio goes to Storage first, then an Edge Function writes a draft. Nothing touches records. */
  createScribeSession(input: { audio: Blob; durationSec: number; petId?: string; visitId?: string; visitDate?: string }): Promise<ScribeSession>;
  getScribeSession(id: string): Promise<ScribeSession | null>;
  listScribeSessions(): Promise<ScribeSession[]>;
  saveScribeEdits(id: string, edited: ScribeSoapDraft, petId?: string | null): Promise<void>;
  retryScribeSession(id: string): Promise<void>;
  /**
   * Save and run pipelines: one atomic call writes the visit, schedules, vaccines, tests and summary.
   * A vet's save is clinic-verified; a staff save is "awaiting vet". Saving the same session twice is safe.
   */
  saveScribeVisit(input: {
    sessionId: string;
    visitDate: string;
    plan: ScribePlan;
    petId?: string;
    newPet?: { name: string; species: Pet["species"]; ownerName?: string; ownerPhone?: string };
  }): Promise<Visit>;
  /** A vet confirms a staff draft; everything from that visit becomes clinic-verified. */
  verifyVisit(visitId: string): Promise<Visit>;
  listAwaitingVet(): Promise<{ visit: Visit; pet: Pet }[]>;
  /** The stored 16 kHz WAV, for the local backup engine. */
  getScribeAudio(id: string): Promise<Blob>;
  /** Store a draft produced outside the Edge Function (local backup engine) and mark the session ready. */
  setScribeDraft(id: string, draft: ScribeSoapDraft): Promise<void>;

  /** AI drafts. They only fill an editable form; a person confirms and saves. */
  captureEntries(petId: string, file: File): Promise<HealthEntryDraft[]>;
  captureVisitDraft(petId: string, file: File): Promise<VisitDraft>;
  /** Forward-only (enforced in the database). Confirming can set the appointment time. */
  setVisitStatus(visitId: string, status: VisitStatus, opts?: { confirmedFor?: string }): Promise<Visit>;
  /** Light read for the queue's pre-visit card (no AI call). */
  preVisitInfo(petId: string): Promise<PreVisitInfo>;
}
