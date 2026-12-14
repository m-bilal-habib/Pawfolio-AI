// Builds the clinic app (the Vite project in ./clinic-app, copied from the feat/scribe-soap-pipelines branch) and places
// it in public/clinic-app, so ONE Vercel project serves the website, the clinic app at /clinic and the owner app at /owner.
//
// The clinic app reads VITE_* values (inlined at build time). They are taken from the website's NEXT_PUBLIC_* values so a
// single set of variables serves everything. Without Supabase settings it runs on its built-in sample data.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const app = join(root, "clinic-app");
const dist = join(app, "dist");
const target = join(root, "public", "clinic-app");

const e = process.env;
const viteEnv = {};
const pick = (name, ...from) => {
  const v = from.map((k) => e[k]).find(Boolean);
  if (v) viteEnv[name] = v;
};
pick("VITE_SUPABASE_URL", "VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
pick("VITE_SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
pick("VITE_DEFAULT_CLINIC_ID", "VITE_DEFAULT_CLINIC_ID", "NEXT_PUBLIC_DEFAULT_CLINIC_ID");
pick("VITE_TZ_OFFSET", "VITE_TZ_OFFSET", "NEXT_PUBLIC_TZ_OFFSET");
pick("VITE_LOCAL_ML_URL", "VITE_LOCAL_ML_URL", "NEXT_PUBLIC_LOCAL_ML_URL");
pick("VITE_DEFAULT_COUNTRY_CODE", "VITE_DEFAULT_COUNTRY_CODE", "NEXT_PUBLIC_DEFAULT_COUNTRY_CODE");
// Where sign-in emails link back to (falls back to Vercel's production address, then to the page's own address).
pick("VITE_SITE_URL", "VITE_SITE_URL", "NEXT_PUBLIC_SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL");
if (viteEnv.VITE_SITE_URL && !/^https?:\/\//.test(viteEnv.VITE_SITE_URL)) viteEnv.VITE_SITE_URL = `https://${viteEnv.VITE_SITE_URL}`;
// Demo sign-in buttons: only when explicitly turned on. The demo password is public by design in a demo build.
pick("VITE_ENABLE_DEMO_LOGIN", "VITE_ENABLE_DEMO_LOGIN", "NEXT_PUBLIC_ENABLE_DEMO_LOGIN");
if (viteEnv.VITE_ENABLE_DEMO_LOGIN === "true") pick("VITE_DEMO_PASSWORD", "VITE_DEMO_PASSWORD", "DEMO_PASSWORD");
viteEnv.VITE_DATA_MODE = viteEnv.VITE_SUPABASE_URL && viteEnv.VITE_SUPABASE_ANON_KEY ? "supabase" : "mock";
console.log(viteEnv.VITE_DATA_MODE === "supabase" ? "Clinic app: Supabase sync ON." : "Clinic app: no Supabase settings, using sample data.");

if (!existsSync(join(app, "node_modules"))) {
  console.error("clinic-app/node_modules is missing. Run: npm --prefix clinic-app install");
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
const run = spawnSync("npx", ["vite", "build"], {
  cwd: app,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, ...viteEnv },
});
if ((run.status ?? 1) !== 0) {
  console.error("Clinic app build failed.");
  process.exit(run.status ?? 1);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(dist, target, { recursive: true });
console.log("Clinic app copied to public/clinic-app (served at /clinic).");
