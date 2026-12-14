// Web: the shared report kit draws the PDF (real text; the Urdu summary in Noto Naskh Arabic) and the browser
// downloads it. The font is fetched once, only for reports with Urdu.
import { Asset } from 'expo-asset';
import { reportNeedsUrduFont, type VisitReport } from './report-kit/model.ts';
import { renderVisitReportPdf } from './report-kit/pdf.ts';

const FONT_TIMEOUT_MS = 20_000;
let font: Promise<Uint8Array> | undefined;

async function fetchFont(): Promise<Uint8Array> {
  const uri = Asset.fromModule(require('@expo-google-fonts/noto-naskh-arabic/400Regular/NotoNaskhArabic_400Regular.ttf')).uri;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FONT_TIMEOUT_MS);
  try {
    const res = await fetch(uri, { signal: ctl.signal });
    if (!res.ok) throw new Error(`Urdu font: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

const urduFont = (): Promise<Uint8Array> =>
  (font ??= fetchFont().catch((e) => {
    font = undefined;
    throw e;
  }));

export async function saveVisitPdf(report: VisitReport): Promise<void> {
  const bytes = await renderVisitReportPdf(report, { urduFont: reportNeedsUrduFont(report) ? await urduFont() : undefined });
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = report.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
