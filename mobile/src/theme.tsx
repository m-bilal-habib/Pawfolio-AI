import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, StatusBar, useColorScheme } from 'react-native';

// =====================================================================
//  Pawfolio THEME: Light (warm cream), Dark (cozy brown) or System.
//  Every screen reads its colours from here, so changing the theme
//  changes the whole app at once.
// =====================================================================

export type ThemeMode = 'light' | 'dark' | 'system';

export type Palette = {
  bg: string; // main background
  bgSoft: string; // secondary background
  card: string; // cards
  text: string; // normal text + icons
  primary: string; // main buttons / selected items
  onPrimary: string; // text + icons that sit ON a primary button
  primaryEdge: string; // darker bottom edge of primary buttons
  tan: string; // decorative fills and borders only (too light for text)
  tanInk: string; // tan for words and icons: readable on cards and the page (WCAG AA)
  caramel: string;
  sage: string;
  terracotta: string;
  muted: string; // softer text
  line: string; // thin borders
  sageSoft: string;
  sageDark: string;
  terracottaSoft: string;
  amberSoft: string; // "overdue / date passed" tag background
  amberInk: string; // text on amberSoft (WCAG AA)
  terracottaDark: string;
  dangerBg: string;
  backdrop: string; // dark layer behind popups
  backdropSoft: string;
  onPrimarySoft: string;
  onPrimaryFaint: string;
  tileBorder: string;
  groundShadow: string;
  strike: string; // line through finished tasks
  doneText: string;
  doneMuted: string;
};

/** One spacing scale for every screen (padding, gaps, margins). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
/** Corner radii: small controls, buttons and inputs, cards. */
export const radius = { sm: 12, md: 16, lg: 24, pill: 999 } as const;
/** Smallest comfortable tap target (Apple HIG 44 pt, Material 48 dp). */
export const TAP = 44;

// ---------- Light = the warm creamy look you already have ----------
export const lightColors: Palette = {
  bg: '#E8D5BD',
  bgSoft: '#F3E8DA',
  card: '#FFF9F2',
  text: '#49372D',
  primary: '#49372D',
  onPrimary: '#FFFFFF',
  primaryEdge: '#2E221B',
  tan: '#B68B65',
  tanInk: '#76522F',
  caramel: '#D4A77E',
  sage: '#8FA58A',
  terracotta: '#D99578',
  muted: '#6A5243',
  line: '#E2D2BD',
  sageSoft: '#E3EADF',
  sageDark: '#4F6A4A',
  terracottaSoft: '#F7E2D8',
  amberSoft: '#FCEBCF',
  amberInk: '#7D4F07',
  terracottaDark: '#9A4F33',
  dangerBg: '#FFF6F2',
  backdrop: 'rgba(73, 55, 45, 0.36)',
  backdropSoft: 'rgba(73, 55, 45, 0.25)',
  onPrimarySoft: 'rgba(255,255,255,0.8)',
  onPrimaryFaint: 'rgba(255,255,255,0.18)',
  tileBorder: 'rgba(73,55,45,0.06)',
  groundShadow: 'rgba(73,55,45,0.16)',
  strike: '#3B2B22',
  doneText: '#6B584C',
  doneMuted: '#8C7A6E',
};

// ---------- Dark = warm chocolate brown (not cold grey/black) ----------
export const darkColors: Palette = {
  bg: '#1C1611',
  bgSoft: '#281F18',
  card: '#32281F',
  text: '#F4EADC',
  primary: '#D4A77E',
  onPrimary: '#2A1F17',
  primaryEdge: '#9C7650',
  tan: '#A68568',
  tanInk: '#C29D7B',
  caramel: '#D4A77E',
  sage: '#8FA58A',
  terracotta: '#E0A088',
  muted: '#B8A491',
  line: '#46382C',
  sageSoft: '#2E3B2D',
  sageDark: '#B2CCAB',
  terracottaSoft: '#4A2B20',
  amberSoft: '#3E2E14',
  amberInk: '#F3C46B',
  terracottaDark: '#F3B79F',
  dangerBg: '#3A241D',
  backdrop: 'rgba(0,0,0,0.6)',
  backdropSoft: 'rgba(0,0,0,0.45)',
  onPrimarySoft: 'rgba(42,31,23,0.75)',
  onPrimaryFaint: 'rgba(42,31,23,0.12)',
  tileBorder: 'rgba(255,255,255,0.08)',
  groundShadow: 'rgba(0,0,0,0.4)',
  strike: '#EADCCB',
  doneText: '#A89684',
  doneMuted: '#8D7A69',
};

type ThemeValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  isDark: boolean;
  colors: Palette;
  /** Pastel icon-tile colour: stays as is in Light, becomes a soft glass tint in Dark. */
  tile: (lightHex: string) => string;
};

const ThemeContext = createContext<ThemeValue>({
  mode: 'light',
  setMode: () => {},
  isDark: false,
  colors: lightColors,
  tile: (hex) => hex,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('light');
  const systemScheme = useColorScheme();

  // Also tell the phone which look we want, so pop-up alerts and the keyboard match.
  useEffect(() => {
    try {
      Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
    } catch {
      // older phones: ignore, the app colours still change
    }
  }, [mode]);

  const isDark = mode === 'system' ? systemScheme === 'dark' : mode === 'dark';

  const value = useMemo<ThemeValue>(
    () => ({
      mode,
      setMode,
      isDark,
      colors: isDark ? darkColors : lightColors,
      tile: (hex: string) => (isDark ? 'rgba(255,255,255,0.09)' : hex),
    }),
    [mode, isDark]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

/** Builds a screen's styles from the current colours (rebuilt only when the theme changes). */
export function useStyles<T>(make: (colors: Palette) => T): T {
  const { colors } = useTheme();
  return useMemo(() => make(colors), [make, colors]);
}
