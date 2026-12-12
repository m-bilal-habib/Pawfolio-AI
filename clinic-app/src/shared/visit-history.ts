import type { Visit } from "./schemas";
import { visitDay } from "./visit-document";

export interface NumberedVisit {
  visit: Visit;
  /** Visit #1 is the pet's first completed visit. */
  number: number;
  day: string;
}

/**
 * The pet's completed visits in the order they happened, numbered #1, #2, ... Requests, cancellations and no-shows
 * are not visits. Same-day visits keep the order they were created in.
 */
export function visitSequence(visits: Visit[]): NumberedVisit[] {
  return visits
    .filter((v) => v.status === "done")
    .map((visit) => ({ visit, day: visitDay(visit) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.visit.createdAt.localeCompare(b.visit.createdAt))
    .map((x, i) => ({ ...x, number: i + 1 }));
}

/** The visit's number in the sequence, or undefined when it is not a completed visit. */
export function visitNumberOf(visits: Visit[], visitId: string): number | undefined {
  return visitSequence(visits).find((x) => x.visit.id === visitId)?.number;
}
