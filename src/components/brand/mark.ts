// The Pawfolio AI logo: an "ex libris" bookplate (a label with notched corners) holding a paw print and a sprig of two
// leaves, as if each pet's history were a treasured book. This file is the one source of the shapes: the website and
// clinic components draw from it (the clinic copy is checked against it by tests/unit/brand-mark.test.mjs) and
// scripts/build-brand-assets.mjs turns it into every favicon and app icon. Pure data, no React.

export const BRAND_COLORS = {
  ivory: "#F7F4EA",
  cream: "#FFF9F2",
  ink: "#49372D",
  sage: "#536B55",
  terracotta: "#D99578",
  espresso: "#2A211C",
} as const;

/** All shapes are drawn on a 64 x 64 grid. */
export const MARK_VIEWBOX = "0 0 64 64";

/** The plate: a rectangle whose four corners are notched inwards, like a printed bookplate. */
export const PLATE_PATH = "M9 2H55A7 7 0 0 0 62 9V55A7 7 0 0 0 55 62H9A7 7 0 0 0 2 55V9A7 7 0 0 0 9 2Z";

/** A thin inner rule that follows the notches, shown only where the mark is large enough (32 px and up). */
export const PLATE_RULE_PATH = "M13 7H51A12.1 12.1 0 0 0 57 13V51A12.1 12.1 0 0 0 51 57H13A12.1 12.1 0 0 0 7 51V13A12.1 12.1 0 0 0 13 7Z";

/** The paw, drawn on its own 20 x 20 grid and placed on the plate with PAW_TRANSFORM. Slightly uneven, like a real print. */
export const PAW_PAD_PATH =
  "M10 9.2c2.6 0 5 3 5 5.3 0 1.7-1.3 2.6-2.9 2.6-.9 0-1.4-.4-2.1-.4s-1.2.4-2.1.4C6.3 17.1 5 16.2 5 14.5c0-2.3 2.4-5.3 5-5.3z";
export const PAW_TOES = [
  { cx: 3.6, cy: 8.5, rx: 1.7, ry: 2.2, rotate: -20 },
  { cx: 7.3, cy: 4.7, rx: 1.8, ry: 2.3, rotate: -6 },
  { cx: 12.8, cy: 4.5, rx: 1.8, ry: 2.3, rotate: 8 },
  { cx: 16.4, cy: 8.7, rx: 1.7, ry: 2.1, rotate: 22 },
] as const;
export const PAW_TRANSFORM = "translate(14 9) scale(1.8)";

/** Two leaves meeting at the foot of the plate. */
export const LEAF_PATHS = [
  "M32 55c-4-.6-6.6-3-7.3-6.4 4 .1 6.6 2.7 7.3 6.4z",
  "M32 55c4-.6 6.6-3 7.3-6.4-4 .1-6.6 2.7-7.3 6.4z",
] as const;

export type MarkOptions = {
  /** Draw the thin inner rule (for 32 px and larger). */
  rule?: boolean;
  /** Fill a square background behind the plate, for app icons that cannot be transparent. */
  background?: string;
  /** How much of the canvas the plate covers when a background is drawn (0..1). */
  scale?: number;
  /** One colour for everything (Android's monochrome icon); the paper becomes see-through. */
  mono?: string;
};

const toe = (t: (typeof PAW_TOES)[number], fill: string) =>
  `<ellipse cx="${t.cx}" cy="${t.cy}" rx="${t.rx}" ry="${t.ry}" transform="rotate(${t.rotate} ${t.cx} ${t.cy})" fill="${fill}"/>`;

/** The mark's inner SVG markup (no <svg> wrapper) on the 64 x 64 grid. */
export function markBody({ rule = false, mono }: Pick<MarkOptions, "rule" | "mono"> = {}): string {
  const ink = mono ?? BRAND_COLORS.ink;
  const leaf = mono ?? BRAND_COLORS.sage;
  const paper = mono ? "none" : BRAND_COLORS.cream;
  return [
    `<path d="${PLATE_PATH}" fill="${paper}" stroke="${ink}" stroke-width="3"/>`,
    rule ? `<path d="${PLATE_RULE_PATH}" fill="none" stroke="${ink}" stroke-width="1.2"/>` : "",
    `<g transform="${PAW_TRANSFORM}"><path d="${PAW_PAD_PATH}" fill="${ink}"/>${PAW_TOES.map((t) => toe(t, ink)).join("")}</g>`,
    LEAF_PATHS.map((d) => `<path d="${d}" fill="${leaf}"/>`).join(""),
  ].join("");
}

/** A complete standalone SVG document of the mark. */
export function markSvg(options: MarkOptions = {}): string {
  const { background, scale = 0.78 } = options;
  const body = markBody(options);
  if (!background) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}">${body}</svg>`;
  }
  const offset = (64 - 64 * scale) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}"><rect width="64" height="64" fill="${background}"/>` +
    `<g transform="translate(${round(offset)} ${round(offset)}) scale(${scale})">${body}</g></svg>`
  );
}

const round = (n: number) => Math.round(n * 1000) / 1000;
