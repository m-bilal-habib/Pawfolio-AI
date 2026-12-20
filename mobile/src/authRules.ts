// Sign-in screen rules for the owner app (components/AuthScreens.tsx): email checks, and plain messages for what
// Supabase answers. Pure functions (no React Native), unit-tested in tests/unit/owner-app-auth.test.mjs.
// The 6-digit email code itself (typing, pasting, checking) follows ./otp.ts, shared with the clinic app and the
// website's /owner-login page (which follows the same messages, src/lib/owner-auth.ts).
import { EMAIL_SIGN_IN, RESEND_COOLDOWN_S, codeFailure, codeProblem, newPasswordProblem, secondsLeft } from './otp.ts';

export { RESEND_COOLDOWN_S, codeProblem, newPasswordProblem, secondsLeft };

/** True while sign-in emails carry a link (Supabase's default emails) instead of a 6-digit code (see otp.ts). */
export const LINK_EMAILS = EMAIL_SIGN_IN === 'link';

/** What a failed Supabase auth call said: its message, and its HTTP status and error code when there is one. */
export type AuthError = { message?: string; status?: number; code?: string };

/** An Error that keeps Supabase's status and error code, so the screen can offer the right way out. */
export class AuthCallError extends Error {
  status?: number;
  code?: string;
  constructor(e: AuthError | null | undefined, fallback: string) {
    super(e?.message || fallback);
    this.name = 'AuthCallError';
    this.status = e?.status;
    this.code = e?.code;
  }
}

const asError = (e: AuthError | string): AuthError => (typeof e === 'string' ? { message: e } : e ?? {});

export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'Enter your email address.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "That email address doesn't look right.";
  return null;
}

/** Seconds Supabase asks to wait before another email ("...after 42 seconds"), or null. */
export function waitSeconds(e: AuthError | string): number | null {
  const m = /after (\d+) seconds?/i.exec(asError(e).message ?? '');
  return m ? Math.min(3600, Number(m[1])) : null;
}

/** True when the project's hourly email limit is used up. */
export function isEmailLimit(e: AuthError | string): boolean {
  return codeFailure(asError(e)) === 'email_limit';
}

/** True when logging in with a password is the way out: the hourly email limit, or too many attempts in a short time. */
export function offerPassword(e: AuthError | string): boolean {
  const kind = codeFailure(asError(e));
  return kind === 'email_limit' || kind === 'too_many';
}

/** True when Sign up was asked for an email that already has an account. */
export function isExistingAccount(e: AuthError | string): boolean {
  const error = asError(e);
  return error.code === 'user_already_exists' || /already (been )?registered|already exists/i.test(error.message ?? '');
}

/** True when a code was asked for on Log in for an email with no account (Log in never creates one). */
export function isNoAccount(e: AuthError | string): boolean {
  return codeFailure(asError(e)) === 'no_account';
}

/** True when the code typed was wrong or has expired (the boxes are emptied for another try). */
export function isWrongCode(e: AuthError | string): boolean {
  return codeFailure(asError(e)) === 'wrong_or_expired';
}

/** A message an owner can act on, from what a failed sign-in said. */
export function friendlyAuthMessage(e: AuthError | string): string {
  const error = asError(e);
  const message = error.message ?? '';
  const m = message.toLowerCase();
  const kind = codeFailure(error);
  if (isExistingAccount(error)) return 'An account with this email already exists. Log in with your password, or ask for a sign-in link.';
  if (m.includes('invalid login credentials')) {
    return LINK_EMAILS
      ? 'That email and password don\'t match. Try again, or choose "No password? Email me a sign-in link".'
      : "That email and password don't match. Try again, or log in with a 6-digit email code.";
  }
  if (m.includes('email not confirmed')) {
    return LINK_EMAILS
      ? "This email isn't confirmed yet. Open the link in the email we sent when you signed up, or choose Sign up again to get a new one."
      : "This email isn't verified yet. Choose Sign up to get a 6-digit verification code.";
  }
  if (kind === 'email_limit') {
    return LINK_EMAILS
      ? "Pawfolio's email service has reached its limit of emails for this hour. If an email already arrived, use its link. Otherwise log in with your password, or try again in about an hour."
      : "Pawfolio's email service has reached its limit of verification emails for this hour. If a code already arrived, enter it. Otherwise log in with your password, or try again in about an hour.";
  }
  if (m.includes('weak password') || m.includes('password should be')) return 'Choose a stronger password: at least 8 characters.';
  const wait = waitSeconds(error);
  if (wait !== null) {
    return LINK_EMAILS
      ? `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the link in that email.`
      : `A code was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  }
  if (kind === 'wrong_or_expired') return 'That code is wrong or has expired. Check the newest email and enter its 6-digit code, or resend the code.';
  if (kind === 'no_account') return 'No Pawfolio account uses this email yet. Choose Sign up to create one.';
  if (kind === 'too_many') return 'Too many attempts in a short time. Wait a minute and try again, or log in with your password.';
  if (m.includes('failed to fetch') || m.includes('network request failed')) return "Can't reach Pawfolio right now. Check your internet connection and try again.";
  return message.trim() || 'Something went wrong. Please try again.';
}
