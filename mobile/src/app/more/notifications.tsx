import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { Card, Chip, ChipRow, EmptyState, IconTile, RoundButton, Screen, ScreenHeader } from '../../components/ui';
import { fmtStamp } from '../../dates';
import { useToast } from '../../feedback';
import { AppNotification, useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const EMOJI: Record<AppNotification['kind'], string> = { dose: '💊', visit: '🩺', vaccine: '💉', message: '💬', badge: '🏆', system: '🔔' };

export default function NotificationsScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { notifications, markRead, markAllRead, clearNotification, unreadCount } = useData();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const list = notifications.filter((n) => filter === 'all' || !n.read);

  return (
    <Screen header={<ScreenHeader title="Notifications" subtitle={unreadCount ? `${unreadCount} new` : 'All caught up'} back right={<RoundButton icon="settings-outline" label="Notification settings" onPress={() => router.push('/profile')} />} />}>
      <View style={styles.bar}>
        <ChipRow wrap>
          <Chip label="All" active={filter === 'all'} count={notifications.length} onPress={() => setFilter('all')} />
          <Chip label="Unread" active={filter === 'unread'} count={unreadCount} onPress={() => setFilter('unread')} />
        </ChipRow>
        {unreadCount > 0 && (
          <Pressable onPress={() => { markAllRead(); toast('All marked as read'); }} hitSlop={{ top: 13, bottom: 13, left: 10, right: 10 }} accessibilityRole="button">
            <Text style={styles.link}>Mark all read</Text>
          </Pressable>
        )}
      </View>
      {list.length === 0 ? (
        <Card tone="sand"><EmptyState emoji="🔔" title={filter === 'unread' ? 'No unread notifications' : 'Nothing here yet'} text="Reminders for doses, visits and vaccines will show up here." /></Card>
      ) : list.map((n, i) => (
        <Card key={n.id} delay={i * 40} style={[styles.row, !n.read && styles.unread]}>
          {/* The message opens it; the dismiss button sits beside it (a button inside a button is invalid). */}
          <Pressable onPress={() => { markRead(n.id); if (n.href) router.push(n.href as never); }} style={({ pressed }) => [styles.open, pressed && { opacity: 0.75 }]} accessibilityRole="button">
          <IconTile emoji={EMOJI[n.kind]} />
          <View style={styles.flex}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{n.title}</Text>
              {!n.read && <View style={styles.dot} />}
            </View>
            <Text style={styles.body}>{n.body}</Text>
            <Text style={styles.time}>{fmtStamp(n.ts)}</Text>
          </View>
          </Pressable>
          <Pressable onPress={() => { clearNotification(n.id); }} hitSlop={13} accessibilityRole="button" accessibilityLabel="Dismiss notification">
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        </Card>
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
    link: { fontSize: 14, fontWeight: '800', color: colors.tanInk },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, padding: 15 },
    open: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
    unread: { borderWidth: 1.5, borderColor: colors.caramel },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 15.5, fontWeight: '800', color: colors.text },
    dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.terracotta },
    body: { fontSize: 14, fontWeight: '600', color: colors.muted, marginTop: 3, lineHeight: 20 },
    time: { fontSize: 12, fontWeight: '700', color: colors.tanInk, marginTop: 6 },
  });
