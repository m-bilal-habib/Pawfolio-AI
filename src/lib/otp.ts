// The 6-digit email verification code: how it is typed, pasted and checked. Shared by the clinic app
// (clinic-app/src/lib/otp.ts), the owner website (src/lib/otp.ts) and the owner phone app (mobile/src/otp.ts).
// The three copies must stay byte-identical (tests/unit/otp-parity.test.mjs checks it).

/**
 * What sign-in emails carry. "link": Supabase's default emails (confirm-your-email and sign-in links), used until a
 * custom SMTP sender lets the code-only templates in supabase/config.toml be pushed (Supabase does not allow template
 * changes with its built-in sender). "code": those templates, with a 6-digit code typed on the page. Switching back to
 * "code" brings back the code screens in all three apps; nothing else needs to change.
 */
export const EMAIL_SIGN_IN: "link" | "code" = "link";

/** Shortest password a new account may choose (Supabase's own minimum is lower). */
export const MIN_NEW_PASSWORD = 8;

/** The problem with a password chosen at sign-up, or null. */
export function newPasswordProblem(password: string): string | null {
  if (password.trim().length < MIN_NEW_PASSWORD) return `Choose a password of at least ${MIN_NEW_PASSWORD} characters.`;
  if (password.length > 72) return "Keep the password under 72 characters.";
  return null;
}

/**
 * The problem reported by an email link that could not sign in, read from the address the link opened
 * ("#error=access_denied&error_code=otp_expired..."), or null when the address carries none.
 */
export function emailLinkProblem(hash: string): string | null {
  const p = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  if (!p.get("error") && !p.get("error_code")) return null;
  const code = (p.get("error_code") ?? "").toLowerCase();
  if (code === "otp_expired" || /expired|invalid/i.test(p.get("error_description") ?? "")) {
    return "That email link has expired or was already used. Ask for a new one below.";
  }
  return "That email link didn't work. Ask for a new one below.";
}

/** Digits in the code Supabase emails (project setting auth.email.otp_length in supabase/config.toml). */
export const OTP_LENGTH = 6;

/** Seconds before another code can be emailed to the same address (Supabase allows one a minute). */
export const RESEND_COOLDOWN_S = 60;

/** A blank box in the code's working value (the value is OTP_LENGTH characters, digits or blanks). */
export const BLANK = " ";

/** The code as typed so far: digits only, at most OTP_LENGTH (spaces, dashes and other characters are dropped). */
export function codeDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

/**
 * The code in pasted text, or null when there is none: "123456", "123 456", "123-456", or a whole line such as
 * "Your code: 123456". A run of more digits than a code has (a phone number, say) is not taken for one.
 */
export function pastedCode(raw: string): string | null {
  const text = String(raw ?? "");
  const compact = text.replace(/[\s \-‐-―.]/g, "");
  if (compact.length === OTP_LENGTH && /^\d+$/.test(compact)) return compact;
  // Runs of digits joined by at most one space or dash each: "123 456" is one run of 6, "0300 1234567" one of 11.
  for (const run of text.match(/\d(?:[\s \-‐-―]?\d)*/g) ?? []) {
    const digits = run.replace(/\D/g, "");
    if (digits.length === OTP_LENGTH) return digits;
  }
  return null;
}

/** The boxes of a working value: OTP_LENGTH entries, each a digit or "". */
export function cellsOf(value: string): string[] {
  return Array.from({ length: OTP_LENGTH }, (_, i) => (/\d/.test(value[i] ?? "") ? value[i] : ""));
}

/** The working value of the boxes: blanks kept in place, so a gap in the middle stays a gap. */
export function valueOf(cells: string[]): string {
  return cells
    .slice(0, OTP_LENGTH)
    .map((c) => (/^\d$/.test(c) ? c : BLANK))
    .join("")
    .replace(/ +$/, "");
}

/** True when every box holds a digit. */
export function isComplete(value: string): boolean {
  return value.length === OTP_LENGTH && /^\d+$/.test(value);
}

/**
 * Puts typed or pasted digits into the boxes from box `at` on (a whole code always starts at the first box) and
 * says which box to focus next. Characters that are not digits are ignored.
 */
export function fillFrom(value: string, at: number, text: string): { value: string; focus: number } {
  const whole = pastedCode(text);
  const digits = whole ?? codeDigits(text);
  const cells = cellsOf(value);
  if (!digits) return { value: valueOf(cells), focus: Math.min(Math.max(at, 0), OTP_LENGTH - 1) };
  const start = whole ? 0 : Math.min(Math.max(at, 0), OTP_LENGTH - 1);
  let i = start;
  for (const d of digits) {
    if (i >= OTP_LENGTH) break;
    cells[i++] = d;
  }
  return { value: valueOf(cells), focus: Math.min(i, OTP_LENGTH - 1) };
}

/** What is wrong with a code before it is sent, or null when it can be checked. */
export function codeProblem(value: string): string | null {
  const digits = codeDigits(value);
  if (!digits) return `Enter the ${OTP_LENGTH}-digit code from the email.`;
  if (digits.length < OTP_LENGTH) {
    return `The code has ${OTP_LENGTH} digits. Fill in every box, or paste the code from the email.`;
  }
  return null;
}

/** Whole seconds left on a countdown that ends at `until` (milliseconds since 1970); 0 when it is over. */
export function secondsLeft(until: number, now: number = Date.now()): number {
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

/** What an auth error from sending or checking a code means, so each app can word it and offer the right way out. */
export type CodeFailure = "wrong_or_expired" | "no_account" | "email_limit" | "wait" | "too_many" | "other";

/** Classifies a Supabase auth error (status, error code and message) from sending or checking a code. */
export function codeFailure(error: { status?: unknown; code?: unknown; error_code?: unknown; message?: unknown } | null | undefined): CodeFailure {
  const code = String(error?.code ?? error?.error_code ?? "");
  const m = String(error?.message ?? "").toLowerCase();
  const status = Number(error?.status);
  if (code === "otp_expired" || m.includes("token has expired") || m.includes("otp has expired") || m.includes("invalid otp") || m.includes("token is invalid")) {
    return "wrong_or_expired";
  }
  if (code === "otp_disabled" || m.includes("signups not allowed for otp")) return "no_account";
  if (code === "over_email_send_rate_limit" || m.includes("email rate limit")) return "email_limit";
  if (/after \d+ seconds?/.test(m)) return "wait";
  if (status === 429 || code === "over_request_rate_limit" || m.includes("rate limit") || m.includes("too many")) return "too_many";
  return "other";
}
