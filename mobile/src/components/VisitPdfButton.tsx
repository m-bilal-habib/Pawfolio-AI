import { useState } from 'react';
import { useToast } from '../feedback';
import type { Visit } from '../store';
import { loadVisitReport, ReportError } from '../visitReport';
import { saveVisitPdf } from '../visitPdf';
import { Btn } from './ui';

/**
 * "Download visit report" for a finished visit: the clinic's "Veterinary Patient Report & Visit Summary", built from
 * the saved records with the same rules as the clinic app (web download and phone share sheet).
 */
export function VisitPdfButton({ visit, visitNumber, small = true }: { visit: Visit; visitNumber?: number; small?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!visit.summary && !visit.soap) return null;

  const download = async () => {
    setBusy(true);
    try {
      await saveVisitPdf(await loadVisitReport(visit.id, visitNumber));
    } catch (e) {
      toast(e instanceof ReportError ? e.message : 'Could not make the PDF. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return <Btn label={busy ? 'Preparing report…' : 'Download visit report'} icon="document-text-outline" variant="secondary" small={small} disabled={busy} onPress={() => void download()} />;
}
