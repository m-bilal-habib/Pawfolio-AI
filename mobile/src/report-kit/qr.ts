// QR code for the report's "RECORD" box: the visit reference only (never a link or personal details).
// Part of the shared report kit (see rules.ts).
import qrcode from "qrcode-generator";

/** Dark modules of a QR code (row by row), or an empty matrix when the text is empty. */
export function qrMatrix(text: string): boolean[][] {
  if (!text) return [];
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
