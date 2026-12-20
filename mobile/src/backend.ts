// =====================================================================
//  PAWFOLIO BACKEND (Supabase, owner side). Data layer only: no UI here.
//  The session comes from the shared supabase-js client (./supabase); data calls go to PostgREST / Storage with it.
//  Row Level Security in the database decides what an owner may see or change.
//  Not configured (no EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY) = the app uses its sample data (development only).
// =====================================================================
import { minutesToTime, timeToMinutes, toISO } from './dates';
import type { CurrentMedicine, DocType, DocumentItem, Dose, Pet, ShareLink, Vaccine, Visit, VisitStatus, VisitSummary } from './store';
import { backendConfigured, SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';
import { inList, ownerNotificationFilter, ownPetIds } from './ownerScope';
import { contactFromRow, soapOf, suggestionOf, type OwnerContactInput } from './visitDetails';
import { dropFollowUpRepeats, plainFrequency, stripFollowUpSentences, type ClinicDetails } from './report';

export { backendConfigured };
const URL_BASE = SUPABASE_URL;
const ANON_KEY = SUPABASE_ANON_KEY;
const DEFAULT_CLINIC_ID = process.env.EXPO_PUBLIC_DEFAULT_CLINIC_ID ?? '';
/** Clinic wall-clock offset. Dose times are stored as `<day>T<HH:MM>:00<offset>`, same as the clinic app. */
export const TZ_OFFSET = process.env.EXPO_PUBLIC_TZ_OFFSET || '+05:00';

// ------------------------------------------------------------- session
export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string; name?: string; demo?: boolean } };

/** The current session, refreshed by supabase-js when it is about to expire. Null when signed out. */
export async function freshSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  if (!s) return null;
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? 0, user: { id: s.user.id, email: s.user.email, name: (s.user.user_metadata?.full_name as string | undefined) || undefined, demo: s.user.app_metadata?.demo === true } };
}

/** The server rejected the session: forget it here. The app notices (onAuthStateChange) and shows the sign-in screen. */
export function goToLogin() {
  void supabase?.auth.signOut({ scope: 'local' });
}

// ----------------------------------------------------------------- http
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call(path: string, init: RequestInit & { prefer?: string } = {}) {
  const s = await freshSession();
  if (!s) throw new ApiError(401, 'Signed out');
  const { prefer, headers, ...rest } = init;
  const res = await fetch(`${URL_BASE}${path}`, {
    ...rest,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${s.access_token}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
      ...(headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = j.message ?? j.error_description ?? j.msg ?? msg;
    } catch {}
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export const sb = {
  select: (table: string, query = ''): Promise<Row[]> => call(`/rest/v1/${table}?${query}`).then((r) => r ?? []),
  insert: (table: string, row: Row | Row[]) => call(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(row), prefer: 'return=minimal' }),
  update: (table: string, query: string, patch: Row) => call(`/rest/v1/${table}?${query}`, { method: 'PATCH', body: JSON.stringify(patch), prefer: 'return=minimal' }),
  remove: (table: string, query: string) => call(`/rest/v1/${table}?${query}`, { method: 'DELETE', prefer: 'return=minimal' }),
  /** Delete and report how many rows were really removed (Row Level Security skips rows silently). */
  removeCount: async (table: string, query: string): Promise<number> =>
    ((await call(`/rest/v1/${table}?${query}&select=id`, { method: 'DELETE', prefer: 'return=representation' })) as Row[] | null)?.length ?? 0,
  /** Remove files from the private documents bucket (only the uploader may, once no record points at them). */
  removeFiles: (paths: string[]) =>
    paths.length ? call('/storage/v1/object/documents', { method: 'DELETE', body: JSON.stringify({ prefixes: paths }) }) : Promise.resolve(null),
  rpc: (fn: string, args: Row) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }),
};

export const newId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
};
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// ------------------------------------------------------- time helpers
const offsetMin = () => {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(TZ_OFFSET);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 300;
};
/** A stored instant as the clinic's local date + minutes since midnight. */
export function clinicLocal(iso: string): { dateISO: string; minutes: number } {
  const d = new Date(new Date(iso).getTime() + offsetMin() * 60000);
  const dateISO = d.toISOString().slice(0, 10);
  return { dateISO, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const toStamp = (dateISO: string, label: string) => `${dateISO}T${hhmm(timeToMinutes(label))}:00${TZ_OFFSET}`;

// ------------------------------------------------------------- doses
const DOSE_SEP = '~';
/** Dose id used by the store: `<careItemId>~<HH:MM>`. Anything else is a local-only reminder. */
export const parseDoseId = (id: string): { careItemId: string; time: string } | null => {
  const [care, time] = id.split(DOSE_SEP);
  return care && time && isUuid(care) && /^\d{2}:\d{2}$/.test(time) ? { careItemId: care, time } : null;
};

const addDaysISO = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function dosesFromCare(items: Row[], todayISO: string): Dose[] {
  const out: Dose[] = [];
  for (const c of items) {
    const r = c.rule;
    if (c.type !== 'medicine' || !c.active || !r || r.kind !== 'scheduled' || !Array.isArray(r.times)) continue;
    if (c.stopped_on && todayISO >= c.stopped_on) continue;
    if (r.durationDays && todayISO > addDaysISO(r.startDate, r.durationDays - 1)) continue;
    const many = r.times.length > 1;
    (r.times as string[]).forEach((t) => {
      const mins = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
      out.push({
        id: `${c.id}${DOSE_SEP}${t}`,
        label: many ? (mins < 12 * 60 ? 'morning dose' : mins < 17 * 60 ? 'afternoon dose' : 'evening dose') : 'daily dose',
        medicine: c.title,
        detail: [c.dose, c.instructions].filter(Boolean).join(' · ') || 'As directed',
        time: minutesToTime(mins),
        source: c.provenance === 'owner_added' ? 'owner' : 'vet',
        orderId: c.id,
        startISO: r.startDate,
      });
    });
  }
  return out;
}

/** Every medicine the pet is on now: active, not stopped, and still within its course. Unlike dosesFromCare this
 * keeps medicines that have no daily times (a monthly chew, drops the clinic gave without a schedule). */
function currentMedsFromCare(items: Row[], todayISO: string): CurrentMedicine[] {
  return items
    .filter((c) => {
      const r = c.rule;
      if (c.type !== 'medicine' || !c.active) return false;
      if (c.stopped_on && todayISO >= c.stopped_on) return false;
      return !(r?.durationDays && r?.startDate && todayISO > addDaysISO(r.startDate, r.durationDays - 1));
    })
    .map((c) => ({
      id: c.id,
      name: c.title,
      detail: [c.dose, c.instructions].filter(Boolean).join(' · '),
      source: c.provenance === 'owner_added' ? ('owner' as const) : ('vet' as const),
    }));
}

// ------------------------------------------------------------ mappers
const SPECIES_OUT: Record<string, Pet['species']> = { dog: 'Dog', cat: 'Cat' };
const EMOJI: Record<string, string> = { dog: '🐶', cat: '🐱', rabbit: '🐰', bird: '🐦' };
export const speciesToDb = (s: Pet['species']) => s.toLowerCase();

function petFromRow(r: Row, doses: Dose[], currentMedicines: CurrentMedicine[]): Pet {
  return {
    id: r.id,
    name: r.name,
    emoji: EMOJI[r.species] ?? '🐾',
    species: SPECIES_OUT[r.species] ?? 'Other',
    // Missing details stay empty (shown as "Not recorded"); nothing is made up.
    breed: r.breed ?? '',
    sex: r.sex === 'female' ? 'Female' : r.sex === 'male' ? 'Male' : '',
    birthISO: r.birth_date ?? '',
    dobIsApprox: Boolean(r.dob_is_approx),
    weightKg: Number(r.weight_kg ?? 0),
    neutered: r.neutered == null ? null : Boolean(r.neutered),
    microchip: r.microchip ?? '',
    photoUri: null,
    allergies: r.allergies ?? [],
    notes: '',
    doses,
    currentMedicines,
  };
}
/** Pet fields that exist in the database, from a (partial) store patch. */
export function petPatchToDb(p: Partial<Pet>): Row {
  const o: Row = {};
  if (p.name !== undefined) o.name = p.name;
  if (p.species !== undefined) o.species = speciesToDb(p.species);
  if (p.breed !== undefined) o.breed = p.breed;
  if (p.sex !== undefined) o.sex = p.sex ? p.sex.toLowerCase() : null;
  if (p.birthISO !== undefined) o.birth_date = p.birthISO || null;
  if (p.dobIsApprox !== undefined) o.dob_is_approx = p.dobIsApprox;
  if (p.weightKg !== undefined) o.weight_kg = p.weightKg || null;
  if (p.neutered !== undefined) o.neutered = p.neutered;
  if (p.microchip !== undefined) o.microchip = p.microchip || null;
  if (p.allergies !== undefined) o.allergies = p.allergies;
  return o;
}

const VISIT_STATUS: Record<string, VisitStatus> = {
  requested: 'upcoming', confirmed: 'upcoming', checked_in: 'checked_in', in_room: 'in_room',
  done: 'completed', cancelled: 'cancelled', no_show: 'cancelled',
};

function visitFromRow(r: Row, clinicName: string, meds: Row[], userId: string, ahead?: number | null): Visit {
  const when = r.confirmed_for ?? r.requested_for ?? r.created_at;
  const l = clinicLocal(when);
  const status = VISIT_STATUS[r.status] ?? 'upcoming';
  const s = r.summary as Row | null;
  const sug = suggestionOf(r);
  // The follow-up date has its own place; lines that only repeat it are left out of home care and the plan.
  const hasFollowUp = Boolean(s?.nextVisitOn);
  let summary: VisitSummary | undefined;
  // The summary reaches the owner only after a vet has signed it off.
  if (s && status === 'completed' && r.verification !== 'awaiting_vet') {
    const text = typeof s.whatHappened === 'string' ? s.whatHappened : s.whatHappened?.en ?? '';
    const sentences = String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
    const medsForVisit = meds.filter((m) => m.visit_id === r.id);
    summary = {
      vet: r.examined_by_name ? `${r.examined_by_name}, ${clinicName}` : clinicName,
      signedOff: true,
      headline: sentences[0] ?? 'Visit completed',
      whatHappened: sentences.length ? sentences : [String(text)].filter(Boolean),
      medicines: medsForVisit.map((m) => ({
        id: m.id, name: m.title, dose: m.dose ?? '', frequency: plainFrequency(m.instructions),
        duration: m.rule?.durationDays ? `${m.rule.durationDays} days` : '',
        times: (m.rule?.times ?? []).map((t: string) => minutesToTime(Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)))),
      })),
      homeCare: dropFollowUpRepeats(
        (Array.isArray(s.homeCare) ? s.homeCare : []).map((h: unknown) => (typeof h === 'string' ? h : String((h as Row)?.text ?? (h as Row)?.title ?? ''))),
        hasFollowUp,
      ).map((text, i) => ({ id: `h${i + 1}`, text })),
      warningSigns: [],
      nextVisit: s.nextVisitOn ? { dateISO: String(s.nextVisitOn), time: '', reason: 'Follow-up' } : undefined,
    };
  }
  return {
    id: r.id, petId: r.pet_id, dateISO: l.dateISO, time: minutesToTime(l.minutes), reason: r.reason ?? 'Visit',
    vet: `${clinicName} team`, status, token: r.token ? `A-${String(r.token).padStart(2, '0')}` : undefined,
    queueAhead: ahead != null ? Math.max(0, ahead - 1) : undefined, bookedBy: r.created_by === userId ? 'owner' : 'clinic',
    note: r.notes_for_doctor ?? undefined, summary, pending: r.status === 'requested',
    clinicId: r.clinic_id,
    examinedBy: r.examined_by_name ?? undefined,
    // The clinic's note is shown only for a vet-signed visit, like the summary.
    soap: status === 'completed' && r.verification !== 'awaiting_vet' ? withoutFollowUpRepeat(soapOf(r.soap), hasFollowUp) : undefined,
    suggestion: sug ? { ...clinicTimeOf(sug.iso), iso: sug.iso, note: sug.note, expired: sug.expired } : undefined,
  };
}

function withoutFollowUpRepeat(soap: ReturnType<typeof soapOf>, hasFollowUp: boolean) {
  return soap ? { ...soap, plan: stripFollowUpSentences(soap.plan, hasFollowUp) } : undefined;
}

/** A stored instant as the clinic's date and clock label ("Fri 12 Dec", "3:30 PM"). */
function clinicTimeOf(iso: string) {
  const l = clinicLocal(iso);
  return { dateISO: l.dateISO, time: minutesToTime(l.minutes) };
}

const DOC_OUT: Record<string, DocType> = { test_report: 'lab', prescription: 'prescription', vaccine_card: 'vaccination', other: 'other' };
export const docKindToDb = (t: DocType) =>
  t === 'lab' || t === 'xray' ? 'test_report' : t === 'prescription' ? 'prescription' : t === 'vaccination' ? 'vaccine_card' : 'other';

// ---------------------------------------------------------- load all
/** A clinic the owner can see: its profile from Clinic settings (migration 0025). */
export type ClinicRef = ClinicDetails & { id: string; name: string; phone: string | null };
/** A reminder the clinic set (migration 0017): a vaccine due date or a follow-up visit date. */
export type ClinicReminder = {
  id: string;
  petId: string;
  kind: 'vaccine' | 'follow_up';
  title: string;
  dueISO: string;
  visitId: string | null;
  /** The clinic that set it (to book the visit there). */
  clinicId: string | null;
  clinicName: string;
};

export type LiveData = {
  userId: string;
  /** The owner's main clinic: where the latest visit was, else the first clinic a pet is linked to, else the default. */
  clinic: ClinicRef | null;
  /** Every clinic the owner deals with (linked pets, past visits, the default clinic). */
  clinics: ClinicRef[];
  /** Per pet, the clinics it can be booked at: recent first, then other linked clinics, then the default clinic. */
  petClinics: Record<string, string[]>;
  pets: Pet[];
  visits: Visit[];
  vaccines: Vaccine[];
  documents: DocumentItem[];
  shareLinks: ShareLink[];
  /** Clinic reminders still open: the latest per vaccine, and follow-ups not yet booked. Soonest first. */
  reminders: ClinicReminder[];
};

async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  try {
    const r = (await call('/storage/v1/object/sign/documents', { method: 'POST', body: JSON.stringify({ expiresIn: 3600, paths }) })) as Row[];
    const out: Record<string, string> = {};
    r.forEach((x) => { if (x.signedURL) out[x.path] = `${URL_BASE}/storage/v1${x.signedURL}`; });
    return out;
  } catch {
    return {};
  }
}

/** Ids of the pets this account owns or shares (pet_members), not every pet it can read as a clinic member. */
async function myPetIds(userId: string): Promise<string[]> {
  return ownPetIds(await sb.select('pet_members', `select=pet_id&user_id=eq.${encodeURIComponent(userId)}`));
}

export async function loadLive(todayISO: string): Promise<LiveData> {
  const s = await freshSession();
  if (!s) throw new ApiError(401, 'Signed out');
  // Only this account's own pets. A vet can read every clinic patient, but the owner app is about their own pets.
  const petIds = await myPetIds(s.user.id);
  const mine = `pet_id=${inList(petIds)}`;
  const q = (table: string, query: string) => (petIds.length ? sb.select(table, query) : Promise.resolve([] as Row[]));
  const [petRows, visitRows, careRows, entryRows, docRows, linkRows, accessRows, reminderRows] = await Promise.all([
    q('pets', `select=*&id=${inList(petIds)}&order=created_at`),
    q('visits', `select=*&${mine}&order=created_at.desc`),
    // Drafts a clinic assistant wrote stay hidden until a vet verifies them.
    q('care_items', `select=*&${mine}&type=eq.medicine&provenance=neq.clinic_draft&order=created_at`),
    q('health_entries', `select=*&${mine}&kind=eq.vaccine&provenance=neq.clinic_draft&order=occurred_on.desc`),
    q('documents', `select=*&${mine}&order=created_at.desc`),
    q('share_links', `select=*&${mine}&kind=eq.share&order=created_at.desc`),
    q('pet_clinic_access', `select=pet_id,clinic_id,granted_at&${mine}&revoked_at=is.null&order=granted_at`),
    // Vaccine-due and follow-up reminders the clinic set (0017). Drafts stay hidden until a vet verifies the visit.
    q('care_items', `select=id,pet_id,visit_id,type,title,due_on,source_key&${mine}&type=in.(vaccine_due,follow_up)&active=eq.true&provenance=neq.clinic_draft&order=due_on`)
      .catch(() => [] as Row[]),
  ]);

  // Clinics: the ones the pets are linked to or have visited, plus the default clinic (not offered to demo accounts,
  // so a demo owner can only book with the demo clinics).
  const offerDefault = Boolean(DEFAULT_CLINIC_ID) && !s.user.demo;
  const ids = new Set<string>([...accessRows.map((a) => a.clinic_id), ...visitRows.map((v) => v.clinic_id)]);
  if (offerDefault) ids.add(DEFAULT_CLINIC_ID);
  let clinicRows = ids.size ? await sb.select('clinics', `select=id,name,phone,whatsapp,email,address_line,city,website,registration_no,hours,accepts_new_patients&id=in.(${[...ids].join(',')})`) : [];
  // Clinics that switched on "Accepting new patients" in the clinic app (0021) can be chosen for any pet.
  // Demo owners only ever see the demo clinics, which never accept new patients.
  const open = s.user.demo ? [] : await sb.select('clinics', 'select=id,name,phone,whatsapp,email,address_line,city,website,registration_no,hours,accepts_new_patients&accepts_new_patients=is.true&order=name&limit=8').catch(() => [] as Row[]);
  for (const c of open) if (!clinicRows.some((r) => r.id === c.id)) clinicRows.push(c);
  // The database only takes a request at a clinic the pet is linked to / has visited, or one that accepts new
  // patients (0019), so the default clinic is offered only when it does.
  const defaultOk = offerDefault && clinicRows.some((c) => c.id === DEFAULT_CLINIC_ID && c.accepts_new_patients);
  const clinics: ClinicRef[] = clinicRows.map((c) => ({
    id: c.id, name: c.name, phone: c.phone ?? null, whatsapp: c.whatsapp ?? null, email: c.email ?? null,
    addressLine: c.address_line ?? null, city: c.city ?? null, website: c.website ?? null, registrationNo: c.registration_no ?? null, hours: c.hours ?? null,
  }));
  const byId = new Map(clinics.map((c) => [c.id, c]));
  const petClinics: Record<string, string[]> = {};
  for (const p of petRows) {
    const recent = visitRows.filter((v) => v.pet_id === p.id).map((v) => v.clinic_id); // newest first
    const linked = accessRows.filter((a) => a.pet_id === p.id).map((a) => a.clinic_id);
    const order = [...recent, ...linked, ...(defaultOk ? [DEFAULT_CLINIC_ID] : []), ...open.map((c) => c.id)];
    petClinics[p.id] = [...new Set(order)].filter((cid) => byId.has(cid));
  }
  const clinic = byId.get(visitRows[0]?.clinic_id) ?? byId.get(accessRows[0]?.clinic_id) ?? byId.get(DEFAULT_CLINIC_ID) ?? clinics[0] ?? null;
  const nameOf = (cid: string) => byId.get(cid)?.name ?? clinic?.name ?? 'Your clinic';

  const queued = visitRows.filter((v) => ['confirmed', 'checked_in', 'in_room'].includes(v.status) && v.token);
  const aheadMap: Record<string, number | null> = {};
  await Promise.all(queued.map(async (v) => {
    try { aheadMap[v.id] = (await sb.rpc('queue_position', { p_visit: v.id })) as number | null; } catch { aheadMap[v.id] = null; }
  }));

  const pets = petRows.map((p) => {
    const care = careRows.filter((c) => c.pet_id === p.id);
    return petFromRow(p, dosesFromCare(care, todayISO), currentMedsFromCare(care, todayISO));
  });
  const visits = visitRows.map((v) => visitFromRow(v, nameOf(v.clinic_id), careRows, s.user.id, aheadMap[v.id]));
  const vaccines: Vaccine[] = entryRows.map((e) => ({
    id: e.id, petId: e.pet_id, name: e.title, givenISO: e.occurred_on, nextDueISO: e.due_on ?? undefined,
    source: e.provenance === 'owner_added' ? 'owner' : 'vet',
  }));
  const urls = await signedUrls(docRows.map((d) => d.storage_path));
  const documents: DocumentItem[] = docRows.map((d) => ({
    id: d.id, petId: d.pet_id, title: d.file_name, type: DOC_OUT[d.kind] ?? 'other', dateISO: clinicLocal(d.created_at).dateISO,
    source: d.uploaded_by === 'clinic' ? 'vet' : 'owner', uri: urls[d.storage_path] ?? null, pages: 1, fields: [], confirmed: true,
    searchText: d.file_name,
  }));
  const shareLinks: ShareLink[] = linkRows.map((l) => ({
    id: l.id, petId: l.pet_id, label: 'Shared record', url: `${typeof window !== 'undefined' ? window.location.origin : ''}/share/${l.token}`,
    createdISO: clinicLocal(l.created_at).dateISO, expiresISO: clinicLocal(l.expires_at).dateISO, scope: 'verified',
    revoked: new Date(l.expires_at).getTime() < Date.now(),
  }));
  const reminders = openReminders(reminderRows, visitRows, entryRows, nameOf);
  return { userId: s.user.id, clinic, clinics, petClinics, pets, visits, vaccines, documents, shareLinks, reminders };
}

/**
 * Which clinic reminders still need the owner:
 *  - a vaccine reminder is dropped once a newer record of the same vaccine exists (given again, or a newer due date);
 *  - a follow-up is dropped once the pet has a later visit that is booked, in progress or done.
 */
function openReminders(rows: Row[], visitRows: Row[], vaccineRows: Row[], nameOf: (cid: string) => string): ClinicReminder[] {
  const visitById = new Map(visitRows.map((v) => [v.id, v]));
  const sourceTime = (r: Row) => new Date(visitById.get(r.visit_id)?.created_at ?? 0).getTime();
  const latest = new Map<string, Row>();
  for (const r of rows.filter((x) => x.type === 'vaccine_due')) {
    const k = `${r.pet_id}:${r.source_key}`;
    const cur = latest.get(k);
    if (!cur || sourceTime(r) > sourceTime(cur) || (sourceTime(r) === sourceTime(cur) && r.due_on > cur.due_on)) latest.set(k, r);
  }
  const vaccines = [...latest.values()].filter((r) => {
    const from = visitById.get(r.visit_id);
    const fromDay = from ? clinicLocal(from.created_at).dateISO : '';
    // Given again after the visit that set this reminder (by the clinic or recorded by the owner): done.
    return !vaccineRows.some((e) => e.pet_id === r.pet_id && String(e.title).trim().toLowerCase() === r.source_key && e.visit_id !== r.visit_id && e.occurred_on > fromDay);
  });
  const followUps = rows.filter((r) => {
    if (r.type !== 'follow_up') return false;
    const from = visitById.get(r.visit_id);
    if (!from) return true;
    return !visitRows.some((v) => v.pet_id === r.pet_id && v.id !== from.id && !['cancelled', 'declined', 'no_show'].includes(v.status) && v.created_at > from.created_at);
  });
  return [...vaccines, ...followUps]
    .map((r) => {
      const cid = visitById.get(r.visit_id)?.clinic_id ?? null;
      return {
        id: r.id, petId: r.pet_id, kind: r.type === 'vaccine_due' ? 'vaccine' : 'follow_up', title: r.title, dueISO: r.due_on,
        visitId: r.visit_id ?? null, clinicId: cid, clinicName: cid ? nameOf(cid) : nameOf(''),
      } as ClinicReminder;
    })
    .sort((a, b) => a.dueISO.localeCompare(b.dueISO));
}

/** In-app notifications written by database triggers (visit requested, confirmed, another time suggested, declined). */
export type ServerNotification = { id: string; ts: number; title: string; body: string; read: boolean };
export async function loadNotifications(): Promise<ServerNotification[]> {
  try {
    // Owner-side notices only: a vet who also owns a pet gets the clinic's "new visit request" notices in the clinic app.
    const rows = await sb.select('notifications', `select=id,title,body,read_at,created_at&${ownerNotificationFilter}&order=created_at.desc&limit=50`);
    return rows.map((r) => ({ id: `srv-${r.id}`, ts: new Date(r.created_at).getTime(), title: r.title, body: r.body, read: Boolean(r.read_at) }));
  } catch {
    return []; // the notifications table arrives with migration 0014; until then the app simply has none from the clinic
  }
}

/** Dose log entries for the store's `doseLog` map, keyed `<dateISO>:<doseId>`. */
export async function loadDoseLog(): Promise<Record<string, { value: 'given' | 'skipped'; at: string; ts: number }>> {
  const since = addDaysISO(toISO(new Date()), -30);
  const s = await freshSession();
  const petIds = s ? await myPetIds(s.user.id) : [];
  if (!petIds.length) return {};
  const rows = await sb.select('dose_logs', `select=care_item_id,scheduled_for,status,logged_at,care_items!inner(pet_id)&care_items.pet_id=${inList(petIds)}&scheduled_for=gte.${since}T00:00:00Z`);
  const log: Record<string, { value: 'given' | 'skipped'; at: string; ts: number }> = {};
  rows.forEach((r) => {
    const l = clinicLocal(r.scheduled_for);
    log[`${l.dateISO}:${r.care_item_id}${DOSE_SEP}${hhmm(l.minutes)}`] = {
      value: r.status === 'skipped' ? 'skipped' : 'given', at: minutesToTime(l.minutes), ts: new Date(r.logged_at).getTime(),
    };
  });
  return log;
}

// -------------------------------------------------------------- writes
export const live = {
  logDose: (careItemId: string, dateISO: string, time: string, status: 'given' | 'skipped') =>
    sb.rpc('log_dose', { p_care_item: careItemId, p_scheduled: `${dateISO}T${time}:00${TZ_OFFSET}`, p_status: status }),

  async addPet(userId: string, displayName: string, id: string, p: Omit<Pet, 'id' | 'doses'>) {
    await sb.insert('pets', { id, created_by: userId, clinic_id: null, ...petPatchToDb(p) });
    await sb.insert('pet_members', { pet_id: id, user_id: userId, role: 'owner', display_name: displayName });
  },
  updatePet: (id: string, patch: Partial<Pet>) => {
    const body = petPatchToDb(patch);
    return Object.keys(body).length ? sb.update('pets', `id=eq.${id}`, body) : Promise.resolve(null);
  },
  /**
   * "Remove pet": deleted when the owner may (the clinic holds no records for it), otherwise the owner leaves the pet
   * and the clinic keeps its medical record. The owner's uploaded files go with a deleted pet.
   */
  async removePet(id: string): Promise<'deleted' | 'left'> {
    const r = (await sb.rpc('owner_remove_pet', { p_pet: id })) as { result: 'deleted' | 'left'; paths: string[] };
    if (r.result === 'deleted') await sb.removeFiles(r.paths ?? []).catch(() => null);
    return r.result;
  },
  /** Delete a document this account uploaded: the record (and what points at it), then the file. */
  async deleteDocument(id: string) {
    const path = (await sb.rpc('delete_document', { p_doc: id })) as string | null;
    if (path) await sb.removeFiles([path]).catch(() => null);
  },
  /** Owner-added vaccine record. Resolves to false when it could not be deleted (e.g. a clinic record). */
  deleteEntry: async (id: string) => (await sb.removeCount('health_entries', `id=eq.${id}`)) > 0,
  /** Revoke a share link: the link stops working at once. */
  revokeShareLink: async (id: string) => (await sb.removeCount('share_links', `id=eq.${id}`)) > 0,

  bookVisit: (clinicId: string, v: { id: string; petId: string; dateISO: string; time: string; reason: string; note?: string }) =>
    sb.insert('visits', {
      id: v.id, pet_id: v.petId, clinic_id: clinicId, status: 'requested', reason: v.reason,
      notes_for_doctor: v.note ?? null, requested_for: toStamp(v.dateISO, v.time),
    }),

  /** Needs migration 0013. Until it is pushed these fail and the store falls back to this device only. */
  /** A clinic passport / handoff code: the pet becomes this account's. */
  claimPet: (token: string) => sb.rpc('claim_pet_by_token', { p_token: token.trim() }),

  markNotificationRead: (srvId: string) =>
    sb.update('notifications', `id=eq.${srvId.replace(/^srv-/, '')}`, { read_at: new Date().toISOString() }),

  cancelVisit: (id: string) => sb.rpc('owner_cancel_visit', { p_visit: id }),
  /** Accept the time the clinic suggested: confirms the visit (token included) in one step. */
  acceptSuggestion: (id: string) => sb.rpc('owner_accept_suggestion', { p_visit: id }),
  /** The owner's own contact details (profiles row). */
  async loadContact(userId: string) {
    const rows = await sb.select('profiles', `select=display_name,phone,whatsapp,address,contact_confirmed_at&id=eq.${encodeURIComponent(userId)}`);
    return contactFromRow(rows[0]);
  },
  /** Saves the contact details; the server checks them and copies name, phone and WhatsApp onto the owner's pets. */
  saveContact: (c: OwnerContactInput) =>
    sb.rpc('save_owner_contact', { p_name: c.name.trim(), p_phone: c.phone.trim(), p_whatsapp: c.whatsapp?.trim() || null, p_address: c.address?.trim() || null }),
  rescheduleVisit: (id: string, dateISO: string, time: string) =>
    sb.rpc('owner_reschedule_visit', { p_visit: id, p_requested_for: toStamp(dateISO, time) }),

  addVaccine: (v: { id: string; petId: string; name: string; givenISO: string; nextDueISO?: string }) =>
    sb.insert('health_entries', {
      id: v.id, pet_id: v.petId, kind: 'vaccine', title: v.name, occurred_on: v.givenISO,
      due_on: v.nextDueISO ?? null, provenance: 'owner_added',
    }),

  /** Upload the file (when there is one) and record it. Resolves to the stored path. */
  async addDocument(d: { id: string; petId: string; title: string; type: DocType; uri: string | null }) {
    if (!d.uri) throw new ApiError(400, 'No file to upload');
    const blob = await (await fetch(d.uri)).blob();
    const safe = d.title.replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'document';
    const path = `${d.petId}/${d.id}-${safe}`;
    const s = await freshSession();
    if (!s) throw new ApiError(401, 'Signed out');
    const up = await fetch(`${URL_BASE}/storage/v1/object/documents/${path}`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${s.access_token}`, 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'false' },
      body: blob,
    });
    if (!up.ok) throw new ApiError(up.status, 'Upload failed');
    await sb.insert('documents', { id: d.id, pet_id: d.petId, kind: docKindToDb(d.type), file_name: d.title, storage_path: path, uploaded_by: 'owner' });
    return path;
  },

  createShareLink: (l: { id: string; petId: string; token: string; expiresISO: string }) =>
    sb.insert('share_links', { id: l.id, pet_id: l.petId, kind: 'share', token: l.token, claimable: false, expires_at: `${l.expiresISO}T23:59:59${TZ_OFFSET}` }),
};
