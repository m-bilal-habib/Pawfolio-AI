"use client";

import { PawPrint } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

// Owner sign-in for the mobile app served at /owner. The app itself has no login screen, so this page signs the
// owner in with Supabase Auth (email magic link or 6-digit code), stores the session where the app reads it
// (same origin localStorage), optionally claims a clinic passport link (?claim=<token>), and opens /owner.
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SESSION_KEY = "pawfolio.owner.session"; // keep in sync with mobile/src/backend.ts
const CLAIM_KEY = "pawfolio.owner.claim";

type StoredSession = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } };

const authHeaders = { apikey: ANON_KEY, "Content-Type": "application/json" };

async function saveSession(j: {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id: string; email?: string };
}): Promise<StoredSession> {
  let user = j.user;
  if (!user?.id) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${j.access_token}` } });
    if (!r.ok) throw new Error("Could not read your account.");
    user = await r.json();
  }
  const s: StoredSession = {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    user: { id: user!.id, email: user!.email },
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  return s;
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

export default function OwnerLogin() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState<string | null>(null);

  const finish = useCallback(async (s: StoredSession) => {
    try {
      await claimIfAny(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not link the pet.");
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
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as StoredSession | null;
      if (s?.access_token) setSignedIn(s.user?.email ?? "your account");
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
      const redirect = encodeURIComponent(`${window.location.origin}/owner-login`);
      const r = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${redirect}`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ email: email.trim(), create_user: true }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).msg ?? "Could not send the email.");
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

  const signOut = () => {
    localStorage.removeItem(SESSION_KEY);
    setSignedIn(null);
    setSent(false);
    setCode("");
  };

  return (
    <Shell>
      {signedIn ? (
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
            We emailed {email}. Open the link on this device, or type the 6-digit code from the email if it has one.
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
