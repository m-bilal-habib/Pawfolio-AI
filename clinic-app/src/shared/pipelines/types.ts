import type { CareRule } from "../schemas";
import type { ScribeSoapDraft } from "../scribe";

/**
 * What "Save and run pipelines" will write. Every value is computed by plain code from the reviewed draft:
 * dates, dose times and schedules never come from a model. The shape matches the save_scribe_visit RPC.
 */
export interface PlannedMedicine {
  name: string;
  dose?: string;
  instructions?: string;
  /** Form and route as said: "Oral suspension", "Eye drops, right eye". */
  route?: string;
  /** What it is for, as the vet said it. */
  indication?: string;
  /** One line for the timeline, e.g. "1 tablet, 2× a day, 7 days". */
  detail: string;
  rule: CareRule;
  /** Human text for the preview. */
  scheduleText: string;
}

export interface PlannedVaccine {
  name: string;
  given_on?: string;
  due_on?: string;
}

export interface PlannedTest {
  name: string;
  notes?: string;
}

export interface ScribePlan {
  purpose: string;
  weight_kg?: number;
  medicines: PlannedMedicine[];
  vaccines: PlannedVaccine[];
  tests: PlannedTest[];
  test_names: string[];
  allergies_add: string[];
  follow_up_on?: string;
  follow_up_reason?: string;
  summary: { en: string; ur: string; home_care_en: string[]; home_care_ur: string[] };
  soap: ScribeSoapDraft["soap"];
  transcript: ScribeSoapDraft["transcript"];
}

export interface PlanWarning {
  level: "info" | "warn";
  text: string;
}

export interface BuiltPlan {
  plan: ScribePlan;
  warnings: PlanWarning[];
}

export interface PlanContext {
  /** YYYY-MM-DD of the consultation. */
  visitDate: string;
  lastWeightKg?: number;
  /** Allergy names the vet chose to add to the pet's record. */
  allergiesToAdd?: string[];
  /** Names of the pet's currently active medicines, so a continued course is not saved twice. */
  activeMedicines?: string[];
}
