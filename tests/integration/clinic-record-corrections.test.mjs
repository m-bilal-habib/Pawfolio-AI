// Integration test against the linked Supabase project: correcting the clinic's own records (migration 0028).
//  - staff cannot rewrite a vet-verified medicine or vaccine (only its reminder switch); a vet can;
//  - no one can move a record to another pet;
//  - only a vet stops a medicine or removes a record entered by mistake; owners' own records and visit entries are
//    never removed this way; a medicine with logged doses is stopped instead of removed; a removed vaccine takes its
//    "vaccine due" reminder with it.
//
// Creates temporary accounts on a .test domain, a temporary clinic and pets, and removes all of it afterwards.
// Needs: .env.local with the Supabase URL and anon key, and the Supabase CLI logged in and linked.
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
const ADMIN = mkUser("admin"), STAFF = mkUser("staff"), STRANGER = mkUser("stranger"), OWNER = mkUser("owner");
const USERS = [ADMIN, STAFF, STRANGER, OWNER];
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
  p_name: `IT clinic ${tag}`, p_address: "12 Main Boulevard", p_city: "Lahore", p_phone: "+92 42 3500 1122",
  p_email: `clinic-${tag}@pawfolio-tests.test`, p_hours: "Mon to Sat", p_website: "pawfolio-tests.test", p_registration: "PVMC-1",
};
let admin, staff, stranger, owner, clinicId;
const petId = randomUUID(), pet2Id = randomUUID(), visitId = randomUUID();
const medId = randomUUID(), loggedMedId = randomUUID(), spareMedId = randomUUID();
const vaccineId = randomUUID(), weightId = randomUUID(), ownerEntryId = randomUUID(), visitEntryId = randomUUID();

describe("clinic record corrections", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [admin, staff, stranger, owner] = await Promise.all(USERS.map(signIn));
    clinicId = ok(await admin.rpc("create_clinic", { ...PROFILE, p_timezone: "Asia/Karachi", p_doctor: "Salim" }));
    sql(`insert into public.clinic_members (clinic_id, user_id, role, is_admin) values ('${clinicId}', '${STAFF.id}', 'staff', false);
insert into public.pets (id, name, species, sex, clinic_id, created_by, birth_date, dob_is_approx) values
  ('${petId}', 'Oreo', 'cat', 'male', '${clinicId}', '${ADMIN.id}', '2024-03-12', false),
  ('${pet2Id}', 'Milo', 'dog', 'male', '${clinicId}', '${ADMIN.id}', '2023-01-02', false);
insert into public.pet_members (pet_id, user_id, role, display_name) values ('${petId}', '${OWNER.id}', 'owner', 'Ayesha');
insert into public.visits (id, pet_id, clinic_id, status, reason, verification) values ('${visitId}', '${petId}', '${clinicId}', 'done', 'Check', 'verified');
insert into public.visits (pet_id, clinic_id, status, reason, verification) values ('${pet2Id}', '${clinicId}', 'done', 'Check', 'verified');
select set_config('request.jwt.claims', '{"sub":"${ADMIN.id}","role":"authenticated"}', false);
insert into public.care_items (id, pet_id, visit_id, type, title, dose, provenance, active) values
  ('${medId}', '${petId}', '${visitId}', 'medicine', 'Otomax', '3 drops', 'clinic_verified', true),
  ('${loggedMedId}', '${petId}', '${visitId}', 'medicine', 'Meloxicam', '0.5 ml', 'clinic_verified', true),
  ('${spareMedId}', '${petId}', '${visitId}', 'medicine', 'Wrong entry', '1 tab', 'clinic_verified', true);
insert into public.dose_logs (care_item_id, scheduled_for, status, logged_by_name) values ('${loggedMedId}', now(), 'given', 'Ayesha');
insert into public.health_entries (id, pet_id, visit_id, kind, title, occurred_on, due_on, provenance) values
  ('${vaccineId}', '${petId}', '${visitId}', 'vaccine', 'Rabies', current_date, current_date + 365, 'clinic_verified'),
  ('${weightId}', '${petId}', '${visitId}', 'weight', 'Weight 4.2 kg', current_date, null, 'clinic_verified'),
  ('${visitEntryId}', '${petId}', '${visitId}', 'visit', 'Check', current_date, null, 'clinic_verified');
select set_config('request.jwt.claims', '{"sub":"${OWNER.id}","role":"authenticated"}', false);
insert into public.health_entries (id, pet_id, kind, title, occurred_on, provenance, created_by) values
  ('${ownerEntryId}', '${petId}', 'vaccine', 'Owner vaccine', current_date, 'owner_added', '${OWNER.id}');`);
  });

  after(() => {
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
      (select count(*) from public.pets where id in ('${petId}', '${pet2Id}')) as pets,
      (select count(*) from public.care_items where pet_id in ('${petId}', '${pet2Id}')) as care`);
    assert.deepEqual([left.users, left.clinics, left.pets, left.care].map(Number), [0, 0, 0, 0], "temporary rows left behind");
  });

  it("lets staff switch a reminder but not rewrite a vet-verified medicine or vaccine", async () => {
    assert.match((await staff.from("care_items").update({ dose: "30 drops" }).eq("id", medId)).error?.message ?? "", /Only a vet can change/);
    assert.match((await staff.from("health_entries").update({ due_on: "2030-01-01" }).eq("id", vaccineId)).error?.message ?? "", /Only a vet can change/);
    ok(await staff.from("care_items").update({ remind: false }).eq("id", medId));
    const [row] = sql(`select dose, remind from public.care_items where id = '${medId}'`);
    assert.deepEqual([row.dose, row.remind], ["3 drops", false]);
  });

  it("lets a vet correct a verified medicine", async () => {
    ok(await admin.from("care_items").update({ dose: "4 drops" }).eq("id", medId));
    const [row] = sql(`select dose from public.care_items where id = '${medId}'`);
    assert.equal(row.dose, "4 drops");
  });

  it("never moves a record to another pet", async () => {
    assert.match((await admin.from("care_items").update({ pet_id: pet2Id }).eq("id", medId)).error?.message ?? "", /cannot be moved/);
    assert.match((await owner.from("health_entries").update({ pet_id: pet2Id }).eq("id", ownerEntryId)).error?.message ?? "", /cannot be moved|row-level security/);
    const [row] = sql(`select pet_id from public.care_items where id = '${medId}'`);
    assert.equal(row.pet_id, petId);
  });

  it("lets only a vet stop a clinic medicine, within sensible dates", async () => {
    assert.match((await staff.rpc("stop_clinic_medicine", { p_item: medId })).error?.message ?? "", /Only a vet/);
    assert.match((await stranger.rpc("stop_clinic_medicine", { p_item: medId })).error?.message ?? "", /not on a patient of your clinic/);
    assert.match((await admin.rpc("stop_clinic_medicine", { p_item: medId, p_on: "2031-01-01" })).error?.message ?? "", /stop date/);
    assert.match((await admin.rpc("stop_clinic_medicine", { p_item: vaccineId })).error?.message ?? "", /not on a patient|Only a medicine/);
    ok(await admin.rpc("stop_clinic_medicine", { p_item: medId }));
    const [row] = sql(`select active, stopped_on is not null as stopped from public.care_items where id = '${medId}'`);
    assert.deepEqual([row.active, row.stopped], [false, true]);
  });

  it("lets only a vet remove the clinic's own mistaken records", async () => {
    assert.match((await staff.rpc("remove_clinic_record", { p_kind: "entry", p_id: weightId })).error?.message ?? "", /Only a vet/);
    assert.match((await stranger.rpc("remove_clinic_record", { p_kind: "entry", p_id: weightId })).error?.message ?? "", /not on a patient/);
    assert.match((await admin.rpc("remove_clinic_record", { p_kind: "entry", p_id: ownerEntryId })).error?.message ?? "", /the clinic entered/);
    assert.match((await admin.rpc("remove_clinic_record", { p_kind: "entry", p_id: visitEntryId })).error?.message ?? "", /the clinic entered/);
    assert.match((await admin.rpc("remove_clinic_record", { p_kind: "nope", p_id: weightId })).error?.message ?? "", /Unknown record kind/);
    assert.equal(ok(await admin.rpc("remove_clinic_record", { p_kind: "entry", p_id: weightId })), "removed");
    assert.equal(ok(await admin.rpc("remove_clinic_record", { p_kind: "care", p_id: spareMedId })), "removed");
    assert.equal(ok(await admin.rpc("remove_clinic_record", { p_kind: "care", p_id: loggedMedId })), "stopped", "doses were logged");
    const [c] = sql(`select (select count(*) from public.health_entries where id = '${weightId}') as weight,
      (select count(*) from public.care_items where id = '${spareMedId}') as spare,
      (select active from public.care_items where id = '${loggedMedId}') as logged_active,
      (select count(*) from public.dose_logs where care_item_id = '${loggedMedId}') as logs,
      (select count(*) from public.health_entries where id = '${ownerEntryId}') as owner_entry`);
    assert.deepEqual([Number(c.weight), Number(c.spare), c.logged_active, Number(c.logs), Number(c.owner_entry)], [0, 0, false, 1, 1]);
  });

  it("takes a removed vaccine's reminder with it", async () => {
    const [before] = sql(`select count(*) as n from public.care_items where visit_id = '${visitId}' and type = 'vaccine_due' and active`);
    assert.equal(Number(before.n), 1, "the vaccine made a reminder");
    assert.equal(ok(await admin.rpc("remove_clinic_record", { p_kind: "entry", p_id: vaccineId })), "removed");
    const [afterRow] = sql(`select (select count(*) from public.care_items where visit_id = '${visitId}' and type = 'vaccine_due' and active) as active_reminders,
      (select count(*) from public.health_entries where id = '${vaccineId}') as entry`);
    assert.deepEqual([Number(afterRow.active_reminders), Number(afterRow.entry)], [0, 0]);
  });
});
