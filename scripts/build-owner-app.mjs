// Builds the pet-owner app (the Expo project in ./mobile) as a web app and places it in public/owner,
// so ONE Vercel project serves the website, the clinic portal and the owner app at /owner.
//
// Expo needs `experiments.baseUrl: "/owner"` to build for a sub-path; mobile/app.config.js supplies it from EXPO_BASE_URL.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mobile = join(root, "mobile");
const dist = join(mobile, "dist");
const target = join(root, "public", "owner");
const BASE = "/owner";

// The owner app reads EXPO_PUBLIC_* values (inlined at export time). Reuse the website's NEXT_PUBLIC_* values so ONE
// set of Vercel variables serves both. Without them the owner app keeps its built-in demo data.
const e = process.env;
const backendEnv = {};
const pick = (name, ...from) => {
  const v = from.map((k) => e[k]).find(Boolean);
  if (v) backendEnv[name] = v;
};
pick("EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
pick("EXPO_PUBLIC_SUPABASE_ANON_KEY", "EXPO_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
pick("EXPO_PUBLIC_DEFAULT_CLINIC_ID", "EXPO_PUBLIC_DEFAULT_CLINIC_ID", "NEXT_PUBLIC_DEFAULT_CLINIC_ID");
pick("EXPO_PUBLIC_TZ_OFFSET", "EXPO_PUBLIC_TZ_OFFSET", "NEXT_PUBLIC_TZ_OFFSET");
// Demo sign-in button: only when explicitly turned on. The demo password is public by design in a demo build.
pick("EXPO_PUBLIC_ENABLE_DEMO_LOGIN", "EXPO_PUBLIC_ENABLE_DEMO_LOGIN", "NEXT_PUBLIC_ENABLE_DEMO_LOGIN");
if (backendEnv.EXPO_PUBLIC_ENABLE_DEMO_LOGIN === "true") pick("EXPO_PUBLIC_DEMO_PASSWORD", "EXPO_PUBLIC_DEMO_PASSWORD", "DEMO_PASSWORD");
console.log(backendEnv.EXPO_PUBLIC_SUPABASE_URL ? "Owner app: Supabase sync ON." : "Owner app: no Supabase settings, using demo data.");

if (!existsSync(join(mobile, "node_modules"))) {
  console.error("mobile/node_modules is missing. Run: npm --prefix mobile install");
  process.exit(1);
}

// The base path reaches Expo through mobile/app.config.js (EXPO_BASE_URL), so app.json is never edited or restored.
rmSync(dist, { recursive: true, force: true });
const run = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", "dist"], {
  cwd: mobile,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1", EXPO_BASE_URL: BASE, ...backendEnv },
});
const status = run.status ?? 1;

if (status !== 0) {
  console.error("Owner app build failed.");
  process.exit(status);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(dist, target, { recursive: true });
console.log(`Owner app copied to public/owner (served at ${BASE}).`);
