import { useState } from 'react';
import { useToast } from '../feedback';
import { useProfile } from '../profile';
import { CLINIC, useData, type Visit } from '../store';
import { buildVisitPdfModel } from '../visitDetails';
import { saveVisitPdf } from '../visitPdf';
import { Btn } from './ui';

/** "Download visit report" for a finished visit: the same clinic record the vet saved, as a PDF file (web and phone). */
export function VisitPdfButton({ visit, visitNumber, small = true }: { visit: Visit; visitNumber?: number; small?: boolean }) {
  const toast = useToast();
  const { profile } = useProfile();
  const { petById, vaccines, clinics } = useData();
  const [busy, setBusy] = useState(false);
  const pet = petById(visit.petId);
  if (!pet || !visit.summary) return null;

  const download = async () => {
    setBusy(true);
    try {
      const model = buildVisitPdfModel({
        visit,
        visitNumber,
        clinic: clinics.find((c) => c.id === visit.clinicId) ?? { name: CLINIC.name, phone: CLINIC.phone },
        pet,
        owner: { name: profile.name, phone: profile.phone, whatsapp: profile.whatsapp },
        vaccinesDue: vaccines
          .filter((v) => v.petId === pet.id && v.nextDueISO)
          .map((v) => ({ name: v.name, dueISO: v.nextDueISO! })),
      });
      await saveVisitPdf(model);
    } catch {
      toast('Could not make the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <Btn label={busy ? 'Preparing report…' : 'Download visit report'} icon="document-text-outline" variant="secondary" small={small} disabled={busy} onPress={() => void download()} />;
}
