// Sign-in screen rules for the owner app (components/AuthScreens.tsx): email and code checks, and plain messages for
// what Supabase answers. Pure functions (no React Native), unit-tested in tests/unit/owner-app-auth.test.mjs.
// The website's /owner-login page follows the same rules (src/lib/owner-auth.ts).

/** Seconds before another sign-in email can be asked for (Supabase allows one a minute per address). */
export const RESEND_COOLDOWN_S = 60;

export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'Enter your email address.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "That email address doesn't look right.";
  return null;
}

/** The code from a sign-in email, digits only (spaces and dashes from copying are dropped). */
export function normalizeCode(raw: string): string {
  return raw.replace(/[\s-]/g, '');
}

/** Supabase sends a 6 to 10 digit code (8 on this project). */
export function codeProblem(raw: string): string | null {
  const code = normalizeCode(raw);
  if (!code) return 'Type the code from the email.';
  return /^\d{6,10}$/.test(code) ? null : 'The code is the 6 to 10 digit number in the email.';
}

/** Seconds Supabase asks to wait before another email ("...after 42 seconds"), or null. */
export function waitSeconds(message: string): number | null {
  const m = /after (\d+) seconds?/i.exec(message);
  return m ? Math.min(3600, Number(m[1])) : null;
}

export function isEmailLimit(message: string): boolean {
  return /email rate limit/i.test(message);
}

/** A message an owner can act on, from what a failed sign-in said. */
export function friendlyAuthMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return "That email and password don't match. Try again, or log in with an email code.";
  if (m.includes('email not confirmed')) return "This email isn't verified yet. Choose Sign up to get a verification code.";
  if (isEmailLimit(message)) {
    return "Pawfolio's email service has reached its limit of sign-in emails for this hour. If an email already arrived, enter its code. Otherwise log in with a password, or try again in about an hour.";
  }
  const wait = waitSeconds(message);
  if (wait !== null) return `An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`;
  if (m.includes('expired') || m.includes('invalid otp') || m.includes('token is invalid')) {
    return 'That code is wrong or has expired. Use the code from the newest email, or ask for a new one.';
  }
  if (m.includes('failed to fetch') || m.includes('network request failed')) return "Can't reach Pawfolio right now. Check your internet connection and try again.";
  return message.trim() || 'Something went wrong. Please try again.';
}
