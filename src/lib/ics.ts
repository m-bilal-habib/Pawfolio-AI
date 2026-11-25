export interface IcsEvent {
  uid: string;
  start: string; // ISO datetime or YYYY-MM-DD for all-day
  title: string;
  description?: string;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildIcs(events: IcsEvent[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pawfolio AI//EN", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@pawfolio`, `DTSTAMP:${stamp(new Date())}`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.start)) lines.push(`DTSTART;VALUE=DATE:${e.start.replace(/-/g, "")}`);
    else lines.push(`DTSTART:${stamp(new Date(e.start))}`);
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcs(filename: string, events: IcsEvent[]) {
  const url = URL.createObjectURL(new Blob([buildIcs(events)], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
