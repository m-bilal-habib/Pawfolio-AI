import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { addDays, localDay } from "@/lib/dates";
import type { Tables } from "@/lib/database.types";
import { looksLikePhone, phoneKey, shareTokenFrom } from "@/lib/phone";
import { getActiveClinicId } from "@/lib/active-clinic";
import { dosesForDay, hasEnded, ruleFromDraft } from "@/shared/care-engine";
import {
  HealthEntryDraft,
  NewPatientInput,
  VisitDraft,
  type CalendarEvent,
  type CareItem,
  type CitedAnswer,
  type Doctor,
  type DoseLog,
  type HealthEntry,
  type Pet,
  type Visit,
  type VisitStatus,
} from "@/shared/schemas";
import { ScribeSoapDraft, type ScribeSession } from "@/shared/scribe";
import type { ClinicActivity, DataClient, PatientProfile, PetPatch, PreVisitInfo, QueueRow, TodayDose } from "./client";

/* Rows come back snake_case from Postgres. These mappers are the only place that knows. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type R = any;

const orUndef = <T,>(v: T | null | undefined): T | undefined => (v ?? undefined);

type PetRow = Tables<"pets"> & {
  neutered?: boolean | null;
  color_markings?: string | null;
  conditions?: string[] | null;
  owner_whatsapp?: string | null;
  dob_is_approx?: boolean | null;
  allergies_reviewed_at?: string | null;
  identity_source?: string | null;
};

const pet = (r: PetRow): Pet => ({
  id: r.id,
  name: r.name,
  species: r.species as Pet["species"],
  breed: orUndef(r.breed),
  sex: orUndef(r.sex) as Pet["sex"],
  birthDate: orUndef(r.birth_date),
  weightKg: r.weight_kg != null ? Number(r.weight_kg) : undefined,
  allergies: r.allergies ?? [],
  microchip: orUndef(r.microchip),
  ownerName: orUndef(r.owner_name),
  ownerPhone: orUndef(r.owner_phone),
  ownerLinked: !!r.owner_linked,
  neutered: r.neutered ?? undefined,
  colorMarkings: orUndef(r.color_markings),
  conditions: r.conditions ?? [],
  ownerWhatsapp: orUndef(r.owner_whatsapp),
  dobIsApprox: r.dob_is_approx ?? undefined,
  allergiesReviewedAt: orUndef(r.allergies_reviewed_at),
  identitySource: (r.identity_source as Pet["identitySource"] | null) ?? undefined,
  lastVisitOn: orUndef(r.last_visit_on),
  lastDoctorName: orUndef(r.last_doctor_name),
});

const visit = (r: Tables<"visits"> & { verification?: string | null; soap?: unknown; suggested_for?: string | null; decision_reason?: string | null }): Visit => ({
  id: r.id,
  petId: r.pet_id,
  clinicId: r.clinic_id,
  status: r.status as VisitStatus,
  reason: orUndef(r.reason),
  notesForDoctor: orUndef(r.notes_for_doctor),
  requestedFor: orUndef(r.requested_for),
  confirmedFor: orUndef(r.confirmed_for),
  suggestedFor: orUndef(r.suggested_for),
  decisionReason: orUndef(r.decision_reason),
  token: orUndef(r.token),
  summary: (r.summary as Visit["summary"] | null) ?? undefined,
  verification: (r.verification as Visit["verification"] | null) ?? undefined,
  soap: (r.soap as Visit["soap"] | null) ?? undefined,
  doctorId: orUndef(r.doctor_id),
  examinedByName: orUndef(r.examined_by_name),
  createdAt: r.created_at,
});

const care = (r: R): CareItem => ({
  id: r.id,
  petId: r.pet_id,
  type: r.type,
  title: r.title,
  dose: orUndef(r.dose),
  route: orUndef(r.route),
  indication: orUndef(r.indication),
  instructions: orUndef(r.instructions),
  rule: r.rule,
  visitId: orUndef(r.visit_id),
  provenance: r.provenance,
  active: r.active,
  remind: r.remind,
  stoppedOn: orUndef(r.stopped_on),
});

const entry = (r: R): HealthEntry => ({
  id: r.id,
  petId: r.pet_id,
  kind: r.kind,
  title: r.title,
  detail: orUndef(r.detail),
  occurredOn: r.occurred_on,
  provenance: r.provenance,
  dueOn: orUndef(r.due_on),
  visitId: orUndef(r.visit_id),
  documentId: orUndef(r.document_id),
});

const dose = (r: R): DoseLog => ({
  id: r.id,
  careItemId: r.care_item_id,
  scheduledFor: r.scheduled_for,
  status: r.status,
  loggedBy: r.logged_by_name,
  loggedAt: r.logged_at,
});

const doctor = (r: R): Doctor => ({
  id: r.id,
  clinicId: r.clinic_id,
  name: r.name,
  active: r.active !== false,
  urduName: orUndef(r.urdu_name),
  urduDetails: orUndef(r.urdu_details),
  qualifications: orUndef(r.qualifications),
  specialization: orUndef(r.specialization),
  designation: orUndef(r.designation),
  registrationNo: orUndef(r.registration_no),
  updatedAt: orUndef(r.updated_at),
});

const scribe = (r: R): ScribeSession => {
  const parse = (v: unknown) => {
    const p = v ? ScribeSoapDraft.safeParse(v) : null;
    return p?.success ? p.data : undefined;
  };
  return {
    id: r.id,
    status: r.status,
    petId: orUndef(r.pet_id),
    visitId: orUndef(r.visit_id),
    visitDate: r.visit_date,
    audioPath: orUndef(r.audio_path),
    durationSec: orUndef(r.duration_sec),
    draft: parse(r.draft),
    draftEdited: parse(r.draft_edited),
    error: orUndef(r.error),
    doctorId: orUndef(r.doctor_id),
    examinedByName: orUndef(r.examined_by_name),
    createdAt: r.created_at,
    updatedAt: orUndef(r.updated_at),
  };
};

const ACTIVE: VisitStatus[] = ["requested", "confirmed", "checked_in", "in_room"];
const QUEUED: VisitStatus[] = ["confirmed", "checked_in", "in_room"];
const CLINICAL = /\b(dose|dosage|how much|how many|diagnos\w*|what (disease|illness)|can i give|should i give|is it safe)\b/i;

/** Unwraps a Supabase result or throws its message. Rows are mapped by the functions above. */
function ok(res: { data: any; error: { message: string } | null }): any {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function createSupabaseClient(client: SupabaseClient): DataClient {
  // Untyped on purpose: rows are mapped by hand above.
  const sb = client as unknown as SupabaseClient<any, "public", any>;
  const invoke = async <T,>(name: string, body: unknown, timeoutMs?: number): Promise<T> => {
    const { data, error } = await sb.functions.invoke(name, { body: body as Record<string, unknown>, ...(timeoutMs ? { timeout: timeoutMs } : {}) });
    if (error) {
      const raw = `${(error as Error).name ?? ""} ${error.message ?? ""} ${String((error as { context?: unknown }).context ?? "")}`;
      if (/abort|timeout|timed out/i.test(raw)) throw new Error("This took too long. Check the connection and try again.");
      // Edge Function errors carry a JSON body with a friendly message.
      const ctx = (error as { context?: Response }).context;
      const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => undefined) : undefined;
      throw new Error(msg ?? error.message);
    }
    return data as T;
  };
  const uid = async () => {
    const { data } = await sb.auth.getUser();
    if (!data.user) throw new Error("Sign in first");
    return data.user;
  };
  /** The clinic this vet is working in now (the switcher's choice), else their first clinic. */
  const myClinic = async () => {
    const { data, error } = await sb.from("clinic_members").select("clinic_id, role");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("This account is not linked to a clinic.");
    const want = getActiveClinicId();
    return (data.find((m) => m.clinic_id === want) ?? data[0]) as { clinic_id: string; role: string };
  };
  /** Clinic-wide lists are limited to the active clinic. Null for accounts without a clinic (no filter). */
  const activeClinicId = async () => {
    try {
      return (await myClinic()).clinic_id;
    } catch {
      return null;
    }
  };
  const clinicPetIds = async (clinicId: string) =>
    new Set<string>(
      ok(await sb.from("pet_clinic_access").select("pet_id").eq("clinic_id", clinicId).is("revoked_at", null)).map((r: R) => r.pet_id),
    );
  // Owner reminders (vaccine due / follow-up, migration 0017) live in care_items too; clinic care lists leave them out.
  const NOT_REMINDER = "(vaccine_due,follow_up)";
  const careItems = async (petId: string): Promise<CareItem[]> =>
    ok(await sb.from("care_items").select("*").eq("pet_id", petId).not("type", "in", NOT_REMINDER)).map(care);

  return {
    listPets: async () => ok(await sb.from("pets").select("*").order("name")).map(pet),
    getPet: async (id) => {
      const r = ok(await sb.from("pets").select("*").eq("id", id).maybeSingle());
      return r ? pet(r) : null;
    },

    createOwnPet: async ({ name, species }) => {
      const user = await uid();
      const p = ok(await sb.from("pets").insert({ name, species, created_by: user.id }).select("*").single());
      ok(await sb.from("pet_members").insert({
        pet_id: p.id, user_id: user.id, role: "owner", display_name: user.email?.split("@")[0] ?? "Owner",
      }));
      return pet({ ...p, owner_linked: true });
    },

    todayDoses: async (petId, day): Promise<TodayDose[]> => {
      const items = await careItems(petId);
      const slots = items.flatMap((c) => dosesForDay(c, day));
      if (!slots.length) return [];
      const logs: DoseLog[] = ok(
        await sb.from("dose_logs").select("*")
          .in("care_item_id", [...new Set(slots.map((s) => s.careItemId))])
          .gte("scheduled_for", `${addDays(day, -1)}T00:00:00Z`)
          .lte("scheduled_for", `${addDays(day, 2)}T00:00:00Z`),
      ).map(dose);
      const key = (id: string, iso: string) => `${id}@${Date.parse(iso)}`;
      const byKey = new Map(logs.map((l) => [key(l.careItemId, l.scheduledFor), l]));
      return slots
        .map((slot) => ({ slot, log: byKey.get(key(slot.careItemId, slot.scheduledFor)) }))
        .sort((a, b) => Date.parse(a.slot.scheduledFor) - Date.parse(b.slot.scheduledFor));
    },

    logDose: async (input) =>
      dose(ok(await sb.rpc("log_dose", { p_care_item: input.careItemId, p_scheduled: input.scheduledFor, p_status: input.status }))),

    listCareItems: careItems,

    setReminder: async (id, remind) => {
      ok(await sb.from("care_items").update({ remind }).eq("id", id).select("id"));
    },

    calendarFeedUrl: async (petId) => {
      const user = await uid();
      const expires = new Date(Date.now() + 5 * 365 * 86_400_000).toISOString();
      const existing = ok(await sb.from("share_links").select("token").eq("pet_id", petId).eq("kind", "calendar")
        .gt("expires_at", new Date().toISOString()).limit(1).maybeSingle());
      const token = existing?.token ??
        ok(await sb.from("share_links").insert({ pet_id: petId, kind: "calendar", expires_at: expires, created_by: user.id }).select("token").single()).token;
      return `${env.supabaseUrl}/functions/v1/calendar?token=${token}`;
    },

    calendarEvents: async (petId, from, to) => {
      const out: CalendarEvent[] = [];
      const [items, entries, visits] = await Promise.all([
        careItems(petId),
        sb.from("health_entries").select("*").eq("pet_id", petId).gte("due_on", from).lte("due_on", to),
        sb.from("visits").select("*").eq("pet_id", petId).neq("status", "cancelled"),
      ]);
      for (let d = from; d <= to; d = addDays(d, 1)) {
        for (const c of items) if (dosesForDay(c, d).length) out.push({ date: d, kind: "dose", label: c.title });
      }
      for (const e of ok(entries).map(entry)) out.push({ date: e.dueOn!, kind: "vaccine", label: `${e.title} due` });
      for (const v of ok(visits).map(visit)) {
        const day = v.confirmedFor ? localDay(new Date(v.confirmedFor)) : undefined;
        if (day && day >= from && day <= to && v.status !== "done") out.push({ date: day, kind: "visit", label: v.reason ?? "Visit" });
        const next = v.summary?.nextVisitOn;
        if (next && next >= from && next <= to) out.push({ date: next, kind: "followup", label: "Recheck visit" });
      }
      return out;
    },

    timeline: async (petId, kinds) => {
      let q = sb.from("health_entries").select("*").eq("pet_id", petId).order("occurred_on", { ascending: false });
      if (kinds?.length) q = q.in("kind", kinds);
      return ok(await q).map(entry);
    },

    weightSeries: async (petId) =>
      ok(await sb.from("weights").select("date, kg").eq("pet_id", petId).order("date")).map((w: R) => ({ date: w.date, kg: Number(w.kg) })),

    addEntry: async (input, file) => {
      let documentId: string | undefined;
      if (file) {
        const path = `${input.petId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await sb.storage.from("documents").upload(path, file, { contentType: file.type });
        if (up.error) throw new Error(up.error.message);
        documentId = ok(
          await sb.from("documents").insert({ pet_id: input.petId, kind: "other", file_name: file.name, storage_path: path, uploaded_by: "owner" }).select("id").single(),
        ).id;
      }
      const row = ok(
        await sb.from("health_entries").insert({
          pet_id: input.petId,
          kind: input.kind,
          title: input.title,
          detail: input.detail ?? (file ? file.name : null),
          occurred_on: input.occurredOn,
          due_on: input.dueOn ?? null,
          provenance: file ? "from_document" : "owner_added",
          document_id: documentId ?? null,
        }).select("*").single(),
      );
      return entry(row);
    },

    listVisits: async (petId) => ok(await sb.from("visits").select("*").eq("pet_id", petId).order("created_at", { ascending: false })).map(visit),
    getVisit: async (id) => {
      const r = ok(await sb.from("visits").select("*").eq("id", id).maybeSingle());
      return r ? visit(r) : null;
    },

    requestVisit: async (input) => {
      if (!env.defaultClinicId) throw new Error("No clinic is set up yet (VITE_DEFAULT_CLINIC_ID).");
      const user = await uid();
      return visit(
        ok(await sb.from("visits").insert({
          pet_id: input.petId,
          clinic_id: env.defaultClinicId,
          status: "requested",
          reason: input.reason ?? null,
          notes_for_doctor: input.notesForDoctor ?? null,
          requested_for: input.requestedFor ?? null,
          created_by: user.id,
        }).select("*").single()),
      );
    },

    myQueue: async (petId) => {
      // Latest visit that is active, or was declined/missed in the last 3 days (so it never silently vanishes).
      const r = ok(await sb.from("visits").select("*").eq("pet_id", petId).in("status", [...ACTIVE, "cancelled", "no_show"]).order("created_at", { ascending: false }).limit(1).maybeSingle());
      if (!r) return null;
      if (!ACTIVE.includes(r.status) && Date.now() - Date.parse(r.created_at) > 3 * 86_400_000) return null;
      const pos = QUEUED.includes(r.status) ? ((await sb.rpc("queue_position", { p_visit: r.id })).data as number | null) : null;
      return { visit: visit(r), position: pos ?? undefined };
    },

    createShareLink: async (petId, ttlHours) => {
      const user = await uid();
      const r = ok(
        await sb.from("share_links").insert({ pet_id: petId, kind: "share", expires_at: new Date(Date.now() + ttlHours * 3_600_000).toISOString(), created_by: user.id }).select("*").single(),
      );
      return { id: r.id, petId: r.pet_id, token: r.token, expiresAt: r.expires_at };
    },

    ask: async (petId, question): Promise<CitedAnswer> => {
      if (CLINICAL.test(question)) {
        return { text: "I can't advise on diagnosis or doses. Please ask your clinic.", citations: [], refused: "clinical_advice" };
      }
      return invoke<CitedAnswer>("ask", { petId, question });
    },

    clinicQueue: async (): Promise<QueueRow[]> => {
      // Requests of any date, plus today's tokens, for the active clinic.
      const cid = await activeClinicId();
      let base = sb.from("visits").select("*, pets(*)").in("status", ACTIVE);
      if (cid) base = base.eq("clinic_id", cid);
      const rows = ok(
        await base
          .or(`status.eq.requested,token_day.eq.${localDay()},token_day.is.null`)
          .order("token", { ascending: true, nullsFirst: false }),
      );
      const queued = rows.filter((r: R) => QUEUED.includes(r.status));
      return rows.map((r: R) => ({
        visit: visit(r),
        pet: pet(r.pets),
        queuePosition: QUEUED.includes(r.status) ? queued.findIndex((x: R) => x.id === r.id) + 1 : undefined,
      }));
    },

    setVisitStatus: async (id, status, opts) =>
      visit(ok(await sb.rpc("set_visit_status", { p_visit: id, p_status: status, p_confirmed_for: opts?.confirmedFor ?? null }))),

    declineVisit: async (id, reason) => visit(ok(await sb.rpc("clinic_decline_visit", { p_visit: id, p_reason: reason }))),
    suggestVisitTime: async (id, time, note) =>
      visit(ok(await sb.rpc("clinic_suggest_visit_time", { p_visit: id, p_time: time, p_note: note ?? null }))),

    preVisitInfo: async (petId): Promise<PreVisitInfo> => {
      const [p, entries, last] = await Promise.all([
        sb.from("pets").select("*").eq("id", petId).single(),
        sb.from("health_entries").select("*").eq("pet_id", petId).in("kind", ["vaccine", "document"]).order("occurred_on", { ascending: false }),
        sb.from("visits").select("created_at").eq("pet_id", petId).eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const all: HealthEntry[] = ok(entries).map(entry);
      return {
        pet: pet(ok(p)),
        vaccines: all.filter((e) => e.kind === "vaccine"),
        documents: all.filter((e) => e.kind === "document"),
        lastVisitOn: ok(last)?.created_at?.slice(0, 10),
      };
    },

    searchPatients: async (q) => {
      const s = q.trim().replace(/[%,()*]/g, "");
      const cid = await activeClinicId();
      let query = cid
        ? sb.from("pets").select("*, pet_clinic_access!inner(clinic_id)").eq("pet_clinic_access.clinic_id", cid)
            .is("pet_clinic_access.revoked_at", null).order("name").limit(30)
        : sb.from("pets").select("*").order("name").limit(30);
      if (looksLikePhone(s)) query = query.ilike("owner_phone_digits", `%${phoneKey(s)}%`);
      else if (s) query = query.or(`name.ilike.%${s}%,owner_name.ilike.%${s}%`);
      return (ok(await query) as Tables<"pets">[]).map(pet);
    },

    recentPatients: async (limit = 12) => {
      const cid = await activeClinicId();
      const n = Math.min(Math.max(1, limit), 50);
      const query = cid
        ? sb.from("pets").select("*, pet_clinic_access!inner(clinic_id)").eq("pet_clinic_access.clinic_id", cid).is("pet_clinic_access.revoked_at", null)
        : sb.from("pets").select("*");
      const rows = ok(await query.not("last_visit_on", "is", null).order("last_visit_on", { ascending: false }).limit(n)) as Tables<"pets">[];
      return rows.map(pet);
    },

    createPatient: async (input) => {
      const v = NewPatientInput.parse(input);
      const clinic = await myClinic();
      const user = await uid();
      // The database trigger adds pet_clinic_access for the registering clinic. No owner account needed.
      return pet(
        ok(await sb.from("pets").insert({
          name: v.name.trim(), species: v.species, owner_name: v.ownerName?.trim() || null, owner_phone: v.ownerPhone.trim(),
          clinic_id: clinic.clinic_id, created_by: user.id,
        }).select("*").single()),
      );
    },

    addPetToClinic: async (tokenOrLink) => {
      const token = shareTokenFrom(tokenOrLink);
      if (!token) throw new Error("That does not look like a Pawfolio share link.");
      const clinic = await myClinic();
      const { data, error } = await sb.rpc("add_pet_to_clinic", { p_token: token, p_clinic: clinic.clinic_id });
      if (error) throw new Error(error.message.includes("expired") ? "This link has expired or is not valid." : error.message);
      const row = ok(await sb.from("pets").select("*").eq("id", data as string).single());
      return pet(row);
    },

    patientSnapshot: async (petId) => {
      const p = ok(await sb.from("pets").select("*").eq("id", petId).maybeSingle());
      if (!p) return null;
      const [items, entries, weights, upcoming] = await Promise.all([
        careItems(petId),
        sb.from("health_entries").select("*").eq("pet_id", petId).order("occurred_on", { ascending: false }),
        sb.from("weights").select("date, kg").eq("pet_id", petId).order("date"),
        sb.from("visits").select("*").eq("pet_id", petId).in("status", ACTIVE).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const all: HealthEntry[] = ok(entries).map(entry);
      const up = ok(upcoming);
      return {
        pet: pet(p),
        activeCare: items.filter((c) => c.active && !hasEnded(c, localDay())),
        vaccines: all.filter((e) => e.kind === "vaccine"),
        documents: all.filter((e) => e.kind === "document"),
        weights: ok(weights).map((w: R) => ({ date: w.date, kg: Number(w.kg) })),
        upcomingVisit: up ? visit(up) : undefined,
        summary: { points: [] },
      };
    },

    // The AI brief waits at most 25 seconds; the record below it never depends on it.
    previsitSummary: (petId) => invoke<{ points: { text: string; entryId?: string }[] }>("previsit-summary", { petId }, 25_000),

    saveVisit: async ({ petId, visitId, draft }) => {
      const clinic = await myClinic();
      const day = localDay();
      const medicines = draft.medicines.map((m) => ({ ...m, rule: ruleFromDraft(m, day) }));
      return visit(
        ok(await sb.rpc("save_visit", { p: { pet_id: petId, clinic_id: clinic.clinic_id, visit_id: visitId ?? null, day, draft: { ...draft, medicines } } })),
      );
    },

    createHandoff: async (visitId) => ok(await sb.rpc("create_handoff", { p_visit: visitId })) as string,

    clinicActivity: async (): Promise<ClinicActivity> => {
      const cid = await activeClinicId();
      const today = localDay();
      const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
      // visit_day is the clinic-local day the visit happened (computed by the database, migration 0023).
      let vq = sb.from("visits").select("id, status, token_day, visit_day").in("status", ["done", ...QUEUED]).gte("created_at", `${addDays(today, -30)}T00:00:00Z`);
      if (cid) vq = vq.eq("clinic_id", cid);
      const rows = ok(await vq) as { id: string; status: VisitStatus; token_day: string | null; visit_day: string | null }[];
      const done = rows.filter((r) => r.status === "done" && r.visit_day && r.visit_day >= days[0] && r.visit_day <= today);
      const doneIds = done.map((r) => r.id);
      let pq = sb.from("pet_clinic_access").select("pet_id", { count: "exact", head: true }).is("revoked_at", null);
      if (cid) pq = pq.eq("clinic_id", cid);
      const { count: patients, error: pErr } = await pq;
      if (pErr) throw pErr;
      const vaccines = doneIds.length
        ? ok(await sb.from("health_entries").select("id").eq("kind", "vaccine").in("visit_id", doneIds)).length
        : 0;
      return {
        days: days.map((day) => ({ day, visits: done.filter((r) => r.visit_day === day).length })),
        vaccinations: vaccines,
        seenToday: done.filter((r) => r.visit_day === today).length,
        waitingToday: rows.filter((r) => QUEUED.includes(r.status) && r.token_day === today).length,
        patients: patients ?? 0,
      };
    },

    followUps: async () => {
      const today = localDay();
      const horizon = addDays(today, 30);
      const [pets, visits, vaccines, items, logs] = await Promise.all([
        sb.from("pets").select("id, name"),
        sb.from("visits").select("*").not("summary", "is", null),
        sb.from("health_entries").select("*").eq("kind", "vaccine").not("due_on", "is", null).lte("due_on", horizon),
        sb.from("care_items").select("*").eq("active", true).not("type", "in", NOT_REMINDER),
        sb.from("dose_logs").select("care_item_id, scheduled_for, status").gte("scheduled_for", `${addDays(today, -8)}T00:00:00Z`),
      ]);
      // Only the active clinic's patients.
      const cid = await activeClinicId();
      const mine = cid ? await clinicPetIds(cid) : null;
      const inClinic = (r: R) => !mine || mine.has(r.pet_id);
      const names = new Map<string, string>(ok(pets).map((p: R) => [p.id, p.name]));
      const name = (id: string) => names.get(id) ?? "Patient";
      const given = new Set(ok(logs).filter((l: R) => l.status === "given").map((l: R) => `${l.care_item_id}@${Date.parse(l.scheduled_for)}`));

      const rechecks = (ok(visits).filter((v: R) => inClinic(v) && (!cid || v.clinic_id === cid)).map(visit) as Visit[])
        .filter((v) => v.summary?.nextVisitOn && v.summary.nextVisitOn <= horizon)
        .map((v) => ({ petId: v.petId, petName: name(v.petId), date: v.summary!.nextVisitOn!, reason: v.reason ?? "Recheck" }))
        .sort((a, b) => a.date.localeCompare(b.date));
      const vaccinesDue = (ok(vaccines).filter(inClinic).map(entry) as HealthEntry[])
        .map((e) => ({ petId: e.petId, petName: name(e.petId), vaccine: e.title, dueOn: e.dueOn! }))
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn));

      const byPet = new Map<string, { expected: number; given: number }>();
      for (const c of ok(items).filter(inClinic).map(care)) {
        const row = byPet.get(c.petId) ?? { expected: 0, given: 0 };
        for (let i = 1; i <= 7; i++) {
          for (const s of dosesForDay(c, addDays(today, -i))) {
            row.expected++;
            if (given.has(`${s.careItemId}@${Date.parse(s.scheduledFor)}`)) row.given++;
          }
        }
        byPet.set(c.petId, row);
      }
      const adherence = [...byPet.entries()]
        .filter(([, v]) => v.expected > 0)
        .map(([petId, v]) => ({ petId, petName: name(petId), ...v }));
      return { rechecks, vaccinesDue, adherence };
    },

    createScribeSession: async ({ audio, durationSec, petId, visitId, visitDate, doctorId }) => {
      const clinic = await myClinic();
      // Storage first: never send audio inside a JSON body.
      const path = `${clinic.clinic_id}/scribe/${crypto.randomUUID()}.wav`;
      const up = await sb.storage.from("documents").upload(path, audio, { contentType: "audio/wav" });
      if (up.error) throw new Error(up.error.message);
      const row = ok(
        await sb.from("scribe_sessions").insert({
          clinic_id: clinic.clinic_id,
          pet_id: petId ?? null,
          visit_id: visitId ?? null,
          audio_path: path,
          mime_type: "audio/wav",
          duration_sec: durationSec,
          visit_date: visitDate ?? localDay(),
          doctor_id: doctorId ?? null,
        }).select("*").single(),
      );
      try {
        await invoke("scribe-process", { session_id: row.id });
      } catch (e) {
        const message = (e as Error).message;
        await sb.from("scribe_sessions").update({ status: "failed", error: message }).eq("id", row.id);
        return scribe({ ...row, status: "failed", error: message });
      }
      return scribe({ ...row, status: "processing" });
    },

    getScribeSession: async (id) => {
      const r = ok(await sb.from("scribe_sessions").select("*").eq("id", id).maybeSingle());
      return r ? scribe(r) : null;
    },

    // Only the active clinic's sessions (a vet in two clinics must not see the other clinic's recordings here).
    listScribeSessions: async () => {
      const cid = await activeClinicId();
      let q = sb.from("scribe_sessions").select("*");
      if (cid) q = q.eq("clinic_id", cid);
      return ok(await q.order("created_at", { ascending: false }).limit(20)).map(scribe);
    },

    saveScribeEdits: async (id, edited, petId, doctorId) => {
      const patch: Record<string, unknown> = { draft_edited: edited };
      if (petId !== undefined) patch.pet_id = petId;
      if (doctorId !== undefined) patch.doctor_id = doctorId;
      ok(await sb.from("scribe_sessions").update(patch).eq("id", id).select("id"));
    },

    listDoctors: async (opts) => {
      const cid = await activeClinicId();
      if (!cid) return [];
      let q = sb.from("clinic_doctors").select("*").eq("clinic_id", cid);
      if (!opts?.includeArchived) q = q.eq("active", true);
      return ok(await q.order("name")).map(doctor);
    },

    addDoctor: async (name) => {
      const clinic = await myClinic();
      return doctor(ok(await sb.rpc("ensure_clinic_doctor", { p_clinic: clinic.clinic_id, p_name: name })));
    },

    setVisitDoctor: async (visitId, doctorId) => {
      ok(await sb.from("visits").update({ doctor_id: doctorId }).eq("id", visitId).select("id"));
    },

    assignVisitDoctor: async (visitId, doctorId) => {
      ok(await sb.rpc("set_visit_doctor", { p_visit: visitId, p_doctor: doctorId }));
    },

    saveDoctor: async (d) => {
      const clinic = await myClinic();
      const n = (s?: string) => s?.trim() || undefined;
      return doctor(
        ok(
          await sb.rpc("save_clinic_doctor", {
            p_clinic: clinic.clinic_id,
            // null adds a new profile
            p_doctor: (d.id ?? null) as string,
            p_name: d.name,
            p_urdu_name: n(d.urduName),
            p_urdu_details: n(d.urduDetails),
            p_qualifications: n(d.qualifications),
            p_specialization: n(d.specialization),
            p_designation: n(d.designation),
            p_registration: n(d.registrationNo),
          }),
        ),
      );
    },

    mergeDoctors: async (fromId, intoId) => {
      const clinic = await myClinic();
      const r = ok(await sb.rpc("merge_clinic_doctors", { p_clinic: clinic.clinic_id, p_from: fromId, p_into: intoId })) as { visits?: number; sessions?: number };
      return { visits: Number(r?.visits ?? 0), sessions: Number(r?.sessions ?? 0) };
    },

    stopMedicine: async (careItemId) => {
      // The clinic's own day (the database clock is UTC, a day behind in the early hours in Pakistan).
      ok(await sb.rpc("stop_clinic_medicine", { p_item: careItemId, p_on: localDay() }));
    },

    removeClinicRecord: async (kind, id) => {
      const r = ok(await sb.rpc("remove_clinic_record", { p_kind: kind, p_id: id }));
      return r === "stopped" ? "stopped" : "removed";
    },

    deleteDoctor: async (id) => {
      const clinic = await myClinic();
      const r = ok(await sb.rpc("delete_clinic_doctor", { p_clinic: clinic.clinic_id, p_doctor: id }));
      return r === "deleted" ? "deleted" : "archived";
    },

    restoreDoctor: async (id) => {
      const clinic = await myClinic();
      return doctor(ok(await sb.rpc("restore_clinic_doctor", { p_clinic: clinic.clinic_id, p_doctor: id })));
    },

    doctorUsage: async () => {
      const cid = await activeClinicId();
      if (!cid) return {};
      const rows = ok(await sb.rpc("clinic_doctor_usage", { p_clinic: cid })) as { doctor_id: string; visits: number; last_visit: string | null }[];
      return Object.fromEntries((rows ?? []).map((r) => [r.doctor_id, { visits: Number(r.visits), lastVisit: r.last_visit ?? undefined }]));
    },

    setReportUrdu: async (on) => {
      const clinic = await myClinic();
      ok(await sb.rpc("update_clinic_report_settings", { p_clinic: clinic.clinic_id, p_report_urdu: on }));
    },

    doctorPetIds: async (doctorId) => {
      const cid = await activeClinicId();
      let q = sb.from("visits").select("pet_id").eq("doctor_id", doctorId);
      if (cid) q = q.eq("clinic_id", cid);
      return [...new Set<string>(ok(await q).map((r: { pet_id: string }) => r.pet_id))];
    },

    retryScribeSession: async (id) => {
      await invoke("scribe-process", { session_id: id });
    },

    saveScribeVisit: async ({ sessionId, visitDate, plan, petId, newPet, identity }) => {
      const saved = visit(
        ok(
          await sb.rpc("save_scribe_visit", {
            p: {
              session_id: sessionId,
              day: visitDate,
              pet_id: petId ?? null,
              new_pet: newPet ? { name: newPet.name, species: newPet.species, owner_name: newPet.ownerName ?? null, owner_phone: newPet.ownerPhone ?? null } : null,
              plan,
            },
          }),
        ),
      );
      // The profile fills itself in. Blanks only, so this can never overwrite what the clinic already has.
      if (identity && Object.keys(identity).length) {
        const r = await sb.rpc("apply_pet_identity", { p_pet: saved.petId, p_identity: identity });
        if (r.error) console.warn("apply_pet_identity failed (the visit itself was saved):", r.error.message);
      }
      return saved;
    },

    patientProfile: async (petId): Promise<PatientProfile | null> => {
      const today = localDay();
      const [p, w, e, c, v, t] = await Promise.all([
        sb.from("pets").select("*").eq("id", petId).maybeSingle(),
        sb.from("weights").select("date, kg").eq("pet_id", petId).order("date"),
        sb.from("health_entries").select("*").eq("pet_id", petId).order("occurred_on", { ascending: false }),
        sb.from("care_items").select("*").eq("pet_id", petId).not("type", "in", NOT_REMINDER),
        sb.from("visits").select("*").eq("pet_id", petId).order("created_at", { ascending: false }),
        sb.from("test_orders").select("*").eq("pet_id", petId).order("created_at", { ascending: false }),
      ]);
      const pr = ok(p);
      if (!pr) return null;
      const items: CareItem[] = ok(c).map(care);
      const visits: Visit[] = ok(v).map(visit);
      const timeline: HealthEntry[] = ok(e).map(entry);

      // Owner-reported adherence: scheduled doses in the last 7 full days vs doses logged as given.
      let adherence = { expected: 0, given: 0 };
      if (items.length) {
        const logs = ok(
          await sb.from("dose_logs").select("care_item_id, scheduled_for, status")
            .in("care_item_id", items.map((x) => x.id)).gte("scheduled_for", `${addDays(today, -8)}T00:00:00Z`),
        );
        const given = new Set(logs.filter((l: R) => l.status === "given").map((l: R) => `${l.care_item_id}@${Date.parse(l.scheduled_for)}`));
        for (const item of items) {
          for (let i = 1; i <= 7; i++) {
            for (const s of dosesForDay(item, addDays(today, -i))) {
              adherence.expected++;
              if (given.has(`${s.careItemId}@${Date.parse(s.scheduledFor)}`)) adherence.given++;
            }
          }
        }
      }

      // Next visit: the earliest future recheck date or confirmed appointment.
      const candidates: { on: string; reason?: string }[] = [];
      for (const x of visits) {
        const n = x.summary?.nextVisitOn;
        if (n && n >= today) candidates.push({ on: n, reason: x.reason ?? "Follow-up" });
        if (x.confirmedFor && ["confirmed", "checked_in", "in_room"].includes(x.status) && localDay(new Date(x.confirmedFor)) >= today) {
          candidates.push({ on: localDay(new Date(x.confirmedFor)), reason: x.reason ?? "Appointment" });
        }
      }
      candidates.sort((a, b) => a.on.localeCompare(b.on));

      return {
        pet: pet(pr),
        weights: ok(w).map((x: R) => ({ date: x.date, kg: Number(x.kg) })),
        timeline,
        vaccines: timeline.filter((x) => x.kind === "vaccine"),
        care: items,
        adherence,
        nextVisit: candidates[0],
        visits: visits.filter((x) => x.status === "done"),
        tests: ok(t).map((x: R) => ({ id: x.id, name: x.name, status: x.status, createdAt: x.created_at, resultDocumentId: x.result_document_id ?? undefined })),
      };
    },

    uploadClinicReport: async (input, file) => {
      const MAX = 15 * 1024 * 1024;
      if (file.size > MAX) throw new Error("That file is over 15 MB. Please upload a smaller PDF or photo.");
      if (!/^(application\/pdf|image\/)/.test(file.type)) throw new Error("Upload a PDF or a photo (JPG, PNG).");
      const clinic = await myClinic();
      const docId = crypto.randomUUID();
      const path = `${input.petId}/${docId}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`;
      const up = await sb.storage.from("documents").upload(path, file, { contentType: file.type });
      if (up.error) throw new Error(up.error.message);
      const ins = await sb.from("documents").insert({
        id: docId, pet_id: input.petId, kind: input.kind, file_name: input.title.trim() || file.name, storage_path: path, uploaded_by: "clinic",
      });
      if (ins.error) {
        await sb.storage.from("documents").remove([path]); // no orphan file if the record could not be saved
        throw new Error(ins.error.message);
      }
      // Timeline entry: verified when a vet uploads, a draft (shown after a vet checks it) when staff do.
      ok(await sb.from("health_entries").insert({
        pet_id: input.petId, kind: "document", title: input.title.trim() || file.name, occurred_on: localDay(),
        provenance: clinic.role === "vet" ? "clinic_verified" : "clinic_draft", document_id: docId,
      }).select("id"));
      if (input.testOrderId) {
        ok(await sb.from("test_orders").update({ status: "resulted", result_document_id: docId, resulted_at: new Date().toISOString() })
          .eq("id", input.testOrderId).select("id"));
      }
    },

    documentUrl: async (documentId) => {
      const d = ok(await sb.from("documents").select("storage_path").eq("id", documentId).maybeSingle());
      if (!d) return null;
      const s = await sb.storage.from("documents").createSignedUrl(d.storage_path, 600);
      return s.data?.signedUrl ?? null;
    },

    recordingUrl: async (audioPath) => {
      const s = await sb.storage.from("documents").createSignedUrl(audioPath, 600);
      if (s.error) throw s.error;
      return s.data?.signedUrl ?? null;
    },

    updatePet: async (petId, patch: PetPatch) => {
      const row: Record<string, unknown> = {};
      const map: Record<string, string> = {
        name: "name", species: "species", breed: "breed", sex: "sex", birthDate: "birth_date", dobIsApprox: "dob_is_approx",
        neutered: "neutered", colorMarkings: "color_markings", ownerName: "owner_name", ownerPhone: "owner_phone",
        ownerWhatsapp: "owner_whatsapp", microchip: "microchip", conditions: "conditions", allergies: "allergies",
      };
      for (const [k, col] of Object.entries(map)) {
        const v = (patch as Record<string, unknown>)[k];
        if (v !== undefined) row[col] = typeof v === "string" && v.trim() === "" ? null : v;
      }
      if (patch.allergiesReviewed) row.allergies_reviewed_at = new Date().toISOString();
      return pet(ok(await sb.from("pets").update(row).eq("id", petId).select("*").single()));
    },

    createPassport: async (petId) => ok(await sb.rpc("create_passport", { p_pet: petId })) as string,

    verifyVisit: async (visitId) => visit(ok(await sb.rpc("verify_visit", { p_visit: visitId }))),

    listAwaitingVet: async () => {
      const cid = await activeClinicId();
      let query = sb.from("visits").select("*, pets(*)").eq("verification", "awaiting_vet");
      if (cid) query = query.eq("clinic_id", cid);
      return ok(await query.order("created_at", { ascending: false })).map((r: R) => ({ visit: visit(r), pet: pet(r.pets) }));
    },

    getScribeAudio: async (id) => {
      const r = ok(await sb.from("scribe_sessions").select("audio_path").eq("id", id).single());
      const dl = await sb.storage.from("documents").download(r.audio_path);
      if (dl.error || !dl.data) throw new Error("Could not read the recording from storage.");
      return dl.data;
    },

    setScribeDraft: async (id, draft) => {
      ok(await sb.from("scribe_sessions").update({ status: "ready", draft, error: null }).eq("id", id).select("id"));
    },

    captureEntries: async (petId, file) => {
      const res = await invoke<{ entries: unknown[] }>("capture", { petId, mode: "records", mime: file.type, dataBase64: await toBase64(file) });
      return res.entries.map((e) => HealthEntryDraft.parse(e));
    },

    captureVisitDraft: async (petId, file) => {
      const res = await invoke<{ draft: unknown }>("capture", { petId, mode: "visit", mime: file.type, dataBase64: await toBase64(file) });
      return VisitDraft.parse(res.draft);
    },
  };
}
