import { daysUntil } from "@/lib/dates";
import type { CareItem, HealthEntry, Pet, WeightPoint } from "../schemas";

export type AlertLevel = "danger" | "warn" | "info";
export interface ProfileAlert {
  id: string;
  level: AlertLevel;
  kind: "allergy" | "weight" | "vaccine" | "adherence" | "test" | "info";
  text: string;
}

export interface AlertInput {
  pet: Pet;
  weights: WeightPoint[];
  /** Vaccine entries, newest or oldest first, any order. */
  vaccines: HealthEntry[];
  care: CareItem[];
  /** Owner-reported doses in the last 7 days. */
  adherence?: { expected: number; given: number };
  tests?: { name: string; status: string; createdAt: string }[];
  today: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * What a vet should know in five seconds. Pure rules, so the same pet always gives the same alerts.
 * Danger is reserved for allergies. Everything else is a nudge, not an order.
 */
export function profileAlerts(i: AlertInput): ProfileAlert[] {
  const out: ProfileAlert[] = [];

  if (i.pet.allergies.length) {
    out.push({ id: "allergy", level: "danger", kind: "allergy", text: `Allergies: ${i.pet.allergies.join(", ")}` });
  } else if (!i.pet.allergiesReviewedAt) {
    out.push({ id: "allergy-unknown", level: "info", kind: "allergy", text: "Allergy status has not been recorded yet." });
  }
  if (i.pet.conditions?.length) {
    out.push({ id: "conditions", level: "info", kind: "info", text: `Chronic conditions: ${i.pet.conditions.join(", ")}` });
  }

  // Weight: compare the two most recent dates.
  const w = [...i.weights].sort((a, b) => a.date.localeCompare(b.date));
  if (w.length >= 2) {
    const last = w[w.length - 1];
    const prev = w[w.length - 2];
    const pct = ((last.kg - prev.kg) / prev.kg) * 100;
    const days = -daysUntil(prev.date, last.date);
    const dir = pct < 0 ? "dropped" : "rose";
    const detail = `${round1(prev.kg)} to ${round1(last.kg)} kg since ${prev.date}`;
    if (Math.abs(pct) >= 10) out.push({ id: "weight", level: "warn", kind: "weight", text: `Weight ${dir} ${round1(Math.abs(pct))}% (${detail})` });
    else if (Math.abs(pct) >= 5 && days <= 30) out.push({ id: "weight", level: "info", kind: "weight", text: `Weight ${dir} ${round1(Math.abs(pct))}% in ${days} days (${detail})` });
  }

  // Vaccines: the latest dose of each vaccine decides.
  const latest = new Map<string, HealthEntry>();
  for (const v of i.vaccines) {
    const k = v.title.trim().toLowerCase();
    const cur = latest.get(k);
    if (!cur || v.occurredOn > cur.occurredOn) latest.set(k, v);
  }
  for (const v of latest.values()) {
    if (!v.dueOn) continue;
    const left = daysUntil(v.dueOn, i.today);
    if (left < 0) out.push({ id: `vac-${v.title}`, level: "warn", kind: "vaccine", text: `${v.title} booster overdue by ${-left} day${-left === 1 ? "" : "s"}` });
    else if (left <= 30) out.push({ id: `vac-${v.title}`, level: "info", kind: "vaccine", text: `${v.title} due in ${left} day${left === 1 ? "" : "s"}` });
  }

  if (i.adherence && i.adherence.expected >= 4 && i.adherence.given / i.adherence.expected < 0.6) {
    out.push({ id: "adherence", level: "warn", kind: "adherence", text: `Only ${i.adherence.given} of ${i.adherence.expected} doses logged in the last 7 days (reported by the owner)` });
  }

  for (const t of i.tests ?? []) {
    const age = -daysUntil(t.createdAt.slice(0, 10), i.today);
    if (t.status === "ordered" && age >= 7) out.push({ id: `test-${t.name}`, level: "warn", kind: "test", text: `${t.name} ordered ${age} days ago, no result yet` });
  }

  const rank: Record<AlertLevel, number> = { danger: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

export interface MissingField {
  key: "breed" | "sex" | "birthDate" | "neutered" | "microchip" | "ownerPhone" | "ownerName";
  label: string;
}

/** What a vet could fill in with two clicks. Owner contact comes first because it unlocks the passport. */
export function missingFields(pet: Pet): MissingField[] {
  const m: MissingField[] = [];
  if (!pet.ownerPhone) m.push({ key: "ownerPhone", label: "Owner phone" });
  if (!pet.ownerName) m.push({ key: "ownerName", label: "Owner name" });
  if (!pet.breed) m.push({ key: "breed", label: "Breed" });
  if (!pet.sex) m.push({ key: "sex", label: "Sex" });
  if (pet.neutered === undefined) m.push({ key: "neutered", label: "Neutered?" });
  // An estimated date (from an old spoken age) is not a date of birth: ask for the exact one.
  if (!pet.birthDate || pet.dobIsApprox) m.push({ key: "birthDate", label: "Exact date of birth" });
  if (!pet.microchip) m.push({ key: "microchip", label: "Microchip" });
  return m;
}

export interface VaccineStatus {
  status: "overdue" | "due_soon" | "up_to_date" | "booked" | "none";
  /** The vaccine that decides the status, with days until (negative when overdue). */
  worst?: { title: string; days: number };
  /** An upcoming visit booked for a vaccination. */
  booked?: { on: string; reason?: string };
}

/** A visit reason that is a vaccination ("Vaccination", "Rabies booster", "2nd shot"). */
export const VACCINATION_REASON = /vaccin|booster|\bshot|rabies|dhpp|dapp|fvrcp|parvo|distemper|leptospir|\bjab/i;

/**
 * One word for the profile tile: the most urgent vaccine decides. A booked vaccination visit counts, so a pet with
 * no vaccine on record yet but a vaccination booked reads "Booked", not "None recorded".
 */
export function vaccineStatus(vaccines: HealthEntry[], today: string, nextVisit?: { on: string; reason?: string }): VaccineStatus {
  const booked = nextVisit && nextVisit.on >= today && VACCINATION_REASON.test(nextVisit.reason ?? "") ? nextVisit : undefined;
  const latest = new Map<string, HealthEntry>();
  for (const v of vaccines) {
    const k = v.title.trim().toLowerCase();
    const cur = latest.get(k);
    if (!cur || v.occurredOn > cur.occurredOn) latest.set(k, v);
  }
  const dated = [...latest.values()].filter((v) => v.dueOn).map((v) => ({ title: v.title, days: daysUntil(v.dueOn!, today) }));
  if (latest.size === 0) return booked ? { status: "booked", booked } : { status: "none" };
  if (dated.length === 0) return { status: "up_to_date", booked };
  const worst = dated.sort((a, b) => a.days - b.days)[0];
  if (worst.days < 0) return { status: "overdue", worst, booked };
  if (worst.days <= 30) return { status: "due_soon", worst, booked };
  return { status: "up_to_date", worst, booked };
}
