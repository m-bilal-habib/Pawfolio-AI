import type { VisitDocument } from "@/shared/visit-document";

/** True when the PDF engine is missing (the package is not installed yet), so the UI can say so plainly. */
export class PdfEngineMissing extends Error {}

/**
 * Saves the visit summary as a real PDF file. The engine (html2pdf.js) is loaded only when someone taps Download,
 * so it never slows the app down. The page is drawn off-screen at A4 width, then split on the sections that must not break.
 */
export async function saveVisitPdf(doc: VisitDocument): Promise<void> {
  let html2pdf: typeof import("html2pdf.js").default;
  try {
    const mod = await import("html2pdf.js");
    html2pdf = mod.default ?? (mod as unknown as typeof html2pdf);
  } catch {
    throw new PdfEngineMissing("The PDF tool is not installed. Run: npm install html2pdf.js");
  }

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;z-index:-1";
  host.innerHTML = `<style>${doc.css}</style>${doc.body}`;
  document.body.appendChild(host);
  try {
    // Fonts first, so the Urdu text is measured with the right glyphs.
    await document.fonts?.ready;
    const page = host.querySelector<HTMLElement>(".vd") ?? host;
    await html2pdf()
      .set({
        margin: [10, 0, 12, 0],
        filename: doc.fileName,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"], avoid: [".vd-avoid"] },
      })
      .from(page)
      .save();
  } finally {
    host.remove();
  }
}
