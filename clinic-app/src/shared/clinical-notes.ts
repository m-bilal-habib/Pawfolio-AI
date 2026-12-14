/**
 * Words used on visit reports and in the workspace for the clinical note. The rules live in the shared report kit
 * (./report-kit/rules.ts), which the owner app has a byte-identical copy of; tests/unit/report-parity.test.mjs checks it.
 */
import { NOTE_SECTIONS, type NoteKey } from "./report-kit/rules.ts";

export {
  REPORT_TITLE,
  NOTE_SECTIONS,
  isFollowUpOnly,
  dropFollowUpRepeats,
  stripFollowUpSentences,
  frequencyCodeWords,
  plainFrequency,
  timesADay,
  dosageText,
  type NoteKey,
} from "./report-kit/rules.ts";

export const NOTE_LABEL: Record<NoteKey, string> = Object.fromEntries(NOTE_SECTIONS.map((s) => [s.key, s.label])) as Record<NoteKey, string>;
