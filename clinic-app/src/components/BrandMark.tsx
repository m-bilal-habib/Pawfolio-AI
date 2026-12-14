// The Pawfolio AI logo: an "ex libris" bookplate holding a paw print and two leaves. The shapes are a copy of
// src/components/brand/mark.ts (the website's source of truth); tests/unit/brand-mark.test.mjs fails if they drift.

const INK = "#49372D";
const CREAM = "#FFF9F2";
const SAGE = "#536B55";

export const PLATE_PATH = "M9 2H55A7 7 0 0 0 62 9V55A7 7 0 0 0 55 62H9A7 7 0 0 0 2 55V9A7 7 0 0 0 9 2Z";
export const PLATE_RULE_PATH = "M13 7H51A12.1 12.1 0 0 0 57 13V51A12.1 12.1 0 0 0 51 57H13A12.1 12.1 0 0 0 7 51V13A12.1 12.1 0 0 0 13 7Z";
export const PAW_PAD_PATH =
  "M10 9.2c2.6 0 5 3 5 5.3 0 1.7-1.3 2.6-2.9 2.6-.9 0-1.4-.4-2.1-.4s-1.2.4-2.1.4C6.3 17.1 5 16.2 5 14.5c0-2.3 2.4-5.3 5-5.3z";
export const PAW_TOES = [
  { cx: 3.6, cy: 8.5, rx: 1.7, ry: 2.2, rotate: -20 },
  { cx: 7.3, cy: 4.7, rx: 1.8, ry: 2.3, rotate: -6 },
  { cx: 12.8, cy: 4.5, rx: 1.8, ry: 2.3, rotate: 8 },
  { cx: 16.4, cy: 8.7, rx: 1.7, ry: 2.1, rotate: 22 },
] as const;
export const PAW_TRANSFORM = "translate(14 9) scale(1.8)";
export const LEAF_PATHS = [
  "M32 55c-4-.6-6.6-3-7.3-6.4 4 .1 6.6 2.7 7.3 6.4z",
  "M32 55c4-.6 6.6-3 7.3-6.4-4 .1-6.6 2.7-7.3 6.4z",
] as const;

/** The bookplate mark. Decorative unless a title is given (then it is announced as an image with that name). */
export function BrandMark({ className = "", rule = true, title }: { className?: string; rule?: boolean; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path d={PLATE_PATH} fill={CREAM} stroke={INK} strokeWidth={3} />
      {rule && <path d={PLATE_RULE_PATH} fill="none" stroke={INK} strokeWidth={1.2} />}
      <g transform={PAW_TRANSFORM} fill={INK}>
        <path d={PAW_PAD_PATH} />
        {PAW_TOES.map((t) => (
          <ellipse key={t.cx} cx={t.cx} cy={t.cy} rx={t.rx} ry={t.ry} transform={`rotate(${t.rotate} ${t.cx} ${t.cy})`} />
        ))}
      </g>
      {LEAF_PATHS.map((d) => (
        <path key={d} d={d} fill={SAGE} />
      ))}
    </svg>
  );
}

/** Mark plus the "Pawfolio" wordmark in the brand serif. */
export function BrandLockup({ className = "", tone = "ink", label = "AI" }: { className?: string; tone?: "ink" | "light"; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <BrandMark className="size-9 flex-none -rotate-3" />
      <span className={`font-serif text-[23px] leading-none font-bold tracking-[-.01em] ${tone === "light" ? "text-white" : "text-[#49372D]"}`}>
        Pawfolio
        {label && (
          <span className={`ml-1.5 align-[.3em] font-sans text-[10.5px] font-bold tracking-[.14em] ${tone === "light" ? "text-[#F3C9B4]" : "text-[#A65A3C]"}`}>
            {label}
          </span>
        )}
      </span>
    </span>
  );
}
