// The visit report as a real PDF (A4). English text is selectable Helvetica; Urdu is shaped with the Noto Naskh
// Arabic font (joined letters, dots and marks placed by the font's own rules) and drawn right to left, so it never
// turns into "?". Part of the shared report kit (see rules.ts).
import {
  PDFDocument,
  StandardFonts,
  appendBezierCurve,
  closePath,
  concatTransformationMatrix,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setFillingRgbColor,
  type PDFFont,
  type PDFOperator,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import * as fontkitModule from "@pdf-lib/fontkit";
import { baseDirection, hasArabic, visualRuns } from "./bidi.ts";
import { reportNeedsUrduFont, type VisitReport } from "./model.ts";

// ------------------------------------------------------------------ fonts and text

// The package ships one default export at run time, while its typings declare named functions.
const fontkit = ((fontkitModule as unknown as { default?: typeof fontkitModule }).default ?? fontkitModule) as typeof fontkitModule;

type Command = { command: string; args: number[] };
type ShapedRun = { glyphs: { id: number; path: { commands: Command[] } }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] };
type ShapingFont = {
  unitsPerEm: number;
  hasGlyphForCodePoint(cp: number): boolean;
  layout(text: string, features?: unknown, script?: string, language?: string, direction?: string): ShapedRun;
};

const REPLACE: Record<string, string> = {
  "≥": ">=", "≤": "<=", "→": "->", "←": "<-", "↔": "<->", "✓": "", "✔": "", "✗": "x", "−": "-", "‑": "-", "‐": "-",
  " ": " ", " ": " ", " ": " ", " ": " ", "​": "", "‌": "", "‍": "", "‎": "", "‏": "",
  "\t": " ", "₨": "Rs", "μ": "µ", "″": "\"", "′": "'", "＃": "#",
};

class Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
  readonly italic: PDFFont;
  readonly urdu?: ShapingFont;
  private readonly latin: Set<number>;
  private readonly cache = new Map<string, number>();

  constructor(regular: PDFFont, bold: PDFFont, italic: PDFFont, urdu?: ShapingFont) {
    this.regular = regular;
    this.bold = bold;
    this.italic = italic;
    this.urdu = urdu;
    this.latin = new Set(regular.getCharacterSet());
  }

  /** Characters Helvetica cannot draw become close ASCII, or are left out (never "?"). Urdu is kept for the Urdu font. */
  clean(s: string): string {
    let out = "";
    for (const ch of String(s ?? "").normalize("NFC")) {
      const cp = ch.codePointAt(0) ?? 0;
      if (this.latin.has(cp) || ch === " ") out += ch;
      else if (REPLACE[ch] !== undefined) out += REPLACE[ch];
      else if (hasArabic(ch) && this.urdu?.hasGlyphForCodePoint(cp)) out += ch;
      else {
        const plain = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
        if ([...plain].every((c) => this.latin.has(c.codePointAt(0) ?? 0))) out += plain;
      }
    }
    return out;
  }

  /** Which font draws a character: the Urdu font inside right-to-left runs (and for Urdu anywhere), Helvetica otherwise. */
  usesUrdu(ch: string, rtl: boolean): boolean {
    const cp = ch.codePointAt(0) ?? 0;
    if (!this.urdu) return false;
    if (hasArabic(ch)) return true;
    return rtl && this.urdu.hasGlyphForCodePoint(cp) && !/[A-Za-z0-9]/.test(ch);
  }

  urduWidth(text: string, size: number, rtl: boolean): number {
    if (!this.urdu || !text) return 0;
    const key = `${rtl ? "r" : "l"}${size}|${text}`;
    let w = this.cache.get(key);
    if (w === undefined) {
      const run = this.urdu.layout(text, undefined, "arab", undefined, rtl ? "rtl" : "ltr");
      w = (run.positions.reduce((a, p) => a + p.xAdvance, 0) * size) / this.urdu.unitsPerEm;
      this.cache.set(key, w);
    }
    return w;
  }
}

/** A piece of a line drawn with one font, in visual order. */
type Piece = { text: string; font: "regular" | "bold" | "italic" | "urdu"; rtl: boolean; width: number };

interface Style {
  size: number;
  color: RGB;
  /** Characters before this index (in the paragraph) are bold: a "Label:" at the start of a line. */
  boldUntil?: number;
  /** Bold character ranges [start, end) in the paragraph. */
  boldRanges?: readonly (readonly [number, number])[];
  bold?: boolean;
  italic?: boolean;
}

const isBold = (st: Style, i: number) =>
  !!st.bold || (st.boldUntil !== undefined && i < st.boldUntil) || !!st.boldRanges?.some(([a, b]) => i >= a && i < b);

function pieces(f: Fonts, line: string, offset: number, st: Style, base: "ltr" | "rtl"): Piece[] {
  const out: Piece[] = [];
  for (const run of visualRuns(line, base)) {
    const chars = [...run.text];
    const parts: { text: string; font: Piece["font"] }[] = [];
    let index = run.start;
    for (const ch of chars) {
      const font: Piece["font"] = f.usesUrdu(ch, run.rtl)
        ? "urdu"
        : isBold(st, offset + index)
          ? "bold"
          : st.italic
            ? "italic"
            : "regular";
      const last = parts[parts.length - 1];
      if (last && last.font === font) last.text += ch;
      else parts.push({ text: ch, font });
      index += ch.length;
    }
    // Inside a right-to-left run the parts read right to left; Helvetica text there is reversed by hand
    // (the Urdu shaper reverses its own glyphs).
    const ordered = run.rtl ? parts.reverse() : parts;
    for (const p of ordered) {
      const text = run.rtl && p.font !== "urdu" ? [...p.text].reverse().join("") : p.text;
      const width = p.font === "urdu" ? f.urduWidth(text, st.size, run.rtl) : f[p.font].widthOfTextAtSize(text, st.size);
      out.push({ text, font: p.font, rtl: run.rtl, width });
    }
  }
  return out;
}

const widthOf = (ps: Piece[]) => ps.reduce((a, p) => a + p.width, 0);

/** Splits a paragraph into lines that fit the width (logical order, with each line's start offset). */
function wrap(f: Fonts, text: string, width: number, st: Style, base: "ltr" | "rtl"): { text: string; offset: number }[] {
  const lines: { text: string; offset: number }[] = [];
  const words = text.split(" ");
  let current = "";
  let start = 0;
  let pos = 0;
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && widthOf(pieces(f, candidate, start, st, base)) > width) {
      lines.push({ text: current, offset: start });
      start = pos;
      current = word;
    } else current = candidate;
    pos += word.length + 1;
    // A single word longer than the line is cut where it no longer fits.
    while (widthOf(pieces(f, current, start, st, base)) > width && [...current].length > 1) {
      let cut = [...current].length - 1;
      while (cut > 1 && widthOf(pieces(f, [...current].slice(0, cut).join(""), start, st, base)) > width) cut--;
      const head = [...current].slice(0, cut).join("");
      lines.push({ text: head, offset: start });
      start += head.length;
      current = current.slice(head.length);
    }
  }
  if (current || !lines.length) lines.push({ text: current, offset: start });
  return lines;
}

// ------------------------------------------------------------------ page layout

const W = 595.28;
const H = 841.89;
const M = 36;
const CW = W - 2 * M;
const BOTTOM = 46;

const NAVY = rgb(0.106, 0.2, 0.361);
const INK = rgb(0.13, 0.15, 0.2);
const MUTED = rgb(0.38, 0.42, 0.49);
const LINE = rgb(0.82, 0.85, 0.9);
const PANEL = rgb(0.94, 0.96, 0.985);
const RED = rgb(0.75, 0.16, 0.18);
const AMBER = rgb(0.6, 0.38, 0.05);
const WHITE = rgb(1, 1, 1);

class Writer {
  readonly doc: PDFDocument;
  readonly f: Fonts;
  page!: PDFPage;
  /** Distance from the top of the page. */
  y = M;
  readonly pages: PDFPage[] = [];
  private readonly glyphOps = new Map<number, PDFOperator[]>();

  constructor(doc: PDFDocument, f: Fonts) {
    this.doc = doc;
    this.f = f;
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.pages.push(this.page);
    this.y = this.pages.length === 1 ? M : M + 26;
  }

  /** Starts a new page when the next block (h points tall) does not fit. */
  ensure(h: number) {
    if (this.y + h > H - BOTTOM) this.newPage();
  }

  rect(x: number, top: number, w: number, h: number, color: RGB, border?: RGB) {
    this.page.drawRectangle({ x, y: H - top - h, width: w, height: h, color, borderColor: border, borderWidth: border ? 0.7 : 0 });
  }

  hline(x1: number, x2: number, top: number, thickness: number, color: RGB) {
    this.page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness, color });
  }

  /** One line of text whose baseline is at `top`. */
  line(text: string, x: number, top: number, st: Style, opts: { align?: "left" | "right" | "center"; width?: number; offset?: number; base?: "ltr" | "rtl" } = {}) {
    const clean = this.f.clean(text);
    if (!clean) return 0;
    const base = opts.base ?? baseDirection(clean);
    const ps = pieces(this.f, clean, opts.offset ?? 0, st, base);
    const total = widthOf(ps);
    const align = opts.align ?? (base === "rtl" ? "right" : "left");
    let cx = align === "left" ? x : align === "right" ? x + (opts.width ?? 0) - total : x + ((opts.width ?? 0) - total) / 2;
    for (const p of ps) {
      if (p.font === "urdu") this.urdu(p.text, cx, H - top, st.size, st.color, p.rtl);
      else this.page.drawText(p.text, { x: cx, y: H - top, size: st.size, font: this.f[p.font], color: st.color });
      cx += p.width;
    }
    return total;
  }

  /** A wrapped paragraph from `top` (first baseline at top + size). Returns the height used. */
  paragraph(text: string, x: number, width: number, st: Style, leading: number, opts: { align?: "left" | "right" | "center"; base?: "ltr" | "rtl"; paginate?: boolean } = {}) {
    const clean = this.f.clean(text);
    const base = opts.base ?? baseDirection(clean);
    const lines = wrap(this.f, clean, width, st, base);
    let used = 0;
    for (const l of lines) {
      if (opts.paginate) this.ensure(leading);
      this.line(l.text, x, this.y + st.size, st, { align: opts.align, width, offset: l.offset, base });
      this.y += leading;
      used += leading;
    }
    return used;
  }

  /** Height a paragraph will take. */
  measure(text: string, width: number, st: Style, leading: number) {
    const clean = this.f.clean(text);
    return wrap(this.f, clean, width, st, baseDirection(clean)).length * leading;
  }

  lines(text: string, width: number, st: Style) {
    const clean = this.f.clean(text);
    return wrap(this.f, clean, width, st, baseDirection(clean));
  }

  private urdu(text: string, x: number, baseline: number, size: number, color: RGB, rtl: boolean) {
    const font = this.f.urdu;
    if (!font) return;
    const run = font.layout(text, undefined, "arab", undefined, rtl ? "rtl" : "ltr");
    const k = size / font.unitsPerEm;
    const ops: PDFOperator[] = [pushGraphicsState(), setFillingRgbColor(color.red, color.green, color.blue), concatTransformationMatrix(k, 0, 0, k, x, baseline)];
    let pen = 0;
    run.glyphs.forEach((g, i) => {
      const p = run.positions[i];
      ops.push(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, 1, pen + p.xOffset, p.yOffset), ...this.glyph(g), popGraphicsState());
      pen += p.xAdvance;
    });
    ops.push(popGraphicsState());
    this.page.pushOperators(...ops);
  }

  /** The outline of one glyph, in font units (quadratic curves turned into cubic ones). */
  private glyph(g: ShapedRun["glyphs"][number]): PDFOperator[] {
    const hit = this.glyphOps.get(g.id);
    if (hit) return hit;
    const ops: PDFOperator[] = [];
    let cx = 0;
    let cy = 0;
    for (const c of g.path.commands) {
      const a = c.args;
      if (c.command === "moveTo") {
        ops.push(moveTo(a[0], a[1]));
        [cx, cy] = a;
      } else if (c.command === "lineTo") {
        ops.push(lineTo(a[0], a[1]));
        [cx, cy] = a;
      } else if (c.command === "quadraticCurveTo") {
        const [qx, qy, ex, ey] = a;
        ops.push(appendBezierCurve(cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey));
        [cx, cy] = [ex, ey];
      } else if (c.command === "bezierCurveTo") {
        ops.push(appendBezierCurve(a[0], a[1], a[2], a[3], a[4], a[5]));
        [cx, cy] = [a[4], a[5]];
      } else if (c.command === "closePath") ops.push(closePath());
    }
    if (ops.length) ops.push(fill());
    this.glyphOps.set(g.id, ops);
    return ops;
  }
}

// ------------------------------------------------------------------ the report

const S = {
  body: { size: 9, color: INK },
  small: { size: 8.4, color: MUTED },
  label: { size: 8.6, color: MUTED },
  value: { size: 9.2, color: INK, bold: true },
  sub: { size: 9.4, color: NAVY, bold: true },
  heading: { size: 10.4, color: NAVY, bold: true },
} satisfies Record<string, Style>;

function header(w: Writer, r: VisitReport) {
  const top = w.y;
  const right: [string, string][] = [];
  if (r.clinic.regNo) right.push(["PVMC Reg. # ", r.clinic.regNo]);
  if (r.clinic.clinicId) right.push(["Clinic ID: ", r.clinic.clinicId]);
  const rightWidth = Math.max(0, ...right.map(([l, v]) => w.f.bold.widthOfTextAtSize(l, 8.6) + w.f.regular.widthOfTextAtSize(w.f.clean(v), 8.6)));
  const nameRoom = CW - 32 - (rightWidth ? rightWidth + 24 : 0);
  let nameSize = 19;
  while (nameSize > 12 && w.f.bold.widthOfTextAtSize(w.f.clean(r.clinic.name.toUpperCase()), nameSize) > nameRoom) nameSize -= 0.5;
  const taglineLines = r.clinic.tagline ? w.lines(r.clinic.tagline, nameRoom, { size: 8.4, color: WHITE, italic: true }).slice(0, 2) : [];
  const h = 30 + nameSize * 0.6 + taglineLines.length * 11;
  w.rect(M, top, CW, h, NAVY);
  w.line(r.clinic.name.toUpperCase(), M + 16, top + 14 + nameSize * 0.75, { size: nameSize, color: WHITE, bold: true });
  taglineLines.forEach((l, i) => w.line(l.text, M + 16, top + 22 + nameSize * 0.75 + 10 + i * 11, { size: 8.4, color: rgb(0.86, 0.9, 0.96), italic: true }));
  right.forEach(([label, value], i) => {
    const text = `${label}${value}`;
    w.line(text, M + CW - 16 - rightWidth, top + 20 + i * 13, { size: 8.6, color: WHITE, boldUntil: label.length }, { align: "right", width: rightWidth });
  });
  w.y = top + h + 12;
}

function doctorBlock(w: Writer, r: VisitReport) {
  const d = r.doctor;
  if (!d) return;
  const top = w.y;
  const leftWidth = CW * 0.44;
  const rightX = M + CW * 0.46;
  const rightWidth = CW * 0.54;
  w.line(d.name, M, top + 11, { size: 12, color: NAVY, bold: true });
  let left = top + 15;
  for (const l of d.lines) {
    w.y = left;
    left += w.paragraph(l, M, leftWidth, { size: 8.6, color: INK }, 10.6);
  }
  let right = top;
  if (d.urduName) {
    w.line(d.urduName, rightX, top + 14, { size: 14, color: NAVY }, { align: "right", width: rightWidth, base: "rtl" });
    right = top + 22;
  }
  if (d.urduDetails) {
    w.y = right;
    right += w.paragraph(d.urduDetails, rightX, rightWidth, { size: 9.6, color: INK }, 15, { align: "right", base: "rtl" });
  }
  w.y = Math.max(left, right) + 4;
}

function contactLine(w: Writer, r: VisitReport) {
  const size = 8.4;
  const sep = "   |   ";
  const out: { text: string; bold: [number, number][] }[] = [];
  let line = "";
  let bold: [number, number][] = [];
  for (const c of r.clinic.contact) {
    const item = `${c.label}: ${w.f.clean(c.value)}`;
    const at = line ? line.length + sep.length : 0;
    if (line && w.f.regular.widthOfTextAtSize(`${line}${sep}${item}`, size) + 20 > CW) {
      out.push({ text: line, bold });
      line = item;
      bold = [[0, c.label.length + 1]];
    } else {
      bold.push([at, at + c.label.length + 1]);
      line = line ? `${line}${sep}${item}` : item;
    }
  }
  if (line) out.push({ text: line, bold });
  for (const l of out) {
    w.paragraph(l.text, M, CW, { size, color: INK, boldRanges: l.bold }, 12, { base: "ltr" });
  }
  w.y += 3;
  w.hline(M, M + CW, w.y, 1.6, NAVY);
  w.hline(M, M + CW, w.y + 2.6, 0.7, RED);
  w.y += 10;
}

function titleBand(w: Writer, r: VisitReport) {
  w.rect(M, w.y, CW, 24, PANEL, LINE);
  w.line(r.title.toUpperCase(), M, w.y + 15.5, { size: 11, color: NAVY, bold: true }, { align: "center", width: CW, base: "ltr" });
  w.y += 34;
}

function metaBox(w: Writer, r: VisitReport) {
  const top = w.y;
  const qrSize = 50;
  const qrBox = { x: M + CW - 12 - 60, w: 60 };
  const L = { label: M + 12, value: M + 92, width: 168 };
  const R = { label: M + 270, value: M + 334, width: qrBox.x - 8 - (M + 334) };
  const leading = 11.6;
  let y = top + 10;
  const rows = Math.max(r.patient.length, r.visit.length + 1);
  for (let i = 0; i < rows; i++) {
    const left = r.patient[i];
    const right = r.visit[i];
    const lLines = left ? w.lines(`: ${left.value}`, L.width, S.value) : [];
    const rLines = right ? w.lines(`: ${right.value}`, R.width, S.value) : [];
    const n = Math.max(1, lLines.length, rLines.length);
    if (left) {
      w.line(left.label, L.label, y + 9, S.label, { base: "ltr" });
      lLines.forEach((l, k) => w.line(k === 0 ? l.text : `  ${l.text}`, L.value, y + 9 + k * leading, S.value, { base: "ltr" }));
    }
    if (right) {
      w.line(right.label, R.label, y + 9, S.label, { base: "ltr" });
      rLines.forEach((l, k) => w.line(k === 0 ? l.text : `  ${l.text}`, R.value, y + 9 + k * leading, S.value, { base: "ltr" }));
    } else if (i === r.visit.length && r.barcode.length) {
      w.line("Ref Barcode", R.label, y + 9, S.label, { base: "ltr" });
      const total = r.barcode.reduce((a, b) => a + b, 0);
      const module = Math.min(1.1, (R.width - 6) / total);
      let x = R.value + 4;
      r.barcode.forEach((bw, k) => {
        if (k % 2 === 0) w.rect(x, y - 1, bw * module, 14, INK);
        x += bw * module;
      });
    }
    y += Math.max(n * leading, 14.5) + (i === r.visit.length ? 2 : 0);
  }
  const h = Math.max(y - top + 6, qrSize + 34);
  w.page.drawRectangle({ x: M, y: H - top - h, width: CW, height: h, borderColor: LINE, borderWidth: 0.8 });
  // QR "RECORD" box
  const boxTop = top + 8;
  w.rect(qrBox.x, boxTop, qrBox.w, qrSize + 24, WHITE, LINE);
  const n = r.qr.length;
  if (n) {
    const cell = qrSize / n;
    const ox = qrBox.x + (qrBox.w - qrSize) / 2;
    r.qr.forEach((row, ri) => row.forEach((dark, ci) => dark && w.rect(ox + ci * cell, boxTop + 5 + ri * cell, cell + 0.05, cell + 0.05, INK)));
  }
  w.line("RECORD", qrBox.x, boxTop + qrSize + 18, { size: 7.4, color: MUTED, bold: true }, { align: "center", width: qrBox.w, base: "ltr" });
  w.y = top + h + 8;

  if (r.allergies.length) {
    w.paragraph(`Allergies: ${r.allergies.join(", ")}`, M, CW, { size: 9.2, color: RED, boldUntil: 10 }, 12);
  }
  if (r.status) {
    w.paragraph(`${r.status}: a vet has not checked this record yet.`, M, CW, { size: 9, color: AMBER, boldUntil: r.status.length + 1 }, 12);
  }
  w.y += 4;
}

function heading(w: Writer, text: string) {
  w.ensure(42);
  w.y += 6;
  w.line(text.toUpperCase(), M, w.y + 10.5, S.heading, { base: "ltr" });
  w.hline(M, M + CW, w.y + 15, 1, NAVY);
  w.y += 21;
}

function subheading(w: Writer, text: string) {
  w.ensure(28);
  w.line(text, M, w.y + 9.5, S.sub, { base: "ltr" });
  w.y += 14;
}

function body(w: Writer, text: string, boldUntil?: number) {
  for (const para of text.split("\n").filter((p) => p.trim())) {
    w.paragraph(para, M, CW, { ...S.body, boldUntil }, 12, { paginate: true });
    boldUntil = undefined;
  }
  w.y += 3;
}

function assessment(w: Writer, r: VisitReport) {
  heading(w, "Clinical Assessment & Findings");
  subheading(w, "Reason for Visit");
  body(w, r.reason);
  subheading(w, "Examination & Diagnosis");
  body(w, r.examination);
  if (r.diagnosis) body(w, `Diagnosis: ${r.diagnosis}`, 10);
  if (r.plan) {
    subheading(w, "Treatment Plan");
    body(w, r.plan);
  }
  if (r.tests.length) body(w, `Tests ordered: ${r.tests.join(", ")}`, 14);
  if (r.vaccines.length) body(w, `Vaccines given: ${r.vaccines.map((v) => `${v.name} (${v.due})`).join("; ")}`, 15);
}

function treatment(w: Writer, r: VisitReport) {
  heading(w, "Prescribed Treatment & Care Plan");
  if (!r.treatment.length) {
    body(w, "No medicines were prescribed at this visit.");
  } else {
    const widths = [CW * 0.28, CW * 0.18, CW * 0.23, CW * 0.31];
    const pad = 6;
    const leading = 11.4;
    const head = () => {
      w.ensure(24 + 30);
      w.rect(M, w.y, CW, 22, NAVY);
      let x = M;
      r.treatmentHeader.forEach((t, i) => {
        w.line(t, x + pad, w.y + 14.5, { size: 8.8, color: WHITE, bold: true }, { base: "ltr" });
        x += widths[i];
      });
      w.y += 22;
    };
    head();
    for (const row of r.treatment) {
      const cells = row.map((c, i) => w.lines(c, widths[i] - 2 * pad, { size: 8.9, color: INK, bold: i === 0 }));
      const h = Math.max(...cells.map((c) => c.length)) * leading + 10;
      if (w.y + h > H - BOTTOM) {
        w.newPage();
        head();
      }
      w.page.drawRectangle({ x: M, y: H - w.y - h, width: CW, height: h, borderColor: LINE, borderWidth: 0.7 });
      let x = M;
      cells.forEach((lines, i) => {
        if (i > 0) w.page.drawLine({ start: { x, y: H - w.y }, end: { x, y: H - w.y - h }, thickness: 0.7, color: LINE });
        lines.forEach((l, k) => w.line(l.text, x + pad, w.y + 13 + k * leading, { size: 8.9, color: INK, bold: i === 0 }, { offset: l.offset }));
        x += widths[i];
      });
      w.y += h;
    }
    w.y += 8;
  }
  if (r.homeCare.length) {
    subheading(w, "Care at Home");
    for (const item of r.homeCare) {
      w.ensure(13);
      const top = w.y;
      w.line("•", M + 2, top + 9.3, S.body, { base: "ltr" });
      w.paragraph(item, M + 12, CW - 12, S.body, 12, { paginate: true });
    }
    w.y += 4;
  }
}

function urduPanel(w: Writer, r: VisitReport) {
  if (!r.urdu || !w.f.urdu) return;
  const inner = CW - 28;
  const st: Style = { size: 10.6, color: INK };
  const leading = 18.5;
  const pad = 8;
  const lines = r.urdu.paragraphs.flatMap((p) => w.lines(p, inner, st).map((l) => l.text));
  // The heading and at least two lines stay together; the rest may continue on the next page.
  w.ensure(6 + 34 + Math.min(2, lines.length) * leading + pad);
  w.y += 6;
  let first = true;
  let i = 0;
  while (i < lines.length || first) {
    const top = w.y;
    const head = first ? 34 : pad + 4;
    const fit = Math.max(1, Math.floor((H - BOTTOM - top - head - pad) / leading));
    const chunk = lines.slice(i, i + fit);
    w.rect(M, top, CW, head + chunk.length * leading + pad, PANEL, LINE);
    if (first) w.line(r.urdu.heading, M + 14, top + 22, { size: 12.5, color: NAVY }, { align: "right", width: inner, base: "rtl" });
    w.y = top + head;
    for (const l of chunk) {
      w.line(l, M + 14, w.y + 12, st, { align: "right", width: inner, base: "rtl" });
      w.y += leading;
    }
    w.y += pad;
    i += chunk.length;
    first = false;
    if (i < lines.length) w.newPage();
  }
  w.y += 6;
}

function footer(w: Writer, r: VisitReport) {
  const leftWidth = CW * 0.6;
  const noteLines = w.lines(`Follow-Up & Care Note: ${r.followUp}`, leftWidth, { ...S.body, boldUntil: 22 });
  const h = 14 + noteLines.length * 12 + 14 + 22;
  w.ensure(h);
  w.y += 4;
  w.hline(M, M + CW, w.y, 0.7, LINE);
  const top = w.y + 10;
  w.y = top;
  w.paragraph(`Follow-Up & Care Note: ${r.followUp}`, M, leftWidth, { ...S.body, color: INK, boldUntil: 22 }, 12.4);
  w.line(`Printed on: ${r.printedOn}  ·  Ref: ${r.ref}`, M, w.y + 9, { size: 8.4, color: MUTED }, { base: "ltr" });
  // Signature block
  const sx = M + CW - 170;
  w.hline(sx, M + CW, top + 4, 1, NAVY);
  if (r.signature.name) w.line(r.signature.name, sx, top + 18, { size: 10, color: NAVY, bold: true }, { align: "center", width: 170, base: "ltr" });
  w.y = top + (r.signature.name ? 22 : 8);
  w.paragraph(r.signature.label, sx, 170, { size: 8.6, color: MUTED }, 11, { align: "center" });
}

function pageChrome(w: Writer, r: VisitReport) {
  const n = w.pages.length;
  w.pages.forEach((page, i) => {
    w.page = page;
    if (i > 0) {
      w.line(`${r.clinic.name}  ·  ${r.patient[0]?.value ?? ""}  ·  Visit Ref ${r.ref}`, M, M + 10, { size: 8.2, color: MUTED }, { base: "ltr" });
      w.hline(M, M + CW, M + 16, 0.6, LINE);
    }
    w.line(`Page ${i + 1} of ${n}  ·  Ref ${r.ref}`, M, H - 26, { size: 7.4, color: MUTED }, { align: "center", width: CW, base: "ltr" });
  });
}

/**
 * Renders the report. Pass the Noto Naskh Arabic font file whenever reportNeedsUrduFont(report) is true; without it
 * the Urdu parts cannot be drawn and an error is thrown rather than printing broken text.
 */
export async function renderVisitReportPdf(report: VisitReport, opts: { urduFont?: Uint8Array | ArrayBuffer | null; now?: Date } = {}): Promise<Uint8Array> {
  if (reportNeedsUrduFont(report) && !opts.urduFont) throw new Error("The Urdu font is needed for this report.");
  const doc = await PDFDocument.create();
  const urdu = opts.urduFont ? (fontkit.create(opts.urduFont instanceof Uint8Array ? opts.urduFont : new Uint8Array(opts.urduFont)) as unknown as ShapingFont) : undefined;
  const f = new Fonts(
    await doc.embedFont(StandardFonts.Helvetica),
    await doc.embedFont(StandardFonts.HelveticaBold),
    await doc.embedFont(StandardFonts.HelveticaOblique),
    urdu,
  );
  const patient = report.patient[0]?.value ?? "";
  doc.setTitle(`${report.title}: ${patient} (${report.ref})`);
  doc.setAuthor(report.clinic.name);
  doc.setSubject(`Visit ${report.ref}`);
  doc.setCreator("Pawfolio");
  doc.setProducer("Pawfolio");
  const now = opts.now ?? new Date();
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  const w = new Writer(doc, f);
  header(w, report);
  doctorBlock(w, report);
  contactLine(w, report);
  titleBand(w, report);
  metaBox(w, report);
  assessment(w, report);
  treatment(w, report);
  urduPanel(w, report);
  footer(w, report);
  pageChrome(w, report);
  return doc.save();
}
