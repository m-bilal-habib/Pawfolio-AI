// Code 128 (code set B) for the visit reference printed on the report. Pure: returns bar and space widths in
// modules, which the PDF and HTML renderers draw as rectangles. Part of the shared report kit (see rules.ts).

// Patterns for values 0-106 (bar, space, bar, space, bar, space widths). 106 is STOP (7 elements).
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];
const START_B = 104;
const STOP = 106;

/** Printable ASCII only (space to "~"); anything else is left out. */
export function code128Text(text: string): string {
  return [...String(text ?? "")].filter((c) => c >= " " && c <= "~").join("");
}

/** Symbol values: start B, the data, the modulo-103 check value, stop. */
export function code128Values(text: string): number[] {
  const data = [...code128Text(text)].map((c) => c.charCodeAt(0) - 32);
  const check = data.reduce((sum, v, i) => sum + v * (i + 1), START_B) % 103;
  return [START_B, ...data, check, STOP];
}

/**
 * Widths of alternating bars and spaces (starting with a bar), in modules. The quiet zones on either side are not
 * included: the renderer leaves its own margin. Empty text gives an empty list.
 */
export function code128Widths(text: string): number[] {
  if (!code128Text(text)) return [];
  return code128Values(text).flatMap((v) => [...PATTERNS[v]].map(Number));
}

/** Bars as [x, width] in modules, for drawing. */
export function code128Bars(text: string): { x: number; w: number }[] {
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  code128Widths(text).forEach((w, i) => {
    if (i % 2 === 0) bars.push({ x, w });
    x += w;
  });
  return bars;
}

/** Total width in modules. */
export function code128Length(text: string): number {
  return code128Widths(text).reduce((a, b) => a + b, 0);
}
