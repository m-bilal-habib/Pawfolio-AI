// Integration test against the linked Supabase project: the reads behind the redesigned clinic dashboard, queue
// progress, Quick Visit and Scribe playback (clinic-app/src/data/supabase.ts: clinicActivity, recentPatients,
// recordingUrl). It makes the same PostgREST and Storage calls and checks the access rules they rely on:
//  - visit_day (the clinic-local day of a visit) can be read through the API and counts completed visits per day;
//  - the patient count, recent patients and vaccines are the clinic's own; another clinic sees none of them;
//  - a Scribe recording plays only for members of its clinic (short-lived signed link).
//
// Creates temporary accounts on a .test domain, two temporary clinics, pets, visits and a recording, and removes all
// of it afterwards. Needs: .env.local with the Supabase URL and anon key, and the Supabase CLI logged in and linked.
// Run from the repo root: npm run test:integration
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";

const ROOT = resolve(import.meta.dirname, "../..");
const require = createRequire(join(ROOT, "mobile/package.json"));
const { createClient } = require("@supabase/supabase-js");

const env = {};
for (const line of readFileSync(join(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const URL = env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
assert.ok(URL && KEY, "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local");

/** Runs SQL through the Supabase CLI (service access), returning the JSON rows. */
function sql(text) {
  const dir = mkdtempSync(join(tmpdir(), "pawfolio-it-"));
  const file = join(dir, "q.sql");
  writeFileSync(file, text);
  try {
    const out = execFileSync("npx", ["supabase", "db", "query", "--remote", "--yes", "-o", "json", "-f", file], {
      cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32",
    }).toString();
    const j = JSON.parse(out.slice(out.indexOf("{")));
    return j.rows ?? [];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const tag = randomBytes(4).toString("hex");
const mkUser = (role) => ({ id: randomUUID(), email: `it-${tag}-${role}@pawfolio-tests.test`, pw: randomBytes(18).toString("base64url") });
const userSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.pw}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":true}', 'email', now(), now(), now());`;

const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(u) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.pw });
  if (error) throw new Error(`${u.email}: ${error.message}`);
  return c;
}
const ok = (r) => {
  assert.ifError(r.error);
  return r.data;
};


const PROFILE = {
  p_address: "12 Main Boulevard", p_city: "Lahore", p_phone: "+92 42 3500 1122",
  p_hours: "Mon to Sat", p_website: "pawfolio-tests.test", p_registration: "PVMC-1",
};
const ADMIN = mkUser("admin"), STAFF = mkUser("staff"), STRANGER = mkUser("stranger");
const USERS = [ADMIN, STAFF, STRANGER];
let admin, staff, stranger, clinicId, otherClinicId, today;
const oreo = randomUUID(), milo = randomUUID(), kiwi = randomUUID(), outsider = randomUUID();
const doneToday = randomUUID(), doneEarlier = randomUUID(), doneOld = randomUUID(), waiting = randomUUID(), otherDone = randomUUID();
const audioPath = () => `${clinicId}/scribe/it-${tag}.wav`;

describe("clinic dashboard reads", () => {
  before(async () => {
    try {
      await seed();
    } catch (e) {
      await cleanUp(); // a failed seed must not leave temporary rows behind
      throw e;
    }
  });
  after(cleanUp);

  async function seed() {
    sql(USERS.map(userSql).join("\n"));
    [admin, staff, stranger] = await Promise.all(USERS.map(signIn));
    clinicId = ok(await admin.rpc("create_clinic", { ...PROFILE, p_name: `IT clinic ${tag}`, p_email: `clinic-${tag}@pawfolio-tests.test`, p_timezone: "Asia/Karachi", p_doctor: "Doctor One" }));
    otherClinicId = ok(await stranger.rpc("create_clinic", { ...PROFILE, p_name: `IT clinic ${tag} other`, p_email: `other-${tag}@pawfolio-tests.test`, p_timezone: "Asia/Karachi", p_doctor: "Doctor Two" }));
    [{ today }] = sql("select (now() at time zone 'Asia/Karachi')::date::text as today");
    sql(`insert into public.clinic_members (clinic_id, user_id, role, is_admin) values ('${clinicId}', '${STAFF.id}', 'staff', false);
insert into public.pets (id, name, species, clinic_id, created_by) values
  ('${oreo}', 'Oreo', 'cat', '${clinicId}', '${ADMIN.id}'),
  ('${milo}', 'Milo', 'dog', '${clinicId}', '${ADMIN.id}'),
  ('${kiwi}', 'Kiwi', 'bird', '${clinicId}', '${ADMIN.id}'),
  ('${outsider}', 'Outsider', 'dog', '${otherClinicId}', '${STRANGER.id}');
select set_config('request.jwt.claims', '{"sub":"${ADMIN.id}","role":"authenticated"}', false);
-- visit_day reads summary.savedAt first: one visit today, one three days ago, one forty days ago (outside the window).
insert into public.visits (id, pet_id, clinic_id, status, reason, verification, summary) values
  ('${doneToday}', '${oreo}', '${clinicId}', 'done', 'Check', 'verified', jsonb_build_object('savedAt', now())),
  ('${doneEarlier}', '${milo}', '${clinicId}', 'done', 'Check', 'verified', jsonb_build_object('savedAt', now() - interval '3 days')),
  ('${doneOld}', '${milo}', '${clinicId}', 'done', 'Old', 'verified', jsonb_build_object('savedAt', now() - interval '40 days')),
  ('${otherDone}', '${outsider}', '${otherClinicId}', 'done', 'Elsewhere', 'awaiting_vet', jsonb_build_object('savedAt', now()));
insert into public.visits (id, pet_id, clinic_id, status, reason, token, token_day) values
  ('${waiting}', '${kiwi}', '${clinicId}', 'checked_in', 'Wing check', 1, '${today}');
insert into public.health_entries (pet_id, visit_id, kind, title, occurred_on, due_on, provenance) values
  ('${oreo}', '${doneToday}', 'vaccine', 'Rabies', current_date, current_date + 365, 'clinic_verified');
select set_config('request.jwt.claims', '{"sub":"${STRANGER.id}","role":"authenticated"}', false);
insert into public.health_entries (pet_id, visit_id, kind, title, occurred_on, due_on, provenance) values
  ('${outsider}', '${otherDone}', 'vaccine', 'Rabies', current_date, current_date + 365, 'clinic_verified');
update public.pets set last_visit_on = '${today}'::date where id = '${oreo}';
update public.pets set last_visit_on = '${today}'::date - 3 where id = '${milo}';`);
    const up = await admin.storage.from("documents").upload(audioPath(), new Blob([new Uint8Array(64)], { type: "audio/wav" }), { contentType: "audio/wav" });
    assert.ifError(up.error);
  }

  async function cleanUp() {
    if (clinicId) await admin?.storage.from("documents").remove([audioPath()]);
    const ids = USERS.map((u) => `'${u.id}'`).join(",");
    sql(`do $$
declare
  v_users uuid[] := array[${ids}]::uuid[];
  v_clinics uuid[] := array(select clinic_id from public.clinic_members where user_id = any(v_users));
  v_pets uuid[] := array(select id from public.pets where created_by = any(v_users) or clinic_id = any(v_clinics));
  r record;
begin
  delete from public.dose_logs where care_item_id in (select id from public.care_items where pet_id = any(v_pets));
  for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'pet_id' and t.table_type = 'BASE TABLE' and c.table_name <> 'pets' loop
    execute format('delete from public.%I where pet_id = any($1)', r.table_name) using v_pets;
  end loop;
  for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'clinic_id' and t.table_type = 'BASE TABLE' and c.table_name not in ('clinics', 'pets') loop
    execute format('delete from public.%I where clinic_id = any($1)', r.table_name) using v_clinics;
  end loop;
  delete from public.pets where id = any(v_pets);
  delete from public.clinic_members where user_id = any(v_users);
  delete from public.clinics where id = any(v_clinics);
  delete from public.notifications where user_id = any(v_users);
  delete from public.owner_data where user_id = any(v_users);
  delete from auth.identities where user_id = any(v_users);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`);
    const [left] = sql(`select (select count(*) from auth.users where email like 'it-${tag}-%') as users,
      (select count(*) from public.clinics where name like 'IT clinic ${tag}%') as clinics,
      (select count(*) from public.pets where id in ('${oreo}', '${milo}', '${kiwi}', '${outsider}')) as pets,
      (select count(*) from storage.objects where name = '${clinicId}/scribe/it-${tag}.wav') as audio`);
    assert.deepEqual([left.users, left.clinics, left.pets, left.audio].map(Number), [0, 0, 0, 0], "temporary rows left behind");
  }

  /** The visits query of clinicActivity(), as a given user. */
  const activityRows = (c, cid) =>
    c.from("visits").select("id, status, token_day, visit_day").in("status", ["done", "confirmed", "checked_in", "in_room"])
      .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).eq("clinic_id", cid);

  it("reads each visit's clinic-local day and counts the last 7 days", async () => {
    const rows = ok(await activityRows(staff, clinicId));
    const day = (id) => rows.find((r) => r.id === id)?.visit_day;
    assert.equal(day(doneToday), today);
    const threeAgo = new Date(`${today}T00:00:00Z`);
    threeAgo.setUTCDate(threeAgo.getUTCDate() - 3);
    assert.equal(day(doneEarlier), threeAgo.toISOString().slice(0, 10));
    // created_at is now for every seeded row, so the 40-day-old visit is still returned; its visit_day keeps it out of the week.
    const weekStart = new Date(`${today}T00:00:00Z`);
    weekStart.setUTCDate(weekStart.getUTCDate() - 6);
    const inWeek = rows.filter((r) => r.status === "done" && r.visit_day >= weekStart.toISOString().slice(0, 10) && r.visit_day <= today);
    assert.deepEqual(inWeek.map((r) => r.id).sort(), [doneToday, doneEarlier].sort());
    const waitingToday = rows.filter((r) => ["confirmed", "checked_in", "in_room"].includes(r.status) && r.token_day === today);
    assert.deepEqual(waitingToday.map((r) => r.id), [waiting]);
  });

  it("counts the clinic's own vaccines and patients", async () => {
    const vaccines = ok(await staff.from("health_entries").select("id").eq("kind", "vaccine").in("visit_id", [doneToday, doneEarlier, otherDone]));
    assert.equal(vaccines.length, 1, "the other clinic's vaccine is not visible");
    const { count, error } = await staff.from("pet_clinic_access").select("pet_id", { count: "exact", head: true }).is("revoked_at", null).eq("clinic_id", clinicId);
    assert.ifError(error);
    assert.equal(count, 3);
  });

  it("lists recent patients newest first, only those with a visit", async () => {
    const rows = ok(await staff.from("pets").select("*, pet_clinic_access!inner(clinic_id)").eq("pet_clinic_access.clinic_id", clinicId)
      .is("pet_clinic_access.revoked_at", null).not("last_visit_on", "is", null).order("last_visit_on", { ascending: false }).limit(12));
    assert.deepEqual(rows.map((p) => p.name), ["Oreo", "Milo"]);
  });

  it("shows another clinic none of it", async () => {
    assert.deepEqual(ok(await activityRows(stranger, clinicId)), []);
    const { count } = await stranger.from("pet_clinic_access").select("pet_id", { count: "exact", head: true }).is("revoked_at", null).eq("clinic_id", clinicId);
    assert.equal(count ?? 0, 0);
    const pets = ok(await stranger.from("pets").select("id").in("id", [oreo, milo, kiwi]));
    assert.deepEqual(pets, []);
  });

  it("plays a recording only for members of its clinic", async () => {
    const mine = await staff.storage.from("documents").createSignedUrl(audioPath(), 600);
    assert.ifError(mine.error);
    assert.match(mine.data.signedUrl, /token=/);
    const r = await fetch(mine.data.signedUrl);
    assert.equal(r.status, 200);
    assert.equal((await r.arrayBuffer()).byteLength, 64);
    const theirs = await stranger.storage.from("documents").createSignedUrl(audioPath(), 600);
    assert.ok(theirs.error || !theirs.data?.signedUrl, "an outsider got a link to the recording");
  });
});
