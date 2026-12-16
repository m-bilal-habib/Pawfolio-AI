import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let client: SupabaseClient | null = null;

/** Lazy; returns null until VITE_SUPABASE_* are set (mock mode never needs it). */
export function getSupabase(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;
  // Sign-in is by 6-digit code on the login page, never by a link, so sessions are not read from the address bar.
  client ??= createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { detectSessionInUrl: false } });
  return client;
}

export const CONFIG_HELP =
  "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local (the anon public key, never the service-role key), then restart npm run dev.";

/** True when the app is set to supabase mode but the public keys are missing. */
export const supabaseMisconfigured = () => env.dataMode === "supabase" && !getSupabase();
