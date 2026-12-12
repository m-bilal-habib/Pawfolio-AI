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

/** The SOAP note saved on a visit, or undefined when it is missing or malformed. */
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

// ------------------------------------------------------------- SOAP PDF (owner copy)

type PdfMed = { name: string; dose: string; frequency: string; duration: string; times: string[] };

export type VisitPdfModel = {
  fileName: string;
  clinic: string;
  dateLabel: string;
  visitNumber?: number;
  examinedBy?: string;
  reason: string;
  pet: { name: string; details: string; allergies: string[] };
  owner: { name: string; phone: string; whatsapp?: string };
  soap?: Soap;
  summary: string[];
  /** Medicine Name, Dose per Time, Doses per Day, Duration (Days) */
  prescriptions: [string, string, string, string][];
  homeCare: string[];
  followUp?: string;
  vaccinesDue: string[];
};

export const PDF_RX_HEADERS = ['Medicine Name', 'Dose per Time', 'Doses per Day', 'Duration (Days)'] as const;

/** One prescription row in the four clinic columns. */
export function pdfRxRow(m: PdfMed): [string, string, string, string] {
  const perDay = m.times.length ? String(m.times.length) : m.frequency.trim() || 'As directed';
  const days = /(\d+)/.exec(m.duration)?.[1];
  return [m.name.trim() || 'Medicine', m.dose.trim() || 'As directed', perDay, days ?? (m.duration.trim() || 'Until finished')];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pet';

/** Everything the owner's SOAP PDF shows, built from what the app already has. Pure: the same model feeds web and phone. */
export function buildVisitPdfModel(i: {
  visit: { reason: string; dateISO: string; time: string; examinedBy?: string; soap?: Soap; summary?: { headline: string; whatHappened: string[]; medicines: PdfMed[]; homeCare: { text: string }[]; nextVisit?: { dateISO: string; reason: string } } };
  visitNumber?: number;
  clinicName: string;
  pet: { name: string; species: string; breed: string; sex: string; weightKg: number; allergies: string[] };
  owner: { name: string; phone: string; whatsapp?: string };
  vaccinesDue: { name: string; dueISO: string }[];
  fmtDate: (iso: string) => string;
}): VisitPdfModel {
  const { visit: v, pet } = i;
  const s = v.summary;
  const details = [pet.species, pet.breed, pet.sex, pet.weightKg > 0 ? `${pet.weightKg} kg` : ''].filter(Boolean).join(' · ');
  return {
    fileName: `${slug(pet.name)}-visit${i.visitNumber ? `-${i.visitNumber}` : ''}-${v.dateISO}.pdf`,
    clinic: i.clinicName,
    dateLabel: `${i.fmtDate(v.dateISO)}${v.time ? ` · ${v.time}` : ''}`,
    visitNumber: i.visitNumber,
    examinedBy: v.examinedBy,
    reason: v.reason,
    pet: { name: pet.name, details, allergies: pet.allergies.filter(Boolean) },
    owner: { name: i.owner.name, phone: i.owner.phone, whatsapp: i.owner.whatsapp && i.owner.whatsapp !== i.owner.phone ? i.owner.whatsapp : undefined },
    soap: v.soap,
    summary: s ? [s.headline, ...s.whatHappened.filter((t) => t !== s.headline)].filter(Boolean) : [],
    prescriptions: (s?.medicines ?? []).map(pdfRxRow),
    homeCare: (s?.homeCare ?? []).map((h) => h.text).filter(Boolean),
    followUp: s?.nextVisit ? `${s.nextVisit.reason} on ${i.fmtDate(s.nextVisit.dateISO)}` : undefined,
    vaccinesDue: i.vaccinesDue.map((x) => `${x.name}: due ${i.fmtDate(x.dueISO)}`),
  };
}

/** The model as one printable HTML page (used on phones by expo-print). All text is escaped. */
export function visitPdfHtml(m: VisitPdfModel): string {
  const e = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const sec = (title: string, body: string) => (body ? `<h2>${e(title)}</h2>${body}` : '');
  const list = (xs: string[]) => (xs.length ? `<ul>${xs.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '');
  const soap = m.soap
    ? (['subjective', 'objective', 'assessment', 'plan'] as const)
        .filter((k) => m.soap![k].trim())
        .map((k) => `<p><b>${k[0].toUpperCase()}${k.slice(1)}:</b> ${e(m.soap![k])}</p>`)
        .join('')
    : '';
  const rx = m.prescriptions.length
    ? `<table><tr>${PDF_RX_HEADERS.map((h) => `<th>${h}</th>`).join('')}</tr>${m.prescriptions.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</table>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#2B3A2F;font-size:12px;margin:28px}
h1{font-size:20px;margin:0}h2{font-size:13px;margin:18px 0 6px;color:#4E7A55;text-transform:uppercase;letter-spacing:.5px}
.muted{color:#5E6B60}.boxes{display:flex;gap:12px;margin-top:14px}.box{flex:1;border:1px solid #E5DccF;border-radius:8px;padding:10px}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #E5DCCF;padding:6px;text-align:left}th{background:#F3E8DA}
.foot{margin-top:24px;font-size:10px;color:#5E6B60}</style></head><body>
<h1>${e(m.clinic)}</h1><div class="muted">Visit summary (SOAP)${m.visitNumber ? ` · Visit #${m.visitNumber}` : ''} · ${e(m.dateLabel)}</div>
${m.examinedBy ? `<p><b>Examined by:</b> ${e(m.examinedBy)}</p>` : ''}
<div class="boxes"><div class="box"><b>Patient</b><br/>${e(m.pet.name)}<br/><span class="muted">${e(m.pet.details)}</span>${m.pet.allergies.length ? `<br/>Allergies: ${e(m.pet.allergies.join(', '))}` : ''}</div>
<div class="box"><b>Owner</b><br/>${e(m.owner.name || '-')}<br/>Phone: ${e(m.owner.phone || '-')}${m.owner.whatsapp ? `<br/>WhatsApp: ${e(m.owner.whatsapp)}` : ''}</div></div>
${sec('Reason for visit', `<p>${e(m.reason)}</p>`)}${sec('Clinical notes (SOAP)', soap)}${sec('Summary', list(m.summary))}
${sec('Prescriptions', rx)}${sec('Care at home', list(m.homeCare))}${sec('Follow-up and vaccines', list([...(m.followUp ? [`Follow-up: ${m.followUp}`] : []), ...m.vaccinesDue]))}
<div class="foot">Prepared by ${e(m.clinic)} and shared through Pawfolio. Pawfolio does not add medical advice.</div></body></html>`;
}
