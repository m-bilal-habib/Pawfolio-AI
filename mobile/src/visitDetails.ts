// Pure helpers for the owner app's visits and contact details (no React Native imports, so they are unit tested
// directly with node --test). backend.ts maps database rows with them; screens use the results.


type Row = Record<string, any>;

export type Soap = { subjective: string; objective: string; assessment: string; plan: string };

/** Another time the clinic proposed for a pending request. */
export type Suggestion = {
  /** The instant, as stored. */
  iso: string;
  /** The clinic's note sent with it, if any. */
  note?: string;
  /** True once the time has passed (it can no longer be accepted; the owner picks another time). */
  expired: boolean;
};

/** The clinic's suggested time for a visit row, only while the request is still pending. */
export function suggestionOf(r: Row, now: number = Date.now()): Suggestion | undefined {
  if (r?.status !== 'requested' || !r.suggested_for) return undefined;
  const t = Date.parse(r.suggested_for);
  if (Number.isNaN(t)) return undefined;
  const note = typeof r.decision_reason === 'string' && r.decision_reason.trim() ? r.decision_reason.trim() : undefined;
  return { iso: r.suggested_for, note, expired: t < now };
}

/** The clinical note saved on a visit (four parts), or undefined when it is missing or malformed. */
export function soapOf(v: unknown): Soap | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Row;
  const s = (k: string) => (typeof o[k] === 'string' ? o[k] : '');
  const soap = { subjective: s('subjective'), objective: s('objective'), assessment: s('assessment'), plan: s('plan') };
  return Object.values(soap).some((x) => x.trim()) ? soap : undefined;
}

/**
 * Visit numbers for completed visits, in the order they happened (#1 = first). Same-day visits keep their time order.
 * Returns id -> number.
 */
export function visitNumbers(visits: { id: string; status: string; dateISO: string; time?: string }[]): Record<string, number> {
  const toMin = (t?: string) => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(t?.trim() ?? '');
    if (!m) return 0;
    let h = Number(m[1]) % 12;
    if (!m[3]) h = Number(m[1]);
    else if (m[3].toUpperCase() === 'PM') h += 12;
    return h * 60 + Number(m[2]);
  };
  const done = visits
    .filter((v) => v.status === 'completed')
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO) || toMin(a.time) - toMin(b.time) || a.id.localeCompare(b.id));
  return Object.fromEntries(done.map((v, i) => [v.id, i + 1]));
}

// ------------------------------------------------------------- owner contact details

export type OwnerContactInput = { name: string; phone: string; whatsapp?: string; address?: string };
export type OwnerContactErrors = Partial<Record<keyof OwnerContactInput, string>>;

const digits = (s: string) => s.replace(/\D/g, '');
/** Same rule as the database (public.phone_is_valid): 7 to 15 digits, only phone characters. */
export const phoneOk = (s: string) => /^[0-9+()\-\s]{7,24}$/.test(s.trim()) && digits(s).length >= 7 && digits(s).length <= 15;

/** Checks the contact form the same way the server does, so errors show before saving. Empty object = valid. */
export function validateOwnerContact(i: OwnerContactInput): OwnerContactErrors {
  const e: OwnerContactErrors = {};
  const name = i.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) e.name = 'Enter your full name.';
  if (!phoneOk(i.phone)) e.phone = 'Enter a phone number with 7 to 15 digits.';
  if (i.whatsapp?.trim() && !phoneOk(i.whatsapp)) e.whatsapp = 'Enter a WhatsApp number with 7 to 15 digits, or leave it empty.';
  if ((i.address?.trim().length ?? 0) > 200) e.address = 'Keep the address under 200 characters.';
  return e;
}

/** The profiles row as the app's contact details. confirmed = the owner has saved them at least once. */
export function contactFromRow(r: Row | null | undefined): OwnerContactInput & { confirmed: boolean } {
  return {
    name: r?.display_name ?? '',
    phone: r?.phone ?? '',
    whatsapp: r?.whatsapp ?? '',
    address: r?.address ?? '',
    confirmed: !!r?.contact_confirmed_at,
  };
}
