// Integration test for the clinic sign-in page's rules (clinic-app/src/lib/login.ts) against the linked Supabase
// project's real auth service: the address clean-up, the time limit and the messages shown for each real error.
// Creates two temporary accounts on a .test domain (one confirmed, one not) and removes them afterwards.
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
import { AuthTimeoutError, friendlyAuthError, normalizeEmail, validateLogin, withTimeout } from "../../clinic-app/src/lib/login.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const require = createRequire(join(ROOT, "clinic-app/package.json"));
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
const mkUser = (role, confirmed) => ({
  id: randomUUID(), email: `it-${tag}-${role}@pawfolio-tests.test`, pw: randomBytes(18).toString("base64url"), confirmed,
});
const VET = mkUser("login-vet", true), PENDING = mkUser("login-pending", false);
const USERS = [VET, PENDING];
const userSql = (u) => `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.pw}', extensions.gen_salt('bf')), ${u.confirmed ? "now()" : "null"}, '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}","email_verified":${u.confirmed}}', 'email', now(), now(), now());`;

const client = (url = URL) => createClient(url, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Signs in the way the login page does: check the form, clean the address, apply the time limit. */
async function pageSignIn(sb, email, password, ms) {
  const problem = validateLogin({ mode: "password", email, password });
  if (problem) return { message: problem.message, apiCalled: false };
  try {
    const { data, error } = await withTimeout(sb.auth.signInWithPassword({ email: normalizeEmail(email), password }), ms);
    if (error) throw error;
    return { session: data.session, apiCalled: true };
  } catch (err) {
    return { message: friendlyAuthError(err), error: err, apiCalled: true };
  }
}

describe("clinic login against Supabase auth", () => {
  before(() => {
    sql(USERS.map(userSql).join("\n"));
  });

  after(() => {
    const ids = USERS.map((u) => `'${u.id}'`).join(",");
    sql(`do $$
declare v_users uuid[] := array[${ids}]::uuid[];
begin
  delete from public.notifications where user_id = any(v_users);
  delete from public.owner_data where user_id = any(v_users);
  delete from public.clinic_members where user_id = any(v_users);
  delete from auth.identities where user_id = any(v_users);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`);
    const [left] = sql(`select count(*) as users from auth.users where email like 'it-${tag}-%'`);
    assert.equal(Number(left.users), 0, "temporary accounts left behind");
  });

  it("signs in with the address typed in any case and with spaces around it", async () => {
    const r = await pageSignIn(client(), `  ${VET.email.toUpperCase()} `, VET.pw);
    assert.equal(r.message, undefined, r.message);
    assert.equal(r.session?.user?.id, VET.id);
  });

  it("explains a wrong password with the page's own message", async () => {
    const r = await pageSignIn(client(), VET.email, `${VET.pw}-wrong`);
    assert.equal(r.apiCalled, true);
    assert.equal(r.message, "That email and password don't match. Try again, or log in with an email code instead.");
  });

  it("gives the same message for an address with no account (no account discovery)", async () => {
    const r = await pageSignIn(client(), `it-${tag}-nobody@pawfolio-tests.test`, "whatever-password");
    assert.equal(r.message, "That email and password don't match. Try again, or log in with an email code instead.");
  });

  it("asks an unverified account to verify with a code", async () => {
    const r = await pageSignIn(client(), PENDING.email, PENDING.pw);
    assert.equal(r.message, "This email isn't verified yet. Choose Sign up to get a verification code, or log in with an email code.");
    assert.equal(r.session, undefined);
  });

  it("stops at the form for an invalid address, without calling Supabase", async () => {
    const r = await pageSignIn(client(), "not-an-email", "x");
    assert.equal(r.apiCalled, false);
    assert.match(r.message, /doesn't look right/);
  });

  it("gives up with a timeout message when auth is too slow", async () => {
    const r = await pageSignIn(client(), VET.email, VET.pw, 1);
    assert.ok(r.error instanceof AuthTimeoutError);
    assert.equal(r.message, "Signing in is taking too long. Check your internet connection and try again.");
  });

  it("explains an unreachable server as a connection problem", async () => {
    const r = await pageSignIn(client("http://127.0.0.1:9"), VET.email, VET.pw, 10_000);
    assert.equal(r.session, undefined);
    assert.equal(r.message, "Can't reach Pawfolio right now. Check your internet connection and try again.");
  });
});
