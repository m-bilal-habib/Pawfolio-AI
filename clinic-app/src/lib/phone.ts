export const digitsOf = (s: string) => s.replace(/\D/g, "");

/**
 * Key that matches the same number however it is written: "0300 1234567", "+92 300 1234567", "03001234567".
 * Drops a leading country code (92) and leading zeros, so it can be searched inside stored digits.
 */
export function phoneKey(s: string): string {
  let d = digitsOf(s);
  if (d.startsWith("92") && d.length >= 12) d = d.slice(2);
  return d.replace(/^0+/, "");
}

/** True when the text looks like a phone number rather than a name. */
export const looksLikePhone = (s: string) => /^[\d\s+\-()]+$/.test(s.trim()) && digitsOf(s).length >= 4;

/** Pulls a share token (32 hex chars) out of a pasted link or the bare token. */
export function shareTokenFrom(input: string): string | null {
  return input.match(/[a-f0-9]{32}/i)?.[0].toLowerCase() ?? null;
}

/** International digits for wa.me and tel: links. "0300 1234567" becomes "923001234567" with country code 92. */
export function toInternational(phone: string, countryCode = "92"): string {
  let d = digitsOf(phone);
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = countryCode + d.slice(1);
  else if (d.length <= 10) d = countryCode + d;
  return d;
}
