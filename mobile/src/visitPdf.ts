// Phones (Expo Go / native): print the visit to a PDF file with expo-print, then open the share sheet.
// The web build uses visitPdf.web.ts instead (Metro picks it by file extension).
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { visitPdfHtml, type VisitPdfModel } from './visitDetails';

export async function saveVisitPdf(m: VisitPdfModel): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: visitPdfHtml(m) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: m.fileName });
  } else {
    await Print.printAsync({ uri });
  }
}
