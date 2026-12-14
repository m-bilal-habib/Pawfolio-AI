// Owner app type: Poetsen One (a rounded, friendly display face) for headings, Geist for everything else.
// Both are free under the SIL Open Font License and ship inside the app (@expo-google-fonts).
//
// Screens keep writing plain styles ({ fontSize: 24, fontWeight: '800' }). The Text and TextInput in
// components/BrandText.tsx pass those styles through brandFontOverride(), which picks the matching font file.
// Pure TypeScript (no React Native imports) so the rules can be unit-tested with node --test.

/** Font names as registered with expo-font. Each name is one file, so a weight never needs faking. */
export const GEIST = {
  400: 'Geist_400Regular',
  500: 'Geist_500Medium',
  600: 'Geist_600SemiBold',
  700: 'Geist_700Bold',
  800: 'Geist_800ExtraBold',
} as const;
export const HEADING_FONT = 'PoetsenOne_400Regular';

/** Extra-bold text at this size or larger is a heading and is set in Poetsen One. */
export const HEADING_MIN_SIZE = 18;

type Weight = string | number | null | undefined;

export type TypeStyle = { fontFamily?: string | null; fontWeight?: Weight; fontSize?: number | null };

/** 'bold' -> 700, '600' -> 600, anything unknown or missing -> 400. */
export function weightNumber(weight: Weight): number {
  if (weight == null || weight === 'normal') return 400;
  if (weight === 'bold') return 700;
  const n = typeof weight === 'number' ? weight : Number.parseInt(weight, 10);
  return Number.isFinite(n) && n >= 1 && n <= 1000 ? n : 400;
}

/** The font file for a weight and size. */
export function fontFamilyFor({ weight, size }: { weight?: Weight; size?: number | null }): string {
  const w = weightNumber(weight);
  if (w >= 800 && (size ?? 0) >= HEADING_MIN_SIZE) return HEADING_FONT;
  // Geist runs heavier than the system fonts the screens were tuned on, so 800 reads best as Geist Bold.
  if (w >= 900) return GEIST[800];
  if (w >= 700) return GEIST[700];
  if (w >= 600) return GEIST[600];
  if (w >= 500) return GEIST[500];
  return GEIST[400];
}

/**
 * What to add on top of a text's own style, or null to leave it alone. fontWeight is reset to 'normal' because
 * the chosen file already has the weight: asking for bold on top would make some phones draw a fake bold.
 *
 * own: the text's flattened style. inherited: the combined style of the text it sits inside, or null at the top.
 */
export function brandFontOverride(
  own: TypeStyle,
  inherited: TypeStyle | null,
  fontsReady: boolean,
): { fontFamily: string; fontWeight: 'normal' } | null {
  if (!fontsReady) return null; // fonts missing or still loading: system fonts with the original weights
  if (own.fontFamily || inherited?.fontFamily) return null; // a screen chose its own font
  // Text inside text with no weight or size of its own already inherits the parent's font.
  if (inherited && own.fontWeight == null && own.fontSize == null) return null;
  return {
    fontFamily: fontFamilyFor({ weight: own.fontWeight ?? inherited?.fontWeight, size: own.fontSize ?? inherited?.fontSize }),
    fontWeight: 'normal',
  };
}
