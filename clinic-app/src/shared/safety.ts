import type { ScribeSoapDraft } from "./scribe";

/**
 * Deterministic drug-allergy cross-check for the review screen. Code rules, not AI.
 * It only raises a warning for the vet to look at; it never changes or blocks anything.
 */
const CLASSES: { allergy: RegExp; drug: RegExp; label: string }[] = [
  {
    label: "penicillin",
    allergy: /penicillin|amoxicillin|beta.?lactam/i,
    drug: /cillin|amox|clavamox|augmentin|synulox|penicillin|cephal|cefa|cefo|cefpo|ceftri|convenia/i,
  },
  {
    label: "sulfonamide",
    allergy: /sulfa|sulph|sulfonamide/i,
    drug: /sulfa|sulph|trimethoprim|tribrissen|bactrim|septra/i,
  },
  {
    label: "NSAID",
    allergy: /nsaid|meloxicam|carprofen|aspirin|anti.?inflammator/i,
    drug: /meloxicam|metacam|carprofen|rimadyl|firocoxib|previcox|robenacoxib|onsior|aspirin|ketoprofen/i,
  },
  {
    label: "fluoroquinolone",
    allergy: /quinolone|enrofloxacin|baytril|marbofloxacin/i,
    drug: /floxacin|baytril|zeniquin/i,
  },
];

export interface SafetyAlert {
  drug: string;
  allergy: string;
  message: string;
}

export function drugAllergyAlerts(draft: ScribeSoapDraft, knownAllergies: string[] = []): SafetyAlert[] {
  const allergyText = [
    ...draft.extracted_actions.allergies_or_alerts,
    ...knownAllergies,
    // The SOAP subjective often carries "allergic to ..." even when the alert list is empty.
    ...(draft.soap.subjective.match(/[^.]*allerg[^.]*/gi) ?? []),
    ...draft.transcript.map((t) => t.text).filter((t) => /allerg/i.test(t)),
  ].join(" ");
  if (!allergyText.trim()) return [];

  const alerts: SafetyAlert[] = [];
  for (const m of draft.extracted_actions.medications) {
    for (const c of CLASSES) {
      if (c.allergy.test(allergyText) && c.drug.test(m.name)) {
        alerts.push({
          drug: m.name,
          allergy: c.label,
          message: `${m.name} may belong to the ${c.label} family, and a ${c.label} allergy was mentioned. Please confirm before saving.`,
        });
      }
    }
  }
  return alerts;
}
