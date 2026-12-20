// Sign-in rules for the clinic login page (src/pages/Login.tsx): input checks, where to go after signing in, a time
// limit on the auth calls and plain-language error messages. Pure functions, unit-tested in login.test.ts.
// The 6-digit email code itself (typing, pasting, checking) follows lib/otp.ts, shared with the owner apps.
import { EMAIL_SIGN_IN, RESEND_COOLDOWN_S, codeFailure, newPasswordProblem, secondsLeft } from "./otp.ts";

export { RESEND_COOLDOWN_S };

/** Where a clinic user lands after signing in when no other page was asked for. */
export const CLINIC_HOME = "/clinic/dashboard";

/** An auth request that takes longer than this is treated as failed, so the button never spins forever. */
export const AUTH_TIMEOUT_MS = 15_000;

/**
 * How the form signs in: "password" = email and password; "code" = a 6-digit code sent by email; "link" = a sign-in
 * link sent by email (Supabase's default email, see EMAIL_SIGN_IN in otp.ts); "newPassword" = Sign up with an email and
 * a new password, confirmed by the link in Supabase's default "Confirm your email" message.
 */
export type LoginMode = "code" | "password" | "link" | "newPassword";

/** True while sign-in emails carry a link (Supabase's default emails) instead of a 6-digit code. */
export const LINK_EMAILS = EMAIL_SIGN_IN === "link";

/** The two choices on the sign-in page. Log in uses a password (or a code, for accounts without one); Sign up a code. */
export type LoginTab = "login" | "signup";

/** New passwords (Settings › Account): at least this long (Supabase's own minimum is lower). */
export const MIN_PASSWORD = 8;

const MAX_EMAIL = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Email as typed, without surrounding spaces and in lower case (Supabase compares addresses case-insensitively). */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export type LoginProblem = { field: "email" | "password"; message: string };

/** The first problem with the form (and the field it belongs to), or null when it can be sent. */
export function validateLogin(input: { mode: LoginMode; email: string; password: string }): LoginProblem | null {
  const email = normalizeEmail(input.email);
  if (!email) return { field: "email", message: "Enter your email address." };
  if (email.length > MAX_EMAIL || !EMAIL_SHAPE.test(email)) {
    return { field: "email", message: "That email address doesn't look right. Check it and try again." };
  }
  if (input.mode === "password" && !input.password) return { field: "password", message: "Enter your password." };
  if (input.mode === "newPassword") {
    const problem = newPasswordProblem(input.password);
    if (problem) return { field: "password", message: problem };
  }
  return null;
}

/** A new password's problem, or null: long enough, not all spaces, typed the same twice. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.trim().length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password.`;
  if (password.length > 72) return "Keep the password under 72 characters.";
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}

type ErrorLike = { status?: unknown; code?: unknown; message?: unknown };
const asError = (error: unknown): ErrorLike =>
  error && typeof error === "object" ? (error as ErrorLike) : { message: typeof error === "string" ? error : "" };

/** True when Supabase refused to send another email because the project's hourly email limit is used up. */
export function isEmailLimit(error: unknown): boolean {
  return codeFailure(asError(error)) === "email_limit";
}

/** True when logging in with a password is the way out: the hourly email limit, or too many attempts in a short time. */
export function offerPassword(error: unknown): boolean {
  const kind = codeFailure(asError(error));
  return kind === "email_limit" || kind === "too_many";
}

/** True when Sign up was asked for an email that already has an account. */
export function isExistingAccount(error: unknown): boolean {
  const e = asError(error);
  return e.code === "user_already_exists" || /already (been )?registered|already exists/i.test(String(e.message ?? ""));
}

/** True when a code was asked for on Log in for an email with no account (Log in never creates one). */
export function isNoAccount(error: unknown): boolean {
  return codeFailure(asError(error)) === "no_account";
}

/** Seconds Supabase asks to wait before another email to the same address ("...after 42 seconds"), or null. */
export function waitSeconds(error: unknown): number | null {
  const m = /after (\d+) seconds?/i.exec(String((error as { message?: unknown } | null)?.message ?? ""));
  return m ? Math.min(3600, Number(m[1])) : null;
}

// ---- resend cooldown, kept per address so a page reload does not reset it
const COOLDOWN_KEY = "pawfolio.clinic.emailCooldown.";
/** Used when the browser keeps no storage (some private modes): the countdown then lasts until the page reloads. */
const memoryCooldown = new Map<string, number>();

function readUntil(key: string): number {
  try {
    const stored = globalThis.localStorage?.getItem(key);
    if (stored != null) return Number(stored) || 0;
  } catch {
    // no storage
  }
  return memoryCooldown.get(key) ?? 0;
}

/** Whole seconds until another email may be asked for at this address (0 = now). */
export function cooldownLeft(email: string, now: number = Date.now()): number {
  return secondsLeft(readUntil(COOLDOWN_KEY + normalizeEmail(email)), now);
}

export function startCooldown(email: string, seconds: number = RESEND_COOLDOWN_S, now: number = Date.now()): void {
  const key = COOLDOWN_KEY + normalizeEmail(email);
  const until = now + Math.max(0, seconds) * 1000;
  memoryCooldown.set(key, until);
  try {
    globalThis.localStorage?.setItem(key, String(until));
  } catch {
    // no storage: the copy in memory applies
  }
}

/** Test helper and sign-out: forget every countdown. */
export function clearCooldowns(): void {
  memoryCooldown.clear();
  try {
    for (const key of Object.keys(globalThis.localStorage ?? {})) if (key.startsWith(COOLDOWN_KEY)) globalThis.localStorage.removeItem(key);
  } catch {
    // no storage
  }
}

/**
 * The page to open after signing in. Only a path inside the clinic app is accepted (the route guard passes the page the
 * user asked for); anything else, such as another site, a protocol-relative URL or the login page itself, falls back
 * to the dashboard, so a crafted address or router state can never send anyone to another site.
 */
export function safeRedirect(from: unknown, fallback: string = CLINIC_HOME): string {
  if (typeof from !== "string") return fallback;
  const path = from.trim();
  if (path.length === 0 || path.length > 512) return fallback;
  if (!path.startsWith("/clinic") || path.startsWith("//") || /[\\\s]/.test(path) || /[\u0000-\u001f]/.test(path)) return fallback;
  if (!/^\/clinic(\/|\?|#|$)/.test(path)) return fallback;
  if (/(^|\/)(\.|%2e){2}(\/|\?|#|$)/i.test(path)) return fallback;
  if (/^\/clinic\/login(\/|\?|#|$)/.test(path)) return fallback;
  return path;
}

export class AuthTimeoutError extends Error {
  constructor() {
    super("The sign-in request timed out.");
    this.name = "AuthTimeoutError";
  }
}

/** Resolves or rejects like the promise, but rejects with AuthTimeoutError once ms have passed. */
export function withTimeout<T>(promise: Promise<T>, ms: number = AUTH_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthTimeoutError()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const GENERIC = "Something went wrong while signing in. Please try again.";

/** A message a vet or receptionist can act on, from a Supabase auth error, a thrown error or a timeout. */
export function friendlyAuthError(error: unknown): string {
  if (error instanceof AuthTimeoutError) return "Signing in is taking too long. Check your internet connection and try again.";
  const message =
    typeof error === "string" ? error : error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "";
  const status = error && typeof error === "object" && "status" in error ? Number((error as { status: unknown }).status) : NaN;
  const m = message.toLowerCase();

  const kind = codeFailure(asError(error));
  if (isExistingAccount(error)) return "An account with this email already exists. Log in with your password, or ask for a sign-in link.";
  if (m.includes("invalid login credentials")) {
    return LINK_EMAILS
      ? "That email and password don't match. Try again, or choose \"No password? Email me a sign-in link\"."
      : "That email and password don't match. Try again, or log in with a 6-digit email code instead.";
  }
  if (kind === "email_limit") {
    return LINK_EMAILS
      ? "Pawfolio's email service has reached its limit of emails for this hour. If an email already arrived, use its link. Otherwise log in with your password, or try again in about an hour."
      : "Pawfolio's email service has reached its limit of verification emails for this hour. If a code already arrived, enter it. Otherwise log in with your password, or try again in about an hour.";
  }
  const wait = waitSeconds(error);
  if (wait !== null) {
    return LINK_EMAILS
      ? `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the link in that email.`
      : `A code was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  }
  if (kind === "wrong_or_expired") return "That code is wrong or has expired. Check the newest email and enter its 6-digit code, or resend the code.";
  if (kind === "no_account") return "No Pawfolio clinic account uses this email yet. Choose Sign up to create one.";
  if (m.includes("weak password") || m.includes("password should be")) return `Choose a stronger password: at least ${MIN_PASSWORD} characters.`;
  if (m.includes("email not confirmed")) {
    return LINK_EMAILS
      ? "This email isn't confirmed yet. Open the link in the email we sent when you signed up, or choose Sign up again to get a new one."
      : "This email isn't verified yet. Choose Sign up to get a 6-digit verification code.";
  }
  if (kind === "too_many" || status === 429 || m.includes("security purposes")) {
    return "Too many attempts in a short time. Wait a minute and try again, or log in with your password.";
  }
  if (m.includes("signups not allowed") || m.includes("signup is disabled") || m.includes("signups are disabled")) {
    return "New sign-ups are switched off. Ask your clinic admin to add you.";
  }
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("fetch failed") || m.includes("load failed")) {
    return "Can't reach Pawfolio right now. Check your internet connection and try again.";
  }
  if (Number.isFinite(status) && status >= 500) return "Pawfolio's sign-in service is having trouble. Please try again in a few minutes.";
  return message.trim() || GENERIC;
}
