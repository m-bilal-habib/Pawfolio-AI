// The visit report as one HTML page: the on-screen preview, browser printing and the owner app's phone PDF
// (expo-print). Same content and layout as pdf.ts; the browser shapes Urdu itself. Every value is escaped and the
// page has no scripts. Part of the shared report kit (see rules.ts).
import type { VisitReport } from "./model.ts";

const esc = (s: string | undefined | null) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const para = (s: string) => s.split("\n").filter((p) => p.trim()).map((p) => `<p>${esc(p)}</p>`).join("");

function qrSvg(m: boolean[][]): string {
  const n = m.length;
  if (!n) return "";
  let d = "";
  m.forEach((row, r) => row.forEach((dark, c) => { if (dark) d += `M${c} ${r}h1v1h-1z`; }));
  return `<svg viewBox="0 0 ${n} ${n}" width="62" height="62" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="#20242f"/></svg>`;
}

function barcodeSvg(widths: number[]): string {
  if (!widths.length) return "";
  const total = widths.reduce((a, b) => a + b, 0);
  let x = 0;
  let d = "";
  widths.forEach((w, i) => {
    if (i % 2 === 0) d += `M${x} 0h${w}v20h-${w}z`;
    x += w;
  });
  return `<svg viewBox="0 0 ${total} 20" width="${Math.round(total * 1.25)}" height="20" preserveAspectRatio="none" shape-rendering="crispEdges" aria-label="Barcode"><path d="${d}" fill="#20242f"/></svg>`;
}

export const REPORT_CSS = `
.vr{--navy:#1b335c;--ink:#21262f;--muted:#616b7d;--line:#d1d8e5;--panel:#f0f4fb;--red:#bf292e;--amber:#995f0c;
  box-sizing:border-box;width:100%;max-width:794px;margin:0 auto;background:#fff;color:var(--ink);padding:36px 40px 28px;
  font:12.5px/1.45 Helvetica,Arial,"Segoe UI",system-ui,sans-serif}
.vr *{box-sizing:border-box}
.vr p,.vr h1,.vr h2,.vr h3{margin:0}
.vr .ur{direction:rtl;text-align:right;font-family:"Noto Naskh Arabic","Noto Nastaliq Urdu","Jameel Noori Nastaleeq","Urdu Typesetting","Segoe UI",serif}
.vr-band{display:flex;justify-content:space-between;align-items:center;gap:16px;background:var(--navy);color:#fff;padding:14px 18px;border-radius:4px}
.vr-band h1{font-size:24px;font-weight:700;letter-spacing:.01em;text-transform:uppercase;line-height:1.15}
.vr-band .tag{margin-top:3px;font-size:11.5px;font-style:italic;color:#dbe5f5}
.vr-band .ids{text-align:right;font-size:11.5px;line-height:1.6;white-space:nowrap}
.vr-doc{display:flex;justify-content:space-between;gap:20px;margin-top:12px}
.vr-doc .en b{display:block;font-size:16px;color:var(--navy)}
.vr-doc .en span{display:block;font-size:11.5px;line-height:1.4}
.vr-doc .ur b{display:block;font-size:20px;font-weight:400;color:var(--navy);line-height:1.6}
.vr-doc .ur span{display:block;font-size:13px;line-height:1.8}
.vr-contact{margin-top:8px;font-size:11px;color:var(--muted);padding-bottom:7px;border-bottom:2px solid var(--navy);box-shadow:0 3px 0 -2px var(--red)}
.vr-contact b{color:var(--ink)}
.vr-contact i{font-style:normal;margin:0 8px;color:var(--line)}
.vr-title{margin-top:14px;padding:6px;text-align:center;background:var(--panel);border:1px solid var(--line);color:var(--navy);font-weight:700;font-size:14.5px;letter-spacing:.02em;text-transform:uppercase}
.vr-meta{display:grid;grid-template-columns:1fr 1fr auto;gap:0 18px;margin-top:10px;padding:10px 12px;border:1px solid var(--line);border-radius:6px}
.vr-meta dl{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;align-content:start}
.vr-meta dt{color:var(--muted);font-size:11.5px;white-space:nowrap}
.vr-meta dd{margin:0;font-weight:700;font-size:12px}
.vr-meta dd::before{content:": "}
.vr-qr{border:1px solid var(--line);border-radius:4px;padding:6px 6px 3px;text-align:center;align-self:start}
.vr-qr small{display:block;font-size:9.5px;font-weight:700;color:var(--muted);letter-spacing:.04em}
.vr-alert{margin-top:6px;color:var(--red);font-size:12px}
.vr-status{margin-top:4px;color:var(--amber);font-size:12px}
.vr-h{margin-top:14px;padding-bottom:3px;border-bottom:1.5px solid var(--navy);color:var(--navy);font-size:13.5px;font-weight:700;text-transform:uppercase}
.vr-sub{margin-top:7px;color:var(--navy);font-size:12.5px;font-weight:700}
.vr-sec p{margin-top:2px;white-space:normal}
.vr table{width:100%;border-collapse:collapse;margin-top:8px;font-size:11.8px}
.vr th{background:var(--navy);color:#fff;text-align:left;padding:7px 8px;font-weight:700}
.vr td{border:1px solid var(--line);padding:6px 8px;vertical-align:top}
.vr td:first-child{font-weight:700}
.vr ul{margin:2px 0 0;padding-left:18px}
.vr-urdu{margin-top:12px;padding:10px 14px;background:var(--panel);border:1px solid var(--line)}
.vr-urdu h3{font-size:17px;font-weight:400;color:var(--navy)}
.vr-urdu p{font-size:14px;line-height:2}
.vr-foot{display:flex;justify-content:space-between;gap:24px;margin-top:14px;padding-top:10px;border-top:1px solid var(--line)}
.vr-foot .note{max-width:60%}
.vr-foot .printed{margin-top:3px;font-size:11px;color:var(--muted)}
.vr-sign{min-width:210px;text-align:center;border-top:1.5px solid var(--navy);padding-top:6px}
.vr-sign b{display:block;color:var(--navy);font-size:13px}
.vr-sign span{font-size:11px;color:var(--muted)}
.vr-avoid{break-inside:avoid;page-break-inside:avoid}
@media (max-width:640px){.vr{padding:18px 14px}.vr-band,.vr-doc,.vr-foot{flex-direction:column;align-items:stretch}.vr-band .ids{text-align:left}
  .vr-meta{grid-template-columns:1fr}.vr-foot .note{max-width:none}.vr table{font-size:11px}}
@media print{.vr{padding:0;max-width:none}@page{size:A4;margin:12mm}}
`;

/** The report's body (inside <div class="vr">). */
export function visitReportBody(r: VisitReport): string {
  const ids = [r.clinic.regNo && `<div><b>PVMC Reg. #</b> ${esc(r.clinic.regNo)}</div>`, r.clinic.clinicId && `<div><b>Clinic ID:</b> ${esc(r.clinic.clinicId)}</div>`]
    .filter(Boolean)
    .join("");
  const doctor = r.doctor
    ? `<div class="vr-doc"><div class="en"><b>${esc(r.doctor.name)}</b>${r.doctor.lines.map((l) => `<span>${esc(l)}</span>`).join("")}</div>
        ${r.doctor.urduName || r.doctor.urduDetails ? `<div class="ur">${r.doctor.urduName ? `<b>${esc(r.doctor.urduName)}</b>` : ""}${r.doctor.urduDetails ? `<span>${esc(r.doctor.urduDetails)}</span>` : ""}</div>` : ""}</div>`
    : "";
  const contact = r.clinic.contact.map((c) => `<b>${esc(c.label)}:</b> ${esc(c.value)}`).join("<i>|</i>");
  const dl = (rows: { label: string; value: string }[]) => `<dl>${rows.map((x) => `<dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd>`).join("")}</dl>`;
  const barcode = r.barcode.length ? `<dt>Ref Barcode</dt><dd style="font-weight:400">${barcodeSvg(r.barcode)}</dd>` : "";
  const visitDl = dl(r.visit).replace("</dl>", `${barcode}</dl>`);
  const treatment = r.treatment.length
    ? `<table><thead><tr>${r.treatmentHeader.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${r.treatment
        .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`
    : `<p>No medicines were prescribed at this visit.</p>`;
  return `
<header class="vr-band"><div><h1>${esc(r.clinic.name)}</h1>${r.clinic.tagline ? `<div class="tag">${esc(r.clinic.tagline)}</div>` : ""}</div>${ids ? `<div class="ids">${ids}</div>` : ""}</header>
${doctor}
${contact ? `<div class="vr-contact">${contact}</div>` : ""}
<h2 class="vr-title">${esc(r.title)}</h2>
<section class="vr-meta vr-avoid">${dl(r.patient)}${visitDl}<div class="vr-qr">${qrSvg(r.qr)}<small>RECORD</small></div></section>
${r.allergies.length ? `<p class="vr-alert"><b>Allergies:</b> ${esc(r.allergies.join(", "))}</p>` : ""}
${r.status ? `<p class="vr-status"><b>${esc(r.status)}:</b> a vet has not checked this record yet.</p>` : ""}
<section class="vr-sec">
  <h2 class="vr-h">Clinical Assessment &amp; Findings</h2>
  <h3 class="vr-sub">Reason for Visit</h3>${para(r.reason)}
  <h3 class="vr-sub">Examination &amp; Diagnosis</h3>${para(r.examination)}
  ${r.diagnosis ? `<p><b>Diagnosis:</b> ${esc(r.diagnosis)}</p>` : ""}
  ${r.plan ? `<h3 class="vr-sub">Treatment Plan</h3>${para(r.plan)}` : ""}
  ${r.tests.length ? `<p><b>Tests ordered:</b> ${esc(r.tests.join(", "))}</p>` : ""}
  ${r.vaccines.length ? `<p><b>Vaccines given:</b> ${esc(r.vaccines.map((v) => `${v.name} (${v.due})`).join("; "))}</p>` : ""}
</section>
<section class="vr-sec">
  <h2 class="vr-h">Prescribed Treatment &amp; Care Plan</h2>
  ${treatment}
  ${r.homeCare.length ? `<h3 class="vr-sub">Care at Home</h3><ul>${r.homeCare.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
</section>
${r.urdu ? `<section class="vr-urdu ur vr-avoid" lang="ur" dir="rtl"><h3>${esc(r.urdu.heading)}</h3>${r.urdu.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</section>` : ""}
<footer class="vr-foot vr-avoid">
  <div class="note"><p><b>Follow-Up &amp; Care Note:</b> ${esc(r.followUp)}</p><p class="printed">Printed on: ${esc(r.printedOn)} &nbsp;·&nbsp; Ref: <b>${esc(r.ref)}</b></p></div>
  <div class="vr-sign">${r.signature.name ? `<b>${esc(r.signature.name)}</b>` : ""}<span>${esc(r.signature.label)}</span></div>
</footer>`;
}

/**
 * A complete page. `urduFontUrl` (the app's own copy of Noto Naskh Arabic) makes the preview match the PDF;
 * without it the device's Urdu font is used.
 */
export function visitReportHtml(r: VisitReport, opts: { urduFontUrl?: string } = {}): string {
  const face = opts.urduFontUrl
    ? `@font-face{font-family:"Noto Naskh Arabic";src:url("${encodeURI(opts.urduFontUrl)}") format("truetype");font-display:swap}`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(`${r.title}: ${r.patient[0]?.value ?? ""} (${r.ref})`)}</title>
<style>${face}html,body{margin:0;background:#e9edf3}body{padding:16px 0}@media print{html,body{background:#fff;padding:0}}${REPORT_CSS}</style>
</head><body><div class="vr">${visitReportBody(r)}</div></body></html>`;
}
