import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { Avatar, Card, ListRow, Pill, RoundButton, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { useProfile } from '../../profile';
import { BADGES, CLINIC, useData } from '../../store';
import { appVersion } from '../../appInfo';
import { Palette, useStyles, useTheme } from '../../theme';

type Item = { emoji: string; title: string; subtitle: string; href: string; tint?: string; badge?: string };

export default function MoreScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const { profile } = useProfile();
  const { pets, unreadCount, earnedBadges, members, vaccines, bestStreak, documents } = useData();
  const overdue = vaccines.filter((v) => v.nextDueISO && v.nextDueISO < new Date().toISOString().slice(0, 10)).length;

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Records',
      items: [
        { emoji: '🐾', title: 'My pets', subtitle: `${pets.length} ${pets.length === 1 ? 'pet' : 'pets'} · profiles and photos`, href: '/more/pets', tint: '#D4A77E' },
        { emoji: '💉', title: 'Vaccination card', subtitle: overdue ? `${overdue} past due date on record` : 'Verified and reported shots', href: '/more/vaccines', tint: '#8FA58A' },
        { emoji: '📸', title: 'Snap to add', subtitle: `Photograph a report or booklet · ${documents.length} saved`, href: '/more/snap', tint: '#B68B65' },
        { emoji: '🔍', title: 'Ask your records', subtitle: 'Get answers from saved records only', href: '/assistant', tint: '#E8D5BD' },
      ],
    },
    {
      title: 'Daily care',
      items: [
        { emoji: '🗓️', title: 'Weekly routine', subtitle: 'Diet, exercise, grooming and care', href: '/more/routine', tint: '#8FA58A' },
        { emoji: '🥣', title: 'Diet plan', subtitle: 'General feeding info by breed', href: '/more/diet', tint: '#D4A77E' },
        { emoji: '📚', title: 'Pet care library', subtitle: 'Allergies, environment and care', href: '/more/library', tint: '#E8D5BD' },
        { emoji: '🏆', title: 'Streaks & badges', subtitle: bestStreak > 0 ? `${bestStreak}-day streak · ${earnedBadges.length}/${BADGES.length} badges` : `${earnedBadges.length}/${BADGES.length} badges`, href: '/more/badges', tint: '#D99578' },
      ],
    },
    {
      title: 'Clinic & family',
      items: [
        { emoji: '💬', title: 'Chat with clinic', subtitle: CLINIC.name, href: '/more/chat', tint: '#8FA58A' },
        { emoji: '🔔', title: 'Notifications', subtitle: unreadCount ? `${unreadCount} new` : 'All caught up', href: '/more/notifications', tint: '#D4A77E', badge: unreadCount ? String(unreadCount) : undefined },
        { emoji: '🏡', title: 'Household & sharing', subtitle: `${members.length} ${members.length === 1 ? 'person' : 'people'} · share with other vets`, href: '/more/household', tint: '#B68B65' },
      ],
    },
  ];

  return (
    <Screen header={<ScreenHeader title="More" subtitle="Everything else for you and your pets" right={<RoundButton icon="notifications-outline" label="Notifications" badge={unreadCount > 0} onPress={() => router.push('/more/notifications')} />} />}>
      <Card onPress={() => router.push('/profile')} delay={0} style={styles.profileCard}>
        <View style={styles.avatar}>
          {profile.photoUri ? <Image source={{ uri: profile.photoUri }} style={styles.avatarImg} /> : <Text style={{ fontSize: 30 }}>{profile.avatarEmoji}</Text>}
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>{profile.name || 'Your profile'}</Text>
          {/* A long email shortens in the middle instead of breaking across lines. */}
          <Text style={styles.sub} numberOfLines={1} ellipsizeMode="middle">{profile.email || 'Add your email'}</Text>
          <Text style={styles.sub}>Profile & settings</Text>
          <View style={styles.petsRow}>
            {pets.map((p) => <Avatar key={p.id} pet={p} size={30} />)}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.tanInk} />
      </Card>

      {groups.map((g, gi) => (
        <View key={g.title} style={{ gap: 8 }}>
          <SectionTitle title={g.title} />
          <Card delay={80 + gi * 70} style={{ paddingVertical: 4 }}>
            {g.items.map((it, i) => (
              <ListRow
                key={it.title}
                emoji={it.emoji}
                tint={it.tint}
                title={it.title}
                subtitle={it.subtitle}
                last={i === g.items.length - 1}
                onPress={() => router.push(it.href as never)}
                right={it.badge ? <Pill tone="terracotta" label={it.badge} /> : undefined}
              />
            ))}
          </Card>
        </View>
      ))}

      <Card style={{ paddingVertical: 4 }}>
        <ListRow icon="settings-outline" title="Settings" subtitle="Profile, theme, notifications, privacy and help" onPress={() => router.push('/profile')} last />
      </Card>
      <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" style={{ alignItems: 'center', justifyContent: 'center', minHeight: 44 }}>
        <Text style={styles.footer}>Pawfolio AI · version {appVersion}</Text>
      </Pressable>
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.bgSoft, borderWidth: 2.5, borderColor: colors.caramel, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    avatarImg: { width: 66, height: 66 },
    name: { fontSize: 20, fontWeight: '800', color: colors.text },
    sub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2 },
    petsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
    footer: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  });
