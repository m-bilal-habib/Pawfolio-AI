import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { Btn, Card, PetSwitcher, Pill, ProgressBar, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { addDays, DAY_LETTERS, startOfToday } from '../../dates';
import { BADGES, useData } from '../../store';
import { Palette, useStyles } from '../../theme';

export default function BadgesScreen() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { activePetId, setActivePetId, petById, pets, streakFor, dayDone, earnedBadges } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const streak = streakFor(pet.id);
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfToday(), i - 6));
  const todayDone = dayDone(pet.id, startOfToday());

  return (
    <Screen header={<ScreenHeader title="Streaks & badges" subtitle="Small wins for caring every day" back />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />
      <Card tone="accent" delay={0} style={{ alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 52 }}>{streak >= 7 ? '🏆' : streak > 0 ? '🔥' : '🐾'}</Text>
        <Text style={styles.big}>{streak} {streak === 1 ? 'day' : 'days'}</Text>
        <Text style={styles.sub}>
          {streak === 0 ? `Finish all of ${pet.name}'s medicines and routine today to start a streak.` : todayDone ? `Today is done! Keep going for ${pet.name}.` : `Finish today's medicines and routine to keep it going.`}
        </Text>
        <View style={styles.week}>
          {week.map((d, i) => {
            const done = dayDone(pet.id, d);
            return (
              <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                <View style={[styles.dayDot, done && styles.dayDotOn, i === 6 && !done && styles.dayDotToday]}>
                  <Text style={[styles.dayCheck, done && { color: '#fff' }]}>{done ? '✓' : ''}</Text>
                </View>
                <Text style={styles.dayLetter}>{DAY_LETTERS[d.getDay()]}</Text>
              </View>
            );
          })}
        </View>
        <View style={{ width: '100%' }}><ProgressBar ratio={Math.min(streak, 7) / 7} /></View>
        <Text style={styles.sub}>{streak >= 7 ? 'One-week streak earned 🎉' : `${7 - streak} more ${7 - streak === 1 ? 'day' : 'days'} for the one-week badge`}</Text>
        {!todayDone && <Btn label="Go to today's tasks" icon="home-outline" small onPress={() => router.push('/')} />}
      </Card>

      <SectionTitle title={`Badges · ${earnedBadges.length}/${BADGES.length}`} />
      <View style={styles.grid}>
        {BADGES.map((b) => {
          const got = earnedBadges.includes(b.id);
          return (
            <Card key={b.id} style={[styles.badge, !got && { opacity: 0.55 }]}>
              <Text style={{ fontSize: 38, opacity: got ? 1 : 0.35 }}>{b.emoji}</Text>
              <Text style={styles.bTitle}>{b.title}</Text>
              <Text style={styles.bText}>{b.text}</Text>
              <Pill tone={got ? 'sage' : 'sand'} label={got ? 'Earned' : 'Locked'} icon={got ? 'checkmark-circle' : 'lock-closed-outline'} />
            </Card>
          );
        })}
      </View>
      <Text style={styles.sub}>Badges celebrate habits. They are not a measure of how well your pet is doing.</Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    big: { fontSize: 38, fontWeight: '900', color: colors.text },
    sub: { fontSize: 13.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 20 },
    week: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', paddingHorizontal: 4 },
    dayDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bgSoft, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
    dayDotOn: { backgroundColor: colors.sage, borderColor: colors.sage },
    dayDotToday: { borderColor: colors.caramel, borderStyle: 'dashed' },
    dayCheck: { fontSize: 15, fontWeight: '900', color: colors.text },
    dayLetter: { fontSize: 12, fontWeight: '800', color: colors.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    badge: { width: '47.8%', flexGrow: 1, alignItems: 'center', gap: 6, padding: 16 },
    bTitle: { fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center' },
    bText: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 18, marginBottom: 4 },
  });
