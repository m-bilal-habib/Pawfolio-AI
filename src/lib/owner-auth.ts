// Rules for the owner sign-in page (src/app/owner-login/page.tsx): input checks, the clinic record ("claim") token kept
// across the whole sign-in, where sign-in emails link back to, and plain-language messages. Pure functions, unit-tested
// in tests/unit/owner-auth.test.mjs.

/** sessionStorage key backing up the claim token while the owner signs in (cleared once the claim is settled). */
export const CLAIM_KEY = "pawfolio.owner.claim";
/** Seconds before another sign-in email can be asked for (Supabase allows one a minute per address). */
export const RESEND_COOLDOWN_S = 60;
/** An auth request that takes longer than this is treated as failed. */
export const AUTH_TIMEOUT_MS = 15_000;

export type OwnerTab = "login" | "signup";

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

/** The code from a sign-in email, digits only (spaces and dashes from copying are dropped). */
export function normalizeCode(raw: string): string {
  return raw.replace(/[\s-]/g, "");
}

/** A problem with a typed email code, or null. Supabase sends 6 to 10 digits, depending on the project setting. */
export function checkCode(raw: string): string | null {
  const code = normalizeCode(raw);
  if (!code) return "Type the code from the email.";
  if (!/^\d{6,10}$/.test(code)) return "The code is the 6 to 10 digit number in the email.";
  return null;
}

/** True for a token shaped like a clinic share link's (letters, digits, - and _, 8 to 200 characters). */
export function isClaimToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{8,200}$/.test(token);
}

/**
 * The clinic record to save after signing in: the ?claim= in the address wins (the share page and the email link both
 * carry it), else the copy kept in this tab while the owner signs in. Anything not shaped like a token is ignored.
 */
export function readClaim(search: string, stored: string | null): string | null {
  const fromUrl = new URLSearchParams(search).get("claim");
  if (isClaimToken(fromUrl)) return fromUrl;
  return isClaimToken(stored) ? stored : null;
}

/**
 * Where a sign-in email links back to: the public site (NEXT_PUBLIC_SITE_URL, origin only) when it is a valid http(s)
 * address, else this page's own address; with the claim token, so a link opened in a new tab still saves the record.
 */
export function ownerRedirectUrl(opts: { siteUrl?: string; origin: string; claim?: string | null }): string {
  let base = opts.origin;
  const site = (opts.siteUrl ?? "").trim();
  if (site) {
    try {
      const u = new URL(site);
      if (u.protocol === "https:" || u.protocol === "http:") base = u.origin;
    } catch {
      // not a URL: this page's own address
    }
  }
  const claim = isClaimToken(opts.claim) ? `?claim=${encodeURIComponent(opts.claim)}` : "";
  return `${base}/owner-login${claim}`;
}

export type AuthFailure = { status?: number; code?: string; message?: string; timedOut?: boolean; offline?: boolean };

/** True when the project's hourly sign-in email limit is used up. */
export function isEmailLimit(e: AuthFailure): boolean {
  return e.code === "over_email_send_rate_limit" || /email rate limit/i.test(e.message ?? "");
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
  if (e.code === "invalid_credentials" || m.includes("invalid login credentials")) {
    return "That email and password don't match. Try again, or log in with an email code instead.";
  }
  if (e.code === "email_not_confirmed" || m.includes("email not confirmed")) {
    return "This email isn't verified yet. Choose Sign up to get a verification code.";
  }
  if (isEmailLimit(e)) {
    return "Pawfolio's email service has reached its limit of sign-in emails for this hour. If an email already arrived, enter its code. Otherwise log in with a password, or try again in about an hour.";
  }
  const wait = waitSeconds(e);
  if (wait !== null) return `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  if (e.code === "otp_expired" || m.includes("expired") || m.includes("invalid otp") || m.includes("token is invalid")) {
    return "That code is wrong or has expired. Use the code from the newest email, or ask for a new one.";
  }
  if (e.status === 429) return "Too many attempts in a short time. Wait a minute, then try again.";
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
  return until > now ? Math.ceil((until - now) / 1000) : 0;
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
