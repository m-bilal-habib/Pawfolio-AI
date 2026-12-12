// Sign-in rules for the clinic login page (src/pages/Login.tsx): input checks, where to go after signing in, a time
// limit on the auth calls and plain-language error messages. Pure functions, unit-tested in login.test.ts.

/** Where a clinic user lands after signing in when no other page was asked for. */
export const CLINIC_HOME = "/clinic/queue";

/** An auth request that takes longer than this is treated as failed, so the button never spins forever. */
export const AUTH_TIMEOUT_MS = 15_000;

export type LoginMode = "link" | "password";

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
  return null;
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

  if (m.includes("invalid login credentials")) return "That email and password don't match. Try again, or sign in with an email link instead.";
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
