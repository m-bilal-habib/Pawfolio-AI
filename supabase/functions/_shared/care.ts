// Port of src/shared/care-engine.ts dosesForDay for the ICS feed. Keep the two in sync.
export interface CareRow {
  id: string;
  title: string;
  dose?: string | null;
  // deno-lint-ignore no-explicit-any
  rule: any;
  stoppedOn?: string | null;
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dosesForDay(item: CareRow, day: string, tz: string): { title: string; dose?: string; at: string }[] {
  const r = item.rule;
  if (!r || r.kind !== "scheduled") return [];
  if (day < r.startDate) return [];
  if (r.durationDays && day > addDays(r.startDate, r.durationDays - 1)) return [];
  if (item.stoppedOn && day >= item.stoppedOn) return [];
  return (r.times as string[]).map((t) => ({ title: item.title, dose: item.dose ?? undefined, at: `${day}T${t}:00${tz}` }));
}
