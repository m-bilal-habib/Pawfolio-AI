// =====================================================================
//  CALENDAR FEED: everything on the owner's calendar, from every source, in one list. Pure (no React, no
//  storage), so the Schedule screen, its dots and the tests all use the same rules.
//
//   - clinic follow-ups and vaccines due (clinic reminders)  -> "From Clinic · Follow-up" / "From Clinic · Vaccination"
//   - booked, confirmed and requested visits, and another time the clinic suggested -> "Clinic Visit"
//   - medicine doses the vet ordered or the owner set, on today -> "Medication"
//   - the owner's own events -> "Personal"
//
//  The clinic's data arrives through Realtime (useOwnerRealtime), so a follow-up saved in the clinic shows here
//  without a refresh.
// =====================================================================
import type { ClinicReminder } from './backend';
import type { Dose, Visit } from './store';

export type CalendarSource = 'clinic_follow_up' | 'clinic_vaccine' | 'clinic_visit' | 'medication' | 'personal';

export const SOURCE_BADGE: Record<CalendarSource, string> = {
  clinic_follow_up: 'From Clinic · Follow-up',
  clinic_vaccine: 'From Clinic · Vaccination',
  clinic_visit: 'Clinic Visit',
  medication: 'Medication',
  personal: 'Personal',
};

export type CalendarItem = {
  id: string;
  petId: string;
  /** YYYY-MM-DD, the owner's local day. */
  dateKey: string;
  time?: string;
  title: string;
  detail?: string;
  source: CalendarSource;
  badge: string;
  /** The visit to open, for clinic visits and follow-ups. */
  visitId?: string;
};

export type PersonalEvent = { id: string; petId: string; dateKey: string; time?: string; title: string; completed?: boolean };

export type CalendarInput = {
  visits: readonly Visit[];
  clinicReminders: readonly ClinicReminder[];
  events: readonly PersonalEvent[];
  /** Today's doses per pet (only today: doses have no end date on the owner side). */
  dosesToday?: Readonly<Record<string, readonly Dose[]>>;
  todayKey: string;
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const OPEN_VISIT = new Set(['upcoming', 'checked_in', 'in_room']);

function visitState(v: Visit): string {
  if (v.status === 'checked_in') return 'Checked in';
  if (v.status === 'in_room') return 'With the vet';
  if (v.pending) return 'Waiting for the clinic to confirm';
  return 'Confirmed';
}

/** Every calendar item for one pet ('all' = every pet), soonest first, then by time. Items without a valid date are left out. */
export function calendarItems(input: CalendarInput, petId: string | 'all'): CalendarItem[] {
  const mine = (p: string) => petId === 'all' || p === petId;
  const out: CalendarItem[] = [];

  for (const r of input.clinicReminders) {
    if (!mine(r.petId)) continue;
    const source: CalendarSource = r.kind === 'vaccine' ? 'clinic_vaccine' : 'clinic_follow_up';
    out.push({ id: `cr:${r.id}`, petId: r.petId, dateKey: r.dueISO, title: r.title, detail: r.clinicName || undefined, source, badge: SOURCE_BADGE[source], visitId: r.visitId ?? undefined });
  }

  for (const v of input.visits) {
    if (!mine(v.petId) || !OPEN_VISIT.has(v.status)) continue;
    out.push({ id: `v:${v.id}`, petId: v.petId, dateKey: v.dateISO, time: v.time, title: v.reason || 'Clinic visit', detail: visitState(v), source: 'clinic_visit', badge: SOURCE_BADGE.clinic_visit, visitId: v.id });
    if (v.suggestion && !v.suggestion.expired) {
      out.push({
        id: `vs:${v.id}`, petId: v.petId, dateKey: v.suggestion.dateISO, time: v.suggestion.time, title: v.reason || 'Clinic visit',
        detail: 'Another time the clinic suggested: accept or decline it on the visit', source: 'clinic_visit', badge: `${SOURCE_BADGE.clinic_visit} · Suggested`, visitId: v.id,
      });
    }
  }

  for (const [pid, doses] of Object.entries(input.dosesToday ?? {})) {
    if (!mine(pid)) continue;
    for (const d of doses) {
      if (d.startISO && d.startISO > input.todayKey) continue;
      out.push({ id: `d:${d.id}`, petId: pid, dateKey: input.todayKey, time: d.time, title: d.medicine, detail: d.detail || undefined, source: 'medication', badge: SOURCE_BADGE.medication });
    }
  }

  for (const e of input.events) {
    if (!mine(e.petId)) continue;
    out.push({ id: `e:${e.id}`, petId: e.petId, dateKey: e.dateKey, time: e.time, title: e.title, detail: e.completed ? 'Done' : undefined, source: 'personal', badge: SOURCE_BADGE.personal });
  }

  return out
    .filter((i) => ISO_DAY.test(i.dateKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || minutes(a.time) - minutes(b.time) || a.id.localeCompare(b.id));
}

/** "9:30 AM" / "14:05" -> minutes after midnight; no time sorts first. */
function minutes(t?: string): number {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec((t ?? '').trim());
  if (!m) return -1;
  let h = Number(m[1]) % 24;
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + Number(m[2]);
}

export const itemsOn = (items: readonly CalendarItem[], dateKey: string) => items.filter((i) => i.dateKey === dateKey);

/** The days that get a dot: only days with at least one item. */
export const daysWithItems = (items: readonly CalendarItem[]) => new Set(items.map((i) => i.dateKey));
