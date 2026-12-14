// Sign-in rules for the clinic login page (src/pages/Login.tsx): input checks, where to go after signing in, a time
// limit on the auth calls and plain-language error messages. Pure functions, unit-tested in login.test.ts.

/** Where a clinic user lands after signing in when no other page was asked for. */
export const CLINIC_HOME = "/clinic/queue";

/** An auth request that takes longer than this is treated as failed, so the button never spins forever. */
export const AUTH_TIMEOUT_MS = 15_000;

/** "link" = an email with a sign-in link and a code; "password" = sign in; "signup" = create an account with a password. */
export type LoginMode = "link" | "password" | "signup";

/** New passwords: at least this long (Supabase's own minimum is lower). */
export const MIN_PASSWORD = 8;

/** Seconds before another sign-in email can be asked for (Supabase allows one a minute per address). */
export const RESEND_COOLDOWN_S = 60;

const MAX_EMAIL = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Email as typed, without surrounding spaces and in lower case (Supabase compares addresses case-insensitively). */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export type LoginProblem = { field: "email" | "password"; message: string };

/** The first problem with the form (and the field it belongs to), or null when it can be sent. */
export function validateLogin(input: { mode: LoginMode; email: string; password: string; confirm?: string }): LoginProblem | null {
  const email = normalizeEmail(input.email);
  if (!email) return { field: "email", message: "Enter your email address." };
  if (email.length > MAX_EMAIL || !EMAIL_SHAPE.test(email)) {
    return { field: "email", message: "That email address doesn't look right. Check it and try again." };
  }
  if (input.mode === "password" && !input.password) return { field: "password", message: "Enter your password." };
  if (input.mode === "signup") {
    const problem = checkNewPassword(input.password, input.confirm ?? "");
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

/** The code from a sign-in email: digits only (spaces and dashes from copying are dropped). */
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

/**
 * The address a sign-in email links back to: the public site (VITE_SITE_URL) when it is set to a valid http(s)
 * address, else the address this page is open on. Only the origin of the site URL is used, and the path is the
 * already-checked page inside the clinic app, so the link can never point anywhere else.
 */
export function authRedirectUrl(path: string, opts: { siteUrl?: string; origin: string }): string {
  let base = opts.origin;
  const site = (opts.siteUrl ?? "").trim();
  if (site) {
    try {
      const u = new URL(site);
      if (u.protocol === "https:" || u.protocol === "http:") base = u.origin;
    } catch {
      // not a URL: use the page's own address
    }
  }
  return `${base}${safeRedirect(path)}`;
}

/** True when Supabase refused to send another email because the project's hourly email limit is used up. */
export function isEmailLimit(error: unknown): boolean {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const code = String(e.code ?? "");
  const m = String(e.message ?? "").toLowerCase();
  return code === "over_email_send_rate_limit" || m.includes("email rate limit");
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
  const until = readUntil(COOLDOWN_KEY + normalizeEmail(email));
  return until > now ? Math.ceil((until - now) / 1000) : 0;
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
 * to the queue. The result also becomes the magic link's redirect, so this check stops open redirects.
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

  if (m.includes("invalid login credentials")) return "That email and password don't match. Try again, or sign in with an email code instead.";
  if (isEmailLimit(error)) {
    return "Pawfolio's email service has reached its limit of sign-in emails for this hour. If an email already arrived, type its code. Otherwise sign in with a password, or try the email again in about an hour.";
  }
  const wait = waitSeconds(error);
  if (wait !== null) return `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  if (m.includes("token has expired") || m.includes("otp has expired") || m.includes("invalid otp") || m.includes("token is invalid")) {
    return "That code is wrong or has expired. Use the code from the newest email, or ask for a new one.";
  }
  if (m.includes("user already registered")) return "This email already has an account. Sign in with its password, or with an email code.";
  if (m.includes("weak password") || m.includes("password should be")) return `Choose a stronger password: at least ${MIN_PASSWORD} characters.`;
  if (m.includes("email not confirmed")) return "Please confirm your email first: open the link we sent you, then sign in.";
  if (status === 429 || m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) {
    return "Too many attempts in a short time. Wait a minute, then try again.";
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
