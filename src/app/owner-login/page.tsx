"use client";

import { PawPrint } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

// Owner sign-in by email link for the app served at /owner (the app also has its own sign-in screen). This page signs the
// owner in with Supabase Auth (email magic link or the code from the email), stores the session where the app reads it
// (same origin localStorage), optionally claims a clinic passport link (?claim=<token>), and opens /owner.
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
// Public address sign-in emails link back to (e.g. https://pawfolio-ai.vercel.app); empty = the page's own address.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "";

/** The site's origin from NEXT_PUBLIC_SITE_URL when it is a valid http(s) URL, else this page's origin. */
function siteOrigin(): string {
  try {
    const u = new URL(SITE_URL);
    if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
  } catch {
    // not set or not a URL
  }
  return window.location.origin;
}
const SESSION_KEY = "pawfolio.owner.session"; // keep in sync with mobile/src/supabase.ts
const CLAIM_KEY = "pawfolio.owner.claim";

// The exact shape @supabase/supabase-js keeps under its storage key, so the owner app (which uses supabase-js with
// storageKey "pawfolio.owner.session") picks this session up as its own and keeps refreshing it.
type StoredSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  user: { id: string; email?: string } & Record<string, unknown>;
};

const authHeaders = { apikey: ANON_KEY, "Content-Type": "application/json" };

async function saveSession(j: {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id: string; email?: string } & Record<string, unknown>;
}): Promise<StoredSession> {
  let user = j.user;
  if (!user?.id) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${j.access_token}` } });
    if (!r.ok) throw new Error("Could not read your account.");
    user = await r.json();
  }
  const expiresIn = j.expires_in ?? 3600;
  const s: StoredSession = {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    token_type: j.token_type ?? "bearer",
    expires_in: expiresIn,
    expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + expiresIn,
    user: user!,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  return s;
}

/** The stored session, refreshed (and saved again) when its token is about to expire. Null = it can't be renewed. */
async function freshStored(s: StoredSession): Promise<StoredSession | null> {
  if (s.expires_at - 60 > Date.now() / 1000) return s;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ refresh_token: s.refresh_token }),
  });
  if (!r.ok) return null;
  return saveSession(await r.json());
}

async function claimIfAny(s: StoredSession) {
  const token = sessionStorage.getItem(CLAIM_KEY);
  if (!token) return;
  sessionStorage.removeItem(CLAIM_KEY);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/claim_pet_by_token`, {
    method: "POST",
    headers: { ...authHeaders, Authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ p_token: token }),
  });
  if (!r.ok) throw new Error("That pet link has expired or was already used.");
}

const restHeaders = (s: StoredSession) => ({ ...authHeaders, Authorization: `Bearer ${s.access_token}` });

/** True when the account has at least one pet (its own or one it was invited to). */
async function hasPets(s: StoredSession): Promise<boolean> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/pets?select=id&limit=1`, { headers: restHeaders(s) });
  if (!r.ok) throw new Error("Could not check your pets. Please try again.");
  return ((await r.json()) as unknown[]).length > 0;
}

async function createFirstPet(
  s: StoredSession,
  p: { name: string; species: string; breed: string; sex: string; birth: string }
) {
  const id = crypto.randomUUID();
  const pet = await fetch(`${SUPABASE_URL}/rest/v1/pets`, {
    method: "POST",
    headers: { ...restHeaders(s), Prefer: "return=minimal" },
    body: JSON.stringify({
      id,
      created_by: s.user.id,
      clinic_id: null,
      name: p.name.trim(),
      species: p.species,
      breed: p.breed.trim() || null,
      sex: p.sex || null,
      birth_date: p.birth || null,
    }),
  });
  if (!pet.ok) throw new Error("Could not save your pet. Please try again.");
  const member = await fetch(`${SUPABASE_URL}/rest/v1/pet_members`, {
    method: "POST",
    headers: { ...restHeaders(s), Prefer: "return=minimal" },
    body: JSON.stringify({ pet_id: id, user_id: s.user.id, role: "owner", display_name: (s.user.email ?? "Owner").split("@")[0] }),
  });
  if (!member.ok) throw new Error("Your pet was saved but could not be linked to your account. Please try again.");
}

export default function OwnerLogin() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState<string | null>(null);
  // Set when the account has no pet yet: a real account never shows sample data, so it adds its first pet here.
  const [setup, setSetup] = useState<StoredSession | null>(null);
  const [pet, setPet] = useState({ name: "", species: "dog", breed: "", sex: "", birth: "" });

  const finish = useCallback(async (s: StoredSession) => {
    try {
      await claimIfAny(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not link the pet.");
      setSignedIn(s.user.email ?? "your account");
      return;
    }
    try {
      if (!(await hasPets(s))) {
        setSetup(s);
        return;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check your pets.");
      setSignedIn(s.user.email ?? "your account");
      return;
    }
    window.location.replace("/owner/");
  }, []);

  useEffect(() => {
    const claim = new URLSearchParams(window.location.search).get("claim");
    if (claim) sessionStorage.setItem(CLAIM_KEY, claim);

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("error_description")) {
      setError(hash.get("error_description")!.replace(/\+/g, " "));
      history.replaceState(null, "", window.location.pathname);
      return;
    }
    if (hash.get("access_token") && hash.get("refresh_token")) {
      const j = {
        access_token: hash.get("access_token")!,
        refresh_token: hash.get("refresh_token")!,
        expires_in: Number(hash.get("expires_in") ?? 3600),
        expires_at: hash.get("expires_at") ? Number(hash.get("expires_at")) : undefined,
      };
      history.replaceState(null, "", window.location.pathname);
      setBusy(true);
      saveSession(j)
        .then(finish)
        .catch((e) => setError(e instanceof Error ? e.message : "Sign-in failed."))
        .finally(() => setBusy(false));
      return;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as StoredSession | null;
      if (stored?.access_token) {
        setSignedIn(stored.user?.email ?? "your account");
        // The app sends signed-in owners with no pet here (?setup=1).
        if (new URLSearchParams(window.location.search).get("setup")) {
          freshStored(stored)
            .then((s) => {
              if (!s) {
                localStorage.removeItem(SESSION_KEY);
                setSignedIn(null);
                return;
              }
              return hasPets(s).then((has) => (has ? window.location.replace("/owner/") : setSetup(s)));
            })
            .catch((e) => setError(e instanceof Error ? e.message : "Could not check your pets."));
        }
      }
    } catch {}
  }, [finish]);

  if (!SUPABASE_URL || !ANON_KEY) {
    return (
      <Shell>
        <p className="text-sm text-muted">Owner sign-in is not set up yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.</p>
      </Shell>
    );
  }

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.includes("@")) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      const redirect = encodeURIComponent(`${siteOrigin()}/owner-login`);
      const r = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${redirect}`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ email: email.trim(), create_user: true }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { msg?: string; error_code?: string };
        if (r.status === 429 || body.error_code === "over_email_send_rate_limit") {
          throw new Error(
            /after \d+ seconds?/i.test(body.msg ?? "")
              ? "An email was sent a moment ago. Wait a minute before asking for another, and use the code from that email."
              : "The sign-in email limit for this hour has been reached. If an email already arrived, use its code; otherwise try again in about an hour.",
          );
        }
        throw new Error(body.msg ?? "Could not send the email.");
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the email.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ type: "email", email: email.trim(), token: code.trim() }),
      });
      if (!r.ok) throw new Error("That code did not work. Check it and try again.");
      await finish(await saveSession(await r.json()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const savePet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setup) return;
    setError("");
    if (!pet.name.trim()) return setError("Enter your pet's name.");
    setBusy(true);
    try {
      await createFirstPet(setup, pet);
      window.location.replace("/owner/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your pet.");
      setBusy(false);
    }
  };

  const signOut = () => {
    localStorage.removeItem(SESSION_KEY);
    setSetup(null);
    setSignedIn(null);
    setSent(false);
    setCode("");
  };

  return (
    <Shell>
      {setup ? (
        <form onSubmit={savePet} className="space-y-3">
          <p className="text-sm text-muted">Welcome. Add your pet to get started. It is saved to your account, so the clinic and you always see the same record.</p>
          <input value={pet.name} onChange={(e) => setPet({ ...pet, name: e.target.value })} placeholder="Pet's name" className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={pet.species} onChange={(e) => setPet({ ...pet, species: e.target.value })} className="rounded-xl border border-line bg-canvas px-3 py-3 text-sm">
              <option value="dog">Dog</option>
              <option value="cat">Cat</option>
              <option value="rabbit">Rabbit</option>
              <option value="bird">Bird</option>
              <option value="other">Other</option>
            </select>
            <select value={pet.sex} onChange={(e) => setPet({ ...pet, sex: e.target.value })} className="rounded-xl border border-line bg-canvas px-3 py-3 text-sm">
              <option value="">Sex (optional)</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <input value={pet.breed} onChange={(e) => setPet({ ...pet, breed: e.target.value })} placeholder="Breed (optional)" className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm" />
          <label className="block text-xs font-semibold text-muted">
            Date of birth (optional)
            <input type="date" value={pet.birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setPet({ ...pet, birth: e.target.value })} className="mt-1 w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm" />
          </label>
          <button disabled={busy} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-canvas disabled:opacity-50">
            {busy ? "Saving…" : "Save and open Pawfolio"}
          </button>
          <button type="button" onClick={signOut} className="w-full text-xs font-semibold text-muted">
            Sign out
          </button>
        </form>
      ) : signedIn ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">Signed in as {signedIn}.</p>
          <a href="/owner/" className="block rounded-xl bg-primary py-3 text-center text-sm font-bold text-canvas">
            Open Pawfolio
          </a>
          <button onClick={signOut} className="w-full rounded-xl border border-line py-3 text-sm font-semibold text-muted">
            Sign out
          </button>
        </div>
      ) : sent ? (
        <form onSubmit={verify} className="space-y-3">
          <p className="text-sm text-muted">
            We emailed {email}. Open the link on this device, or type the code from the email.
          </p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="e.g. 123456"
            className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm"
          />
          <button disabled={busy || code.trim().length < 6} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-canvas disabled:opacity-50">
            Verify code
          </button>
          <button type="button" onClick={() => setSent(false)} className="w-full text-xs font-semibold text-muted">
            Use a different email
          </button>
        </form>
      ) : (
        <form onSubmit={sendLink} className="space-y-3">
          <label className="block text-sm font-semibold">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="e.g. asma@example.com"
            className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-sm"
          />
          <button disabled={busy} className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-canvas disabled:opacity-50">
            {busy ? "Sending…" : "Email me a sign-in link"}
          </button>
        </form>
      )}
      {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
      {busy && !sent && !error && <p className="mt-3 text-sm text-muted">Signing you in…</p>}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-primary/5 px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-xl shadow-primary/10">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <PawPrint className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold">Pawfolio for pet owners</h1>
            <p className="text-xs text-muted">Sign in to see your pets, medicines and visits.</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
