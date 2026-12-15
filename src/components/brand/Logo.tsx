import { BRAND_COLORS, LEAF_PATHS, MARK_VIEWBOX, PAW_PAD_PATH, PAW_TOES, PAW_TRANSFORM, PLATE_PATH, PLATE_RULE_PATH } from "./mark";

/** The bookplate mark (see mark.ts). Decorative by default; pass a title when it stands alone as the logo. */
export function BrandMark({ className = "", rule = true, title }: { className?: string; rule?: boolean; title?: string }) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path d={PLATE_PATH} fill={BRAND_COLORS.cream} stroke={BRAND_COLORS.ink} strokeWidth={3} />
      {rule && <path d={PLATE_RULE_PATH} fill="none" stroke={BRAND_COLORS.ink} strokeWidth={1.2} />}
      <g transform={PAW_TRANSFORM} fill={BRAND_COLORS.ink}>
        <path d={PAW_PAD_PATH} />
        {PAW_TOES.map((t) => (
          <ellipse key={t.cx} cx={t.cx} cy={t.cy} rx={t.rx} ry={t.ry} transform={`rotate(${t.rotate} ${t.cx} ${t.cy})`} />
        ))}
      </g>
      {LEAF_PATHS.map((d) => (
        <path key={d} d={d} fill={BRAND_COLORS.sage} />
      ))}
    </svg>
  );
}

/**
 * The full "ex libris" bookplate: the plate shape enlarged with its label text, set in the site fonts. Decorative
 * (the wordmark beside it carries the name for screen readers).
 */
export function Bookplate({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 120" className={className} aria-hidden="true" focusable="false">
      <path
        d="M8 1.2H92A6.8 6.8 0 0 0 98.8 8V112A6.8 6.8 0 0 0 92 118.8H8A6.8 6.8 0 0 0 1.2 112V8A6.8 6.8 0 0 0 8 1.2Z"
        fill={BRAND_COLORS.cream}
        stroke={BRAND_COLORS.ink}
        strokeWidth={2.4}
      />
      <path
        d="M12 5H88A13 13 0 0 0 95 12V108A13 13 0 0 0 88 115H12A13 13 0 0 0 5 108V12A13 13 0 0 0 12 5Z"
        fill="none"
        stroke={BRAND_COLORS.ink}
        strokeWidth={1}
      />
      <text x="51" y="24" textAnchor="middle" fontSize="9" fontWeight="600" letterSpacing="2.4" fill={BRAND_COLORS.sage} style={{ fontFamily: "var(--font-geist), sans-serif" }}>
        EX LIBRIS
      </text>
      <path d="M37 30h26" stroke={BRAND_COLORS.terracotta} strokeWidth={1.2} />
      <g transform="translate(35 35) scale(1.5)" fill={BRAND_COLORS.ink}>
        <path d={PAW_PAD_PATH} />
        {PAW_TOES.map((t) => (
          <ellipse key={t.cx} cx={t.cx} cy={t.cy} rx={t.rx} ry={t.ry} transform={`rotate(${t.rotate} ${t.cx} ${t.cy})`} />
        ))}
      </g>
      <text x="50" y="86" textAnchor="middle" fontSize="20" fontWeight="600" fontStyle="italic" fill={BRAND_COLORS.ink} style={{ fontFamily: "var(--font-spectral), Georgia, serif" }}>
        Pawfolio
      </text>
      <g fill={BRAND_COLORS.sage}>
        <path d="M50 106c-6-.8-10-4.6-11-9.6 6 .2 10 4 11 9.6z" />
        <path d="M50 106c6-.8 10-4.6 11-9.6-6 .2-10 4-11 9.6z" />
      </g>
      <path d="M50 106v4" stroke={BRAND_COLORS.sage} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}
