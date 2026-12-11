// Loads .env.local (never printed) into process.env for the build scripts, so running a build by hand uses the same
// Supabase settings as `npm run dev:all`. Real environment variables (Vercel) always win. The clinic app's VITE_* names
// and the website's NEXT_PUBLIC_* names are treated as the same settings.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const file = join(root, ".env.local");
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
for (const key of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "DEFAULT_CLINIC_ID", "TZ_OFFSET"]) {
  const a = `NEXT_PUBLIC_${key}`;
  const b = `VITE_${key}`;
  if (!process.env[a] && process.env[b]) process.env[a] = process.env[b];
  if (!process.env[b] && process.env[a]) process.env[b] = process.env[a];
  // The owner app (Expo, web export and Expo Go) reads EXPO_PUBLIC_*.
  const c = `EXPO_PUBLIC_${key}`;
  if (!process.env[c] && process.env[a]) process.env[c] = process.env[a];
}
