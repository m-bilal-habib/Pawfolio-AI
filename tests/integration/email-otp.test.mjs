// Integration test against the linked Supabase project: sign-up and sign-in by 6-digit email code, end to end.
//  - the live Auth settings match supabase/config.toml (6-digit codes, code-only email subjects; with
//    SUPABASE_ACCESS_TOKEN set, the template bodies too: the code and no link);
//  - Supabase's real code check: a right code signs in once, a wrong, reused or expired one is refused with the
//    error the apps turn into "wrong or has expired";
//  - Log in by code never creates an account ("no account" answer, nothing created);
//  - the session is saved where the apps keep it and comes back after a reload, with database access;
//  - a new clinic account goes on to Create clinic; a new owner who signs in with a code from the WhatsApp record
//    link gets the clinic's record and contact details.
//
// No email is sent: a test cannot read an inbox, and Supabase's built-in sender allows only 2 emails an hour. Instead
// each code is stored the way Supabase stores the one it emails (a SHA-224 hash of email + code, in auth.users and
// auth.one_time_tokens), and the apps' own calls check it.
// Creates temporary accounts on a .test domain, a clinic and a pet, and removes all of it afterwards.
// Needs: .env.local with the Supabase URL and anon key, and the Supabase CLI logged in and linked.
// Run from the repo root: npm run test:integration
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { codeFailure } from "../../src/lib/otp.ts";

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
const PROJECT_REF = new globalThis.URL(URL).hostname.split(".")[0];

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
const mkUser = (role) => ({ id: randomUUID(), email: `otp-it-${tag}-${role}@pawfolio-tests.test`, pw: randomBytes(18).toString("base64url") });
const ADMIN = mkUser("admin"), VET = mkUser("newvet"), OWNER = mkUser("owner"), RETURNING = mkUser("returning"), LATE = mkUser("late");
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const hashOf = (email, code) => createHash("sha224").update(email + code).digest("hex");

/** An account as Sign up leaves it before the code is entered: not confirmed, no password. */
const unconfirmedSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', '', '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":false}', 'email', now(), now());`;
/** A verified account with a password. */
const confirmedSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.pw}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":true}', 'email', now(), now(), now());`;

/**
 * Stores a code the way Supabase stores the one it emails: Sign up (a new account) keeps it as the confirmation token,
 * Log in (an existing account) as the recovery token. `age` backdates it to test expiry.
 */
function plantCode(u, { kind, age = "0 seconds" }) {
  const code = newCode();
  const h = hashOf(u.email, code);
  const column = kind === "signup" ? "confirmation" : "recovery";
  sql(`update auth.users set ${column}_token = '${h}', ${column}_sent_at = now() - interval '${age}' where id = '${u.id}';
delete from auth.one_time_tokens where user_id = '${u.id}';
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
values (gen_random_uuid(), '${u.id}', '${column}_token', '${h}', '${u.email}', now() - interval '${age}', now() - interval '${age}');`);
  return code;
}

/** The owner website's call (src/app/owner-login/page.tsx): POST /auth/v1/verify with type "email". */
async function verifyRest(email, token) {
  const r = await fetch(`${URL}/auth/v1/verify`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ type: "email", email, token }) });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body, failure: { status: r.status, code: body.error_code ?? body.code, message: body.msg ?? body.message } };
}

/** A client like the apps' (clinic: browser storage; phone: AsyncStorage), backed by the given map. */
function appClient(store) {
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
  return createClient(URL, KEY, { auth: { storage, storageKey: "pawfolio.owner.session", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
}
const ok = (r) => {
  assert.ifError(r.error);
  return r.data;
};

/** Removes every row the test made (accounts by their tag, and what hangs off them). */
function cleanUp() {
  sql(`do $$
declare
  v_users uuid[] := array(select id from auth.users where email like 'otp-it-${tag}-%@pawfolio-tests.test');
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
  delete from auth.sessions where user_id = any(v_users);
  delete from auth.one_time_tokens where user_id = any(v_users);
  delete from auth.identities where user_id = any(v_users);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`);
}

describe("live email settings (supabase/config.toml)", () => {
  it("match the repo: 6-digit codes and the code-only email subjects", () => {
    let out;
    try {
      out = execFileSync("npx", ["supabase", "config", "diff"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" }).toString();
    } catch (e) {
      out = String(e.stdout ?? "");
    }
    const line = out.split(/\r?\n/).filter((l) => l.startsWith("{")).pop();
    assert.ok(line, "supabase config diff gave no JSON result");
    const declared = JSON.parse(line).changes.filter((c) => c.declared);
    assert.deepEqual(
      declared.map((c) => `${c.path.join(".")}: live ${JSON.stringify(c.remote)}, repo ${JSON.stringify(c.local)}`),
      [],
      "the live project differs from supabase/config.toml: run npx supabase config push (needs a custom SMTP sender)",
    );
  });

  it("send the code and no link in the sign-up and sign-in emails", { skip: !process.env.SUPABASE_ACCESS_TOKEN && "set SUPABASE_ACCESS_TOKEN to read the template bodies" }, async () => {
    const r = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`, { headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } });
    assert.equal(r.status, 200);
    const a = await r.json();
    assert.equal(a.mailer_otp_length, 6);
    for (const name of ["confirmation", "magic_link"]) {
      const body = String(a[`mailer_templates_${name}_content`] ?? "");
      assert.ok(body.includes("{{ .Token }}"), `${name}: has the code`);
      assert.ok(!body.includes("ConfirmationURL"), `${name}: has no link`);
    }
  });
});

describe("sign-up and sign-in by 6-digit email code", () => {
  let admin, clinicId, petId, claimToken;

  before(async () => {
    try {
      sql([unconfirmedSql(VET), unconfirmedSql(OWNER), unconfirmedSql(LATE), confirmedSql(RETURNING), confirmedSql(ADMIN)].join("\n"));
      admin = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      assert.ifError((await admin.auth.signInWithPassword({ email: ADMIN.email, password: ADMIN.pw })).error);
      clinicId = ok(await admin.rpc("create_clinic", {
        p_name: `IT clinic ${tag}`, p_address: "12 Main Boulevard", p_city: "Lahore", p_phone: "+92 42 3500 1122",
        p_email: `clinic-${tag}@pawfolio-tests.test`, p_hours: "Mon to Sat", p_website: "pawfolio-tests.test", p_registration: "PVMC-1",
        p_timezone: "Asia/Karachi", p_doctor: "Salim",
      }));
      petId = randomUUID();
      sql(`insert into public.pets (id, name, species, sex, clinic_id, created_by, owner_name, owner_phone, owner_whatsapp) values
  ('${petId}', 'Leo', 'dog', 'male', '${clinicId}', '${ADMIN.id}', 'Ayesha Khan', '0300 7654321', '0301 1112223');`);
      claimToken = ok(await admin.rpc("create_passport", { p_pet: petId }));
    } catch (e) {
      cleanUp(); // a failed setup must not leave temporary rows behind
      throw e;
    }
  });

  after(() => {
    cleanUp();
    const [left] = sql(`select (select count(*) from auth.users where email like 'otp-it-${tag}-%') as users,
      (select count(*) from public.clinics where name like 'IT clinic ${tag}%') as clinics,
      (select count(*) from public.pets where id = '${petId ?? randomUUID()}') as pets`);
    assert.deepEqual([left.users, left.clinics, left.pets].map(Number), [0, 0, 0], "temporary rows left behind");
  });

  it("refuses a wrong code, signs in once with the right one, and refuses it again", async () => {
    const code = plantCode(VET, { kind: "signup" });
    const wrong = await verifyRest(VET.email, code === "000000" ? "111111" : "000000");
    assert.equal(wrong.status, 403);
    assert.equal(codeFailure(wrong.failure), "wrong_or_expired");

    const right = await verifyRest(VET.email, code);
    assert.equal(right.status, 200);
    assert.ok(right.body.access_token && right.body.refresh_token, "a session");
    assert.equal(right.body.user.email, VET.email);

    const again = await verifyRest(VET.email, code);
    assert.equal(again.status, 403, "a code works once");
    assert.equal(codeFailure(again.failure), "wrong_or_expired");
    const [u] = sql(`select email_confirmed_at is not null as confirmed from auth.users where id = '${VET.id}'`);
    assert.equal(u.confirmed, true, "Sign up verified the email");
  });

  it("lets a new clinic account go on to Create clinic", async () => {
    const c = appClient(new Map());
    const code = plantCode(VET, { kind: "login" });
    ok(await c.auth.verifyOtp({ email: VET.email, token: code, type: "email" }));
    assert.deepEqual(ok(await c.from("clinic_members").select("clinic_id")), [], "no clinic yet: the app opens Create clinic");
    const id = ok(await c.rpc("create_clinic", {
      p_name: `IT clinic ${tag} new`, p_address: "1 Canal Road", p_city: "Lahore", p_phone: "+92 42 3500 9999",
      p_email: `new-${tag}@pawfolio-tests.test`, p_hours: "Mon to Sat", p_website: "", p_registration: "",
      p_timezone: "Asia/Karachi", p_doctor: "Test Vet",
    }));
    assert.ok(id);
    assert.equal(ok(await c.from("clinic_members").select("clinic_id")).length, 1);
  });

  it("signs a returning account in with a code, and refuses an expired code", async () => {
    const code = plantCode(RETURNING, { kind: "login" });
    const r = await verifyRest(RETURNING.email, code);
    assert.equal(r.status, 200);
    assert.equal(r.body.user.id, RETURNING.id);

    const old = plantCode(LATE, { kind: "signup", age: "2 hours" });
    const late = await verifyRest(LATE.email, old);
    assert.equal(late.status, 403, "older than the 1-hour limit");
    assert.equal(codeFailure(late.failure), "wrong_or_expired");
  });

  it("never creates an account from Log in by code", async () => {
    const email = `otp-it-${tag}-nobody@pawfolio-tests.test`;
    const r = await fetch(`${URL}/auth/v1/otp`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, create_user: false }) });
    const body = await r.json().catch(() => ({}));
    assert.equal(r.status, 422);
    assert.equal(codeFailure({ status: r.status, code: body.error_code ?? body.code, message: body.msg ?? body.message }), "no_account");
    const [n] = sql(`select count(*) as n from auth.users where email = '${email}'`);
    assert.equal(Number(n.n), 0, "no account was made");
  });

  it("saves the session where the apps keep it, and restores it after a reload", async () => {
    const store = new Map();
    const c = appClient(store);
    const events = [];
    const { data: sub } = c.auth.onAuthStateChange((event, session) => events.push([event, session?.user?.id ?? null]));
    const code = plantCode(RETURNING, { kind: "login" });
    const { data, error } = await c.auth.verifyOtp({ email: RETURNING.email, token: code, type: "email" });
    assert.ifError(error);
    assert.equal(data.session.user.id, RETURNING.id);
    assert.ok(events.some(([e, id]) => e === "SIGNED_IN" && id === RETURNING.id), "the session listener hears the sign-in at once");
    assert.ok(store.get("pawfolio.owner.session"), "stored under the apps' key");
    sub.subscription.unsubscribe();

    const reopened = appClient(store);
    const { data: again } = await reopened.auth.getSession();
    assert.equal(again.session?.user.id, RETURNING.id, "back after a reload");
    const rows = ok(await reopened.from("profiles").select("id").eq("id", RETURNING.id));
    assert.equal(rows.length, 1, "and can read the account's own data");
  });

  it("saves the clinic's record and contact details for a new owner who signs up with a code from the WhatsApp link", async () => {
    const anon = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.deepEqual(ok(await anon.rpc("claim_preview", { p_token: claimToken })), { petName: "Leo", clinicName: `IT clinic ${tag}`, claimable: true });

    // /owner-login?claim=<token>: Sign up → code → verify (the page's own calls) → claim → /owner opens on the pet.
    const code = plantCode(OWNER, { kind: "signup" });
    const v = await verifyRest(OWNER.email, code);
    assert.equal(v.status, 200);
    const headers = { apikey: KEY, Authorization: `Bearer ${v.body.access_token}`, "Content-Type": "application/json" };
    const r = await fetch(`${URL}/rest/v1/rpc/claim_pet_by_token`, { method: "POST", headers, body: JSON.stringify({ p_token: claimToken }) });
    assert.equal(r.status, 200);
    assert.equal(await r.json(), petId);

    const [members] = sql(`select role from public.pet_members where pet_id = '${petId}' and user_id = '${OWNER.id}'`);
    assert.equal(members?.role, "owner");
    const prof = await (await fetch(`${URL}/rest/v1/profiles?select=display_name,phone,whatsapp&id=eq.${OWNER.id}`, { headers })).json();
    assert.deepEqual(prof, [{ display_name: "Ayesha Khan", phone: "0300 7654321", whatsapp: "0301 1112223" }]);
  });
});
