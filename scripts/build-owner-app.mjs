// Builds the pet-owner app (the Expo project in ./mobile) as a web app and places it in public/owner,
// so ONE Vercel project serves the website, the clinic portal and the owner app at /owner.
//
// The mobile folder is never edited. Expo needs `baseUrl: "/owner"` in app.json to build for a sub-path, so this
// script sets it for the duration of the build and restores the original file straight afterwards (even on failure).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mobile = join(root, "mobile");
const appJson = join(mobile, "app.json");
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
console.log(backendEnv.EXPO_PUBLIC_SUPABASE_URL ? "Owner app: Supabase sync ON." : "Owner app: no Supabase settings, using demo data.");

if (!existsSync(join(mobile, "node_modules"))) {
  console.error("mobile/node_modules is missing. Run: npm --prefix mobile install");
  process.exit(1);
}

const original = readFileSync(appJson, "utf8");
const config = JSON.parse(original);
config.expo.experiments = { ...config.expo.experiments, baseUrl: BASE };

let status = 1;
try {
  writeFileSync(appJson, JSON.stringify(config, null, 2));
  rmSync(dist, { recursive: true, force: true });
  const run = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", "dist"], {
    cwd: mobile,
    stdio: "inherit",
    shell: true,
    env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1", ...backendEnv },
  });
  status = run.status ?? 1;
} finally {
  writeFileSync(appJson, original); // always put the mobile config back exactly as it was
}

if (status !== 0) {
  console.error("Owner app build failed.");
  process.exit(status);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(dist, target, { recursive: true });
console.log(`Owner app copied to public/owner (served at ${BASE}).`);
