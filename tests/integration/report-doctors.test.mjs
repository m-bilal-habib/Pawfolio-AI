// Integration test against the linked Supabase project: doctor profiles, the visit report and exact dates of birth
// (migration 0026).
//  - only the clinic admin adds, edits, merges, deletes and restores doctors; staff and other users are refused;
//  - the server checks every field (Urdu script, lengths, duplicates);
//  - a vet or the admin can set who examined a visit, staff cannot;
//  - the report header goes to the pet's owner and clinic members only, and the owner's report is built from it;
//  - report settings and letterhead fields are admin-only;
//  - an estimated date of birth can no longer be saved.
//
// Creates temporary accounts on a .test domain, a temporary clinic, pet and visit, and removes all of it afterwards.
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
import { buildVisitReport, URDU_HEADING } from "../../mobile/src/report-kit/model.ts";
import { reportInputFromRows } from "../../mobile/src/report-kit/rows.ts";
import { visitReportHtml } from "../../mobile/src/report-kit/html.ts";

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
const ADMIN = mkUser("admin"), VET = mkUser("vet"), STAFF = mkUser("staff"), STRANGER = mkUser("stranger"), OWNER = mkUser("owner");
const USERS = [ADMIN, VET, STAFF, STRANGER, OWNER];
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
  p_name: `IT clinic ${tag}`, p_address: "12 Main Boulevard, Gulberg III", p_city: "Lahore", p_phone: "+92 42 3500 1122",
  p_email: `clinic-${tag}@pawfolio-tests.test`, p_hours: "Mon to Sat, 10 am to 8 pm", p_website: "pawfolio-tests.test", p_registration: "PVMC-12345",
};
const doctorArgs = (over) => ({
  p_clinic: clinicId, p_doctor: null, p_name: "Dr. Nadia", p_urdu_name: null, p_urdu_details: null, p_qualifications: null,
  p_specialization: null, p_designation: null, p_registration: null, ...over,
});

let admin, vet, staff, stranger, owner, clinicId, salimId, nadiaId, petId, visitId, otherClinicDoctor;

describe("doctor profiles, visit report and exact date of birth", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [admin, vet, staff, stranger, owner] = await Promise.all(USERS.map(signIn));
    clinicId = ok(await admin.rpc("create_clinic", { ...PROFILE, p_timezone: "Asia/Karachi", p_doctor: "salim" }));
    // A second clinic (the stranger's) with its own doctor, to check that doctors never cross clinics.
    const other = ok(await stranger.rpc("create_clinic", { ...PROFILE, p_name: `IT clinic ${tag} other`, p_email: `other-${tag}@pawfolio-tests.test`, p_timezone: "Asia/Karachi", p_doctor: "Zara" }));
    petId = randomUUID();
    visitId = randomUUID();
    const careId = randomUUID();
    sql(`insert into public.clinic_members (clinic_id, user_id, role, is_admin) values ('${clinicId}', '${VET.id}', 'vet', false), ('${clinicId}', '${STAFF.id}', 'staff', false);
insert into public.pets (id, name, species, breed, sex, neutered, clinic_id, created_by, owner_name, owner_phone, birth_date, dob_is_approx)
  values ('${petId}', 'Oreo', 'cat', 'Persian', 'male', false, '${clinicId}', '${ADMIN.id}', 'Ayesha Khan', '0300 7654321', '2024-03-12', false);
insert into public.pet_members (pet_id, user_id, role, display_name) values ('${petId}', '${OWNER.id}', 'owner', 'Ayesha');
insert into public.weights (pet_id, date, kg) values ('${petId}', '2026-12-10', 4.2);
insert into public.visits (id, pet_id, clinic_id, status, reason, created_at, examined_by_name, verification, soap, summary)
  values ('${visitId}', '${petId}', '${clinicId}', 'done', 'Ear check', '2026-12-12T06:00:00Z', null, 'verified',
  '{"subjective":"Head shaking","objective":"Red ear canal","assessment":"Otitis externa","plan":"Ear drops"}',
  '{"whatHappened":{"en":"Ear infection.","ur":"کان میں انفیکشن۔"},"homeCare":["Keep the ear dry"],"nextVisitOn":"2026-12-22","careItemIds":["${careId}"],"savedAt":"2026-12-12T06:00:00Z"}');
-- A verified medicine is written by a vet of the clinic (stamp_verification): act as the admin vet.
select set_config('request.jwt.claims', '{"sub":"${ADMIN.id}","role":"authenticated"}', false);
insert into public.care_items (id, pet_id, visit_id, type, title, dose, route, indication, provenance, active)
  values ('${careId}', '${petId}', '${visitId}', 'medicine', 'Otomax', '3 drops', 'Ear drops, right ear', 'Ear infection', 'clinic_verified', true);`);
    salimId = sql(`select id from public.clinic_doctors where clinic_id = '${clinicId}'`)[0].id;
    otherClinicDoctor = sql(`select id from public.clinic_doctors where clinic_id = '${other}'`)[0].id;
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
      (select count(*) from public.pets where id = '${petId}') as pets,
      (select count(*) from public.visits where id = '${visitId}') as visits`);
    assert.deepEqual([left.users, left.clinics, left.pets, left.visits].map(Number), [0, 0, 0, 0], "temporary rows left behind");
  });

  it("lets only the admin add doctors; staff can pick an existing one", async () => {
    assert.equal(ok(await staff.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: "dr salim" })).id, salimId, "existing doctor is found");
    assert.match((await staff.rpc("ensure_clinic_doctor", { p_clinic: clinicId, p_name: "Dr. Nadia" })).error?.message ?? "", /Only a clinic admin/);
    assert.match((await vet.rpc("save_clinic_doctor", doctorArgs({}))).error?.message ?? "", /Only a clinic admin/);
    assert.match((await stranger.rpc("save_clinic_doctor", doctorArgs({}))).error?.message ?? "", /Only a clinic admin/);
    assert.ok((await client().rpc("save_clinic_doctor", doctorArgs({}))).error, "signed-out call refused");
    const [n] = sql(`select count(*) as n from public.clinic_doctors where clinic_id = '${clinicId}'`);
    assert.equal(Number(n.n), 1, "nothing was added");
  });

  it("saves a full profile and checks every field on the server", async () => {
    const d = ok(await admin.rpc("save_clinic_doctor", doctorArgs({
      p_name: "  nadia   khan ", p_urdu_name: "ڈاکٹر نادیہ", p_urdu_details: "ماہر امراض جلد", p_qualifications: "D.V.M., M.Phil",
      p_designation: "Consultant Veterinarian", p_registration: "PVMC-9",
    })));
    nadiaId = d.id;
    assert.equal(d.name, "Dr. Nadia Khan");
    assert.equal(d.urdu_name, "ڈاکٹر نادیہ");
    const cases = [
      [{ p_urdu_name: "Nadia" }, /Urdu script/],
      [{ p_urdu_details: "Skin" }, /Urdu script/],
      [{ p_qualifications: "q".repeat(121) }, /qualifications/],
      [{ p_designation: "d".repeat(81) }, /designation/],
      [{ p_registration: "r".repeat(61) }, /registration number/],
      [{ p_name: "D" }, /doctor's name/],
      [{ p_name: "Dr Salim" }, /already on the doctor list/],
    ];
    for (const [bad, msg] of cases) {
      assert.match((await admin.rpc("save_clinic_doctor", doctorArgs({ p_name: "Dr. Other", ...bad }))).error?.message ?? "(no error)", msg, JSON.stringify(bad).slice(0, 50));
    }
    // An edit replaces every field: a field left empty is cleared.
    const edited = ok(await admin.rpc("save_clinic_doctor", doctorArgs({ p_doctor: nadiaId, p_name: "Dr. Nadia Khan", p_urdu_name: "ڈاکٹر نادیہ", p_qualifications: "D.V.M." })));
    assert.deepEqual([edited.qualifications, edited.designation, edited.registration_no], ["D.V.M.", null, null]);
    assert.match((await admin.rpc("save_clinic_doctor", doctorArgs({ p_doctor: otherClinicDoctor }))).error?.message ?? "", /not on this clinic's list/);
  });

  it("lets a vet or the admin set who examined a visit, not staff or others", async () => {
    const args = { p_visit: visitId, p_doctor: nadiaId };
    assert.match((await staff.rpc("set_visit_doctor", args)).error?.message ?? "", /Only a vet or the clinic admin/);
    assert.match((await stranger.rpc("set_visit_doctor", args)).error?.message ?? "", /Only a vet or the clinic admin/);
    assert.match((await vet.rpc("set_visit_doctor", { p_visit: visitId, p_doctor: otherClinicDoctor })).error?.message ?? "", /from this clinic's list/);
    assert.equal(ok(await vet.rpc("set_visit_doctor", args)).doctor_id, nadiaId);
    const usage = ok(await staff.rpc("clinic_doctor_usage", { p_clinic: clinicId }));
    assert.equal(Number(usage.find((u) => u.doctor_id === nadiaId)?.visits), 1);
    assert.ok((await stranger.rpc("clinic_doctor_usage", { p_clinic: clinicId })).error, "other clinics cannot read usage");
  });

  it("gives the report header to the owner and clinic members only, and builds the owner's report from it", async () => {
    assert.match((await stranger.rpc("visit_report_header", { p_visit: visitId })).error?.message ?? "", /not allowed/);
    assert.ok((await client().rpc("visit_report_header", { p_visit: visitId })).error, "signed-out call refused");
    assert.ok(ok(await staff.rpc("visit_report_header", { p_visit: visitId })).clinic.name);
    const header = ok(await owner.rpc("visit_report_header", { p_visit: visitId }));
    assert.equal(header.doctor.name, "Dr. Nadia Khan");
    const visit = ok(await owner.from("visits").select("*").eq("id", visitId).single());
    const pet = ok(await owner.from("pets").select("*").eq("id", petId).single());
    const care = ok(await owner.from("care_items").select("*").eq("pet_id", petId).eq("type", "medicine"));
    const entries = ok(await owner.from("health_entries").select("*").eq("pet_id", petId).eq("kind", "vaccine"));
    const weights = ok(await owner.from("weights").select("date,kg").eq("pet_id", petId).order("date"));
    const r = buildVisitReport(reportInputFromRows({ header, visit, pet, care, entries, weights, printedAt: new Date("2026-12-13T08:00:00Z") }));
    const html = visitReportHtml(r);
    for (const t of [`IT clinic ${tag}`, "PVMC-12345", "Dr. Nadia Khan", "ڈاکٹر نادیہ", "Cat · Persian", "Ayesha Khan", "4.2 kg", "Otomax", "Ear drops, right ear", "Ear infection", URDU_HEADING, visitId.slice(0, 8).toUpperCase()]) {
      assert.ok(html.includes(t), t);
    }
    assert.doesNotMatch(html, /SOAP|\[X+\]|estimated/i);
    assert.equal(r.signature.name, "Dr. Nadia Khan");
  });

  it("merges two doctors atomically, moving their visits", async () => {
    assert.match((await vet.rpc("merge_clinic_doctors", { p_clinic: clinicId, p_from: nadiaId, p_into: salimId })).error?.message ?? "", /Only a clinic admin/);
    assert.match((await admin.rpc("merge_clinic_doctors", { p_clinic: clinicId, p_from: salimId, p_into: salimId })).error?.message ?? "", /two different doctors/);
    const res = ok(await admin.rpc("merge_clinic_doctors", { p_clinic: clinicId, p_from: nadiaId, p_into: salimId }));
    assert.equal(Number(res.visits), 1);
    const [v] = sql(`select doctor_id from public.visits where id = '${visitId}'`);
    assert.equal(v.doctor_id, salimId);
    const [n] = sql(`select count(*) as n from public.clinic_doctors where id = '${nadiaId}'`);
    assert.equal(Number(n.n), 0, "the merged profile is gone");
  });

  it("never merges or deletes across clinics, and the moved visit shows the kept doctor's name", async () => {
    assert.match((await admin.rpc("merge_clinic_doctors", { p_clinic: clinicId, p_from: otherClinicDoctor, p_into: salimId })).error?.message ?? "", /on this clinic's list/);
    assert.match((await stranger.rpc("merge_clinic_doctors", { p_clinic: clinicId, p_from: salimId, p_into: otherClinicDoctor })).error?.message ?? "", /Only a clinic admin/);
    assert.match((await admin.rpc("delete_clinic_doctor", { p_clinic: clinicId, p_doctor: otherClinicDoctor })).error?.message ?? "", /not on this clinic's list/);
    const [still] = sql(`select count(*) as n from public.clinic_doctors where id = '${otherClinicDoctor}'`);
    assert.equal(Number(still.n), 1, "the other clinic's doctor is untouched");
    const [v] = sql(`select v.examined_by_name, d.name from public.visits v join public.clinic_doctors d on d.id = v.doctor_id where v.id = '${visitId}'`);
    assert.equal(v.examined_by_name, v.name, "the visit's examiner name follows the kept profile");
  });

  it("deletes a doctor with no visits, archives one with visits, and restores it", async () => {
    const temp = ok(await admin.rpc("save_clinic_doctor", doctorArgs({ p_name: "Dr. Temp" }))).id;
    assert.match((await staff.rpc("delete_clinic_doctor", { p_clinic: clinicId, p_doctor: temp })).error?.message ?? "", /Only a clinic admin/);
    assert.equal(ok(await admin.rpc("delete_clinic_doctor", { p_clinic: clinicId, p_doctor: temp })), "deleted");
    assert.equal(ok(await admin.rpc("delete_clinic_doctor", { p_clinic: clinicId, p_doctor: salimId })), "archived");
    const [a] = sql(`select active from public.clinic_doctors where id = '${salimId}'`);
    assert.equal(a.active, false);
    assert.ok(ok(await owner.rpc("visit_report_header", { p_visit: visitId })).doctor.name, "past reports keep the doctor");
    ok(await admin.rpc("restore_clinic_doctor", { p_clinic: clinicId, p_doctor: salimId }));
    const [b] = sql(`select active from public.clinic_doctors where id = '${salimId}'`);
    assert.equal(b.active, true);
  });

  it("keeps report settings and letterhead fields admin-only and checked", async () => {
    assert.match((await staff.rpc("update_clinic_report_settings", { p_clinic: clinicId, p_report_urdu: false })).error?.message ?? "", /Only a clinic admin/);
    ok(await admin.rpc("update_clinic_report_settings", { p_clinic: clinicId, p_report_urdu: false }));
    assert.equal(ok(await owner.rpc("visit_report_header", { p_visit: visitId })).clinic.report_urdu, false);
    const base = { p_clinic: clinicId, ...PROFILE, p_whatsapp: null, p_doctor: null };
    const saved = ok(await admin.rpc("update_clinic_profile", { ...base, p_tagline: "Caring for pets since 2010", p_clinic_code: "LHR-01" }));
    assert.deepEqual([saved.tagline, saved.clinic_code], ["Caring for pets since 2010", "LHR-01"]);
    assert.match((await admin.rpc("update_clinic_profile", { ...base, p_tagline: "t".repeat(121), p_clinic_code: "" })).error?.message ?? "", /tagline/);
    assert.match((await admin.rpc("update_clinic_profile", { ...base, p_tagline: "", p_clinic_code: "c".repeat(41) })).error?.message ?? "", /clinic ID/);
    assert.match((await staff.rpc("update_clinic_profile", { ...base, p_tagline: "x", p_clinic_code: "" })).error?.message ?? "", /Only a clinic admin/);
  });

  it("refuses an estimated or future date of birth, and accepts an exact one", () => {
    assert.throws(() => sql(`update public.pets set birth_date = '2024-01-01', dob_is_approx = true where id = '${petId}';`), /exact date of birth/);
    assert.throws(() => sql(`update public.pets set birth_date = current_date + 30, dob_is_approx = false where id = '${petId}';`), /cannot be in the future/);
    sql(`update public.pets set birth_date = '2024-03-15', dob_is_approx = false where id = '${petId}';`);
    const [p] = sql(`select birth_date::text as d from public.pets where id = '${petId}'`);
    assert.equal(p.d, "2024-03-15");
  });
});
