// Private ICS calendar feed: GET /calendar?token=<calendar token>. Subscribe from any calendar app.
// Deploy with --no-verify-jwt: calendar apps cannot send a login. The token is the secret.
import { anonClient, cors } from "../_shared/mod.ts";
import { dosesForDay } from "../_shared/care.ts";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });

  const { data } = await anonClient().rpc("calendar_feed", { p_token: token });
  if (!data) return new Response("Not found", { status: 404 });

  const tz = Deno.env.get("TZ_OFFSET") ?? "+05:00";
  const today = new Date().toISOString().slice(0, 10);
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pawfolio AI//EN", `X-WR-CALNAME:${esc(`${data.petName} care`)}`];
  const event = (uid: string, start: string, title: string, allDay = false, desc?: string) => {
    out.push("BEGIN:VEVENT", `UID:${uid}@pawfolio`, `DTSTAMP:${stamp(new Date())}`);
    out.push(allDay ? `DTSTART;VALUE=DATE:${start.replaceAll("-", "")}` : `DTSTART:${stamp(new Date(start))}`);
    out.push(`SUMMARY:${esc(title)}`);
    if (desc) out.push(`DESCRIPTION:${esc(desc)}`);
    out.push("END:VEVENT");
  };

  for (let i = 0; i < 30; i++) {
    const day = addDays(today, i);
    // deno-lint-ignore no-explicit-any
    for (const c of data.care as any[]) {
      for (const d of dosesForDay(c, day, tz)) event(`${c.id}-${d.at}`, d.at, `${data.petName}: ${d.title}`, false, d.dose);
    }
  }
  // deno-lint-ignore no-explicit-any
  for (const v of data.visits as any[]) {
    if (v.confirmedFor) event(`visit-${v.id}`, v.confirmedFor, `${data.petName}: ${v.reason ?? "Visit"}`);
    if (v.nextVisitOn && v.nextVisitOn >= today) event(`recheck-${v.id}`, v.nextVisitOn, `${data.petName}: recheck visit`, true);
  }
  // deno-lint-ignore no-explicit-any
  for (const v of data.vaccines as any[]) {
    if (v.dueOn >= today) event(`vac-${v.id}`, v.dueOn, `${data.petName}: ${v.title} due`, true);
  }
  out.push("END:VCALENDAR");

  return new Response(out.join("\r\n"), {
    headers: { ...cors, "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" },
  });
});
