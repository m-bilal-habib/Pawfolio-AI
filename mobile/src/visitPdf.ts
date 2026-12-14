// Phones (Expo Go / native): print the visit report to a PDF file with expo-print, then open the share sheet.
// The page is the shared report kit's HTML; the phone's web view shapes the Urdu summary (Android ships Noto Naskh
// Arabic, iOS its own Urdu fonts). The web build uses visitPdf.web.ts instead (Metro picks it by file extension).
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { visitReportHtml } from './report-kit/html.ts';
import type { VisitReport } from './report-kit/model.ts';

export async function saveVisitPdf(report: VisitReport): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: visitReportHtml(report) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: report.fileName });
  } else {
    await Print.printAsync({ uri });
  }
}
