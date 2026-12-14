// Right-to-left text for the report PDF: splits a line into runs in the order they are seen (Unicode bidi
// algorithm via bidi-js), with brackets mirrored inside Urdu. Part of the shared report kit (see rules.ts).
import bidiFactory from "bidi-js";

const bidi = bidiFactory();

export const ARABIC_SCRIPT = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
export const hasArabic = (s: string) => ARABIC_SCRIPT.test(s);

/** "rtl" when the first letter is Urdu/Arabic, else "ltr". */
export function baseDirection(s: string): "ltr" | "rtl" {
  for (const ch of s) {
    if (ARABIC_SCRIPT.test(ch)) return "rtl";
    if (/\p{L}/u.test(ch)) return "ltr";
  }
  return "ltr";
}

export interface BidiRun {
  /** The run's characters in reading (logical) order, brackets already mirrored for right-to-left runs. */
  text: string;
  /** Index of the run's first character in the line. */
  start: number;
  rtl: boolean;
}

/** The runs of one line in visual order, left to right. A right-to-left run is still in logical order: the shaper reverses it. */
export function visualRuns(line: string, base: "ltr" | "rtl"): BidiRun[] {
  if (!line) return [];
  const embedding = bidi.getEmbeddingLevels(line, base);
  const levels = embedding.levels;
  const runs: { level: number; start: number; end: number }[] = [];
  for (let i = 0; i < line.length; i++) {
    const last = runs[runs.length - 1];
    if (last && last.level === levels[i]) last.end = i + 1;
    else runs.push({ level: levels[i], start: i, end: i + 1 });
  }
  // Rule L2: from the highest level down, reverse every sequence of runs at that level or higher.
  let order = runs.slice();
  const max = Math.max(...runs.map((r) => r.level));
  const min = Math.min(...runs.map((r) => r.level));
  for (let lv = max; lv >= Math.max(1, min); lv--) {
    const out: typeof runs = [];
    let i = 0;
    while (i < order.length) {
      if (order[i].level >= lv) {
        let j = i;
        while (j < order.length && order[j].level >= lv) j++;
        out.push(...order.slice(i, j).reverse());
        i = j;
      } else out.push(order[i++]);
    }
    order = out;
  }
  const mirrored = bidi.getMirroredCharactersMap(line, levels);
  return order.map((r) => {
    let text = "";
    for (let i = r.start; i < r.end; i++) text += mirrored.get(i) ?? line[i];
    return { text, start: r.start, rtl: r.level % 2 === 1 };
  });
}
