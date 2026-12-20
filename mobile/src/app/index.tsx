import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/BrandText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FadeIn } from '../components/FadeIn';
import { PawAssistant } from '../components/PawAssistant';
import { PawPrints } from '../components/PawPrints';
import { ClinicReminderRows } from '../components/ClinicReminders';
import { callClinic, QuickNoteSheet } from '../components/PreVisit';
import { getActivityType } from '../components/ScheduleModals';
import { ProgressBar } from '../components/ui';
import { diffDays, fmtShort, fmtWeekday, fromISO, relativeDay, startOfToday, timeToMinutes } from '../dates';
import { useToast } from '../feedback';
import { shadow, TrustLabel } from '../pawfolio';
import { useProfile } from '../profile';
import { CLINIC, Pet, useData } from '../store';
import { SuggestedTimeCard } from '../components/SuggestedTimeCard';
import { UpcomingRow } from '../components/UpcomingRow';
import { useIsDemo } from '../supabase';
import { Palette, space, TAP, useStyles, useTheme } from '../theme';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TodayScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { profile } = useProfile();
  const isDemo = useIsDemo();
  const data = useData();
  const { pets, activePetId, setActivePetId, dosesFor, doseLog, doseKey, logDose, tasksOn, completedMap, toggleTask, nextVisitFor, passedVisitsFor, vaccines, clinicReminders, streakFor, unreadCount, settings, todayISO, checkIn } = data;
  const [noteOpen, setNoteOpen] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);
  const [isScrolling, setIsScrolling] = useState(false);
  const markInteraction = () => setInteractionTick((n) => n + 1);

  const simple = settings.simpleMode;
  const pet = pets.find((p) => p.id === activePetId) ?? pets[0];
  const today = startOfToday();

  if (!pet) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={{ padding: 30, alignItems: 'center', gap: 14 }}>
          <Text style={{ fontSize: 60 }}>🐾</Text>
          <Text style={styles.nextTitle}>Add your first pet</Text>
          <Pressable style={[styles.btn, styles.btnGiven, { alignSelf: 'stretch' }]} onPress={() => router.push('/more/pet-edit')}>
            <Text style={styles.btnGivenText}>Add a pet</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const suggested = data.visits.filter((v) => v.suggestion && v.status === 'upcoming');
  const clinicNameOf = (id?: string) => data.clinics.find((c) => c.id === id)?.name ?? CLINIC.name;
  const allDoses = dosesFor(pet.id).filter((d) => !d.startISO || d.startISO <= todayISO);
  const logged = (id: string) => doseLog[doseKey(id)];
  const pending = allDoses.filter((d) => !logged(d.id));
  const nextDose = pending[0];
  const later = pending.slice(1);
  const done = allDoses.filter((d) => logged(d.id));
  const hasPending = (p: Pet) => dosesFor(p.id).some((d) => (!d.startISO || d.startISO <= todayISO) && !doseLog[doseKey(d.id)]);

  const tasks = tasksOn(pet.id, today).sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  const taskDone = (id: string) => !!completedMap[`${todayISO}-${id}`];
  const tasksLeft = tasks.filter((t) => !taskDone(t.id));
  const nextTask = tasksLeft[0];
  const nv = nextVisitFor(pet.id);
  const passed = passedVisitsFor(pet.id);
  const visitToday = nv && nv.dateISO === todayISO ? nv : undefined;
  // Clinic reminders (vaccine due / follow-up) come with a Book button; a vaccine they cover is not listed twice.
  const soonReminders = clinicReminders.filter((r) => r.petId === pet.id && diffDays(fromISO(r.dueISO), today) <= 30);
  const dueVax = vaccines.filter(
    (v) => v.petId === pet.id && v.nextDueISO && diffDays(fromISO(v.nextDueISO), today) <= 14 &&
      !clinicReminders.some((r) => r.kind === 'vaccine' && r.petId === pet.id && r.title.toLowerCase().startsWith(v.name.trim().toLowerCase()))
  );
  const streak = streakFor(pet.id);

  const log = (id: string, value: 'given' | 'skipped') => {
    const ok = logDose(id, value);
    if (ok) toast(value === 'given' ? 'Logged ✓ Given' : 'Logged: skipped');
    else toast('Already logged. Each dose is logged once.');
  };

  // When the card below already says "Nothing planned" or "All done", the header shows today's date instead of
  // repeating it. A no-break space keeps the pet's name on the line with the word before it.
  const subtitle =
    pending.length === 0 && tasksLeft.length === 0
      ? fmtWeekday(today)
      : [pending.length ? `${pending.length} ${pending.length === 1 ? 'dose' : 'doses'}` : '', tasksLeft.length ? `${tasksLeft.length} ${tasksLeft.length === 1 ? 'task' : 'tasks'}` : ''].filter(Boolean).join(' and ') + ` left for\u00A0${pet.name}`;

  // Which big card to show: a dose first, then a visit today, then the next routine task
  const hero = nextDose ? 'dose' : visitToday ? 'visit' : nextTask ? 'task' : 'done';
  const big = simple ? styles.bigText : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <PawPrints />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onTouchStart={markInteraction}
        onScrollBeginDrag={() => { setIsScrolling(true); markInteraction(); }}
        onScrollEndDrag={() => setIsScrolling(false)}
        onMomentumScrollEnd={() => setIsScrolling(false)}
      >
        {/* ---------- Header ---------- */}
        <FadeIn>
          <View style={styles.header}>
            <Pressable style={styles.avatar} onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Open profile and settings">
              {profile.photoUri ? <Image source={{ uri: profile.photoUri }} style={styles.avatarPhoto} /> : <Text style={styles.avatarEmoji}>{profile.avatarEmoji}</Text>}
            </Pressable>
            <View style={styles.headerText}>
              <Text style={styles.hello} numberOfLines={1}>Hello {profile.name.split(' ')[0] || 'there'}! 👋</Text>
              <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
              {isDemo && <Text style={styles.demoTag}>Demo account · sample data</Text>}
            </View>
            <Pressable style={styles.bell} onPress={() => router.push('/more/notifications')} accessibilityRole="button" accessibilityLabel="Notifications">
              <Ionicons name="notifications-outline" size={22} color={colors.text} />
              {unreadCount > 0 && <View style={styles.bellDot} />}
            </Pressable>
          </View>
        </FadeIn>

        {/* ---------- Pet chips ---------- */}
        <FadeIn delay={80}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {pets.map((p) => {
              const active = p.id === pet.id;
              const showDot = !active && hasPending(p);
              return (
                <Pressable key={p.id} onPress={() => (active ? router.push(`/more/pet/${p.id}`) : setActivePetId(p.id))} style={[styles.chip, active && styles.chipActive]} accessibilityRole="button" accessibilityLabel={active ? `${p.name} profile` : `Show ${p.name}`}>
                  {p.photoUri ? <Image source={{ uri: p.photoUri }} style={styles.chipPhoto} /> : <Text style={styles.chipEmoji}>{p.emoji}</Text>}
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.name}</Text>
                  {active && <Ionicons name="chevron-forward" size={14} color={colors.onPrimary} />}
                  {showDot && <View style={styles.dot} />}
                </Pressable>
              );
            })}
            <Pressable style={styles.chipAdd} onPress={() => router.push('/more/pet-edit')} accessibilityRole="button" accessibilityLabel="Add a pet">
              <Ionicons name="add" size={22} color={colors.text} />
            </Pressable>
          </ScrollView>
        </FadeIn>

        {/* ---------- The clinic suggested another time (any pet): accept in one tap ---------- */}
        {suggested.map((v) => (
          <FadeIn key={`sug-${v.id}-${v.suggestion?.iso}`} delay={110}>
            <SuggestedTimeCard visit={v} petName={pets.find((p) => p.id === v.petId)?.name ?? 'Your pet'} clinicName={clinicNameOf(v.clinicId)} />
          </FadeIn>
        ))}

        {/* ---------- Main card ---------- */}
        <FadeIn key={`${pet.id}-${hero}-${nextDose?.id ?? nextTask?.id ?? ''}`} delay={140}>
          {hero === 'dose' && nextDose ? (
            <View style={[styles.card, styles.nextCard]}>
              <View style={styles.timePill}><Text style={styles.timePillText}>⏰ Next action · {nextDose.time}</Text></View>
              <Text style={[styles.nextTitle, big]}>{pet.name}'s {nextDose.label}</Text>
              <Text style={[styles.medicine, big]}>💊 {nextDose.medicine}</Text>
              <Text style={[styles.detail, simple && { fontSize: 17 }]}>{nextDose.detail}</Text>
              <TrustLabel verified={nextDose.source === 'vet'} ownerText="Set by you · not verified" />
              <View style={styles.btnRow}>
                <Pressable style={({ pressed }) => [styles.btn, styles.btnGiven, simple && styles.btnBig, pressed && styles.pressed]} onPress={() => log(nextDose.id, 'given')} accessibilityRole="button">
                  <Text style={[styles.btnGivenText, simple && { fontSize: 20 }]}>✓ Given</Text>
                </Pressable>
                <Pressable style={({ pressed }) => [styles.btn, styles.btnSkip, simple && styles.btnBig, pressed && styles.pressed]} onPress={() => log(nextDose.id, 'skipped')} accessibilityRole="button">
                  <Text style={[styles.btnSkipText, simple && { fontSize: 20 }]}>✗ Skipped</Text>
                </Pressable>
              </View>
            </View>
          ) : hero === 'visit' && visitToday ? (
            <Pressable onPress={() => router.push('/visits')} style={[styles.card, styles.nextCard]} accessibilityRole="button">
              <View style={styles.timePill}><Text style={styles.timePillText}>🩺 Visit today · {visitToday.time}</Text></View>
              <Text style={[styles.nextTitle, big]}>{visitToday.reason}</Text>
              <Text style={styles.detail}>{visitToday.vet} · Token {visitToday.token}</Text>
              <Text style={styles.detail}>{visitToday.status === 'checked_in' ? `Checked in · ${visitToday.queueAhead} ahead of you` : visitToday.status === 'in_room' ? "It's your turn" : `About ${visitToday.queueAhead ?? 0} ahead of you`}</Text>
              <View style={[styles.btn, styles.btnGiven, { marginTop: 16 }, simple && styles.btnBig]}><Text style={styles.btnGivenText}>Open visit & check in</Text></View>
            </Pressable>
          ) : hero === 'task' && nextTask ? (
            <View style={[styles.card, styles.nextCard]}>
              <View style={styles.timePill}><Text style={styles.timePillText}>⏰ Next · {nextTask.time}</Text></View>
              <Text style={[styles.nextTitle, big]}>{getActivityType(nextTask.type).emoji} {pet.name}: {nextTask.title}</Text>
              <Text style={styles.detail}>Medicines are all done. Here is the next routine task.</Text>
              <Pressable style={({ pressed }) => [styles.btn, styles.btnGiven, { marginTop: 16 }, simple && styles.btnBig, pressed && styles.pressed]} onPress={() => { toggleTask(nextTask.id); toast('Done ✓'); }} accessibilityRole="button">
                <Text style={[styles.btnGivenText, simple && { fontSize: 20 }]}>✓ Done</Text>
              </Pressable>
            </View>
          ) : (
            <View style={[styles.card, styles.doneCard]}>
              <Text style={styles.doneEmoji}>{allDoses.length === 0 && tasks.length === 0 ? '🌿' : '🎉'}</Text>
              <Text style={[styles.nextTitle, big]}>{allDoses.length === 0 && tasks.length === 0 ? 'Nothing planned today' : 'All done for today!'}</Text>
              <Text style={styles.detail}>{allDoses.length === 0 && tasks.length === 0 ? `${pet.name} has no medicines or tasks today.` : `All of ${pet.name}'s doses and tasks are done. 🐾`}</Text>
            </View>
          )}
        </FadeIn>

        {/* ---------- Call / Message / Note: three equal tiles, icon over a short label ---------- */}
        <FadeIn delay={200}>
          <View style={styles.quickRow}>
            {[
              { key: 'call', icon: 'call-outline' as const, label: 'Call clinic', onPress: callClinic },
              { key: 'msg', icon: 'chatbubble-ellipses-outline' as const, label: 'Message', onPress: () => router.push('/more/chat') },
              ...(simple ? [] : [{ key: 'note', icon: 'create-outline' as const, label: 'Add note', onPress: () => setNoteOpen(true) }]),
            ].map((a) => (
              <Pressable key={a.key} style={({ pressed }) => [styles.quick, simple && styles.quickBig, pressed && styles.pressed]} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label}>
                <View style={styles.quickIcon}>
                  <Ionicons name={a.icon} size={21} color={colors.text} />
                </View>
                <Text style={styles.quickText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        </FadeIn>

        {/* ---------- Routine ---------- */}
        {tasks.length > 0 && (
          <FadeIn delay={230}>
            <View style={[styles.card, styles.laterCard]}>
              <View style={styles.titleRow}>
                <Text style={styles.sectionTitle}>Today's routine</Text>
                <Pressable onPress={() => router.push('/more/badges')} style={styles.streakPill} accessibilityRole="button" accessibilityLabel="Streaks and badges">
                  <Text style={styles.streakText}>{streak >= 7 ? '🏆' : '🔥'} {streak}-day streak</Text>
                </Pressable>
              </View>
              <ProgressBar ratio={(tasks.length - tasksLeft.length) / tasks.length} />
              <Text style={styles.small}>{tasks.length - tasksLeft.length} of {tasks.length} done</Text>
              {(simple ? tasks.slice(0, 4) : tasks).map((t) => {
                const d = taskDone(t.id);
                return (
                  <Pressable key={t.id} onPress={() => toggleTask(t.id)} style={styles.taskRow} accessibilityRole="checkbox" accessibilityState={{ checked: d }}>
                    <View style={[styles.box, d && styles.boxOn]}>{d && <Ionicons name="checkmark" size={15} color="#fff" />}</View>
                    <Text style={[styles.taskText, simple && { fontSize: 17 }, d && { textDecorationLine: 'line-through', color: colors.doneMuted }]}>{getActivityType(t.type).emoji} {t.time} · {t.title}</Text>
                  </Pressable>
                );
              })}
              {simple && tasks.length > 4 && <Text style={styles.small}>+ {tasks.length - 4} more in Schedule</Text>}
            </View>
          </FadeIn>
        )}

        {/* ---------- Later today ---------- */}
        {!simple && (
          <FadeIn delay={260}>
            <View style={[styles.card, styles.laterCard]}>
              <Text style={styles.sectionTitle}>Coming up</Text>
              {later.map((d) => (
                <UpcomingRow key={d.id} icon="medical-outline" title={cap(d.label)} meta={`Today · ${d.time}`} />
              ))}
              {nv && (
                <UpcomingRow
                  icon="calendar-outline"
                  title={nv.reason}
                  meta={`${relativeDay(fromISO(nv.dateISO))} · ${nv.time}${nv.pending ? ' · waiting for the clinic' : ''}`}
                  onPress={() => router.push('/visits')}
                />
              )}
              {passed.map((v) => (
                <UpcomingRow key={v.id} icon="calendar-outline" title={v.reason} tag="Date passed" meta={`${fmtShort(fromISO(v.dateISO))} · reschedule or cancel`} onPress={() => router.push('/visits')} />
              ))}
              {dueVax.map((v) => {
                const late = diffDays(fromISO(v.nextDueISO!), today) < 0;
                return (
                  <UpcomingRow key={v.id} icon="medkit-outline" title={`${v.name} vaccine`} tag={late ? 'Overdue' : undefined} meta={`${late ? 'Was due' : 'Due'} ${fmtShort(fromISO(v.nextDueISO!))}`} onPress={() => router.push('/more/vaccines')} />
                );
              })}
              <ClinicReminderRows petId={pet.id} withinDays={30} />
              {later.length === 0 && !nv && passed.length === 0 && dueVax.length === 0 && soonReminders.length === 0 && <Text style={styles.emptyRow}>Nothing else scheduled.</Text>}
            </View>
          </FadeIn>
        )}

        {/* ---------- Logged today ---------- */}
        {done.length > 0 && !simple && (
          <FadeIn>
            <View style={[styles.card, styles.laterCard]}>
              <Text style={styles.sectionTitle}>Logged today</Text>
              {done.map((d) => {
                const entry = logged(d.id)!;
                const given = entry.value === 'given';
                return <Text key={d.id} style={[styles.row, { color: given ? colors.sageDark : colors.terracottaDark }]}>{given ? '✓ Given' : '✗ Skipped'} · {cap(d.label)} · {entry.at}</Text>;
              })}
            </View>
          </FadeIn>
        )}

        {visitToday && hero !== 'visit' && visitToday.status === 'upcoming' && (
          <Pressable style={({ pressed }) => [styles.checkIn, pressed && styles.pressed]} onPress={() => { checkIn(visitToday.id); router.push('/visits'); }} accessibilityRole="button">
            <Ionicons name="location-outline" size={20} color={colors.text} />
            <Text style={styles.checkInText}>Check in for today's visit</Text>
          </Pressable>
        )}

        <Text style={styles.note}>Not sure about a dose? Please call your clinic.</Text>
      </ScrollView>

      <PawAssistant onPress={() => router.push('/assistant')} interactionTick={interactionTick} isInteracting={isScrolling} />
      <QuickNoteSheet visible={noteOpen} petId={pet.id} onClose={() => setNoteOpen(false)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  // Bottom room so the last card clears the Ask Paw mascot.
  content: { padding: space.xl, paddingBottom: 150 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.caramel },
  avatarEmoji: { fontSize: 26 },
  avatarPhoto: { width: 48, height: 48, borderRadius: 24 },
  headerText: { flex: 1 },
  hello: { fontSize: 22, fontWeight: '800', color: colors.text },
  demoTag: { alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: '700', color: colors.muted, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 2, fontWeight: '600' },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 11, height: 11, borderRadius: 6, backgroundColor: colors.terracotta, borderWidth: 2, borderColor: colors.card },

  chips: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.xl, marginBottom: space.lg + 2, paddingRight: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: space.lg, borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipEmoji: { fontSize: 18 },
  chipPhoto: { width: 24, height: 24, borderRadius: 12 },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  chipTextActive: { color: colors.onPrimary },
  chipAdd: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.tan, borderStyle: 'dashed' },
  dot: { position: 'absolute', top: -2, right: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.terracotta, borderWidth: 2, borderColor: colors.bg },

  card: { backgroundColor: colors.card, borderRadius: 24, padding: 20, ...shadow },
  nextCard: { borderWidth: 1.5, borderColor: colors.caramel },
  doneCard: { alignItems: 'center', paddingVertical: 28 },
  doneEmoji: { fontSize: 42, marginBottom: 6 },
  timePill: { alignSelf: 'flex-start', backgroundColor: colors.bgSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  timePillText: { fontSize: 13, fontWeight: '800', color: colors.text },
  nextTitle: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 14 },
  bigText: { fontSize: 30 },
  medicine: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 8 },
  detail: { fontSize: 15, color: colors.muted, marginTop: 4, fontWeight: '500' },

  btnRow: { flexDirection: 'row', gap: 12, marginTop: 20 },
  btn: { flex: 1, borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  btnBig: { paddingVertical: 22 },
  btnGiven: { backgroundColor: colors.primary, borderBottomWidth: 3, borderBottomColor: colors.primaryEdge },
  btnGivenText: { color: colors.onPrimary, fontSize: 17, fontWeight: '800' },
  btnSkip: { backgroundColor: colors.bgSoft, borderWidth: 1.5, borderColor: colors.tan },
  btnSkipText: { color: colors.text, fontSize: 17, fontWeight: '700' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },

  quickRow: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  quick: { flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center', gap: space.sm, backgroundColor: colors.card, borderRadius: 20, paddingVertical: space.md, paddingHorizontal: space.sm, borderWidth: 1, borderColor: colors.line },
  quickBig: { minHeight: 104 },
  quickIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center' },
  quickText: { fontSize: 14, fontWeight: '700', color: colors.text, textAlign: 'center' },
  checkIn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 52, marginTop: space.lg, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line },
  checkInText: { fontSize: 15, fontWeight: '700', color: colors.text },

  laterCard: { marginTop: 16, padding: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 8 },
  streakPill: { backgroundColor: colors.bgSoft, borderRadius: 999, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center', marginBottom: 8 },
  streakText: { fontSize: 12.5, fontWeight: '800', color: colors.text },
  small: { fontSize: 12.5, fontWeight: '700', color: colors.muted, marginTop: 6, marginBottom: 4 },
  row: { fontSize: Platform.OS === 'android' ? 14 : 15, color: colors.text, paddingVertical: 5, fontWeight: '600', flexShrink: 1 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: TAP },
  taskText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: colors.tan, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.sage, borderColor: colors.sage },

  emptyRow: { fontSize: 14, color: colors.muted, paddingVertical: 6, fontWeight: '600' },
  note: { textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: space.xl, paddingHorizontal: space.xxl },
});
