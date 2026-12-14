// The visit report PDF in the browser: the shared report kit's renderer plus the Urdu font, which is fetched once
// and only for reports that have an Urdu summary. Loaded on demand from VisitDocActions.
import { URDU_FONT_URL } from "@/lib/urdu-font";
import { reportNeedsUrduFont, type VisitReport } from "@/shared/report-kit/model.ts";
import { renderVisitReportPdf } from "@/shared/report-kit/pdf.ts";

const FONT_TIMEOUT_MS = 20_000;
let font: Promise<Uint8Array> | undefined;

async function fetchFont(): Promise<Uint8Array> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FONT_TIMEOUT_MS);
  try {
    const res = await fetch(URDU_FONT_URL, { signal: ctl.signal });
    if (!res.ok) throw new Error(`Urdu font: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

function urduFont(): Promise<Uint8Array> {
  // A failed download is not cached, so the next try starts again.
  font ??= fetchFont().catch((e) => {
    font = undefined;
    throw e;
  });
  return font;
}

export async function visitReportPdfBytes(report: VisitReport): Promise<Uint8Array> {
  return renderVisitReportPdf(report, { urduFont: reportNeedsUrduFont(report) ? await urduFont() : undefined });
}

/** Builds the PDF and starts the download ("Oreo-visit-3-2026-12-12.pdf"). */
export async function downloadVisitReportPdf(report: VisitReport): Promise<void> {
  const bytes = await visitReportPdfBytes(report);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = report.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
