// The app's copy of Noto Naskh Arabic, for the Urdu summary on visit reports (PDF and printable page).
import naskhUrl from "@expo-google-fonts/noto-naskh-arabic/400Regular/NotoNaskhArabic_400Regular.ttf?url";

export const URDU_FONT_URL: string = naskhUrl;

/** The font's absolute URL (the printable page is a separate document). */
export const urduFontHref = (): string => new URL(URDU_FONT_URL, window.location.href).href;
