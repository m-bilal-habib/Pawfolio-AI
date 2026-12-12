import { formatReportDay, formatReportTime, localDay } from "@/lib/dates";
import { ageText } from "../profile";
import { clinicHeaderLines, type ClinicProfile } from "../clinic-profile";
import { dropFollowUpRepeats, NOTE_SECTIONS, plainFrequency, REPORT_TITLE, stripFollowUpSentences } from "../clinical-notes";
import type { CareItem, HealthEntry, Pet, Visit } from "../schemas";

/**
 * The printable visit summary. Pure: the same input always gives the same document, so it can be previewed,
 * printed and turned into a PDF from one source. Everything shown comes from the saved record; nothing is invented.
 */
export interface VisitDocInput {
  /** "clinic" adds the clinical note. "owner" is the plain-language copy. */
  audience: "clinic" | "owner";
  /** The clinic's profile (Clinic settings): name, address, phones, email, registration number. */
  clinic: ClinicProfile;
  pet: Pet;
  visit: Visit;
  /** All of the pet's care items; the ones from this visit are picked here. */
  care: CareItem[];
  /** Vaccine entries; the ones from this visit are picked here. */
  vaccines: HealthEntry[];
  /** Position in the pet's visit history at this clinic (Visit #1 is the first). */
  visitNumber?: number;
}

export interface VisitDocument {
  /** Scoped styles (everything lives under .vd), for the preview, print and PDF. */
  css: string;
  /** The page content, wrapped in <div class="vd">. */
  body: string;
  /** A complete standalone page: preview, print and "open in a tab". */
  html: string;
  fileName: string;
}

const esc = (s: string | undefined | null) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const multiline = (s: string | undefined | null) => esc(s).replace(/\r?\n/g, "<br>");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "2 times a day at 08:00, 20:00 for 7 days". Plain words, from the stored rule. */
export function scheduleText(c: CareItem): string {
  const r = c.rule;
  if (r.kind === "scheduled") {
    const n = r.times.length;
    const freq = n === 1 ? "Once a day" : `${n} times a day`;
    return `${freq} at ${r.times.join(", ")}${r.durationDays ? ` for ${r.durationDays} days` : ""}`;
  }
  if (r.kind === "as_needed") return "Only when needed";
  return plainFrequency(c.instructions) || "As directed";
}

export function visitDay(v: Visit): string {
  return localDay(new Date(v.summary?.savedAt ?? v.confirmedFor ?? v.createdAt));
}

export function visitMedicines(care: CareItem[], v: Visit): CareItem[] {
  const ids = new Set(v.summary?.careItemIds ?? []);
  return care.filter((c) => c.type === "medicine" && (ids.has(c.id) || c.visitId === v.id));
}

export function visitVaccines(vaccines: HealthEntry[], v: Visit): HealthEntry[] {
  const day = visitDay(v);
  const mine = vaccines.filter((x) => x.kind === "vaccine" && x.visitId === v.id);
  // Entries saved before visits were linked: fall back to the same day.
  return mine.length ? mine : vaccines.filter((x) => x.kind === "vaccine" && !x.visitId && x.occurredOn === day);
}

const CSS = `
.vd{--ink:#49372d;--muted:#7a6556;--sage:#536b55;--sage-soft:#e9efe6;--line:#e3d3be;--cream:#faf6ee;--warn:#8c4f36;--warn-bg:#fbebe4;
  box-sizing:border-box;width:100%;max-width:794px;margin:0 auto;background:#fff;color:var(--ink);padding:40px 44px;
  font:14px/1.55 "Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif}
.vd *{box-sizing:border-box}
.vd h1,.vd h2,.vd h3,.vd p{margin:0}
.vd-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:18px;border-bottom:3px solid var(--sage)}
.vd-brand{font:600 22px/1.2 Georgia,"Times New Roman",serif;color:var(--sage)}
.vd-brand small{display:block;margin-top:3px;font:400 12px/1.4 "Segoe UI",system-ui,sans-serif;color:var(--muted)}
.vd-brand small:first-of-type{margin-top:6px}
.vd-doc{text-align:right}
.vd-doc strong{display:block;font:600 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.vd-doc span{display:block;margin-top:6px;font-size:15px;font-weight:600}
.vd-doc em{display:block;margin-top:2px;font-style:normal;font-size:12px;color:var(--muted)}
.vd-patient{display:grid;grid-template-columns:repeat(4,1fr);gap:0;margin-top:20px;border:1px solid var(--line);border-radius:12px;background:var(--cream);overflow:hidden}
.vd-patient div{padding:11px 14px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.vd-patient div:nth-child(4n){border-right:0}
.vd-patient div:nth-last-child(-n+4){border-bottom:0}
.vd-patient .k{display:block;font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
.vd-patient .v{display:block;margin-top:2px;font-weight:600}
.vd-alert{margin-top:14px;padding:10px 14px;border-radius:10px;background:var(--warn-bg);border:1px solid #efc9b8;color:var(--warn);font-weight:600}
.vd-sec{margin-top:22px}
.vd-sec h2{display:flex;align-items:center;gap:10px;font:600 11.5px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.13em;text-transform:uppercase;color:var(--sage);margin-bottom:10px}
.vd-sec h2::after{content:"";flex:1;height:1px;background:var(--line)}
.vd-sec p{white-space:normal}
.vd-ur{margin-top:10px;padding:12px 14px;border-radius:10px;background:var(--cream);direction:rtl;text-align:right;font:16px/2 "Noto Nastaliq Urdu","Jameel Noori Nastaleeq","Urdu Typesetting","Segoe UI",serif}
.vd table{width:100%;border-collapse:collapse;font-size:13px}
.vd th{padding:8px 10px;text-align:left;font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);background:var(--cream);border-bottom:1px solid var(--line)}
.vd td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}
.vd td b{font-weight:600}
.vd tr:last-child td{border-bottom:0}
.vd .tbl{border:1px solid var(--line);border-radius:12px;overflow:hidden}
.vd ul{margin:0;padding:0;list-style:none}
.vd li.step{position:relative;padding:3px 0 3px 22px}
.vd li.step::before{content:"";position:absolute;left:3px;top:11px;width:8px;height:8px;border-radius:50%;background:var(--sage)}
.vd-chips{display:flex;flex-wrap:wrap;gap:8px}
.vd-chips span{padding:4px 12px;border-radius:999px;background:var(--sage-soft);color:var(--sage);font-weight:600;font-size:12.5px}
.vd-next{display:flex;align-items:center;gap:16px;padding:14px 18px;border-radius:12px;background:var(--sage);color:#fff}
.vd-next .d{font:600 20px/1.1 Georgia,serif}
.vd-next .l{font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.8}
.vd-soap{margin:0}
.vd-soap dt{margin-top:10px;font:600 13px/1.4 "Segoe UI",system-ui,sans-serif;color:var(--sage)}
.vd-soap dt:first-child{margin-top:0}
.vd-soap dd{margin:2px 0 0;white-space:pre-line}
.vd-foot{margin-top:28px;padding-top:14px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;font-size:11.5px;color:var(--muted)}
.vd-badge{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;background:var(--sage-soft);color:var(--sage)}
.vd-badge.draft{background:#f6ead9;color:#8a5a1f}
.vd-avoid{break-inside:avoid;page-break-inside:avoid}
@media (max-width:600px){.vd{padding:22px 18px}.vd-top{flex-direction:column}.vd-doc{text-align:left}.vd-patient{grid-template-columns:repeat(2,1fr)}
  .vd-patient div:nth-child(4n){border-right:1px solid var(--line)}.vd-patient div:nth-child(2n){border-right:0}.vd-patient div:nth-last-child(-n+4){border-bottom:1px solid var(--line)}.vd-patient div:nth-last-child(-n+2){border-bottom:0}}
`;

const PAGE_CSS = `
html{background:#e7e2d6}
body{margin:0;padding:24px 12px;background:#e7e2d6}
.vd{box-shadow:0 2px 18px rgba(73,55,45,.15)}
@page{size:A4;margin:12mm}
@media print{html,body{background:#fff}body{padding:0}.vd{box-shadow:none;max-width:none;padding:0}}
`;

function row(k: string, v: string | undefined | null) {
  return v ? `<div><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>` : "";
}

export function buildVisitDocument(i: VisitDocInput): VisitDocument {
  const { pet, visit, clinic } = i;
  const summary = visit.summary;
  const day = visitDay(visit);
  const today = localDay();
  const meds = visitMedicines(i.care, visit);
  const vaccines = visitVaccines(i.vaccines, visit);
  const owner = i.audience === "owner";
  const hasFollowUp = !!summary?.nextVisitOn;
  const timeIso = visit.confirmedFor ?? summary?.savedAt;
  const sexText = pet.sex ? `${cap(pet.sex)}${pet.neutered === undefined ? "" : pet.neutered ? (pet.sex === "female" ? ", spayed" : ", neutered") : ""}` : "Not recorded";

  const parts: string[] = [];

  parts.push(`
<div class="vd-top">
  <div class="vd-brand">${esc(clinic.name)}${clinicHeaderLines(clinic).map((l) => `<small>${esc(l)}</small>`).join("")}</div>
  <div class="vd-doc"><strong>${esc(REPORT_TITLE)}</strong><span>${esc(formatReportDay(day))}${timeIso ? `, ${esc(formatReportTime(timeIso))}` : ""}</span><em>${i.visitNumber ? `Visit #${i.visitNumber} · ` : ""}Ref ${esc(visit.id.slice(0, 8).toUpperCase())}</em></div>
</div>`);

  parts.push(`
<div class="vd-patient vd-avoid">
  ${row("Patient", pet.name)}
  ${row("Species", [cap(pet.species), pet.breed].filter(Boolean).join(" · "))}
  ${row("Sex", sexText)}
  ${row("Age", ageText(pet.birthDate, day, pet.dobIsApprox))}
  ${row("Weight", pet.weightKg ? `${pet.weightKg} kg` : undefined)}
  ${row("Colour", pet.colorMarkings)}
  ${row("Microchip", pet.microchip)}
  ${row("Owner", [pet.ownerName, pet.ownerPhone].filter(Boolean).join(" · "))}
  ${row("Examined by", visit.examinedByName)}
</div>`);

  if (pet.allergies.length) parts.push(`<div class="vd-alert vd-avoid">Known allergies: ${esc(pet.allergies.join(", "))}</div>`);

  if (visit.reason) parts.push(`<div class="vd-sec vd-avoid"><h2>Reason for visit</h2><p>${esc(visit.reason)}</p></div>`);

  const happened = summary?.whatHappened;
  if (happened?.en || happened?.ur) {
    parts.push(`<div class="vd-sec"><h2>What happened</h2>${happened.en ? `<p>${multiline(happened.en)}</p>` : ""}${
      happened.ur ? `<div class="vd-ur" lang="ur">${multiline(happened.ur)}</div>` : ""
    }</div>`);
  }

  if (meds.length) {
    parts.push(`<div class="vd-sec vd-avoid"><h2>Medicines</h2><div class="tbl"><table><thead><tr><th>Medicine</th><th>Dose</th><th>How and when</th></tr></thead><tbody>${meds
      .map((m) => `<tr><td><b>${esc(m.title)}</b></td><td>${esc(m.dose ?? "")}</td><td>${esc(scheduleText(m))}${m.instructions && m.rule.kind === "scheduled" ? `<br><span style="color:var(--muted)">${esc(m.instructions)}</span>` : ""}</td></tr>`)
      .join("")}</tbody></table></div></div>`);
  }

  if (vaccines.length) {
    parts.push(`<div class="vd-sec vd-avoid"><h2>Vaccines given at this visit</h2><div class="tbl"><table><thead><tr><th>Vaccine</th><th>Next dose due</th></tr></thead><tbody>${vaccines
      .map((v) => `<tr><td><b>${esc(v.title)}</b></td><td>${v.dueOn ? esc(formatReportDay(v.dueOn)) : "No due date recorded"}</td></tr>`)
      .join("")}</tbody></table></div></div>`);
  }

  if (summary?.tests?.length) {
    parts.push(`<div class="vd-sec vd-avoid"><h2>Tests ordered</h2><div class="vd-chips">${summary.tests.map((t) => `<span>${esc(t)}</span>`).join("")}</div></div>`);
  }

  const homeCare = dropFollowUpRepeats(summary?.homeCare ?? [], hasFollowUp);
  if (homeCare.length || summary?.homeCareUr?.length) {
    parts.push(`<div class="vd-sec vd-avoid"><h2>Care at home</h2>${
      homeCare.length ? `<ul>${homeCare.map((t) => `<li class="step">${esc(t)}</li>`).join("")}</ul>` : ""
    }${summary?.homeCareUr?.length ? `<div class="vd-ur" lang="ur"><ul>${summary.homeCareUr.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}</div>`);
  }

  if (summary?.nextVisitOn) {
    parts.push(`<div class="vd-sec vd-avoid"><div class="vd-next"><div><div class="l">Next visit</div><div class="d">${esc(formatReportDay(summary.nextVisitOn, true))}</div></div></div></div>`);
  }

  if (!owner && visit.soap) {
    const note = visit.soap;
    parts.push(`<div class="vd-sec"><h2>Clinical notes</h2><dl class="vd-soap">${NOTE_SECTIONS.map(({ key, label }) => {
      const text = key === "plan" ? stripFollowUpSentences(note[key], hasFollowUp) : (note[key] ?? "").trim();
      return `<dt>${esc(label)}</dt><dd>${esc(text) || "Not recorded"}</dd>`;
    }).join("")}</dl></div>`);
  }

  const draft = visit.verification === "awaiting_vet";
  const badge = draft
    ? `<span class="vd-badge draft">Draft, awaiting vet review</span>`
    : visit.verification === "verified"
      ? `<span class="vd-badge">Verified by the clinic</span>`
      : "";
  parts.push(`
<div class="vd-foot vd-avoid">
  <div>${badge}<div style="margin-top:6px">Prepared from this consultation. Please follow your vet's advice. If your pet gets worse, call the clinic${clinic.phone ? ` on ${esc(clinic.phone)}` : ""}.</div></div>
  <div style="text-align:right;white-space:nowrap">Pawfolio AI<br>Printed ${esc(formatReportDay(today))}</div>
</div>`);

  const body = `<div class="vd">${parts.join("")}</div>`;
  const title = `${pet.name} - visit summary - ${day}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}${PAGE_CSS}</style></head><body>${body}</body></html>`;
  const fileName = `${pet.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "pet"}-visit-summary-${day}.pdf`;
  return { css: CSS, body, html, fileName };
}
