"use client";

import { ArrowRight, Hash, KeyRound, Mail, PawPrint, ShieldCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { OtpInput, type OtpInputHandle } from "@/components/OtpInput";
import {
  AUTH_TIMEOUT_MS,
  CLAIM_KEY,
  checkEmail,
  claimFailure,
  cooldownLeft,
  isNoAccount,
  normalizeEmail,
  offerPassword,
  ownerAuthMessage,
  readClaim,
  startCooldown,
  waitSeconds,
  type AuthFailure,
  type OwnerTab,
} from "@/lib/owner-auth";
import { codeDigits, codeFailure, codeProblem } from "@/lib/otp";

// Owner sign-in for the app served at /owner, and the landing page of the clinic's WhatsApp link
// (/share/<token> → "Keep this record in my Pawfolio app" → /owner-login?claim=<token>).
//  - Log in: email and password (no email needed), or a 6-digit emailed code for owners without a password (it never
//    creates an account);
//  - Sign up: a 6-digit emailed code verifies the address and creates the account.
// The emails carry only the code (supabase/templates), so the whole sign-in happens on this page. The session is stored
// where the owner app reads it (same-origin localStorage). After signing in, a clinic record in ?claim= (kept in this
// tab until it is settled) is saved to the account, then /owner opens on it.
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SESSION_KEY = "pawfolio.owner.session"; // keep in sync with mobile/src/supabase.ts
const ACTIVE_PET_KEY = (userId: string) => `pawfolio.owner.activePet.v1.${userId}`; // keep in sync with mobile/src/activePet.ts

type StoredSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  user: { id: string; email?: string } & Record<string, unknown>;
};
type ClaimPreview = { petName: string; clinicName: string | null; claimable: boolean } | null;

const authHeaders = { apikey: ANON_KEY, "Content-Type": "application/json" };
const bearer = (s: StoredSession) => ({ ...authHeaders, Authorization: `Bearer ${s.access_token}` });

class RequestFailed extends Error {
  constructor(public failure: AuthFailure) {
    super(failure.message ?? "Request failed");
  }
}

/** fetch with a time limit; a failed request throws RequestFailed with what Supabase said. */
async function call<T>(path: string, init: RequestInit): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AUTH_TIMEOUT_MS);
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}${path}`, { ...init, signal: ctrl.signal });
  } catch (e) {
    throw new RequestFailed((e as Error).name === "AbortError" ? { timedOut: true } : { offline: true });
  } finally {
    clearTimeout(timer);
  }
  const body = (await r.json().catch(() => null)) as (Record<string, unknown> & { msg?: string; message?: string; error_code?: string; code?: string; error_description?: string }) | null;
  if (!r.ok) {
    throw new RequestFailed({
      status: r.status,
      code: body?.error_code ?? (typeof body?.code === "string" ? body.code : undefined),
      message: body?.msg ?? body?.message ?? body?.error_description,
    });
  }
  return body as T;
}

async function saveSession(j: Partial<StoredSession> & { access_token: string; refresh_token: string }): Promise<StoredSession> {
  let user = j.user;
  if (!user?.id) user = await call<StoredSession["user"]>("/auth/v1/user", { headers: { apikey: ANON_KEY, Authorization: `Bearer ${j.access_token}` } });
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
  try {
    return await saveSession(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: authHeaders, body: JSON.stringify({ refresh_token: s.refresh_token }) }));
  } catch {
    return null;
  }
}

function readStored(): StoredSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as StoredSession | null;
    return s?.access_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

const hasPets = async (s: StoredSession) => (await call<unknown[]>("/rest/v1/pets?select=id&limit=1", { headers: bearer(s) })).length > 0;

async function createFirstPet(s: StoredSession, p: { name: string; species: string; breed: string; sex: string; birth: string }) {
  const id = crypto.randomUUID();
  await call("/rest/v1/pets", {
    method: "POST",
    headers: { ...bearer(s), Prefer: "return=minimal" },
    body: JSON.stringify({ id, created_by: s.user.id, clinic_id: null, name: p.name.trim(), species: p.species, breed: p.breed.trim() || null, sex: p.sex || null, birth_date: p.birth || null }),
  }).catch(() => {
    throw new Error("Could not save your pet. Please try again.");
  });
  await call("/rest/v1/pet_members", {
    method: "POST",
    headers: { ...bearer(s), Prefer: "return=minimal" },
    body: JSON.stringify({ pet_id: id, user_id: s.user.id, role: "owner", display_name: (s.user.email ?? "Owner").split("@")[0] }),
  }).catch(() => {
    throw new Error("Your pet was saved but could not be linked to your account. Please try again.");
  });
}

const forgetClaim = () => {
  try {
    sessionStorage.removeItem(CLAIM_KEY);
  } catch {
    // nothing kept
  }
  // Drop ?claim= from the address too, so a reload never tries again.
  if (new URLSearchParams(window.location.search).has("claim")) history.replaceState(null, "", window.location.pathname);
};

export default function OwnerLogin() {
  const [tab, setTab] = useState<OwnerTab>("login");
  const [loginByCode, setLoginByCode] = useState(false);
  const mode = tab === "signup" || loginByCode ? "code" : "password";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  /** True when the code step was opened with "Already got a code?" (no email sent just now). */
  const [codeTyped, setCodeTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Finishing a sign-in with a session already saved on this device. */
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState("");
  /** The email limit or too many attempts: offer password sign-in in one tap. */
  const [offerPwd, setOfferPwd] = useState(false);
  /** Log in by code for an email with no account: offer Sign up in one tap. */
  const [noAccount, setNoAccount] = useState(false);
  const codeBoxes = useRef<OtpInputHandle>(null);
  /** Guards against checking the same code twice (a paste and an Enter, or a double click). */
  const verifying = useRef(false);
  const [invalid, setInvalid] = useState<"email" | "password" | "code" | null>(null);
  const [wait, setWait] = useState(0);
  const [claim, setClaim] = useState<string | null>(null);
  const [preview, setPreview] = useState<ClaimPreview | undefined>(undefined);
  /** Signed in, but the record could not be saved (or another step failed): show what happened and the way on. */
  const [stuck, setStuck] = useState<{ session: StoredSession; message: string; canRetry: boolean } | null>(null);
  // Set when the account has no pet yet: a real account never shows sample data, so it adds its first pet here.
  const [setup, setSetup] = useState<StoredSession | null>(null);
  const [pet, setPet] = useState({ name: "", species: "dog", breed: "", sex: "", birth: "" });

  /** After signing in: save the clinic record (if any), then open the app on it, or ask for a first pet. */
  const finish = useCallback(async (s: StoredSession) => {
    const token = readClaim(window.location.search, sessionStorage.getItem(CLAIM_KEY));
    let petId: string | null = null;
    if (token) {
      try {
        petId = await call<string>("/rest/v1/rpc/claim_pet_by_token", { method: "POST", headers: bearer(s), body: JSON.stringify({ p_token: token }) });
        forgetClaim();
      } catch (e) {
        const f = claimFailure(e instanceof RequestFailed ? e.failure : {});
        if (!f.keepToken) forgetClaim();
        setStuck({ session: s, message: f.message, canRetry: f.keepToken });
        return;
      }
    }
    try {
      if (petId) localStorage.setItem(ACTIVE_PET_KEY(s.user.id), petId); // the app opens on the saved pet
      else if (!(await hasPets(s))) return setSetup(s);
    } catch {
      setStuck({ session: s, message: "Could not check your pets. Check your connection and try again.", canRetry: true });
      return;
    }
    window.location.replace("/owner/");
  }, []);

  useEffect(() => {
    const token = readClaim(window.location.search, sessionStorage.getItem(CLAIM_KEY));
    if (token) {
      sessionStorage.setItem(CLAIM_KEY, token);
      setClaim(token);
      call<ClaimPreview>("/rest/v1/rpc/claim_preview", { method: "POST", headers: authHeaders, body: JSON.stringify({ p_token: token }) })
        .then((p) => {
          setPreview(p ?? null);
          if (p === null) forgetClaim(); // unknown link: sign-in goes on without it (the banner says why)
        })
        .catch(() => setPreview(undefined)); // banner falls back to general wording
    }

    const stored = readStored();
    if (!stored) return;
    // Already signed in on this device: save the clinic record straight away, or finish the first-pet step.
    const setupAsked = new URLSearchParams(window.location.search).has("setup");
    if (!token && !setupAsked) {
      setStuck({ session: stored, message: "", canRetry: false });
      return;
    }
    setRestoring(true);
    freshStored(stored)
      .then((s) => {
        if (!s) {
          localStorage.removeItem(SESSION_KEY);
          setError("Your session has ended. Log in again to continue.");
          return;
        }
        return finish(s);
      })
      .catch(() => setError("Could not finish signing in. Check your connection and try again."))
      .finally(() => setRestoring(false));
  }, [finish]);

  // Resend countdown: one tick a second while it runs.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(cooldownLeft(sentTo || email)), 1000);
    return () => clearTimeout(t);
  }, [wait, sentTo, email]);

  if (!SUPABASE_URL || !ANON_KEY) {
    return (
      <Shell>
        <p role="alert" className="text-sm text-[#6B5A4E]">Owner sign-in is not set up yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.</p>
      </Shell>
    );
  }

  const switchTab = (next: OwnerTab, byCode = false) => {
    setTab(next);
    setLoginByCode(byCode);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    setInvalid(null);
  };

  const fail = (e: unknown, address?: string): AuthFailure => {
    const f: AuthFailure = e instanceof RequestFailed ? e.failure : { message: (e as Error)?.message };
    setError(ownerAuthMessage(f));
    setOfferPwd(offerPassword(f));
    setNoAccount(isNoAccount(f));
    const secs = waitSeconds(f);
    if (secs !== null && address) {
      startCooldown(address, secs);
      setWait(secs);
    }
    return f;
  };

  /** Emails a 6-digit code (no link). Sign up creates the account if needed; Log in never does. */
  const sendCode = async (address: string) => {
    const left = cooldownLeft(address);
    if (left > 0) {
      setWait(left);
      setError(`A code was sent a moment ago. You can ask for another in ${left} seconds; meanwhile, use the code from that email.`);
      return;
    }
    setBusy(true);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    try {
      await call("/auth/v1/otp", { method: "POST", headers: authHeaders, body: JSON.stringify({ email: address, create_user: tab === "signup" }) });
      startCooldown(address);
      setWait(cooldownLeft(address));
      setCodeTyped(false);
      setCode("");
      setSentTo(address);
    } catch (e) {
      fail(e, address);
    }
    setBusy(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const emailProblem = checkEmail(email);
    if (emailProblem) {
      setInvalid("email");
      return setError(emailProblem);
    }
    if (mode === "password" && !password) {
      setInvalid("password");
      return setError("Enter your password.");
    }
    setInvalid(null);
    const address = normalizeEmail(email);
    if (mode === "code") return sendCode(address);
    setBusy(true);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    try {
      const s = await saveSession(await call("/auth/v1/token?grant_type=password", { method: "POST", headers: authHeaders, body: JSON.stringify({ email: address, password }) }));
      await finish(s);
    } catch (err) {
      fail(err, address);
    }
    setBusy(false);
  };

  const enterCode = () => {
    const problem = checkEmail(email);
    if (problem) {
      setInvalid("email");
      return setError(problem);
    }
    setInvalid(null);
    setError("");
    setOfferPwd(false);
    setNoAccount(false);
    setCodeTyped(true);
    setCode("");
    setSentTo(normalizeEmail(email));
  };

  /** Checks the code (typed, pasted or autofilled), stores the session, then saves the clinic record if there is one. */
  const verify = async (typed: string = code) => {
    if (verifying.current) return;
    const problem = codeProblem(typed);
    setInvalid(problem ? "code" : null);
    if (problem) {
      setError(problem);
      codeBoxes.current?.focus();
      return;
    }
    verifying.current = true;
    setBusy(true);
    setError("");
    setOfferPwd(false);
    try {
      const s = await saveSession(await call("/auth/v1/verify", { method: "POST", headers: authHeaders, body: JSON.stringify({ type: "email", email: sentTo, token: codeDigits(typed) }) }));
      await finish(s);
    } catch (err) {
      const f = fail(err, sentTo);
      if (codeFailure(f) === "wrong_or_expired") {
        // Empty the boxes for the next try and put the cursor back in the first one.
        setCode("");
        setInvalid("code");
        setTimeout(() => codeBoxes.current?.focus(0), 0);
      } else {
        setTimeout(() => codeBoxes.current?.focus(), 0);
      }
    }
    verifying.current = false;
    setBusy(false);
  };

  const savePet = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup || busy) return;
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
    setStuck(null);
    setSentTo("");
    setCode("");
    setError("");
  };

  const retry = async () => {
    if (!stuck) return;
    setBusy(true);
    const s = await freshStored(stuck.session);
    setStuck(null);
    if (s) await finish(s);
    else {
      localStorage.removeItem(SESSION_KEY);
      setError("Your session has ended. Log in again to continue.");
    }
    setBusy(false);
  };

  const errorId = error ? "owner-login-error" : undefined;
  const errorBox = error && (
    <div id="owner-login-error" role="alert" className="space-y-2 rounded-2xl border border-[#A65A3C]/40 bg-[#A65A3C]/10 px-4 py-3 text-sm text-[#8A4128]">
      <p>{error}</p>
      {offerPwd && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setSentTo(""); setCode(""); switchTab("login"); }} className={chipButton}>
            <KeyRound className="size-4" aria-hidden /> Log in with a password
          </button>
          {!sentTo && (
            <button type="button" onClick={enterCode} className={chipButton}>
              <Hash className="size-4" aria-hidden /> Enter a code
            </button>
          )}
        </div>
      )}
      {noAccount && !sentTo && tab === "login" && (
        <button type="button" onClick={() => switchTab("signup")} className={chipButton}>
          <UserPlus className="size-4" aria-hidden /> Sign up with this email
        </button>
      )}
    </div>
  );

  return (
    <Shell banner={claim ? <ClaimBanner preview={preview} /> : null}>
      {restoring ? (
        <p role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-6 text-sm text-[#6B5A4E]">
          <span className="size-4 animate-spin rounded-full border-2 border-[#536B55] border-t-transparent" aria-hidden />
          {claim ? "Signing you in and saving the record…" : "Signing you in…"}
        </p>
      ) : setup ? (
        <form onSubmit={savePet} noValidate className="space-y-3">
          <h2 className="font-serif text-2xl font-bold">Add your pet</h2>
          <p className="text-sm text-[#6B5A4E]">It is saved to your account, so the clinic and you always see the same record.</p>
          <input aria-label="Pet's name" value={pet.name} onChange={(e) => setPet({ ...pet, name: e.target.value })} maxLength={60} placeholder="Pet's name" className={plainInput} />
          <div className="grid grid-cols-2 gap-3">
            <select aria-label="Species" value={pet.species} onChange={(e) => setPet({ ...pet, species: e.target.value })} className={plainInput}>
              <option value="dog">Dog</option>
              <option value="cat">Cat</option>
              <option value="rabbit">Rabbit</option>
              <option value="bird">Bird</option>
              <option value="other">Other</option>
            </select>
            <select aria-label="Sex" value={pet.sex} onChange={(e) => setPet({ ...pet, sex: e.target.value })} className={plainInput}>
              <option value="">Sex (optional)</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <input aria-label="Breed" value={pet.breed} onChange={(e) => setPet({ ...pet, breed: e.target.value })} maxLength={60} placeholder="Breed (optional)" className={plainInput} />
          <label className="block text-xs font-semibold text-[#6B5A4E]">
            Date of birth (optional)
            <input type="date" value={pet.birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setPet({ ...pet, birth: e.target.value })} className={`mt-1 ${plainInput}`} />
          </label>
          {errorBox}
          <button disabled={busy} className={primary}>{busy ? "Saving…" : "Save and open Pawfolio"}</button>
          <button type="button" onClick={signOut} className={linkButton}>Log out</button>
        </form>
      ) : stuck ? (
        <div className="space-y-3">
          <p className="text-sm text-[#6B5A4E]">
            Logged in as <b className="break-all text-[#2A211C]">{stuck.session.user.email ?? "your account"}</b>.
          </p>
          {stuck.message && (
            <p role="alert" className="rounded-2xl border border-[#A65A3C]/40 bg-[#A65A3C]/10 px-4 py-3 text-sm text-[#8A4128]">{stuck.message}</p>
          )}
          {stuck.canRetry && (
            <button type="button" disabled={busy} onClick={() => void retry()} className={primary}>{busy ? "Trying again…" : "Try again"}</button>
          )}
          <a href="/owner/" className={stuck.canRetry ? secondary : primary}>
            Open Pawfolio <ArrowRight className="size-4" aria-hidden />
          </a>
          <button type="button" onClick={signOut} className={linkButton}>Log out and use another account</button>
        </div>
      ) : sentTo ? (
        <div className="space-y-4">
          <div role="status" aria-live="polite" className="space-y-2 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-[#536B55] text-white">
              <Mail className="size-5" aria-hidden />
            </span>
            <h2 className="font-serif text-2xl font-bold">Check your email</h2>
            <p className="text-sm leading-relaxed text-[#6B5A4E]">
              {codeTyped ? "Enter the 6-digit code from the email we sent to" : "We sent a 6-digit verification code to"}{" "}
              <b className="break-all text-[#2A211C]">{sentTo}</b>.{" "}
              {codeTyped ? "It works on any device." : "Copy and paste it below to continue."}
            </p>
          </div>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void verify();
            }}
            noValidate
            className="space-y-3"
          >
            <div className="space-y-2">
              <span id="owner-code-label" className="block text-sm font-semibold text-[#2A211C]">
                6-digit code
              </span>
              <OtpInput
                ref={codeBoxes}
                value={code}
                onChange={(next) => {
                  setCode(next);
                  if (invalid === "code") setInvalid(null);
                }}
                onComplete={(full) => void verify(full)}
                labelledBy="owner-code-label"
                describedBy={errorId}
                invalid={invalid === "code"}
                disabled={busy}
                autoFocus
              />
            </div>
            <p aria-live="polite" className="sr-only">
              {busy ? "Verifying code…" : ""}
            </p>
            {errorBox}
            <button type="submit" disabled={busy} aria-busy={busy || undefined} className={primary}>
              {busy ? "Verifying code…" : claim ? "Verify and save the record" : tab === "signup" ? "Verify and create my account" : "Verify code and log in"}
              {!busy && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </form>
          <div className="flex flex-wrap justify-center gap-x-2 text-sm">
            <button type="button" disabled={busy || wait > 0} onClick={() => void sendCode(sentTo)} className={linkButton}>
              {wait > 0 ? `Resend code in ${wait} s` : "Resend code"}
            </button>
            <button type="button" onClick={() => { setSentTo(""); setCode(""); setError(""); setInvalid(null); setOfferPwd(false); }} className={linkButton}>
              Use a different email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <div role="group" aria-label="Log in or sign up" className="grid grid-cols-2 gap-1 rounded-full bg-[#F3E8DA] p-1">
            {(
              [
                ["login", "Log in"],
                ["signup", "Sign up"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => switchTab(key)}
                className={`min-h-10 rounded-full text-sm font-semibold transition ${tab === key ? "bg-[#49372D] text-[#FFF9F2] shadow-sm" : "text-[#49372D] hover:bg-white/60"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "signup" && <p className="text-sm text-[#6B5A4E]">New to Pawfolio? Verify your email to create your account.</p>}
          <Field label="Email" icon={<Mail className={fieldIcon} aria-hidden />}>
            <input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={invalid === "email" || undefined}
              aria-describedby={errorId}
              className={iconInput}
            />
          </Field>
          {mode === "password" && (
            <Field label="Password" icon={<KeyRound className={fieldIcon} aria-hidden />}>
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={invalid === "password" || undefined}
                aria-describedby={errorId}
                className={iconInput}
              />
            </Field>
          )}
          {errorBox}
          <button type="submit" disabled={busy || (mode === "code" && wait > 0)} aria-busy={busy || undefined} className={primary}>
            {busy
              ? mode === "password" ? "Logging in…" : "Sending code…"
              : mode === "password"
                ? "Log in"
                : `${tab === "signup" ? "Send verification code" : "Email me a 6-digit code"}${wait > 0 ? ` (${wait} s)` : ""}`}
            {!busy && <ArrowRight className="size-4" aria-hidden />}
          </button>
          <div className="flex flex-col items-center gap-0.5 text-sm">
            {tab === "login" && (
              <button type="button" onClick={() => switchTab("login", !loginByCode)} className={linkButton}>
                {loginByCode ? "Use my password instead" : "Don't have a password yet? Log in with a 6-digit email code"}
              </button>
            )}
            {mode === "code" && (
              <button type="button" onClick={enterCode} className={linkButton}>
                Already got a code? Enter it here
              </button>
            )}
          </div>
        </form>
      )}
    </Shell>
  );
}

// ------------------------------------------------------------------ look
const primary =
  "flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#49372D] text-[15px] font-semibold text-[#FFF9F2] shadow-[inset_0_-3px_0_rgba(0,0,0,.25)] transition hover:bg-[#3A2B22] disabled:cursor-not-allowed disabled:opacity-60";
const secondary =
  "flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#49372D]/15 bg-white text-[15px] font-semibold text-[#49372D] hover:bg-[#F3E8DA]";
const linkButton =
  "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-3 font-semibold text-[#536B55] hover:underline disabled:cursor-not-allowed disabled:text-[#6B5A4E]/70 disabled:no-underline";
const chipButton = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 font-semibold text-[#2A211C] shadow-sm hover:bg-[#F3E8DA]";
const plainInput =
  "h-12 w-full rounded-2xl border border-[#49372D]/15 bg-[#FFFCF8] px-4 text-[15px] text-[#2A211C] outline-none placeholder:text-[#6B5A4E]/60 focus:border-[#536B55] focus:ring-4 focus:ring-[#536B55]/15";
const iconInput = `${plainInput} pl-11 aria-[invalid=true]:border-[#A65A3C]`;
const fieldIcon = "pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#6B5A4E]";

function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-[#2A211C]">{label}</span>
      <span className="relative block">
        {icon}
        {children}
      </span>
    </label>
  );
}

function ClaimBanner({ preview }: { preview: ClaimPreview | undefined }) {
  if (preview === null) {
    return (
      <p role="status" className="rounded-2xl border border-[#A65A3C]/30 bg-[#A65A3C]/10 px-4 py-3 text-sm text-[#8A4128]">
        This clinic link has expired or isn&apos;t valid. You can still log in; ask the clinic to send a new link to save the record.
      </p>
    );
  }
  if (preview && !preview.claimable) {
    return (
      <p role="status" className="rounded-2xl border border-[#49372D]/10 bg-[#F3E8DA] px-4 py-3 text-sm text-[#49372D]">
        {preview.petName}&apos;s record was already saved to a Pawfolio account. If that was you, log in to see it.
      </p>
    );
  }
  return (
    <div role="status" className="flex gap-3 rounded-2xl border border-[#536B55]/25 bg-[#EEF2EA] px-4 py-3 text-sm text-[#2F4231]">
      <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#536B55]" aria-hidden />
      <p>
        {preview ? (
          <>
            Sign up or log in to save <b>{preview.petName}</b>&apos;s clinic-verified record
            {preview.clinicName ? <> from <b>{preview.clinicName}</b></> : null} to your Pawfolio app.
          </>
        ) : (
          "Sign up or log in to save your pet's clinic-verified record to your Pawfolio app."
        )}
      </p>
    </div>
  );
}

function Shell({ children, banner }: { children: ReactNode; banner?: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#FFF9F2] px-4 py-10 text-[#2A211C] sm:py-16">
      <div className="mx-auto w-full max-w-[440px]">
        <Link href="/" className="mb-8 inline-flex min-h-11 items-center gap-2.5" aria-label="Pawfolio AI home">
          <span className="grid size-10 place-items-center rounded-xl bg-[#49372D] text-[#FFF9F2]">
            <PawPrint className="size-5" aria-hidden />
          </span>
          <span className="font-serif text-xl font-bold">Pawfolio</span>
        </Link>
        <p className="font-serif text-lg text-[#536B55] italic">for pet owners</p>
        <h1 className="mt-1 font-serif text-[clamp(30px,6vw,40px)] leading-[1.08] font-bold tracking-[-.01em]">Your pet&apos;s health, kept with your clinic.</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#6B5A4E]">Medicines, visits and vaccines in one place, verified by your vet.</p>
        {banner && <div className="mt-5">{banner}</div>}
        <div className="mt-6 rounded-[26px] border border-[#49372D]/[.07] bg-white p-6 shadow-[inset_0_1px_0_#fff,0_30px_60px_-40px_rgba(73,55,45,.45)] sm:p-7">{children}</div>
      </div>
    </main>
  );
}
