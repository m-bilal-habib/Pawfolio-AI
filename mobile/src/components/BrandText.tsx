import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, Geist_800ExtraBold } from '@expo-google-fonts/geist';
import { PoetsenOne_400Regular } from '@expo-google-fonts/poetsen-one';
import { useFonts } from 'expo-font';
import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { GEIST, HEADING_FONT, brandFontOverride, type TypeStyle } from '../typography';

// Drop-in Text and TextInput that set the brand fonts (rules in ../typography.ts). Screens import these instead of
// the react-native ones; until the fonts are ready (or if they fail to load) text falls back to the system fonts.

const FONT_FILES = {
  [GEIST[400]]: Geist_400Regular,
  [GEIST[500]]: Geist_500Medium,
  [GEIST[600]]: Geist_600SemiBold,
  [GEIST[700]]: Geist_700Bold,
  [GEIST[800]]: Geist_800ExtraBold,
  [HEADING_FONT]: PoetsenOne_400Regular,
};

/**
 * Loads the brand fonts. settled turns true once they load, fail, or take longer than timeoutMs (the app then
 * starts with system fonts and switches if they arrive later). ready is true only when they actually loaded.
 */
export function useBrandFonts(timeoutMs = 4000): { ready: boolean; settled: boolean } {
  const [loaded, error] = useFonts(FONT_FILES);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (loaded || error) return;
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(timer);
  }, [loaded, error, timeoutMs]);
  return { ready: loaded && !error, settled: loaded || !!error || timedOut };
}

const FontsReady = createContext(false);
const Inherited = createContext<TypeStyle | null>(null);

export function FontsProvider({ ready, children }: { ready: boolean; children: ReactNode }) {
  return <FontsReady.Provider value={ready}>{children}</FontsReady.Provider>;
}

export function useFontsReady(): boolean {
  return useContext(FontsReady);
}

function typeStyle(style: StyleProp<TextStyle>): TypeStyle {
  const flat = StyleSheet.flatten(style);
  return { fontFamily: flat?.fontFamily, fontWeight: flat?.fontWeight, fontSize: flat?.fontSize };
}

// ref is an ordinary prop (React 19), so it travels to the native component inside ...rest.
export function Text({ style, children, ...rest }: ComponentProps<typeof RNText>) {
  const ready = useContext(FontsReady);
  const inherited = useContext(Inherited);
  const own = typeStyle(style);
  const override = brandFontOverride(own, inherited, ready);
  const finalStyle = override ? [style, override] : style;
  if (typeof children === 'string' || typeof children === 'number' || children == null) {
    return <RNText style={finalStyle} {...rest}>{children}</RNText>;
  }
  // Text nested inside this one needs the combined style to pick its own font correctly.
  const combined: TypeStyle = {
    fontFamily: own.fontFamily ?? inherited?.fontFamily,
    fontWeight: own.fontWeight ?? inherited?.fontWeight,
    fontSize: own.fontSize ?? inherited?.fontSize,
  };
  return (
    <RNText style={finalStyle} {...rest}>
      <Inherited.Provider value={combined}>{children}</Inherited.Provider>
    </RNText>
  );
}

export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  const ready = useContext(FontsReady);
  const override = brandFontOverride(typeStyle(style), null, ready);
  return <RNTextInput style={override ? [style, override] : style} {...rest} />;
}
