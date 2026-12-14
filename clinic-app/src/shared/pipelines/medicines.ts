import { timesFor } from "../care-engine";
import type { CareRule } from "../schemas";
import type { ScribeMedication } from "../scribe";
import type { PlanWarning, PlannedMedicine } from "./types";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Medicine pipeline: extracted facts to a care rule. Missing values warn; they never block and are never invented. */
export function planMedicine(m: ScribeMedication, visitDate: string): { med: PlannedMedicine; warnings: PlanWarning[] } | null {
  const name = m.name.trim();
  if (!name) return null;
  const warnings: PlanWarning[] = [];
  if (!m.dose_text?.trim()) warnings.push({ level: "warn", text: `${name}: no dose was written. Add it if you want it shown to the owner.` });

  const days = Number.isInteger(m.duration_days) && (m.duration_days as number) > 0 ? (m.duration_days as number) : undefined;
  const statedTimes = (m.times ?? []).filter((t) => HHMM.test(t));

  let rule: CareRule;
  let scheduleText: string;

  if (m.as_needed) {
    rule = { kind: "as_needed" };
    scheduleText = "As needed";
  } else {
    const times = statedTimes.length ? statedTimes : timesFor(m.times_per_day);
    if (times) {
      rule = { kind: "scheduled", times, startDate: visitDate, durationDays: days };
      scheduleText = `${times.length}× a day at ${times.join(", ")}${days ? `, for ${days} days` : ""}`;
      if (!days && !m.until_finished) {
        warnings.push({ level: "info", text: `${name}: no duration was stated, so reminders continue until a vet stops it.` });
      }
    } else if (m.until_finished) {
      rule = { kind: "instruction" };
      scheduleText = "Until finished (shown as an instruction)";
    } else {
      rule = { kind: "instruction" };
      scheduleText = "No schedule (shown as an instruction)";
      warnings.push({ level: "warn", text: `${name}: how often was not stated. It will show as an instruction, not a reminder.` });
    }
  }

  const detail = [m.dose_text, m.route, scheduleText].filter(Boolean).join(", ");
  const instructions = m.instructions_en?.trim() || (m.until_finished ? "Until finished" : undefined);
  const route = m.route?.trim() || undefined;
  const indication = m.indication?.trim() || undefined;
  return { med: { name, dose: m.dose_text?.trim() || undefined, route, indication, instructions, detail, rule, scheduleText }, warnings };
}
