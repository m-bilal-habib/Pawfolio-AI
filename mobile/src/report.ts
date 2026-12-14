// The visit-report rules the owner app uses outside the report itself (headings, age, follow-up wording, clinic
// address). They live in the shared report kit (./report-kit), a byte-identical copy of the clinic app's kit;
// tests/unit/report-parity.test.mjs checks the copies match.
export {
  REPORT_TITLE,
  NOTE_SECTIONS,
  exactAge,
  ageText,
  isFollowUpOnly,
  dropFollowUpRepeats,
  stripFollowUpSentences,
  plainFrequency,
  clinicAddress,
  clinicHeaderLines,
  formatReportDay,
  type NoteKey,
  type ReportClinic as ClinicDetails,
} from './report-kit/rules.ts';
