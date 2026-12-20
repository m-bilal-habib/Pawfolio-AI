// One line in a "Coming up" list (Today, Schedule > Reminders): a vector icon in a soft tile, what it is, when, and
// either a small tag ("Date passed"), an action button ("Book") or a chevron when the whole row opens something.
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './BrandText';
import { Pill, type IconName } from './ui';
import { Palette, space, TAP, useStyles, useTheme } from '../theme';

export function UpcomingRow({
  icon,
  title,
  meta,
  tag,
  action,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName;
  title: string;
  meta?: string;
  /** A short amber tag for something that needs attention, e.g. "Overdue". */
  tag?: string;
  action?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const body = (
    <>
      <View style={[styles.tile, tag ? { backgroundColor: colors.amberSoft } : null]}>
        <Ionicons name={icon} size={18} color={tag ? colors.amberInk : colors.text} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        {(!!meta || !!tag) && (
          <View style={styles.metaRow}>
            {!!tag && <Pill tone="amber" label={tag} />}
            {!!meta && <Text style={styles.meta} numberOfLines={2}>{meta}</Text>}
          </View>
        )}
      </View>
      {action ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.tanInk} /> : null)}
    </>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, tag, meta].filter(Boolean).join(', ')}
    >
      {body}
    </Pressable>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP + 8, paddingVertical: space.sm },
    pressed: { opacity: 0.7 },
    tile: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.bgSoft, alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1, gap: 2 },
    title: { fontSize: 15, fontWeight: '700', color: c.text },
    metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    meta: { fontSize: 13, fontWeight: '600', color: c.muted, flexShrink: 1 },
  });
