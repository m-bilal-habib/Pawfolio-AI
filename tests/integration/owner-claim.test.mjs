// Integration test against the linked Supabase project: claiming a clinic record from the WhatsApp link (migration 0029).
//  - the sign-in page's preview shows only the pet's and clinic's names, to anyone with the link;
//  - a new owner claims the pet: they see its visits, medicines and vaccines, the clinic sees "Claimed by owner", and
//    the owner name and phone the clinic recorded fill their empty profile (to confirm once, not confirmed for them);
//  - claiming again is harmless; a used, expired or unknown link and a pet another account owns are refused;
//  - an owner who already confirmed their details keeps them.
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
const ADMIN = mkUser("admin"), NEWOWNER = mkUser("newowner"), OTHER = mkUser("other"), VETERAN = mkUser("veteran");
const USERS = [ADMIN, NEWOWNER, OTHER, VETERAN];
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
let admin, newOwner, other, veteran, clinicId, anon;
const leoId = randomUUID(), bellaId = randomUUID(), visitId = randomUUID();
const passport = async (petId) => ok(await admin.rpc("create_passport", { p_pet: petId }));
const errOf = async (p) => (await p).error?.message ?? "";

describe("claiming a clinic record from the WhatsApp link", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [admin, newOwner, other, veteran] = await Promise.all(USERS.map(signIn));
    anon = client();
    clinicId = ok(await admin.rpc("create_clinic", { ...PROFILE, p_timezone: "Asia/Karachi", p_doctor: "Salim" }));
    sql(`insert into public.pets (id, name, species, sex, clinic_id, created_by, birth_date, dob_is_approx, owner_name, owner_phone, owner_whatsapp) values
  ('${leoId}', 'Leo', 'dog', 'male', '${clinicId}', '${ADMIN.id}', '2023-05-01', false, '  Ayesha   Khan ', '0300 7654321', '0300 7654321'),
  ('${bellaId}', 'Bella', 'cat', 'female', '${clinicId}', '${ADMIN.id}', '2022-02-02', false, 'Bella Owner', '0321 1111111', null);
insert into public.visits (id, pet_id, clinic_id, status, reason, verification, summary) values ('${visitId}', '${leoId}', '${clinicId}', 'done', 'Skin check', 'verified', '{"whatHappened":{"en":"Itchy skin caused by fleas."}}');
insert into public.visits (pet_id, clinic_id, status, reason, verification) values ('${bellaId}', '${clinicId}', 'done', 'Check', 'verified');
select set_config('request.jwt.claims', '{"sub":"${ADMIN.id}","role":"authenticated"}', false);
insert into public.care_items (pet_id, visit_id, type, title, dose, provenance, active) values ('${leoId}', '${visitId}', 'medicine', 'Bravecto', '1 chew', 'clinic_verified', true);
insert into public.health_entries (pet_id, visit_id, kind, title, occurred_on, due_on, provenance) values ('${leoId}', '${visitId}', 'vaccine', 'Rabies', current_date, current_date + 365, 'clinic_verified');
insert into public.weights (pet_id, date, kg) values ('${leoId}', current_date, 21.5);
update public.profiles set display_name = 'Veteran Owner', phone = '0333 2222222', contact_confirmed_at = now() where id = '${VETERAN.id}';`);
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
      (select count(*) from public.pets where id in ('${leoId}', '${bellaId}')) as pets,
      (select count(*) from public.share_links where pet_id in ('${leoId}', '${bellaId}')) as links`);
    assert.deepEqual([left.users, left.clinics, left.pets, left.links].map(Number), [0, 0, 0, 0], "temporary rows left behind");
  });

  it("previews only the pet's and clinic's names, to anyone with the link", async () => {
    const token = await passport(leoId);
    const preview = ok(await anon.rpc("claim_preview", { p_token: token }));
    assert.deepEqual(preview, { petName: "Leo", clinicName: `IT clinic ${tag}`, claimable: true });
    assert.equal(ok(await anon.rpc("claim_preview", { p_token: "no-such-token-123" })), null);
    assert.equal(ok(await anon.rpc("claim_preview", { p_token: "x" })), null);
  });

  it("refuses a claim without signing in, and an unknown link", async () => {
    const token = await passport(leoId);
    assert.ok(await errOf(anon.rpc("claim_pet_by_token", { p_token: token })), "anonymous claim refused");
    assert.match(await errOf(newOwner.rpc("claim_pet_by_token", { p_token: "no-such-token-123" })), /expired or is not valid/);
    assert.match(await errOf(newOwner.rpc("claim_pet_by_token", { p_token: "" })), /expired or is not valid/);
  });

  it("gives a new owner the whole record, fills their profile from the clinic, and marks the pet claimed", async () => {
    const token = await passport(leoId);
    const [before] = sql(`select owner_linked from public.pets where id = '${leoId}'`);
    assert.equal(before.owner_linked, false);
    assert.equal(ok(await newOwner.rpc("claim_pet_by_token", { p_token: token })), leoId);

    assert.equal((ok(await newOwner.from("visits").select("id").eq("pet_id", leoId))).length, 1, "sees the visit");
    assert.equal((ok(await newOwner.from("care_items").select("title").eq("pet_id", leoId).eq("type", "medicine")))[0].title, "Bravecto");
    assert.equal((ok(await newOwner.from("health_entries").select("title").eq("pet_id", leoId).eq("kind", "vaccine")))[0].title, "Rabies");
    assert.equal((ok(await newOwner.from("weights").select("kg").eq("pet_id", leoId))).length, 1, "sees the weight");

    const [prof] = ok(await newOwner.from("profiles").select("display_name, phone, whatsapp, contact_confirmed_at").eq("id", NEWOWNER.id));
    assert.deepEqual(prof, { display_name: "Ayesha Khan", phone: "0300 7654321", whatsapp: null, contact_confirmed_at: null });

    const [after] = sql(`select p.owner_linked, (select claimable from public.share_links where token = '${token}') as claimable,
      (select count(*) from public.pets where name = 'Leo' and clinic_id = '${clinicId}') as leos from public.pets p where p.id = '${leoId}'`);
    assert.deepEqual([after.owner_linked, after.claimable, Number(after.leos)], [true, false, 1], "claimed, link used up, no duplicate pet");
  });

  it("lets the owner claim again harmlessly, and refuses everyone else", async () => {
    const [{ token: used }] = sql(`select token from public.share_links where pet_id = '${leoId}' and not claimable limit 1`);
    assert.equal(ok(await newOwner.rpc("claim_pet_by_token", { p_token: used })), leoId, "same owner, same pet");
    assert.match(await errOf(other.rpc("claim_pet_by_token", { p_token: used })), /already used/);
    const fresh = await passport(leoId);
    assert.match(await errOf(other.rpc("claim_pet_by_token", { p_token: fresh })), /already linked to another Pawfolio account/);
    const [n] = sql(`select count(*) as n from public.pet_members where pet_id = '${leoId}' and role = 'owner'`);
    assert.equal(Number(n.n), 1, "still one owner");
    assert.equal(ok(await other.from("visits").select("id").eq("pet_id", leoId)).length, 0, "the other account sees nothing");
  });

  it("refuses an expired link", async () => {
    const token = await passport(bellaId);
    sql(`update public.share_links set expires_at = now() - interval '1 minute' where token = '${token}'`);
    assert.match(await errOf(other.rpc("claim_pet_by_token", { p_token: token })), /expired or was already used/);
    assert.equal(ok(await anon.rpc("claim_preview", { p_token: token })).claimable, false);
  });

  it("keeps the details an existing owner already confirmed", async () => {
    const token = await passport(bellaId);
    assert.equal(ok(await veteran.rpc("claim_pet_by_token", { p_token: token })), bellaId);
    const [prof] = ok(await veteran.from("profiles").select("display_name, phone").eq("id", VETERAN.id));
    assert.deepEqual(prof, { display_name: "Veteran Owner", phone: "0333 2222222" });
    const [pet] = sql(`select owner_name, owner_phone from public.pets where id = '${bellaId}'`);
    assert.deepEqual([pet.owner_name, pet.owner_phone], ["Veteran Owner", "0333 2222222"], "the owner's confirmed details reach the clinic");
  });
});
