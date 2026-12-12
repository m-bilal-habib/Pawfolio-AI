// Integration test against the linked Supabase project: the clinic profile (migration 0025).
// Creating a clinic needs the full profile; only a clinic admin can change it (not staff, other users, demo accounts or
// signed-out visitors); the server checks every field; any signed-in user can read the contact details; and a visit
// report built from the saved row carries the clinic's real details.
//
// Creates temporary accounts on a .test domain and a temporary clinic, and removes all of it afterwards.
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
import { clinicFromRow, clinicHeaderLines, missingClinicFields } from "../../clinic-app/src/shared/clinic-profile.ts";
import { buildVisitPdfModel, visitPdfHtml } from "../../mobile/src/visitDetails.ts";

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
const mkUser = (role, meta = {}) => ({ id: randomUUID(), email: `it-${tag}-${role}@pawfolio-tests.test`, pw: randomBytes(18).toString("base64url"), meta });
const ADMIN = mkUser("admin"), STAFF = mkUser("staff"), STRANGER = mkUser("stranger"), DEMO = mkUser("demo", { demo: true });
const USERS = [ADMIN, STAFF, STRANGER, DEMO];
const userSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.pw}', extensions.gen_salt('bf')), now(), '${JSON.stringify({ provider: "email", providers: ["email"], ...u.meta })}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":true}', 'email', now(), now(), now());`;

const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(u) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.pw });
  if (error) throw new Error(`${u.email}: ${error.message}`);
  return c;
}

const PROFILE = {
  p_name: `IT clinic ${tag}`,
  p_address: "12 Main Boulevard, Gulberg III",
  p_city: "Lahore",
  p_phone: "+92 42 3500 1122",
  p_email: `Clinic-${tag}@Pawfolio-Tests.test`,
  p_hours: "Mon to Sat, 10 am to 8 pm",
  p_website: "pawfolio-tests.test",
  p_registration: "PVMC-12345",
};
const COLS = "id,name,phone,whatsapp,email,address_line,city,website,registration_no,hours,profile_missing";

let admin, staff, stranger, demo, clinicId;

describe("clinic profile", () => {
  before(async () => {
    sql(USERS.map(userSql).join("\n"));
    [admin, staff, stranger, demo] = await Promise.all(USERS.map(signIn));
  });

  after(() => {
    const ids = USERS.map((u) => `'${u.id}'`).join(",");
    sql(`do $$
declare
  v_users uuid[] := array[${ids}]::uuid[];
  v_clinics uuid[] := array(select clinic_id from public.clinic_members where user_id = any(v_users));
  r record;
begin
  for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'clinic_id' and t.table_type = 'BASE TABLE' and c.table_name not in ('clinics', 'pets') loop
    execute format('delete from public.%I where clinic_id = any($1)', r.table_name) using v_clinics;
  end loop;
  delete from public.pets where clinic_id = any(v_clinics) or created_by = any(v_users);
  delete from public.clinic_members where user_id = any(v_users);
  delete from public.clinics where id = any(v_clinics);
  delete from public.notifications where user_id = any(v_users);
  delete from public.owner_data where user_id = any(v_users);
  delete from auth.identities where user_id = any(v_users);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`);
    const [left] = sql(`select (select count(*) from auth.users where email like 'it-${tag}-%') as users,
      (select count(*) from public.clinics where name like 'IT clinic ${tag}%' or email like 'clinic-${tag}@%') as clinics`);
    assert.deepEqual([Number(left.users), Number(left.clinics)], [0, 0], "temporary rows left behind");
  });

  it("refuses to create a clinic without the full profile, with a clear message", async () => {
    const noAddress = await admin.rpc("create_clinic", { ...PROFILE, p_address: null, p_timezone: "Asia/Karachi" });
    assert.match(noAddress.error?.message ?? "", /Enter the clinic address/);
    const badEmail = await admin.rpc("create_clinic", { ...PROFILE, p_email: "nope@x", p_timezone: "Asia/Karachi" });
    assert.match(badEmail.error?.message ?? "", /valid clinic email/);
    const nameOnly = await admin.rpc("create_clinic", { p_name: `IT clinic ${tag} bare`, p_timezone: "Asia/Karachi" });
    assert.ok(nameOnly.error, "a name alone is not enough");
    const [n] = sql(`select count(*) as n from public.clinics where name like 'IT clinic ${tag}%'`);
    assert.equal(Number(n.n), 0, "nothing was created");
  });

  it("creates the clinic with the full profile, cleaned, and the first doctor", async () => {
    const made = await admin.rpc("create_clinic", { ...PROFILE, p_name: `  IT  clinic ${tag} `, p_timezone: "Asia/Karachi", p_doctor: "salim" });
    assert.ifError(made.error);
    clinicId = made.data;
    const { data: row, error } = await admin.from("clinics").select(COLS).eq("id", clinicId).single();
    assert.ifError(error);
    assert.equal(row.name, `IT clinic ${tag}`, "spaces are tidied");
    assert.equal(row.email, `clinic-${tag}@pawfolio-tests.test`, "email is stored in lower case");
    assert.equal(row.website, "https://pawfolio-tests.test", "website gets https://");
    assert.deepEqual(row.profile_missing, []);
    const [doc] = sql(`select name from public.clinic_doctors where clinic_id = '${clinicId}'`);
    assert.equal(doc?.name, "Dr. Salim");
    // The member row: the creator is the admin vet.
    const [m] = sql(`select role, is_admin from public.clinic_members where clinic_id = '${clinicId}' and user_id = '${ADMIN.id}'`);
    assert.deepEqual([m.role, m.is_admin], ["vet", true]);
    // A staff member (not admin) for the checks below.
    sql(`insert into public.clinic_members (clinic_id, user_id, role, is_admin) values ('${clinicId}', '${STAFF.id}', 'staff', false);`);
  });

  it("lets the admin update the profile, and clears optional fields left empty", async () => {
    const r = await admin.rpc("update_clinic_profile", {
      p_clinic: clinicId, ...PROFILE, p_address: "45 Mall Road", p_phone: "042 111 2233", p_whatsapp: "0300 1234567",
      p_hours: null, p_website: null, p_registration: "PVMC-777", p_doctor: "Dr. Ali",
    });
    assert.ifError(r.error);
    assert.equal(r.data.address_line, "45 Mall Road");
    assert.equal(r.data.whatsapp, "0300 1234567");
    assert.equal(r.data.hours, null);
    assert.equal(r.data.website, null);
    assert.equal(r.data.registration_no, "PVMC-777");
    const docs = sql(`select name from public.clinic_doctors where clinic_id = '${clinicId}' order by name`).map((d) => d.name);
    assert.deepEqual(docs, ["Dr. Ali", "Dr. Salim"]);
  });

  it("checks every field on the server", async () => {
    const cases = [
      [{ p_name: "A" }, /clinic name/],
      [{ p_address: "x" }, /clinic address/],
      [{ p_city: "" }, /city/],
      [{ p_phone: "12" }, /phone number/],
      [{ p_email: "not-an-email" }, /valid clinic email/],
      [{ p_whatsapp: "abc" }, /WhatsApp/],
      [{ p_website: "not a site" }, /website/],
      [{ p_hours: "x".repeat(121) }, /opening hours/],
      [{ p_registration: "y".repeat(61) }, /registration number/],
    ];
    for (const [bad, msg] of cases) {
      const r = await admin.rpc("update_clinic_profile", { p_clinic: clinicId, ...PROFILE, ...bad });
      assert.match(r.error?.message ?? "(no error)", msg, JSON.stringify(bad).slice(0, 60));
    }
    const { data } = await admin.from("clinics").select("address_line").eq("id", clinicId).single();
    assert.equal(data.address_line, "45 Mall Road", "nothing changed");
  });

  it("refuses staff, other users, demo accounts and signed-out visitors", async () => {
    const args = { p_clinic: clinicId, ...PROFILE, p_name: "Hijacked" };
    assert.match((await staff.rpc("update_clinic_profile", args)).error?.message ?? "", /Only a clinic admin/);
    assert.match((await stranger.rpc("update_clinic_profile", args)).error?.message ?? "", /Only a clinic admin/);
    assert.match((await demo.rpc("update_clinic_profile", args)).error?.message ?? "", /Demo clinics cannot change/);
    assert.ok((await client().rpc("update_clinic_profile", args)).error, "signed-out call refused");
    // No direct writes either: clinics has no update policy.
    await admin.from("clinics").update({ name: "Hijacked" }).eq("id", clinicId);
    await stranger.from("clinics").update({ name: "Hijacked" }).eq("id", clinicId);
    const [row] = sql(`select name from public.clinics where id = '${clinicId}'`);
    assert.equal(row.name, `IT clinic ${tag}`);
  });

  it("shows the contact details to signed-in users only", async () => {
    const { data, error } = await stranger.from("clinics").select(COLS).eq("id", clinicId).single();
    assert.ifError(error);
    assert.deepEqual([data.address_line, data.city, data.email, data.phone], ["45 Mall Road", "Lahore", `clinic-${tag}@pawfolio-tests.test`, "042 111 2233"]);
    const anon = await client().from("clinics").select("id,email").eq("id", clinicId);
    assert.ok(anon.error || anon.data.length === 0, "signed-out visitors cannot read clinics");
  });

  it("reports missing fields for an older clinic that has only a name", async () => {
    sql(`update public.clinics set address_line = null, email = null where id = '${clinicId}';`);
    const { data } = await admin.from("clinics").select(COLS).eq("id", clinicId).single();
    assert.deepEqual(data.profile_missing, ["address", "email"]);
    assert.deepEqual(missingClinicFields(clinicFromRow(data)), data.profile_missing, "the app agrees with the database");
    assert.ifError((await admin.rpc("update_clinic_profile", { p_clinic: clinicId, ...PROFILE, p_address: "45 Mall Road", p_phone: "042 111 2233", p_registration: "PVMC-777" })).error);
  });

  it("builds the visit report from the saved clinic row", async () => {
    const { data } = await stranger.from("clinics").select(COLS).eq("id", clinicId).single();
    const profile = clinicFromRow(data);
    assert.deepEqual(clinicHeaderLines(profile), [
      "45 Mall Road, Lahore",
      "Tel 042 111 2233",
      `clinic-${tag}@pawfolio-tests.test  |  pawfolio-tests.test`,
      "Reg. No. PVMC-777",
    ]);
    const m = buildVisitPdfModel({
      visit: {
        reason: "Ear check", dateISO: "2026-12-13", time: "11:00 AM",
        soap: { subjective: "Head shaking", objective: "Red ear canal", assessment: "Otitis externa", plan: "Ear drops twice a day. Recheck in 10 days." },
        summary: { headline: "Ear infection", whatHappened: ["Ear infection"], medicines: [], homeCare: [{ text: "Keep the ear dry" }, { text: "Recheck in 10 days" }], nextVisit: { dateISO: "2026-12-23", reason: "Follow-up" } },
      },
      clinic: profile,
      pet: { name: "Bruno", species: "Dog", breed: "Labrador", sex: "Male", weightKg: 21, allergies: [], birthISO: "2025-09-11" },
      owner: { name: "Ayesha", phone: "0300 7654321" },
      vaccinesDue: [],
    });
    const html = visitPdfHtml(m);
    for (const t of [`IT clinic ${tag}`, "45 Mall Road, Lahore", "Reg. No. PVMC-777", "Veterinary Visit Summary &amp; Prescription", "1 year, 3 months, 2 days", "Treatment Plan"]) {
      assert.ok(html.includes(t), t);
    }
    assert.doesNotMatch(html, /SOAP|Veterinary clinic|My Clinic/);
    assert.equal(html.split("23 December 2026").length - 1, 1);
  });
});
