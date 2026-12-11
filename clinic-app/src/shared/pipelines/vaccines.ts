import { addDays } from "@/lib/dates";
import type { ScribeVaccination } from "../scribe";
import type { PlanWarning, PlannedVaccine } from "./types";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Vaccine pipeline. Only a vaccine the vet said was given at this visit becomes a "given" record.
 * A recall date is the given date plus the stated interval, or an exact stated date. History without a date is not saved.
 */
export function planVaccines(list: ScribeVaccination[], visitDate: string): { vaccines: PlannedVaccine[]; warnings: PlanWarning[] } {
  const vaccines: PlannedVaccine[] = [];
  const warnings: PlanWarning[] = [];

  for (const v of list) {
    const name = v.vaccine_name.trim();
    if (!name) continue;

    if (v.status === "administered_today") {
      const given = v.date_given && ISO.test(v.date_given) ? v.date_given : visitDate;
      let due: string | undefined;
      if (v.next_due_date && ISO.test(v.next_due_date) && v.next_due_date > given) due = v.next_due_date;
      else if (typeof v.next_due_in_days === "number" && Number.isInteger(v.next_due_in_days) && v.next_due_in_days > 0 && v.next_due_in_days <= 3650) {
        due = addDays(given, v.next_due_in_days);
      }
      if (!due) warnings.push({ level: "warn", text: `${name}: no next due date was stated, so no recall reminder will be created.` });
      vaccines.push({ name, given_on: given, due_on: due });
    } else if (v.status === "mentioned_history") {
      if (v.date_given && ISO.test(v.date_given)) vaccines.push({ name, given_on: v.date_given });
      else warnings.push({ level: "info", text: `${name} was mentioned as past history without a date, so it was not saved.` });
    } else {
      // due_soon: a due date is only valid if it was stated
      if (v.next_due_date && ISO.test(v.next_due_date)) vaccines.push({ name, due_on: v.next_due_date });
      else warnings.push({ level: "info", text: `${name} was said to be due soon without a date, so it was not saved.` });
    }
  }
  return { vaccines, warnings };
}
