import type { DoseSlot } from "@/shared/care-engine";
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
  patientSnapshot(petId: string): Promise<PatientSnapshot | null>;
  /** Mirrors the Stage 5 save_visit() RPC: one call writes everything and completes the visit. */
  saveVisit(input: SaveVisitInput): Promise<Visit>;
  followUps(): Promise<FollowUps>;
  /** Account-free link to the visit summary, for WhatsApp. Null when the backend is not connected. */
  createHandoff(visitId: string): Promise<string | null>;

  /** AI drafts. They only fill an editable form; a person confirms and saves. */
  captureEntries(petId: string, file: File): Promise<HealthEntryDraft[]>;
  captureVisitDraft(petId: string, file: File): Promise<VisitDraft>;
  setVisitStatus(visitId: string, status: VisitStatus): Promise<Visit>;
}
