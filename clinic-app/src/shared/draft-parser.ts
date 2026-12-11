import { addDays, localDay } from "@/lib/dates";
import type { DraftMedicine, Frequency, VisitDraft } from "./schemas";

/**
 * Rule-based stand-in for the AI draft (Stage 5 swaps in the Gemini LLMProvider).
 * Reads typed or dictated visit text into an editable draft. Anything unclear is left empty.
 */

const MED_PREFIX = /^(tab|tabs|tablet|syp|syrup|inj|injection|cap|capsule|oint|ointment|drops|susp)\b\.?\s*/i;
const DOSE = /\b(\d+(?:\.\d+)?)\s*(ml|mg|g|tabs?|tablets?|caps?|capsules?|drops?|units?|iu)\b/i;
const VACCINE = /\b(vaccin\w*|rabies|dhpp|fvrcp|bordetella|leptospirosis|booster)\b/i;
const HOME = /^(avoid|keep|clean|rest|feed|do not|don't|no |give |apply |monitor )/i;

function frequencyOf(s: string): Frequency | undefined {
  const m = s.match(/\b(OD|BD|TDS|QID|SOS)\b/i);
  if (m) return m[1].toUpperCase() as Frequency;
  if (/twice\s*(a|per)?\s*day|two times/i.test(s)) return "BD";
  if (/thrice|three times/i.test(s)) return "TDS";
  if (/four times/i.test(s)) return "QID";
  if (/once\s*(a|per)?\s*day|daily/i.test(s)) return "OD";
  if (/till finished|until finished|as needed/i.test(s)) return /as needed/i.test(s) ? "SOS" : "until_finished";
  return undefined;
}

function durationOf(s: string): number | undefined {
  const m = s.match(/(\d+)\s*(day|week)s?/i);
  if (!m) return undefined;
  return Number(m[1]) * (m[2].toLowerCase() === "week" ? 7 : 1);
}

function futureDay(n: number, unit: string, from: string): string {
  const days = unit.startsWith("week") ? n * 7 : unit.startsWith("month") ? n * 30 : unit.startsWith("year") ? n * 365 : n;
  return addDays(from, days);
}

const FORM_WORD = /^(tab|tabs|tablets?|caps?|capsules?|ml|drops?|syrup|dose|doses|injection|sachets?)\W*$/i;

/** Drug name from the sentence before ("I will start Amoxicillin. One tablet twice a day."). */
function nameFromPrevious(prev: string): string | undefined {
  const verb = prev.match(/\b(?:start(?:ed|ing)?|give|giving|gave|prescribe[d]?|put\s+\w+\s+on|on)\s+([A-Za-z][A-Za-z-]{3,})/i);
  if (verb) return verb[1][0].toUpperCase() + verb[1].slice(1);
  return prev.match(/[A-Z][a-z]{3,}/g)?.at(-1);
}

function medicineOf(line: string, prev = ""): DraftMedicine | null {
  const found = medicineCore(line);
  if (found && FORM_WORD.test(found.name)) {
    const name = nameFromPrevious(prev);
    return name ? { ...found, name } : found;
  }
  return found;
}

function medicineCore(line: string): DraftMedicine | null {
  const hasPrefix = MED_PREFIX.test(line);
  const dose = line.match(DOSE);
  const freq = frequencyOf(line);
  if (!hasPrefix && !(dose && freq) && freq !== "until_finished") return null;
  const head = line.replace(/^[-*\d.)\s]+/, "");
  const cut = head.search(/\s\d|\b(OD|BD|TDS|QID|SOS)\b|\b(twice|thrice|once|daily|till|until|for)\b/i);
  let name = (cut > 0 ? head.slice(0, cut) : head).replace(/[,:]+$/, "").trim();
  if (!hasPrefix && /\s/.test(name)) {
    // Spoken sentence ("I will start Amoxicillin, 1 tablet, ..."): take the drug name after the verb, else the last capitalised word.
    const verb = head.match(/\b(?:start(?:ed|ing)?|give|giving|gave|prescribe[d]?|put\s+\w+\s+on)\s+([A-Z][A-Za-z-]+(?:\s[A-Z][A-Za-z-]+)?)/);
    const caps = name.match(/[A-Z][a-z]{3,}/g);
    name = verb?.[1] ?? caps?.at(-1) ?? name;
  }
  if (!name) return null;
  return { name, dose: dose ? `${dose[1]} ${dose[2]}` : undefined, frequency: freq, durationDays: durationOf(line) };
}

export function parseVisitText(text: string, today = localDay()): VisitDraft {
  const lines = text
    .split(/\n|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const draft: VisitDraft = { whatHappened: "", homeCare: [], medicines: [], vaccines: [] };
  const story: string[] = [];

  for (const [idx, line] of lines.entries()) {
    const kg = line.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilos?|kilograms?)\b/i);
    if (kg && /weigh|weight|wt/i.test(line)) draft.weightKg = Number(kg[1]);

    const next = line.match(/(recheck|review|follow.?up|come back|next visit)[^.\n]*?\b(?:in|after)\s+(\d+)\s*(day|week|month)s?/i);
    if (next) draft.nextVisitOn = futureDay(Number(next[2]), next[3].toLowerCase(), today);

    const med = medicineOf(line, lines[idx - 1] ?? "");
    if (med) {
      draft.medicines.push(med);
      continue;
    }
    if (VACCINE.test(line) && !/weigh/i.test(line)) {
      const known = line.match(/\b(rabies|dhpp|dhlpp|fvrcp|bordetella|leptospirosis|parvo(?:virus)?|distemper|felv)\b/i);
      const name =
        (known ? known[1][0].toUpperCase() + known[1].slice(1).toLowerCase() : "") ||
        line
          .split(/[,;]|\s(?:booster|next|due)\b/i)[0]
          .replace(/\b(given|gave|done|today|vaccination|vaccine)\b/gi, "")
          .replace(/\s+/g, " ")
          .trim() || line;
      const due = line.match(/(?:next|due|booster)[^.\n]*?\b(?:in|after)\s+(\d+)\s*(week|month|year)s?/i);
      draft.vaccines.push({ name, dueOn: due ? futureDay(Number(due[1]), due[2].toLowerCase(), today) : undefined });
      continue;
    }
    if (HOME.test(line)) {
      draft.homeCare.push(line.replace(/[.]+$/, ""));
      continue;
    }
    if (!kg && !next) story.push(line);
  }

  draft.whatHappened = story.join(" ");
  return draft;
}

/** Warnings, never blockers: real slips say "SOS" or "till finished". */
export function draftWarnings(d: VisitDraft, lastWeightKg?: number): string[] {
  const out: string[] = [];
  d.medicines.forEach((m) => {
    if (!m.name.trim()) out.push("A medicine has no name.");
    else {
      const gaps = [!m.dose && "dose", !m.frequency && "how often", !m.durationDays && m.frequency !== "SOS" && m.frequency !== "until_finished" && "duration"].filter(Boolean);
      if (gaps.length) out.push(`${m.name}: no ${gaps.join(", ")}. It will show as a plain instruction${m.frequency ? "" : ", not a reminder"}.`);
    }
  });
  if (d.weightKg && lastWeightKg && Math.abs(d.weightKg - lastWeightKg) / lastWeightKg > 0.3) {
    out.push(`Weight differs from last visit (${lastWeightKg} kg) by more than 30%.`);
  }
  if (!d.whatHappened.trim()) out.push("The owner summary is empty.");
  return out;
}
