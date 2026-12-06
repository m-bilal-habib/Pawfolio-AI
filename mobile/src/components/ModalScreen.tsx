import { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

// Wraps a full-screen pop-up screen (Profile, Paw assistant).
//
// Why this exists: on iPhone a full-screen pop-up draws UNDER the status bar
// (clock / battery). We give the pop-up its own safe-area reader and push the
// content down by the status-bar height, so the back button and the pet name
// never sit on top of the clock. If the phone ever reports "0" by mistake,
// we fall back to the normal iPhone status-bar height.
const IPHONE_STATUS_BAR_FALLBACK = 47;

function Inner({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const top = Platform.OS === 'ios' && insets.top < 20 ? IPHONE_STATUS_BAR_FALLBACK : insets.top;
  return <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: top, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{children}</View>;
}

export function ModalScreen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <Inner>{children}</Inner>
    </SafeAreaProvider>
  );
}
