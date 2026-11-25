import { env } from "@/lib/env";
import type { CareItem, CareRule, DraftMedicine } from "./schemas";

export interface DoseSlot {
  careItemId: string;
  title: string;
  dose?: string;
  scheduledFor: string; // ISO datetime with offset; with careItemId it is the idempotency key
}

export const doseKey = (s: Pick<DoseSlot, "careItemId" | "scheduledFor">) =>
  `${s.careItemId}@${s.scheduledFor}`;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Rule-based: items without a scheduled rule never produce reminders. */
export function dosesForDay(item: CareItem, day: string): DoseSlot[] {
  if (!item.active || item.rule.kind !== "scheduled") return [];
  const { startDate, durationDays, times } = item.rule;
  if (day < startDate) return [];
  if (durationDays && day > addDays(startDate, durationDays - 1)) return [];
  if (item.stoppedOn && day >= item.stoppedOn) return [];
  return times.map((t) => ({
    careItemId: item.id,
    title: item.title,
    dose: item.dose,
    scheduledFor: `${day}T${t}:00${env.tzOffset}`,
  }));
}

const TIMES: Record<"OD" | "BD" | "TDS" | "QID", string[]> = {
  OD: ["09:00"],
  BD: ["08:00", "20:00"],
  TDS: ["08:00", "14:00", "20:00"],
  QID: ["06:00", "12:00", "18:00", "22:00"],
};

/** Draft medicine to rule. No frequency (or "until finished") stays a plain instruction, never a reminder. */
export function ruleFromDraft(m: DraftMedicine, startDate: string): CareRule {
  if (m.frequency === "SOS") return { kind: "as_needed" };
  if (!m.frequency || m.frequency === "until_finished") return { kind: "instruction" };
  return { kind: "scheduled", times: TIMES[m.frequency], startDate, durationDays: m.durationDays };
}
