const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day as YYYY-MM-DD (not UTC, so late evenings stay on the right day). */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return localDay(d);
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return new Intl.DateTimeFormat(undefined, opts).format(parseDay(day));
}

/**
 * Dates and times on printed reports: always day-month-year ("Sat, 20 December 2026", "4:30 pm") whatever the
 * browser's language, so clinic and owner copies read the same. The owner app uses the same format.
 */
export function formatReportDay(day: string, weekday = false): string {
  return new Intl.DateTimeFormat("en-GB", { ...(weekday ? { weekday: "short" as const } : {}), day: "numeric", month: "long", year: "numeric" }).format(parseDay(day));
}

export function formatReportTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(year, month, 1));
}

/** Days of a month, padded with nulls so index 0 is Monday. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: count }, (_, i) => localDay(new Date(year, month, i + 1))),
  ];
}

export function daysUntil(day: string, from = localDay()): number {
  return Math.round((parseDay(day).getTime() - parseDay(from).getTime()) / 86_400_000);
}
