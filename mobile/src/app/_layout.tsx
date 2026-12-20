import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ColorValue } from 'react-native';
import { FontsProvider, useBrandFonts, useFontsReady } from '../components/BrandText';
import { DialogHost, ToastProvider } from '../feedback';
import { ProfileProvider } from '../profile';
import { DataProvider } from '../store';
import { ThemeProvider, useTheme } from '../theme';
import { brandFontOverride } from '../typography';

// Keep the splash screen up while the brand fonts load (no-op on web).
SplashScreen.preventAutoHideAsync().catch(() => {});

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName, focusedName: IconName) {
  return ({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) => (
    <Ionicons name={focused ? focusedName : name} size={size} color={color as string} />
  );
}

/** On a computer screen the app is shown as a centred "phone" column, on a phone it fills the screen. */
function Frame({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width > 640;
  return (
    <View style={[styles.outer, { backgroundColor: wide ? colors.bgSoft : colors.bg }]}>
      <View
        style={[
          styles.inner,
          { backgroundColor: colors.bg },
          wide && { maxWidth: 520, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, alignItems: 'center' },
  inner: { flex: 1, width: '100%' },
});

// Hidden from the tab bar but still reachable by link (href: null would also remove the route)
const hiddenTab = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } };

function AppTabs() {
  const { colors } = useTheme();
  const tabLabelFont = brandFontOverride({ fontWeight: '700', fontSize: 11 }, null, useFontsReady()) ?? { fontWeight: '700' as const };
  // Room for icon + label above the phone's home indicator, so labels are never cut off.
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8);
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tanInk,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 64 + bottom, paddingTop: 4, paddingBottom: bottom },
        // The label never shrinks: a squeezed label box cut the words off at the bottom.
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, marginTop: 2, flexShrink: 0, ...tabLabelFont },
        tabBarAllowFontScaling: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: tabIcon('home-outline', 'home') }} />
      <Tabs.Screen name="schedule" options={{ title: 'Schedule', tabBarIcon: tabIcon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="visits" options={{ title: 'Visits', tabBarIcon: tabIcon('medkit-outline', 'medkit') }} />
      <Tabs.Screen name="timeline" options={{ title: 'Timeline', tabBarIcon: tabIcon('time-outline', 'time') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: tabIcon('grid-outline', 'grid') }} />
      {/* Not tabs: these open from other screens */}
      <Tabs.Screen name="profile" options={hiddenTab} />
      <Tabs.Screen name="assistant" options={hiddenTab} />
    </Tabs>
  );
}

export default function RootLayout() {
  const fonts = useBrandFonts();
  useEffect(() => {
    if (fonts.settled) SplashScreen.hideAsync().catch(() => {});
  }, [fonts.settled]);
  if (!fonts.settled) return null; // at most a few seconds: after that the app starts with system fonts

  return (
    <FontsProvider ready={fonts.ready}>
      <ThemeProvider>
        <ToastProvider>
          <ProfileProvider>
            <DataProvider>
              <Frame>
                <AppTabs />
              </Frame>
              <DialogHost />
            </DataProvider>
          </ProfileProvider>
        </ToastProvider>
      </ThemeProvider>
    </FontsProvider>
  );
}
