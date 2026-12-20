import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ComponentProps, ReactNode } from 'react';
import {
  Animated,
  Image,
  KeyboardTypeOptions,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  View,
  ViewStyle,
} from 'react-native';
import { Text, TextInput } from './BrandText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shadow } from '../pawfolio';
import { Pet, useData } from '../store';
import { Palette, radius, space, TAP, useStyles, useTheme } from '../theme';
import { FadeIn } from './FadeIn';
import { PawPrints } from './PawPrints';

// =====================================================================
//  Pawfolio UI kit: the building blocks every new screen is made from,
//  so all screens look like one app (same cards, chips, buttons, fonts).
// =====================================================================
export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------- Screen
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  paws = true,
  contentStyle,
}: {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  paws?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles(makeStyles);
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {paws && <PawPrints />}
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, contentStyle]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  back = false,
  onBack,
  right,
  fallback = '/more',
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  fallback?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const goBack = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace(fallback as never);
  };
  return (
    <View style={styles.header}>
      {back && (
        <Pressable
          onPress={goBack}
          style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      )}
      <View style={styles.flex}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.headerSub} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {right}
    </View>
  );
}

export function RoundButton({
  icon,
  onPress,
  badge,
  label,
}: {
  icon: IconName;
  onPress: () => void;
  badge?: boolean;
  label: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={21} color={colors.text} />
      {badge && <View style={styles.badgeDot} />}
    </Pressable>
  );
}

// ------------------------------------------------------------------ Card
export type Tone = 'default' | 'sage' | 'terracotta' | 'sand' | 'accent';

export function Card({
  children,
  onPress,
  style,
  tone = 'default',
  delay,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  delay?: number;
}) {
  const styles = useStyles(makeStyles);
  const toneStyle =
    tone === 'sage'
      ? styles.toneSage
      : tone === 'terracotta'
        ? styles.toneTerracotta
        : tone === 'sand'
          ? styles.toneSand
          : tone === 'accent'
            ? styles.toneAccent
            : null;
  const body = onPress ? (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, toneStyle, style, pressed && styles.pressedSoft]}
      accessibilityRole="button"
    >
      {children}
    </Pressable>
  ) : (
    <View style={[styles.card, toneStyle, style]}>{children}</View>
  );
  return delay === undefined ? body : <FadeIn delay={delay}>{body}</FadeIn>;
}

export function SectionTitle({
  title,
  action,
  style,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.sectionRow, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={{ top: 13, bottom: 13, left: 10, right: 10 }} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Pill({
  label,
  tone = 'sand',
  icon,
}: {
  label: string;
  tone?: 'sage' | 'terracotta' | 'sand' | 'dark' | 'amber';
  icon?: IconName;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const bg =
    tone === 'sage' ? colors.sageSoft : tone === 'terracotta' ? colors.terracottaSoft : tone === 'amber' ? colors.amberSoft : tone === 'dark' ? colors.primary : colors.bgSoft;
  const fg =
    tone === 'sage' ? colors.sageDark : tone === 'terracotta' ? colors.terracottaDark : tone === 'amber' ? colors.amberInk : tone === 'dark' ? colors.onPrimary : colors.text;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={13} color={fg} />}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Trust label: "Verified by clinic" (or e.g. "From your clinic") or "Reported by you, not verified". */
export function Trust({ verified, owner = 'Reported by you · not verified', clinic = '✓ Verified by clinic' }: { verified: boolean; owner?: string; clinic?: string }) {
  return verified ? <Pill tone="sage" label={clinic} /> : <Pill tone="terracotta" label={owner} />;
}

export function IconTile({ emoji, size = 44, tint }: { emoji: string; size?: number; tint?: string }) {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();
  return (
    <View
      style={[
        styles.iconTile,
        { width: size, height: size, borderRadius: size * 0.32, backgroundColor: tint ? tile(tint) : colors.bgSoft },
      ]}
    >
      <Text style={{ fontSize: size * 0.46 }}>{emoji}</Text>
    </View>
  );
}

// ----------------------------------------------------------------- Chips
export function Chip({
  label,
  emoji,
  active,
  onPress,
  count,
}: {
  label: string;
  emoji?: string;
  active?: boolean;
  onPress: () => void;
  count?: number;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressedSoft]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
    >
      {!!emoji && <Text style={styles.chipEmoji}>{emoji}</Text>}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      {count !== undefined && (
        <View style={[styles.chipCount, active && styles.chipCountActive]}>
          <Text style={[styles.chipCountText, active && styles.chipTextActive]}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ChipRow({ children, wrap = false }: { children: ReactNode; wrap?: boolean }) {
  const styles = useStyles(makeStyles);
  if (wrap) return <View style={styles.chipWrap}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
      {children}
    </ScrollView>
  );
}

// --------------------------------------------------------------- Buttons
export function Btn({
  label,
  onPress,
  icon,
  variant = 'primary',
  small = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const fg =
    variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.terracottaDark : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'danger' && styles.btnDanger,
        variant === 'ghost' && styles.btnGhost,
        disabled && styles.btnDisabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} />}
      <Text style={[styles.btnText, small && styles.btnTextSmall, { color: fg }]} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------ Rows
export function ListRow({
  emoji,
  icon,
  title,
  subtitle,
  right,
  onPress,
  tint,
  danger,
  last,
}: {
  emoji?: string;
  icon?: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  tint?: string;
  danger?: boolean;
  last?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const body = (
    <View style={[styles.row, !last && styles.rowDivider]}>
      {emoji ? (
        <IconTile emoji={emoji} tint={tint} />
      ) : icon ? (
        <View style={[styles.iconTile, { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bgSoft }]}>
          <Ionicons name={icon} size={22} color={danger ? colors.terracottaDark : colors.text} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, danger && { color: colors.terracottaDark }]}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.tanInk} /> : null)}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressedSoft}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function ToggleRow({
  emoji,
  title,
  subtitle,
  value,
  onValueChange,
  tint,
  last,
}: {
  emoji?: string;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  tint?: string;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <ListRow
      emoji={emoji}
      tint={tint}
      title={title}
      subtitle={subtitle}
      last={last}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.line, true: colors.sage }}
          thumbColor="#FFFFFF"
        />
      }
    />
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  required,
  hint,
  icon,
  autoCapitalize,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  required?: boolean;
  hint?: string;
  icon?: IconName;
  autoCapitalize?: 'none' | 'sentences' | 'words';
  maxLength?: number;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        {icon && <Ionicons name={icon} size={15} color={colors.text} />}
        <Text style={styles.label}>{label}</Text>
        {required && <Text style={styles.required}>*</Text>}
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
        style={[styles.input, multiline && styles.inputMulti]}
      />
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function EmptyState({
  emoji,
  title,
  text,
  action,
}: {
  emoji: string;
  title: string;
  text?: string;
  action?: { label: string; onPress: () => void };
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyEmoji}>{emoji}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!text && <Text style={styles.emptyText}>{text}</Text>}
      {action && <Btn label={action.label} onPress={action.onPress} small style={{ marginTop: 14 }} />}
    </View>
  );
}

export function ProgressBar({ ratio, color }: { ratio: number; color?: string }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const pct = `${Math.max(0, Math.min(1, ratio)) * 100}%` as `${number}%`;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: pct, backgroundColor: color ?? colors.sage }]} />
    </View>
  );
}

export function Divider() {
  const styles = useStyles(makeStyles);
  return <View style={styles.divider} />;
}

// ---------------------------------------------------------- Pet helpers
export function Avatar({ pet, size = 44 }: { pet: Pick<Pet, 'emoji' | 'photoUri'>; size?: number }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {pet.photoUri ? (
        <Image source={{ uri: pet.photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <Text style={{ fontSize: size * 0.5 }}>{pet.emoji}</Text>
      )}
    </View>
  );
}

export function PetSwitcher({
  value,
  onChange,
  allowAll = false,
}: {
  value: string;
  onChange: (id: string) => void;
  allowAll?: boolean;
}) {
  const { pets } = useData();
  return (
    <ChipRow>
      {allowAll && <Chip label="All pets" emoji="🐾" active={value === 'all'} onPress={() => onChange('all')} />}
      {pets.map((p) => (
        <Chip key={p.id} label={p.name} emoji={p.emoji} active={value === p.id} onPress={() => onChange(p.id)} />
      ))}
    </ChipRow>
  );
}

/** Row of numbered step dots for multi-step flows. */
export function StepDots({ step, total }: { step: number; total: number }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.stepRow}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.stepDot, i <= step && styles.stepDotOn, i === step && styles.stepDotCurrent]} />
      ))}
    </View>
  );
}

/** Animated "pop" wrapper for celebratory moments. */
export function Pop({ children, trigger }: { children: ReactNode; trigger: unknown }) {
  const scale = new Animated.Value(1);
  void trigger;
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 20, paddingBottom: 130, gap: 16 },
    pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
    pressedSoft: { opacity: 0.9, transform: [{ scale: 0.985 }] },

    header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 },
    headerTitle: { fontSize: 25, fontWeight: '800', color: colors.text },
    headerSub: { fontSize: 14, fontWeight: '600', color: colors.muted, marginTop: 2 },
    roundBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.line,
      ...shadow,
    },
    badgeDot: {
      position: 'absolute',
      top: 9,
      right: 10,
      width: 11,
      height: 11,
      borderRadius: 6,
      backgroundColor: colors.terracotta,
      borderWidth: 2,
      borderColor: colors.card,
    },

    card: { backgroundColor: colors.card, borderRadius: 24, padding: 18, ...shadow },
    toneSage: { backgroundColor: colors.sageSoft },
    toneTerracotta: { backgroundColor: colors.terracottaSoft },
    toneSand: { backgroundColor: colors.bgSoft, borderWidth: 1, borderColor: colors.line },
    toneAccent: { borderWidth: 1.5, borderColor: colors.caramel },

    sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: 4, minHeight: 32 },
    sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
    sectionAction: { fontSize: 14, fontWeight: '800', color: colors.tanInk },

    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      alignSelf: 'flex-start',
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    pillText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },

    iconTile: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.tileBorder,
      borderBottomWidth: 2,
      borderBottomColor: colors.line,
    },

    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      minHeight: TAP,
      backgroundColor: colors.card,
      borderRadius: radius.pill,
      paddingHorizontal: 14,
      paddingVertical: space.sm,
      borderWidth: 1,
      borderColor: colors.line,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipEmoji: { fontSize: 16 },
    chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
    chipTextActive: { color: colors.onPrimary },
    chipCount: { backgroundColor: colors.bgSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
    chipCountActive: { backgroundColor: colors.onPrimaryFaint },
    chipCountText: { fontSize: 11.5, fontWeight: '800', color: colors.muted },
    chipScroll: { gap: 10, paddingRight: 20 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },

    btn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
      minHeight: 52,
      borderRadius: radius.md,
      paddingVertical: space.md,
      paddingHorizontal: space.lg + 2,
    },
    btnSmall: { minHeight: TAP, paddingVertical: space.sm, paddingHorizontal: space.md + 2, borderRadius: 14 },
    btnPrimary: { backgroundColor: colors.primary, borderBottomWidth: 3, borderBottomColor: colors.primaryEdge },
    btnSecondary: { backgroundColor: colors.bgSoft, borderWidth: 1.5, borderColor: colors.tan },
    btnDanger: { backgroundColor: colors.terracottaSoft, borderWidth: 1.5, borderColor: colors.terracotta },
    btnGhost: { backgroundColor: 'transparent' },
    btnDisabled: { opacity: 0.45 },
    btnText: { fontSize: 16, fontWeight: '800', textAlign: 'center', flexShrink: 1 },
    btnTextSmall: { fontSize: 14 },

    row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12 },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
    rowTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    rowSub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 18 },

    field: { gap: 8 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    required: { fontSize: 14.5, fontWeight: '800', color: colors.terracotta },
    input: {
      backgroundColor: colors.card,
      minHeight: 50,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 15.5,
      fontWeight: '700',
      color: colors.text,
    },
    inputMulti: { minHeight: 96, textAlignVertical: 'top' },
    hint: { fontSize: 12.5, fontWeight: '600', color: colors.muted },

    empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 },
    emptyEmoji: { fontSize: 44, marginBottom: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
    emptyText: { fontSize: 14.5, fontWeight: '600', color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 21 },

    progressTrack: { height: 9, borderRadius: 6, backgroundColor: colors.bgSoft, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
    progressFill: { height: '100%', borderRadius: 6 },
    divider: { height: 1, backgroundColor: colors.line, marginVertical: 8 },

    avatar: {
      backgroundColor: colors.bgSoft,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.caramel,
      overflow: 'hidden',
    },

    stepRow: { flexDirection: 'row', gap: 8, alignSelf: 'center' },
    stepDot: { width: 28, height: 7, borderRadius: 4, backgroundColor: colors.line },
    stepDotOn: { backgroundColor: colors.caramel },
    stepDotCurrent: { backgroundColor: colors.primary, width: 40 },
  });

export const WEB_PHONE_WIDTH = Platform.OS === 'web' ? 520 : undefined;
