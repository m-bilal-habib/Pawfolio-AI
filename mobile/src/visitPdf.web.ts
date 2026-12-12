// Web: draw the visit straight into a PDF with jsPDF (text, not a screenshot) and download it.
import { PDF_RX_HEADERS, type VisitPdfModel } from './visitDetails';

/** jsPDF's built-in fonts are Latin-1 only: keep common punctuation, replace other scripts so nothing breaks. */
const safe = (t: string) =>
  t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/·/g, '-').replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');

export async function saveVisitPdf(m: VisitPdfModel): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16, CW = W - M * 2, BOTTOM = 282;
  let y = 18;
  const room = (h: number) => {
    if (y + h > BOTTOM) { doc.addPage(); y = 18; }
  };
  const text = (t: string, size = 10, bold = false, color: [number, number, number] = [43, 58, 47]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...color);
    const lines = doc.splitTextToSize(safe(t), CW) as string[];
    lines.forEach((l) => { room(size * 0.45); doc.text(l, M, y); y += size * 0.45; });
    y += 1.2;
  };
  const heading = (t: string) => { y += 3; room(10); text(t.toUpperCase(), 10, true, [78, 122, 85]); };

  text(m.clinic, 17, true);
  text(`Visit summary (SOAP)${m.visitNumber ? ` - Visit #${m.visitNumber}` : ''} - ${m.dateLabel}`, 10, false, [94, 107, 96]);
  if (m.examinedBy) text(`Examined by: ${m.examinedBy}`, 11, true);
  heading('Patient');
  text(`${m.pet.name} - ${m.pet.details}`);
  if (m.pet.allergies.length) text(`Allergies: ${m.pet.allergies.join(', ')}`);
  heading('Owner');
  text(`${m.owner.name || '-'} - Phone: ${m.owner.phone || '-'}${m.owner.whatsapp ? ` - WhatsApp: ${m.owner.whatsapp}` : ''}`);
  heading('Reason for visit');
  text(m.reason);
  if (m.soap) {
    heading('Clinical notes (SOAP)');
    (['subjective', 'objective', 'assessment', 'plan'] as const).forEach((k) => {
      if (m.soap![k].trim()) text(`${k[0].toUpperCase()}${k.slice(1)}: ${m.soap![k]}`);
    });
  }
  if (m.summary.length) { heading('Summary'); m.summary.forEach((s) => text(`- ${s}`)); }
  if (m.prescriptions.length) {
    heading('Prescriptions');
    const cols = [70, 40, 34, 34];
    const row = (cells: readonly string[], bold: boolean) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(9.5).setTextColor(43, 58, 47);
      const wrapped = cells.map((c, i) => doc.splitTextToSize(safe(c), cols[i] - 3) as string[]);
      const h = Math.max(...wrapped.map((w) => w.length)) * 4.3 + 3;
      room(h);
      let x = M;
      wrapped.forEach((w, i) => {
        if (bold) { doc.setFillColor(243, 232, 218); doc.rect(x, y - 4, cols[i], h, 'F'); }
        doc.setDrawColor(229, 220, 207).rect(x, y - 4, cols[i], h);
        doc.text(w, x + 1.5, y);
        x += cols[i];
      });
      y += h;
    };
    row(PDF_RX_HEADERS, true);
    m.prescriptions.forEach((r) => row(r, false));
    y += 2;
  }
  if (m.homeCare.length) { heading('Care at home'); m.homeCare.forEach((h) => text(`- ${h}`)); }
  if (m.followUp || m.vaccinesDue.length) {
    heading('Follow-up and vaccines');
    if (m.followUp) text(`Follow-up: ${m.followUp}`);
    m.vaccinesDue.forEach((v) => text(v));
  }
  y += 4;
  text(`Prepared by ${m.clinic} and shared through Pawfolio. Pawfolio does not add medical advice.`, 8, false, [94, 107, 96]);
  doc.save(m.fileName);
}
