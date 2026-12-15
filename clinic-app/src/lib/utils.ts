import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Length the database keeps for a record's short detail (left(summary, 120) in save_visit / save_scribe_visit). */
export const DETAIL_LIMIT = 120;

/**
 * A record's short detail, ending on a whole word. Details stored at the limit were cut wherever the 120th character
 * fell (often mid-word): those end at the last full word with "…". Shorter ones, and ones ending a sentence, show as-is.
 */
export function excerpt(text: string | null | undefined, limit: number = DETAIL_LIMIT): string {
  const t = (text ?? "").trim();
  if (t.length < limit || /[.!?)]$/.test(t)) return t;
  const cut = t.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  const head = (space > limit * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:–—-]+$/, "");
  return `${head}…`;
}
