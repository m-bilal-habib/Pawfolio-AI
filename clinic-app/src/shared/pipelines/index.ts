import type { ScribeSoapDraft } from "../scribe";
import { planFollowUp } from "./followup";
import { planMedicine } from "./medicines";
import { planVaccines } from "./vaccines";
import type { BuiltPlan, PlanContext, PlanWarning, PlannedMedicine } from "./types";

export * from "./types";
export { planFollowUp, isConditionalFollowUp } from "./followup";
export { planMedicine } from "./medicines";
export { planVaccines } from "./vaccines";

/** Splits model text into short care lines. */
const lines = (s: string, max = 8) =>
  s
    .split(/\n|(?<=[.!?۔؟])\s+/)
    .map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((l) => l.length > 1)
    .slice(0, max);

/** A plain-English care line computed from the saved schedule, so it always matches what the reminders will do. */
function careLine(m: PlannedMedicine): string | null {
  if (m.rule.kind === "scheduled") {
    const per = m.rule.times.length;
    const d = m.rule.durationDays;
    return `Give ${m.name}${m.dose ? ` (${m.dose})` : ""} ${per === 1 ? "once" : `${per} times`} a day${d ? ` for ${d} days` : ""}.`;
  }
  if (m.rule.kind === "as_needed") return `Give ${m.name} only when needed.`;
  return null;
}

/**
 * The whole pipeline run: reviewed draft in, planned writes and warnings out. Pure and deterministic,
 * so the preview shows exactly what Save will do and tests can pin it down.
 */
export function buildScribePlan(draft: ScribeSoapDraft, ctx: PlanContext): BuiltPlan {
  const warnings: PlanWarning[] = [];
  const a = draft.extracted_actions;

  const medicines: PlannedMedicine[] = [];
  const active = (ctx.activeMedicines ?? []).map((n) => n.trim().toLowerCase());
  for (const m of a.medications) {
    const r = planMedicine(m, ctx.visitDate);
    if (!r) continue;
    // A medicine with no new schedule that the pet is already on is a continued course, not a new item.
    if (r.med.rule.kind === "instruction" && active.includes(r.med.name.toLowerCase())) {
      warnings.push({ level: "info", text: `${r.med.name} is already an active medicine for this pet, so it was not added again. Its existing schedule continues.` });
      continue;
    }
    medicines.push(r.med);
    warnings.push(...r.warnings);
  }

  const vax = planVaccines(a.vaccinations, ctx.visitDate);
  warnings.push(...vax.warnings);

  const fu = planFollowUp(a.follow_up, ctx.visitDate);
  warnings.push(...fu.warnings);

  const weight = draft.patient_detection.weight_kg;
  if (weight && ctx.lastWeightKg && Math.abs(weight - ctx.lastWeightKg) / ctx.lastWeightKg > 0.3) {
    warnings.push({ level: "warn", text: `Weight ${weight} kg differs from the last record (${ctx.lastWeightKg} kg) by more than 30%.` });
  }
  if (!draft.visit_summary.what_happened_en.trim()) warnings.push({ level: "warn", text: "The owner summary is empty. The owner will see no explanation of the visit." });

  const tests = a.tests_ordered.filter((t) => t.name.trim()).map((t) => ({ name: t.name.trim(), notes: t.notes?.trim() || undefined }));

  const computedCare = medicines.map(careLine).filter((l): l is string => !!l);
  const modelCare = lines(draft.visit_summary.home_care_en).filter((l) => !medicines.some((m) => l.toLowerCase().includes(m.name.toLowerCase())));

  return {
    plan: {
      purpose: draft.visit_summary.purpose_one_liner.trim(),
      weight_kg: weight,
      medicines,
      vaccines: vax.vaccines,
      tests,
      test_names: tests.map((t) => t.name),
      allergies_add: (ctx.allergiesToAdd ?? []).map((s) => s.trim()).filter(Boolean),
      follow_up_on: fu.on,
      follow_up_reason: fu.reason,
      summary: {
        en: draft.visit_summary.what_happened_en.trim(),
        ur: draft.visit_summary.what_happened_ur.trim(),
        home_care_en: [...computedCare, ...modelCare],
        home_care_ur: lines(draft.visit_summary.home_care_ur),
      },
      soap: draft.soap,
      transcript: draft.transcript,
    },
    warnings,
  };
}
