import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './BrandText';
import { shadow } from '../pawfolio';
import { Palette, useStyles, useTheme } from '../theme';

// A full-height sheet like Pettify's: round X button on the left, title in the
// middle, and (optionally) a round ✓ save button on the right.
export function SheetModal({
  visible,
  title,
  onClose,
  onConfirm,
  confirmDisabled = false,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  children: ReactNode;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onDismiss={onClose}
    >
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>

          <Text style={styles.title}>{title}</Text>

          {onConfirm ? (
            <Pressable
              onPress={onConfirm}
              disabled={confirmDisabled}
              style={({ pressed }) => [
                styles.circleBtnPrimary,
                confirmDisabled && styles.circleBtnDisabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Save"
              accessibilityState={{ disabled: confirmDisabled }}
            >
              <Ionicons
                name="checkmark"
                size={22}
                color={confirmDisabled ? colors.muted : colors.onPrimary}
              />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {children}
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg, width: '100%', maxWidth: 560, alignSelf: 'center' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: Platform.OS === 'ios' ? 18 : 20,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
      backgroundColor: colors.bgSoft,
    },
    title: { fontSize: 18, fontWeight: '800', color: colors.text },
    circleBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.line,
      borderBottomWidth: 2.5,
      ...shadow,
    },
    circleBtnPrimary: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderBottomWidth: 2.5,
      borderBottomColor: colors.primaryEdge,
      ...shadow,
    },
    circleBtnDisabled: {
      backgroundColor: colors.line,
      borderBottomColor: colors.line,
      shadowOpacity: 0,
      elevation: 0,
    },
    pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  });
