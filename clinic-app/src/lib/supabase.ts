import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import { EMAIL_SIGN_IN } from "./otp";

let client: SupabaseClient | null = null;

/** Lazy; returns null until VITE_SUPABASE_* are set (mock mode never needs it). */
export function getSupabase(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;
  // With Supabase's default emails (EMAIL_SIGN_IN = "link") the confirm and sign-in links open /clinic/login with the
  // session in the address, which is read once and then removed. With 6-digit codes nothing is read from the address.
  // "implicit" keeps the link working when it is opened in another browser than the one that asked for it.
  client ??= createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { detectSessionInUrl: EMAIL_SIGN_IN === "link", flowType: "implicit" },
  });
  return client;
}

export const CONFIG_HELP =
  "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local (the anon public key, never the service-role key), then restart npm run dev.";

/** True when the app is set to supabase mode but the public keys are missing. */
export const supabaseMisconfigured = () => env.dataMode === "supabase" && !getSupabase();
