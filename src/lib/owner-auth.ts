// Rules for the owner sign-in page (src/app/owner-login/page.tsx): input checks, the clinic record ("claim") token kept
// across the whole sign-in, and plain-language messages. Pure functions, unit-tested in tests/unit/owner-auth.test.mjs.
// The 6-digit email code itself (typing, pasting, checking) follows ./otp.ts, shared with the clinic and phone apps.
import { EMAIL_SIGN_IN, RESEND_COOLDOWN_S, codeFailure, secondsLeft } from "./otp.ts";

export { RESEND_COOLDOWN_S };

/** sessionStorage key backing up the claim token while the owner signs in (cleared once the claim is settled). */
export const CLAIM_KEY = "pawfolio.owner.claim";
/** An auth request that takes longer than this is treated as failed. */
export const AUTH_TIMEOUT_MS = 15_000;

export type OwnerTab = "login" | "signup";

/** True while sign-in emails carry a link (Supabase's default emails) instead of a 6-digit code (see otp.ts). */
export const LINK_EMAILS = EMAIL_SIGN_IN === "link";

export type LinkSession = { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; token_type?: string };

/**
 * The session an email link brought back in the address ("#access_token=...&refresh_token=..."), or null when there is
 * none (or it is incomplete).
 */
export function readLinkSession(hash: string): LinkSession | null {
  const p = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const access_token = p.get("access_token");
  const refresh_token = p.get("refresh_token");
  if (!access_token || !refresh_token) return null;
  const num = (k: string) => {
    const n = Number(p.get(k));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return { access_token, refresh_token, expires_in: num("expires_in"), expires_at: num("expires_at"), token_type: p.get("token_type") ?? undefined };
}

/** Where an email link opens: this page, keeping the clinic record being saved (a link may open in a new tab). */
export function linkTarget(origin: string, claim: string | null): string {
  return `${origin}/owner-login${isClaimToken(claim) ? `?claim=${encodeURIComponent(claim)}` : ""}`;
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** The problem with a typed email, or null. */
export function checkEmail(raw: string): string | null {
  const email = normalizeEmail(raw);
  if (!email) return "Enter your email address.";
  if (email.length > 254 || !EMAIL_SHAPE.test(email)) return "That email address doesn't look right. Check it and try again.";
  return null;
}

/** True for a token shaped like a clinic share link's (letters, digits, - and _, 8 to 200 characters). */
export function isClaimToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{8,200}$/.test(token);
}

/**
 * The clinic record to save after signing in: the ?claim= in the address wins (the clinic's share page passes it), else
 * the copy kept in this tab while the owner signs in. Anything not shaped like a token is ignored.
 */
export function readClaim(search: string, stored: string | null): string | null {
  const fromUrl = new URLSearchParams(search).get("claim");
  if (isClaimToken(fromUrl)) return fromUrl;
  return isClaimToken(stored) ? stored : null;
}

export type AuthFailure = { status?: number; code?: string; message?: string; timedOut?: boolean; offline?: boolean };

/** True when the project's hourly email limit is used up. */
export function isEmailLimit(e: AuthFailure): boolean {
  return codeFailure(e) === "email_limit";
}

/** True when logging in with a password is the way out: the hourly email limit, or too many attempts in a short time. */
export function offerPassword(e: AuthFailure): boolean {
  const kind = codeFailure(e);
  return kind === "email_limit" || kind === "too_many";
}

/** True when Sign up was asked for an email that already has an account. */
export function isExistingAccount(e: AuthFailure): boolean {
  return e.code === "user_already_exists" || /already (been )?registered|already exists/i.test(e.message ?? "");
}

/** True when a code was asked for on Log in for an email with no account (Log in never creates one). */
export function isNoAccount(e: AuthFailure): boolean {
  return codeFailure(e) === "no_account";
}

/** Seconds Supabase asks to wait before another email to the same address ("...after 42 seconds"), or null. */
export function waitSeconds(e: AuthFailure): number | null {
  const m = /after (\d+) seconds?/i.exec(e.message ?? "");
  return m ? Math.min(3600, Number(m[1])) : null;
}

/** A message an owner can act on, from a failed Supabase auth request. */
export function ownerAuthMessage(e: AuthFailure): string {
  if (e.timedOut) return "Signing in is taking too long. Check your internet connection and try again.";
  if (e.offline) return "Can't reach Pawfolio right now. Check your internet connection and try again.";
  const m = (e.message ?? "").toLowerCase();
  const kind = codeFailure(e);
  if (isExistingAccount(e)) return "An account with this email already exists. Log in with your password, or ask for a sign-in link.";
  if (e.code === "invalid_credentials" || m.includes("invalid login credentials")) {
    return LINK_EMAILS
      ? "That email and password don't match. Try again, or choose \"No password? Email me a sign-in link\"."
      : "That email and password don't match. Try again, or log in with a 6-digit email code instead.";
  }
  if (e.code === "email_not_confirmed" || m.includes("email not confirmed")) {
    return LINK_EMAILS
      ? "This email isn't confirmed yet. Open the link in the email we sent when you signed up, or choose Sign up again to get a new one."
      : "This email isn't verified yet. Choose Sign up to get a 6-digit verification code.";
  }
  if (kind === "email_limit") {
    return LINK_EMAILS
      ? "Pawfolio's email service has reached its limit of emails for this hour. If an email already arrived, use its link. Otherwise log in with your password, or try again in about an hour."
      : "Pawfolio's email service has reached its limit of verification emails for this hour. If a code already arrived, enter it. Otherwise log in with your password, or try again in about an hour.";
  }
  if (m.includes("weak password") || m.includes("password should be")) return "Choose a stronger password: at least 8 characters.";
  const wait = waitSeconds(e);
  if (wait !== null) {
    return LINK_EMAILS
      ? `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the link in that email.`
      : `A code was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  }
  if (kind === "wrong_or_expired") return "That code is wrong or has expired. Check the newest email and enter its 6-digit code, or resend the code.";
  if (kind === "no_account") return "No Pawfolio account uses this email yet. Choose Sign up to create one.";
  if (kind === "too_many") return "Too many attempts in a short time. Wait a minute and try again, or log in with your password.";
  if (e.status !== undefined && e.status >= 500) return "Pawfolio's sign-in service is having trouble. Please try again in a few minutes.";
  return e.message?.trim() || "Something went wrong while signing in. Please try again.";
}

export type ClaimOutcome = "other-owner" | "used-or-expired" | "invalid" | "retry";

/** What a failed claim means for the owner: whether to keep the token for another try, and what to say. */
export function claimFailure(e: AuthFailure): { kind: ClaimOutcome; keepToken: boolean; message: string } {
  const m = (e.message ?? "").toLowerCase();
  if (m.includes("another pawfolio account")) {
    return {
      kind: "other-owner",
      keepToken: false,
      message: "This pet is already linked to another Pawfolio account. If it should be yours, ask the clinic to link it for you.",
    };
  }
  if (m.includes("already used") || m.includes("expired or was")) {
    return { kind: "used-or-expired", keepToken: false, message: "This clinic link has expired or was already used. Ask the clinic to send a new one." };
  }
  if (m.includes("not valid")) {
    return { kind: "invalid", keepToken: false, message: "This clinic link isn't valid. Ask the clinic to send a new one." };
  }
  return { kind: "retry", keepToken: true, message: "Your account is ready, but the pet's record couldn't be saved yet. Check your connection and try again." };
}

// ---- resend cooldown per address (memory, backed by sessionStorage so a reload keeps it)
const COOLDOWN_KEY = "pawfolio.owner.emailCooldown.";
const memory = new Map<string, number>();

function storage(): Storage | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

export function cooldownLeft(email: string, now: number = Date.now()): number {
  const key = COOLDOWN_KEY + normalizeEmail(email);
  let until = memory.get(key) ?? 0;
  try {
    until = Math.max(until, Number(storage()?.getItem(key) ?? 0) || 0);
  } catch {
    // no storage
  }
  return secondsLeft(until, now);
}

export function startCooldown(email: string, seconds: number = RESEND_COOLDOWN_S, now: number = Date.now()): void {
  const key = COOLDOWN_KEY + normalizeEmail(email);
  const until = now + Math.max(0, seconds) * 1000;
  memory.set(key, until);
  try {
    storage()?.setItem(key, String(until));
  } catch {
    // memory copy applies
  }
}

export function clearCooldowns(): void {
  memory.clear();
  try {
    const s = storage();
    if (s) for (const k of Object.keys(s)) if (k.startsWith(COOLDOWN_KEY)) s.removeItem(k);
  } catch {
    // no storage
  }
}
