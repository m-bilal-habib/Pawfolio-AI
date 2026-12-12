// Integration test against the linked Supabase project (migration 0023 and the visit request flow from 0014):
//   - the clinic suggests a new time; the owner sees it live, gets a notice, and accepts it in one step
//   - the owner's contact details are checked by the server and copied onto their pets (and pets added later)
//   - doctor profiles under one clinic login: name matching, clinic isolation, "examined by" and the pet's last visit
// Creates temporary accounts on a .test domain and temporary clinics, and removes all of it afterwards.
// Run from the repo root: npm run test:integration
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { suggestionOf } from "../../mobile/src/visitDetails.ts";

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
const VET = mkUser("vet"), OWNER = mkUser("owner"), OTHER_VET = mkUser("other-vet");
const USERS = [VET, OWNER, OTHER_VET];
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
const at = (days, hh) => new Date(Date.UTC(...(() => { const d = new Date(Date.now() + days * 86400000); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; })(), hh, 0, 0)).toISOString();
const ok = (r) => { assert.ifError(r.error); return r.data; };

let vet, owner, otherVet, clinicId, otherClinicId;
const ownerPet = randomUUID();

describe("vet ↔ owner sync, owner contact and doctor profiles", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [vet, owner, otherVet] = await Promise.all(USERS.map(signIn));
    clinicId = ok(await vet.rpc("create_clinic", { p_name: `IT clinic ${tag}`, p_phone: "042 3500 1122", p_address: "1 Test Road, Block A", p_city: "Lahore", p_email: "clinic@pawfolio-tests.test", p_timezone: "Asia/Karachi" }));
    ok(await vet.rpc("set_clinic_accepts_new_patients", { p_clinic: clinicId, p_on: true }));
    otherClinicId = ok(await otherVet.rpc("create_clinic", { p_name: `IT clinic ${tag} other`, p_phone: "042 3500 1122", p_address: "1 Test Road, Block A", p_city: "Lahore", p_email: "clinic@pawfolio-tests.test", p_timezone: "Asia/Karachi" }));
    ok(await owner.from("pets").insert({ id: ownerPet, name: "Oreo", species: "dog", created_by: OWNER.id }));
    ok(await owner.from("pet_members").insert({ pet_id: ownerPet, user_id: OWNER.id, role: "owner", display_name: "Owner" }));
  });

  after(() => {
    const ids = USERS.map((u) => `'${u.id}'`).join(",");
    sql(`do $$
declare
  v_users uuid[] := array[${ids}]::uuid[];
  v_clinics uuid[] := array(select id from public.clinics where name like 'IT clinic ${tag}%');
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
      (select count(*) from public.clinics where name like 'IT clinic ${tag}%') as clinics,
      (select count(*) from public.clinic_doctors where name like 'Dr. It${tag}%') as doctors,
      (select count(*) from public.pets where id = '${ownerPet}') as pets`);
    assert.deepEqual([left.users, left.clinics, left.doctors, left.pets].map(Number), [0, 0, 0, 0], "temporary rows left behind");
  });

  // ------------------------------------------------------------------ suggested time
  describe("clinic suggests a new time", () => {
    let visitId;
    before(async () => {
      visitId = ok(await owner.from("visits").insert({ pet_id: ownerPet, clinic_id: clinicId, status: "requested", reason: "IT vaccination", requested_for: at(3, 6) }).select("id").single()).id;
    });

    it("the owner gets the new time live, as a notice, and the app shows the card", async () => {
      const channel = owner.channel(`it-${tag}`);
      const seen = new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error("no Realtime update within 15 s")), 15000);
        channel.on("postgres_changes", { event: "UPDATE", schema: "public", table: "visits", filter: `id=eq.${visitId}` }, (p) => {
          if (p.new.suggested_for) { clearTimeout(t); res(p.new); }
        });
      });
      await new Promise((res, rej) => channel.subscribe((s) => (s === "SUBSCRIBED" ? res() : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? rej(new Error(s)) : null)));
      await new Promise((r) => setTimeout(r, 800)); // let the subscription settle on the server
      ok(await vet.rpc("clinic_suggest_visit_time", { p_visit: visitId, p_time: at(4, 7), p_note: "Dr. Ali is free then" }));
      const row = await seen;
      await owner.removeChannel(channel);

      const s = suggestionOf(row);
      assert.equal(s?.note, "Dr. Ali is free then");
      assert.equal(s?.expired, false);
      const { data: notes } = await owner.from("notifications").select("kind, body").eq("visit_id", visitId);
      const n = (notes ?? []).find((x) => x.kind === "visit_suggested");
      assert.ok(n, "visit_suggested notice");
      assert.match(n.body, /accept it in one tap/);
    });

    it("someone who is not the pet's owner cannot accept it", async () => {
      assert.ok((await otherVet.rpc("owner_accept_suggestion", { p_visit: visitId })).error);
      assert.ok((await createClient(URL, KEY).rpc("owner_accept_suggestion", { p_visit: visitId })).error);
    });

    it("accepting confirms the visit at the suggested time with a token", async () => {
      const v = ok(await owner.rpc("owner_accept_suggestion", { p_visit: visitId }));
      assert.equal(v.status, "confirmed");
      assert.equal(new Date(v.confirmed_for).toISOString(), at(4, 7));
      assert.ok(v.token > 0);
      const { data } = await vet.from("visits").select("status").eq("id", visitId).single();
      assert.equal(data.status, "confirmed", "the clinic sees it confirmed");
    });

    it("a suggested time in the past cannot be accepted", async () => {
      const id = ok(await owner.from("visits").insert({ pet_id: ownerPet, clinic_id: clinicId, status: "requested", reason: "IT late", requested_for: at(5, 6) }).select("id").single()).id;
      sql(`update public.visits set suggested_for = now() - interval '1 hour' where id = '${id}'`);
      const r = await owner.rpc("owner_accept_suggestion", { p_visit: id });
      assert.match(r.error?.message ?? "", /passed/);
      assert.ok((await vet.rpc("clinic_suggest_visit_time", { p_visit: id, p_time: at(-1, 6) })).error, "the clinic cannot suggest a past time");
    });
  });

  // ------------------------------------------------------------------ owner contact details
  describe("owner contact details", () => {
    it("rejects a short name, a bad phone, a bad WhatsApp and a signed-out caller", async () => {
      for (const args of [
        { p_name: "A", p_phone: "0300 1234567" },
        { p_name: "Ayesha Khan", p_phone: "12ab" },
        { p_name: "Ayesha Khan", p_phone: "0300 1234567", p_whatsapp: "x" },
        { p_name: "Ayesha Khan", p_phone: "0300 1234567", p_address: "x".repeat(201) },
      ]) assert.ok((await owner.rpc("save_owner_contact", args)).error, JSON.stringify(args));
      assert.ok((await createClient(URL, KEY).rpc("save_owner_contact", { p_name: "Ayesha Khan", p_phone: "0300 1234567" })).error);
    });

    it("saves to the profile and copies name, phone and WhatsApp onto the owner's pets", async () => {
      const p = ok(await owner.rpc("save_owner_contact", { p_name: "  Ayesha   Khan ", p_phone: "0300 1234567", p_whatsapp: null, p_address: "DHA, Lahore" }));
      assert.ok(p.contact_confirmed_at);
      assert.equal(p.address, "DHA, Lahore");
      const { data: pet } = await owner.from("pets").select("owner_name, owner_phone, owner_whatsapp").eq("id", ownerPet).single();
      assert.equal(pet.owner_phone, "0300 1234567");
      assert.equal(pet.owner_whatsapp, "0300 1234567", "WhatsApp defaults to the phone");
      assert.match(pet.owner_name, /^Ayesha\s+Khan$/);
    });

    it("a pet added later gets the owner's contact too", async () => {
      const id = randomUUID();
      ok(await owner.from("pets").insert({ id, name: "Mimi", species: "cat", created_by: OWNER.id }));
      ok(await owner.from("pet_members").insert({ pet_id: id, user_id: OWNER.id, role: "owner", display_name: "Owner" }));
      const { data } = await owner.from("pets").select("owner_phone").eq("id", id).single();
      assert.equal(data.owner_phone, "0300 1234567");
    });

    it("an owner cannot change someone else's profile through the table", async () => {
      await owner.from("profiles").update({ phone: "0399 9999999" }).eq("id", VET.id);
      const [row] = sql(`select phone from public.profiles where id = '${VET.id}'`);
      assert.notEqual(row?.phone, "0399 9999999");
    });
  });

  // ------------------------------------------------------------------ doctor profiles
  describe("doctor profiles under one clinic login", () => {
    let salim, ali, walkIn;
    before(async () => {
      walkIn = ok(await vet.from("pets").insert({ name: "Tiger", species: "cat", clinic_id: clinicId, created_by: VET.id }).select("id").single()).id;
    });

    it("registers a doctor once, whatever the spelling of the title", async () => {
      salim = ok(await vet.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: `dr it${tag}salim` }));
      assert.match(salim.name, /^Dr\. It/);
      const again = ok(await vet.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: `Doctor  IT${tag}SALIM ` }));
      assert.equal(again.id, salim.id);
      ali = ok(await vet.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: `Dr. It${tag}ali` }));
      assert.notEqual(ali.id, salim.id);
    });

    it("refuses empty names, other clinics' members and signed-out callers", async () => {
      assert.ok((await vet.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: "Dr." })).error);
      assert.ok((await otherVet.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: "Dr. Intruder" })).error);
      assert.ok((await createClient(URL, KEY).rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: "Dr. Anon" })).error);
      const { data } = await otherVet.from("clinic_doctors").select("id").eq("clinic_id", clinicId);
      assert.deepEqual(data ?? [], [], "another clinic cannot list this clinic's doctors");
    });

    it("doctors are archived, never deleted", async () => {
      await vet.from("clinic_doctors").delete().eq("id", salim.id);
      const [row] = sql(`select count(*) as n from public.clinic_doctors where id = '${salim.id}'`);
      assert.equal(Number(row.n), 1);
    });

    it("a visit cannot name another clinic's doctor", async () => {
      const foreign = ok(await otherVet.rpc("ensure_clinic_doctor", { p_clinic: otherClinicId, p_name: `Dr. It${tag}other` }));
      const r = await vet.from("visits").insert({ pet_id: walkIn, clinic_id: clinicId, status: "requested", reason: "IT", doctor_id: foreign.id });
      assert.ok(r.error);
    });

    it("Dr. Salim sees the pet, Dr. Ali continues on the same shared record", async () => {
      const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
      const summary = (n) => ({ whatHappened: { en: "Checked." }, homeCare: [], careItemIds: [], savedAt: day(n) });
      // Dr. Salim's consultation goes through the scribe: the doctor is carried from the session to the visit.
      const s = ok(await vet.from("scribe_sessions").insert({ clinic_id: clinicId, pet_id: walkIn, audio_path: `it/${tag}.webm`, mime_type: "audio/webm", created_by: VET.id, doctor_id: salim.id }).select("id, examined_by_name").single());
      assert.equal(s.examined_by_name, salim.name);
      const v1 = ok(await vet.from("visits").insert({ pet_id: walkIn, clinic_id: clinicId, status: "done", reason: "IT first", scribe_session_id: s.id, summary: summary(10) }).select("doctor_id, examined_by_name").single());
      assert.deepEqual([v1.doctor_id, v1.examined_by_name], [salim.id, salim.name]);
      let { data: pet } = await vet.from("pets").select("last_doctor_name, last_visit_on").eq("id", walkIn).single();
      assert.equal(pet.last_doctor_name, salim.name);

      const v2 = ok(await vet.from("visits").insert({ pet_id: walkIn, clinic_id: clinicId, status: "done", reason: "IT follow-up", doctor_id: ali.id, summary: summary(1) }).select("examined_by_name").single());
      assert.equal(v2.examined_by_name, ali.name);
      ({ data: pet } = await vet.from("pets").select("last_doctor_name, last_visit_on").eq("id", walkIn).single());
      assert.equal(pet.last_doctor_name, ali.name, "the latest visit's doctor");
      const karachiDay = new Date(Date.parse(day(1)) + 5 * 3600000).toISOString().slice(0, 10); // clinic timezone, UTC+5
      assert.equal(pet.last_visit_on, karachiDay, "the latest visit's day");

      const { data: all } = await vet.from("visits").select("examined_by_name").eq("pet_id", walkIn).eq("status", "done");
      assert.deepEqual((all ?? []).map((v) => v.examined_by_name).sort(), [ali.name, salim.name].sort(), "both doctors on one record");
      const { data: mine } = await vet.from("visits").select("pet_id").eq("doctor_id", salim.id);
      assert.deepEqual((mine ?? []).map((v) => v.pet_id), [walkIn], "My Cases for Dr. Salim");
    });

    it("clearing the doctor clears the printed name", async () => {
      const v = ok(await vet.from("visits").insert({ pet_id: walkIn, clinic_id: clinicId, status: "requested", reason: "IT", doctor_id: ali.id }).select("id").single());
      const u = ok(await vet.from("visits").update({ doctor_id: null }).eq("id", v.id).select("examined_by_name").single());
      assert.equal(u.examined_by_name, null);
    });
  });
});
