import { Ionicons } from '@expo/vector-icons';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertButton, Animated, Easing, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './components/BrandText';
import { shadow } from './pawfolio';
import { Palette, useStyles, useTheme } from './theme';

// =====================================================================
//  showAlert(): works on the phone (native pop-up) AND on the web.
//  (React Native's own Alert does nothing in a web browser.)
//  useToast(): small message that slides in at the top ("Saved ✓").
// =====================================================================

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

let openDialog: ((d: DialogState) => void) | null = null;

export function showAlert(title: string, message?: string, buttons?: DialogButton[]) {
  const btns = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  if (Platform.OS !== 'web' || !openDialog) {
    Alert.alert(title, message, btns as AlertButton[]);
    return;
  }
  openDialog({ title, message, buttons: btns });
}

export function DialogHost() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [dialog, setDialog] = useState<DialogState>(null);

  useEffect(() => {
    openDialog = setDialog;
    return () => {
      openDialog = null;
    };
  }, []);

  if (!dialog) return null;
  const close = (b?: DialogButton) => {
    setDialog(null);
    b?.onPress?.();
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => setDialog(null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{dialog.title}</Text>
          {!!dialog.message && <Text style={styles.message}>{dialog.message}</Text>}
          <View style={styles.btnCol}>
            {dialog.buttons.map((b, i) => {
              const danger = b.style === 'destructive';
              const cancel = b.style === 'cancel';
              return (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => close(b)}
                  style={({ pressed }) => [
                    styles.btn,
                    cancel ? styles.btnCancel : danger ? styles.btnDanger : styles.btnPrimary,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      { color: cancel ? colors.text : danger ? colors.terracottaDark : colors.onPrimary },
                    ]}
                  >
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------
type ToastAction = { label: string; onPress: () => void };
type ToastFn = (message: string, action?: ToastAction) => void;
const ToastContext = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const slide = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Toasts sit below the screen header row (Back, Edit, bell) and above any Save button pinned at the bottom.
  // A toast without an action lets taps pass through to whatever is underneath.
  const insets = useSafeAreaInsets();
  const toastTop = insets.top + 76;

  const show = useCallback<ToastFn>(
    (message, action) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ message, action });
      slide.setValue(0);
      Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
      }, action ? 4800 : 2600);
    },
    [slide]
  );

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents={toast.action ? 'box-none' : 'none'}
          style={[
            styles.toastWrap,
            { top: toastTop, opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] },
          ]}
        >
          <View style={styles.toast}>
            <Ionicons name="paw" size={16} color={colors.caramel} />
            <Text style={styles.toastText} numberOfLines={2}>
              {toast.message}
            </Text>
            {toast.action && (
              <Pressable
                onPress={() => {
                  toast.action?.onPress();
                  setToast(null);
                }}
                hitSlop={8}
              >
                <Text style={styles.toastAction}>{toast.action.label}</Text>
              </Pressable>
            )}
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
    card: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.card,
      borderRadius: 26,
      padding: 22,
      borderWidth: 1.5,
      borderColor: colors.caramel,
      ...shadow,
    },
    title: { fontSize: 19, fontWeight: '800', color: colors.text },
    message: { fontSize: 15, fontWeight: '600', color: colors.muted, marginTop: 8, lineHeight: 21 },
    btnCol: { gap: 10, marginTop: 20 },
    btn: { borderRadius: 16, paddingVertical: 13, alignItems: 'center', borderWidth: 1 },
    btnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
    btnCancel: { backgroundColor: colors.bgSoft, borderColor: colors.line },
    btnDanger: { backgroundColor: colors.terracottaSoft, borderColor: colors.terracotta },
    btnText: { fontSize: 15.5, fontWeight: '800' },
    toastWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      paddingHorizontal: 16,
      zIndex: 999,
    },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.text === '#F4EADC' ? colors.card : '#3B2B22',
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 12,
      maxWidth: 440,
      borderWidth: 1,
      borderColor: colors.line,
      ...shadow,
      shadowOpacity: 0.25,
    },
    toastText: { color: '#FFF9F2', fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
    toastAction: { color: colors.caramel, fontSize: 14.5, fontWeight: '800' },
  });
