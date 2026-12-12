import { jsPDF } from "jspdf";
import type { SoapPdfModel } from "@/shared/soap-pdf";

// Draws the visit report PDF ("Veterinary Visit Summary & Prescription") as real text (not a screenshot), so it is small, sharp, searchable and works the
// same everywhere: no pop-ups, no stored files, no fonts to download. Uses the built-in Helvetica, which covers
// Latin text; anything outside it (for example Urdu script) is replaced, which is why the PDF is English only.

const PAGE_W = 210;
const PAGE_H = 297;
const M = 16; // margin
const W = PAGE_W - 2 * M;
const INK: [number, number, number] = [73, 55, 45];
const MUTED: [number, number, number] = [122, 101, 86];
const SAGE: [number, number, number] = [83, 107, 85];
const LINE: [number, number, number] = [227, 211, 190];
const CREAM: [number, number, number] = [250, 246, 238];
/** Column widths of the prescriptions table (mm), adding up to the text width. */
const RX_COLS = [74, 40, 30, 34];

/** Keeps text inside the built-in font's character set. */
export function pdfSafe(text: string | undefined | null): string {
  return String(text ?? "")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/•/g, "*")
    .replace(/…/g, "...")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\t\n\x20-\x7e\xa0-\xff]/g, "?");
}

export function renderSoapPdf(m: SoapPdfModel): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.setProperties({ title: pdfSafe(`${m.clinicName} - ${m.title}`), subject: "Veterinary visit", creator: "Pawfolio" });
  let y = M;

  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (size: number, style: "normal" | "bold" = "normal") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const lineH = (size: number) => size * 0.42;
  const ensure = (h: number) => {
    if (y + h > PAGE_H - M - 8) {
      doc.addPage();
      y = M;
    }
  };
  const para = (text: string, size = 10, style: "normal" | "bold" = "normal", indent = 0) => {
    font(size, style);
    const lines = doc.splitTextToSize(pdfSafe(text), W - indent) as string[];
    for (const l of lines) {
      ensure(lineH(size));
      doc.text(l, M + indent, y + lineH(size) * 0.8);
      y += lineH(size);
    }
  };
  const heading = (text: string) => {
    ensure(12);
    y += 4;
    font(9, "bold");
    color(SAGE);
    doc.text(pdfSafe(text.toUpperCase()), M, y + 3);
    const tw = doc.getTextWidth(pdfSafe(text.toUpperCase()));
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M + tw + 3, y + 2, M + W, y + 2);
    y += 6;
    color(INK);
  };

  // ---------------------------------------------------------------- header
  // Left: the clinic and its details from Clinic settings. Right: the report title, the visit date (the only place
  // it is printed), the visit number and status.
  const leftW = W * 0.58;
  font(16, "bold");
  color(SAGE);
  const nameLines = doc.splitTextToSize(pdfSafe(m.clinicName), leftW) as string[];
  let ly = y + 6;
  for (const l of nameLines) {
    doc.text(l, M, ly);
    ly += 6.2;
  }
  font(8.5);
  color(MUTED);
  ly -= 1.6;
  for (const line of m.clinicLines) {
    for (const l of doc.splitTextToSize(pdfSafe(line), leftW) as string[]) {
      doc.text(l, M, ly);
      ly += 3.9;
    }
  }
  font(7.5, "bold");
  const titleLines = doc.splitTextToSize(pdfSafe(m.title.toUpperCase()), W - leftW - 4) as string[];
  let ry = y + 3;
  for (const l of titleLines) {
    doc.text(l, M + W, ry, { align: "right" });
    ry += 3.4;
  }
  font(11, "bold");
  color(INK);
  doc.text(pdfSafe(m.visitDate), M + W, ry + 2.6, { align: "right" });
  font(9);
  color(MUTED);
  doc.text(pdfSafe([m.visitNumber ? `Visit #${m.visitNumber}` : null, m.status].filter(Boolean).join("  |  ")), M + W, ry + 7.2, { align: "right" });
  y = Math.max(ly, ry + 9) + 1;
  doc.setDrawColor(SAGE[0], SAGE[1], SAGE[2]);
  doc.setLineWidth(0.9);
  doc.line(M, y, M + W, y);
  y += 5;

  if (m.examinedBy) {
    font(10.5, "bold");
    color(INK);
    doc.text(pdfSafe(`Examined by ${m.examinedBy}`), M, y + 3.5);
    y += 7;
  }

  // ---------------------------------------------------------------- patient and owner boxes
  const box = (x: number, w: number, title: string, rows: [string, string][]) => {
    const h = 7 + Math.max(rows.length, 1) * 5.2 + 2;
    doc.setFillColor(CREAM[0], CREAM[1], CREAM[2]);
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, 2, 2, "FD");
    font(8, "bold");
    color(SAGE);
    doc.text(pdfSafe(title.toUpperCase()), x + 3, y + 5);
    let ry = y + 10.5;
    if (!rows.length) {
      font(9.5);
      color(MUTED);
      doc.text("Not recorded", x + 3, ry);
    }
    for (const [k, v] of rows) {
      font(8.5);
      color(MUTED);
      doc.text(pdfSafe(k), x + 3, ry);
      font(9.5, "bold");
      color(INK);
      const val = (doc.splitTextToSize(pdfSafe(v), w - 30) as string[])[0] ?? "";
      doc.text(val, x + 26, ry);
      ry += 5.2;
    }
    return h;
  };
  const gap = 4;
  const half = (W - gap) / 2;
  const h1 = box(M, half, "Patient", m.pet);
  const h2 = box(M + half + gap, half, "Owner contact", m.owner);
  y += Math.max(h1, h2) + 3;

  if (m.allergies.length) {
    ensure(9);
    doc.setFillColor(251, 235, 228);
    doc.roundedRect(M, y, W, 8, 2, 2, "F");
    font(9.5, "bold");
    doc.setTextColor(140, 79, 54);
    doc.text(pdfSafe(`Known allergies: ${m.allergies.join(", ")}`), M + 3, y + 5.3);
    y += 10;
    color(INK);
  }

  if (m.reason) {
    heading("Reason for visit");
    para(m.reason);
  }

  // ---------------------------------------------------------------- clinical notes
  if (m.soap.length) {
    heading("Clinical notes");
    for (const s of m.soap) {
      ensure(10);
      font(10, "bold");
      color(SAGE);
      doc.text(pdfSafe(s.label), M, y + 3.4);
      y += 5;
      color(INK);
      para(s.text, 10, "normal", 2);
      y += 1.5;
    }
  }
  if (m.summary) {
    heading("What happened");
    para(m.summary);
  }

  // ---------------------------------------------------------------- prescriptions table
  heading("Prescriptions");
  if (!m.prescriptions.length) {
    font(10);
    color(MUTED);
    para("No medicines were prescribed at this visit.");
    color(INK);
  } else {
    const drawHeader = () => {
      doc.setFillColor(CREAM[0], CREAM[1], CREAM[2]);
      doc.rect(M, y, W, 7, "F");
      font(8.5, "bold");
      color(MUTED);
      let x = M;
      m.prescriptionHeader.forEach((h, i) => {
        doc.text(pdfSafe(h), x + 2, y + 4.8);
        x += RX_COLS[i];
      });
      y += 7;
      color(INK);
    };
    ensure(14);
    drawHeader();
    for (const row of m.prescriptions) {
      const cells = row.map((c, i) => doc.splitTextToSize(pdfSafe(c), RX_COLS[i] - 4) as string[]);
      const h = Math.max(...cells.map((c) => c.length)) * 4.3 + 3;
      if (y + h > PAGE_H - M - 8) {
        doc.addPage();
        y = M;
        drawHeader();
      }
      let x = M;
      cells.forEach((lines, i) => {
        font(9.5, i === 0 ? "bold" : "normal");
        lines.forEach((l, j) => doc.text(l, x + 2, y + 4.5 + j * 4.3));
        x += RX_COLS[i];
      });
      y += h;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
      doc.setLineWidth(0.2);
      doc.line(M, y, M + W, y);
    }
    y += 1;
  }

  if (m.homeCare.length) {
    heading("Home care");
    for (const h of m.homeCare) para(`- ${h}`);
  }
  if (m.tests.length) {
    heading("Tests ordered");
    para(m.tests.join(", "));
  }

  // ---------------------------------------------------------------- follow-up and vaccines
  heading("Follow-up & vaccines due");
  para(m.followUp ? `Next visit: ${m.followUp}` : "No follow-up date was set.", 10, m.followUp ? "bold" : "normal");
  if (m.vaccines.length) {
    y += 1;
    for (const v of m.vaccines) para(`${v.name} (given at this visit): next dose due ${v.due}`);
  }

  // ---------------------------------------------------------------- footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    font(8);
    color(MUTED);
    doc.text(pdfSafe(`${m.clinicName}${m.examinedBy ? ` - ${m.examinedBy}` : ""}`), M, PAGE_H - 9);
    doc.text(`Page ${p} of ${pages}`, M + W, PAGE_H - 9, { align: "right" });
  }
  return doc;
}

/** Builds the PDF and downloads it as a file (no new tab, so pop-up blockers never interfere). */
export function downloadSoapPdf(m: SoapPdfModel): void {
  renderSoapPdf(m).save(m.fileName);
}
