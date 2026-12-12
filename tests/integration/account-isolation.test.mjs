// Integration test against the linked Supabase project: one account that is both a vet and a pet owner.
// Creates temporary accounts on a .test domain and a temporary clinic, and removes all of it afterwards.
//
// Needs: .env.local with the Supabase URL and anon key, and the Supabase CLI logged in and linked (it runs SQL to
// create and remove the temporary accounts). Run from the repo root: npm run test:integration
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { inList, isOwnerNotification, ownerNotificationFilter, ownPetIds } from "../../mobile/src/ownerScope.ts";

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
const DUAL = mkUser("vet-owner"), OTHER = mkUser("owner"), STRANGER = mkUser("stranger");
const USERS = [DUAL, OTHER, STRANGER];
const userSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.pw}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":true}', 'email', now(), now(), now());`;

async function signIn(u) {
  const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.pw });
  if (error) throw new Error(`${u.email}: ${error.message}`);
  return c;
}
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/** A REST call with the signed-in user's token, using the same query strings as mobile/src/backend.ts. */
async function rest(c, path) {
  const { data } = await c.auth.getSession();
  const r = await fetch(`${URL}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${data.session.access_token}` } });
  assert.equal(r.status, 200, `${path} -> ${r.status}`);
  return r.json();
}

/** The owner app's own-pet scope, exactly as mobile/src/backend.ts builds it. */
async function ownerAppPets(c, userId) {
  const ids = ownPetIds(await rest(c, `pet_members?select=pet_id&user_id=eq.${userId}`));
  if (!ids.length) return [];
  return rest(c, `pets?select=id,name&id=${inList(ids)}&order=created_at`);
}

let dual, other, stranger, clinicId;
const ownBruno = randomUUID(), otherBruno = randomUUID();
let walkIn;

describe("one account as both vet and pet owner", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [dual, other, stranger] = await Promise.all(USERS.map(signIn));
    const made = await dual.rpc("create_clinic", { p_name: `IT clinic ${tag}`, p_phone: "042 3500 1122", p_address: "1 Test Road, Block A", p_city: "Lahore", p_email: "clinic@pawfolio-tests.test", p_timezone: "Asia/Karachi" });
    assert.ifError(made.error);
    clinicId = made.data;
    assert.ifError((await dual.rpc("set_clinic_accepts_new_patients", { p_clinic: clinicId, p_on: true })).error);
    // The vet's own pet, added in the owner app
    for (const [c, u, id] of [[dual, DUAL, ownBruno], [other, OTHER, otherBruno]]) {
      assert.ifError((await c.from("pets").insert({ id, name: "Bruno", species: "dog", created_by: u.id })).error);
      assert.ifError((await c.from("pet_members").insert({ pet_id: id, user_id: u.id, role: "owner", display_name: "Owner" })).error);
    }
    // A walk-in at the same clinic: another person's dog, also called Bruno (as the clinic app registers it)
    const w = await dual.from("pets").insert({ name: "Bruno", species: "dog", owner_name: "Saleem", owner_phone: "0300 1234567", clinic_id: clinicId, created_by: DUAL.id }).select("*").single();
    assert.ifError(w.error);
    walkIn = w.data;
    // Another owner's Bruno becomes a patient of the clinic by booking there
    assert.ifError((await other.from("visits").insert({ pet_id: otherBruno, clinic_id: clinicId, status: "requested", reason: "IT check-up", requested_for: `${day(3)}T11:00:00+05:00` })).error);
  });

  after(() => {
    const ids = USERS.map((u) => `'${u.id}'`).join(",");
    sql(`do $$
declare
  v_users uuid[] := array[${ids}]::uuid[];
  v_clinics uuid[] := array(select id from public.clinics where name = 'IT clinic ${tag}');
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
  delete from public.notifications where user_id = any(v_users);
  delete from public.owner_data where user_id = any(v_users);
  delete from public.pets where id = any(v_pets);
  delete from public.clinic_members where user_id = any(v_users);
  delete from public.clinics where id = any(v_clinics);
  delete from auth.identities where user_id = any(v_users);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`);
    const [left] = sql(`select (select count(*) from auth.users where email like 'it-${tag}-%') as users,
      (select count(*) from public.clinics where name = 'IT clinic ${tag}') as clinics,
      (select count(*) from public.pets where id in ('${ownBruno}', '${otherBruno}', '${walkIn?.id ?? ownBruno}')) as pets`);
    assert.deepEqual([Number(left.users), Number(left.clinics), Number(left.pets)], [0, 0, 0], "temporary rows left behind");
  });

  it("as a vet the account can read the clinic's patients (why the owner app must scope)", async () => {
    const { data } = await dual.from("pets").select("id");
    const ids = (data ?? []).map((p) => p.id);
    assert.ok(ids.includes(walkIn.id) && ids.includes(otherBruno) && ids.includes(ownBruno));
  });

  it("the owner app shows only the account's own pet, never clinic patients with the same name", async () => {
    const pets = await ownerAppPets(dual, DUAL.id);
    assert.deepEqual(pets.map((p) => p.id), [ownBruno]);
  });

  it("registering a walk-in does not make the vet a member of that pet", async () => {
    const { data } = await dual.from("pet_members").select("user_id").eq("pet_id", walkIn.id);
    assert.equal((data ?? []).length, 0);
  });

  it("a consultation's owner details are never written onto an owner-account pet", async () => {
    const r = await dual.rpc("apply_pet_identity", { p_pet: otherBruno, p_identity: { owner_name: "Saleem", owner_phone: "0300 1234567", breed: "Labrador", source: "scribe" } });
    assert.ifError(r.error);
    assert.equal(r.data.owner_name, null);
    assert.equal(r.data.owner_phone, null);
    assert.equal(r.data.breed, "Labrador"); // facts about the pet itself still fill in
  });

  it("...but blank owner details of a clinic-held pet are filled, and existing ones are kept", async () => {
    const r = await dual.rpc("apply_pet_identity", { p_pet: walkIn.id, p_identity: { owner_name: "Someone else", owner_whatsapp: "0300 1234567" } });
    assert.ifError(r.error);
    assert.equal(r.data.owner_name, "Saleem");
    assert.equal(r.data.owner_whatsapp, "0300 1234567");
  });

  it("invalid identity values are ignored", async () => {
    const r = await dual.rpc("apply_pet_identity", { p_pet: walkIn.id, p_identity: { sex: "robot", birth_date: "" } });
    assert.ifError(r.error);
    assert.equal(r.data.sex, null);
    assert.equal(r.data.birth_date, null);
  });

  it("a stranger and a signed-out caller cannot change a pet's identity", async () => {
    assert.ok((await stranger.rpc("apply_pet_identity", { p_pet: walkIn.id, p_identity: { breed: "x" } })).error);
    assert.ok((await createClient(URL, KEY).rpc("apply_pet_identity", { p_pet: walkIn.id, p_identity: { breed: "x" } })).error);
    assert.ok((await dual.rpc("apply_pet_identity", { p_pet: "not-a-uuid", p_identity: {} })).error);
  });

  it("booking your own pet at your own clinic gives both the owner and the clinic notice", async () => {
    const b = await dual.from("visits").insert({ pet_id: ownBruno, clinic_id: clinicId, status: "requested", reason: "IT self-booking", requested_for: `${day(4)}T12:00:00+05:00` }).select("id").single();
    assert.ifError(b.error);
    const { data } = await dual.from("notifications").select("kind").eq("visit_id", b.data.id);
    const kinds = (data ?? []).map((n) => n.kind).sort();
    assert.deepEqual(kinds, ["visit_request_in", "visit_requested"]);
  });

  it("the owner app's notification list leaves out the clinic notice", async () => {
    const rows = await rest(dual, `notifications?select=kind&${ownerNotificationFilter}&order=created_at.desc&limit=50`);
    assert.ok(rows.length >= 1);
    assert.ok(rows.every((n) => isOwnerNotification(n.kind)));
  });

  it("the other owner sees only their own Bruno", async () => {
    assert.deepEqual((await ownerAppPets(other, OTHER.id)).map((p) => p.id), [otherBruno]);
  });

  it("an account with nothing gets empty lists, not errors or samples", async () => {
    assert.deepEqual(await ownerAppPets(stranger, STRANGER.id), []);
    for (const t of ["visits", "care_items", "health_entries", "documents", "share_links", "notifications", "scribe_sessions"]) {
      const { data, error } = await stranger.from(t).select("id").limit(1);
      assert.ifError(error);
      assert.deepEqual(data, [], `${t} should be empty`);
    }
  });
});
