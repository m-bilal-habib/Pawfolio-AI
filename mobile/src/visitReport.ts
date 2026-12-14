// Loads one visit's report from the saved records: the same rows the clinic's report is built from, mapped by the
// shared report kit, so the owner's PDF matches the clinic's. Every value comes from the database.
import { isUuid, sb } from './backend';
import { buildVisitReport, type VisitReport } from './report-kit/model.ts';
import { reportInputFromRows } from './report-kit/rows.ts';

const LOAD_TIMEOUT_MS = 20_000;

export class ReportError extends Error {}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new ReportError('The report took too long to load. Check the connection and try again.')), LOAD_TIMEOUT_MS);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export async function loadVisitReport(visitId: string, visitNumber?: number): Promise<VisitReport> {
  if (!isUuid(visitId)) throw new ReportError('This is a sample visit. Reports are made from visits your clinic saves.');
  return withTimeout(
    (async () => {
      const id = encodeURIComponent(visitId);
      const [header, visits] = await Promise.all([sb.rpc('visit_report_header', { p_visit: visitId }), sb.select('visits', `id=eq.${id}&select=*`)]);
      const visit = visits[0];
      if (!visit || !header) throw new ReportError('This visit is no longer available.');
      const pet = encodeURIComponent(String(visit.pet_id));
      const [pets, care, entries, weights] = await Promise.all([
        sb.select('pets', `id=eq.${pet}&select=*`),
        sb.select('care_items', `pet_id=eq.${pet}&type=eq.medicine&select=*`),
        sb.select('health_entries', `pet_id=eq.${pet}&kind=eq.vaccine&select=*`),
        sb.select('weights', `pet_id=eq.${pet}&select=date,kg&order=date`),
      ]);
      if (!pets[0]) throw new ReportError('This pet is no longer on your account.');
      return buildVisitReport(reportInputFromRows({ header, visit, pet: pets[0], care, entries, weights, number: visitNumber, printedAt: new Date() }));
    })(),
  );
}
