import type { DoseSlot } from "@/shared/care-engine";
import type { ScribeSession, ScribeSoapDraft } from "@/shared/scribe";
import type { ScribePlan } from "@/shared/pipelines";
import type { PetIdentity } from "@/shared/profile";
import type { DoctorProfileInput } from "@/shared/doctors";
import type {
  CalendarEvent,
  FollowUps,
  CareItem,
  CitedAnswer,
  Doctor,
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

/** The active clinic's recent activity, for the dashboard (all counts from saved records). */
export interface ClinicActivity {
  /** The last 7 days, oldest first: completed visits per local day. */
  days: { day: string; visits: number }[];
  /** Vaccines recorded at this clinic's visits in those 7 days. */
  vaccinations: number;
  /** Visits completed today, and patients with a token today still waiting or in the room. */
  seenToday: number;
  waitingToday: number;
  /** Patients the clinic can open (its whole list; searches show at most 30 at a time). */
  patients: number;
}

export interface QueueRow {
  visit: Visit;
  pet: Pet;
  queuePosition?: number;
}

/** Fields a vet can change inline on the profile. Allergies and conditions are vet-or-owner only (enforced by the database). */
export interface PetPatch {
  name?: string;
  species?: Pet["species"];
  breed?: string | null;
  sex?: "male" | "female" | null;
  birthDate?: string | null;
  dobIsApprox?: boolean;
  neutered?: boolean | null;
  colorMarkings?: string | null;
  ownerName?: string | null;
  ownerPhone?: string | null;
  ownerWhatsapp?: string | null;
  microchip?: string | null;
  conditions?: string[];
  allergies?: string[];
  /** Mark the allergy list as confirmed, including "no known allergies". */
  allergiesReviewed?: boolean;
}

/** Everything the Patient Hub shows, in one read. The AI brief is separate (previsitSummary). */
export interface PatientProfile {
  pet: Pet;
  weights: WeightPoint[];
  timeline: HealthEntry[];
  vaccines: HealthEntry[];
  care: CareItem[];
  /** Owner-reported doses over the last 7 days. */
  adherence: { expected: number; given: number };
  nextVisit?: { on: string; reason?: string };
  /** Completed visits, newest first, with their summaries and SOAP notes. */
  visits: Visit[];
  tests: { id: string; name: string; status: string; createdAt: string; resultDocumentId?: string }[];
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
  /** The clinic's most recently seen patients (latest completed visit first). */
  recentPatients(limit?: number): Promise<Pet[]>;
  createPatient(input: NewPatientInput): Promise<Pet>;
  /** "Add to my clinic": accept an owner's share link (or token) and keep ongoing access. */
  addPetToClinic(tokenOrLink: string): Promise<Pet>;
  /** One aggregated read for the Patient Hub. */
  patientProfile(petId: string): Promise<PatientProfile | null>;
  /** Short-lived (10 minute) signed link to an uploaded document. Never a public URL. */
  documentUrl(documentId: string): Promise<string | null>;
  /** A 10-minute link to play a Scribe recording (private storage; clinic members only). Null without a backend. */
  recordingUrl(audioPath: string): Promise<string | null>;
  /**
   * Clinic upload of a test report or other file: Storage `<pet_id>/<doc_id>-<file>`, a `documents` row
   * (uploaded_by 'clinic', shown in the owner app) and a timeline entry. Linking a test order marks it resulted.
   */
  uploadClinicReport(input: { petId: string; title: string; kind: "test_report" | "prescription" | "vaccine_card" | "other"; testOrderId?: string }, file: File): Promise<void>;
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
  createScribeSession(input: { audio: Blob; durationSec: number; petId?: string; visitId?: string; visitDate?: string; doctorId?: string }): Promise<ScribeSession>;
  getScribeSession(id: string): Promise<ScribeSession | null>;
  listScribeSessions(): Promise<ScribeSession[]>;
  /** doctorId: who examined (undefined leaves it, null clears it). The saved visit takes the session's doctor. */
  saveScribeEdits(id: string, edited: ScribeSoapDraft, petId?: string | null, doctorId?: string | null): Promise<void>;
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
    /** Identity heard in the consultation. Fills blanks only; never overwrites. */
    identity?: PetIdentity;
  }): Promise<Visit>;
  /** Inline edit from the patient profile. */
  updatePet(petId: string, patch: PetPatch): Promise<Pet>;
  /** One-tap claimable passport link for a clinic-held pet. Null when the backend is not connected. */
  createPassport(petId: string): Promise<string | null>;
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
  /** Decline a pending request. The reason is shown to the owner. */
  declineVisit(visitId: string, reason: string): Promise<Visit>;
  /** Propose another time for a pending request. The owner is told and can accept it. */
  suggestVisitTime(visitId: string, time: string, note?: string): Promise<Visit>;
  /** Doctor profiles of the active clinic ("Who's examining?"), active ones only unless includeArchived, by name. */
  listDoctors(opts?: { includeArchived?: boolean }): Promise<Doctor[]>;
  /** Finds the doctor by name (ignoring "Dr.", case and spacing) or adds them to the active clinic. */
  addDoctor(name: string): Promise<Doctor>;
  /** Records who examined a visit (null clears it). The database copies the doctor's name onto the visit. */
  setVisitDoctor(visitId: string, doctorId: string | null): Promise<void>;
  /** Vet only: stop a medicine the clinic prescribed, from today. It stays in the history as stopped. */
  stopMedicine(careItemId: string): Promise<void>;
  /**
   * Vet only: remove a record the clinic entered by mistake ("care" = a medicine, "entry" = a vaccine or weight record).
   * Resolves to "stopped" when the owner already logged doses of that medicine (the history is kept).
   */
  removeClinicRecord(kind: "care" | "entry", id: string): Promise<"removed" | "stopped">;
  /** Corrects who examined a saved visit (a vet or the clinic admin; set_visit_doctor). */
  assignVisitDoctor(visitId: string, doctorId: string): Promise<void>;
  /** Adds (no id) or edits a doctor profile with its letterhead details. Clinic admin only. */
  saveDoctor(input: DoctorProfileInput & { id?: string }): Promise<Doctor>;
  /** Moves every visit and recording of `fromId` to `intoId`, then removes `fromId`. One transaction. Admin only. */
  mergeDoctors(fromId: string, intoId: string): Promise<{ visits: number; sessions: number }>;
  /** Deletes a doctor with no visits; one with visits is archived instead (kept on its reports). Admin only. */
  deleteDoctor(id: string): Promise<"deleted" | "archived">;
  /** Brings an archived doctor back to the "Who's examining?" list. Admin only. */
  restoreDoctor(id: string): Promise<Doctor>;
  /** Visits per doctor at the active clinic. */
  doctorUsage(): Promise<Record<string, { visits: number; lastVisit?: string }>>;
  /** Clinic report setting: print the Urdu summary on visit reports. Admin only. */
  setReportUrdu(on: boolean): Promise<void>;
  /** Pets this doctor has examined at the active clinic ("My cases"). */
  doctorPetIds(doctorId: string): Promise<string[]>;
  /** Light read for the queue's pre-visit card (no AI call). */
  preVisitInfo(petId: string): Promise<PreVisitInfo>;
  /** Visits per day for the last 7 days, vaccinations and today's progress (dashboard). */
  clinicActivity(): Promise<ClinicActivity>;
}
