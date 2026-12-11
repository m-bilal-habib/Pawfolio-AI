// Clinic sign-in against the Supabase project (Auth + the clinic_members table). Dependency-free: plain fetch.
// Without NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY the clinic login stays in demo mode.
import type { Role } from "./data";

const URL_BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseConfigured = Boolean(URL_BASE && ANON_KEY);
export const CLINIC_SESSION_KEY = "pawfolio.clinic.session";

export type ClinicSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string; email?: string };
};

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id: string; email?: string };
};

const headers = { apikey: ANON_KEY, "Content-Type": "application/json" };

export function readClinicSession(): ClinicSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLINIC_SESSION_KEY) ?? "null") as ClinicSession | null;
    return s?.access_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}
export const clearClinicSession = () => {
  try {
    localStorage.removeItem(CLINIC_SESSION_KEY);
  } catch {}
};

export async function saveClinicSession(j: TokenResponse): Promise<ClinicSession> {
  let user = j.user;
  if (!user?.id) {
    const r = await fetch(`${URL_BASE}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${j.access_token}` } });
    if (!r.ok) throw new Error("Could not read your account.");
    user = await r.json();
  }
  const s: ClinicSession = {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    user: { id: user!.id, email: user!.email },
  };
  localStorage.setItem(CLINIC_SESSION_KEY, JSON.stringify(s));
  return s;
}

const errorText = async (r: Response, fallback: string) => {
  try {
    const j = await r.json();
    return j.msg ?? j.error_description ?? j.message ?? fallback;
  } catch {
    return fallback;
  }
};

export async function signInWithPassword(email: string, password: string) {
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers, body: JSON.stringify({ email, password }) });
  if (!r.ok) throw new Error(await errorText(r, "Could not sign in."));
  return saveClinicSession(await r.json());
}

export async function sendMagicLink(email: string) {
  const redirect = encodeURIComponent(`${window.location.origin}/clinic/login`);
  const r = await fetch(`${URL_BASE}/auth/v1/otp?redirect_to=${redirect}`, { method: "POST", headers, body: JSON.stringify({ email, create_user: true }) });
  if (!r.ok) throw new Error(await errorText(r, "Could not send the email."));
}

export type Membership = { clinic_id: string; role: "vet" | "staff"; is_admin: boolean };

/** The signed-in user's clinic membership, or null when the account is not linked to a clinic. Throws on 401. */
export async function loadMembership(s: ClinicSession): Promise<Membership | null> {
  const r = await fetch(`${URL_BASE}/rest/v1/clinic_members?select=clinic_id,role,is_admin&user_id=eq.${s.user.id}&limit=1`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${s.access_token}` },
  });
  if (r.status === 401) throw new Error("expired");
  if (!r.ok) throw new Error(await errorText(r, "Could not load your clinic."));
  const rows = (await r.json()) as Membership[];
  return rows[0] ?? null;
}

/** Maps the database roles onto the roles the clinic screens already use. */
export const roleFromMembership = (m: Membership): Role => (m.is_admin ? "Admin" : m.role === "vet" ? "Veterinarian" : "Receptionist");
