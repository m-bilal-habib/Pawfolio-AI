import { env } from "@/lib/env";
import type { CareItem } from "./schemas";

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
