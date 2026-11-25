import type { DoseSlot } from "@/shared/care-engine";
import type {
  CareItem,
  DoseLog,
  DoseLogInput,
  EntryKind,
  HealthEntry,
  Pet,
  Visit,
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

  timeline(petId: string, kinds?: EntryKind[]): Promise<HealthEntry[]>;
  weightSeries(petId: string): Promise<WeightPoint[]>;

  listVisits(petId: string): Promise<Visit[]>;
  getVisit(visitId: string): Promise<Visit | null>;
  requestVisit(input: VisitRequestInput): Promise<Visit>;

  clinicQueue(): Promise<QueueRow[]>;
  setVisitStatus(visitId: string, status: VisitStatus): Promise<Visit>;
}
