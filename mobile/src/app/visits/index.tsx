import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { callClinic, CheckupSheet, ChecklistCard, QuickNoteSheet } from '../../components/PreVisit';
import { Btn, Card, EmptyState, IconTile, PetSwitcher, Pill, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { diffDays, fmtShort, fmtWeekday, fromISO, relativeDay, startOfToday } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { CLINIC, useData, Visit } from '../../store';
import { SuggestedTimeCard } from '../../components/SuggestedTimeCard';
import { VisitPdfButton } from '../../components/VisitPdfButton';
import { visitNumbers } from '../../visitDetails';
import { Palette, useStyles, useTheme } from '../../theme';

const MIN_PER_PERSON = 12;

export default function VisitsScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { pets, activePetId, setActivePetId, visits, nextVisitFor, passedVisitsFor, checkIn, advanceQueue, cancelVisit, petById, notes, checkups, clinics } = useData();
  const [noteOpen, setNoteOpen] = useState(false);
  const [checkupOpen, setCheckupOpen] = useState(false);

  const pet = petById(activePetId) ?? pets[0];
  const next = nextVisitFor(pet.id);
  const passed = passedVisitsFor(pet.id);
  const upcoming = visits.filter((v) => v.petId === pet.id && v.status === 'upcoming' && v.id !== next?.id && !passed.includes(v)).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const past = visits.filter((v) => v.petId === pet.id && v.status === 'completed').sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  const cancelled = visits.filter((v) => v.petId === pet.id && v.status === 'cancelled');
  const numbers = visitNumbers(visits.filter((v) => v.petId === pet.id));
  const suggested = visits.filter((v) => v.petId === pet.id && v.status === 'upcoming' && v.suggestion);
  const petNotes = notes.filter((n) => n.petId === pet.id).length;
  const answered = checkups.some((c) => c.petId === pet.id);

  // Demo queue: after check-in, the line moves forward every few seconds
  useEffect(() => {
    if (!next || next.status !== 'checked_in') return;
    const t = setInterval(() => advanceQueue(next.id), 15000);
    return () => clearInterval(t);
  }, [next?.id, next?.status, advanceQueue]);

  const doCheckIn = (v: Visit) => {
    const go = () => {
      checkIn(v.id);
      toast("You're checked in ✓");
    };
    if (diffDays(fromISO(v.dateISO), startOfToday()) !== 0) {
      showAlert('Check in now?', `Your visit is ${relativeDay(fromISO(v.dateISO)).toLowerCase()}. Please check in only when you are at the clinic. (Demo: you can try it now.)`, [
        { text: 'Not yet', style: 'cancel' },
        { text: 'Check in anyway', onPress: go },
      ]);
    } else go();
  };
  const doCancel = (v: Visit) =>
    showAlert('Cancel this visit?', `${v.reason} on ${fmtShort(fromISO(v.dateISO))} at ${v.time}.`, [
      { text: 'Keep visit', style: 'cancel' },
      { text: 'Cancel visit', style: 'destructive', onPress: () => { cancelVisit(v.id); toast('Visit cancelled'); } },
    ]);

  const waitMin = (next?.queueAhead ?? 0) * MIN_PER_PERSON;
  const inRoom = next?.status === 'in_room';

  return (
    <Screen
      header={
        <ScreenHeader
          title="Visits"
          subtitle={CLINIC.name}
          right={<Btn label="Book visit" icon="add" small onPress={() => router.push({ pathname: '/visits/book', params: { petId: pet.id } })} />}
        />
      }
    >
      <PetSwitcher value={pet.id} onChange={setActivePetId} />

      {suggested.map((v) => (
        <SuggestedTimeCard key={`${v.id}-${v.suggestion?.iso}`} visit={v} petName={pet.name} clinicName={clinics.find((c) => c.id === v.clinicId)?.name ?? CLINIC.name} />
      ))}

      {next ? (
        <Card tone="accent" delay={0} style={styles.tokenCard}>
          <View style={styles.tokenTop}>
            <View style={styles.flex}>
              <Text style={styles.tokenLabel}>YOUR TOKEN</Text>
              <Text style={styles.token}>{next.token ?? '—'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Pill
                tone={inRoom ? 'sage' : next.status === 'checked_in' ? 'sage' : 'sand'}
                label={inRoom ? "It's your turn" : next.status === 'checked_in' ? 'Checked in' : next.pending ? 'Requested' : 'Booked'}
                icon={inRoom ? 'checkmark-circle' : next.status === 'checked_in' ? 'location' : 'calendar'}
              />
              <Text style={styles.petTag}>{pet.emoji} {pet.name}</Text>
            </View>
          </View>

          <View style={styles.whenRow}>
            <IconTile emoji="🩺" size={46} />
            <View style={styles.flex}>
              <Text style={styles.reason}>{next.reason}</Text>
              <Text style={styles.when}>{relativeDay(fromISO(next.dateISO))} · {next.time}</Text>
              <Text style={styles.when}>{next.vet}</Text>
            </View>
          </View>

          <View style={styles.queueBox}>
            {inRoom ? (
              <Text style={styles.queueBig}>🎉 {next.vet} is ready for {pet.name}. Please go in.</Text>
            ) : next.pending ? (
              <Text style={styles.queueNote}>
                {next.suggestion
                  ? 'The clinic suggested another time (above). Accept it or choose another time.'
                  : 'Waiting for the clinic to confirm. You will get a message here with your token and place in the queue, or another suggested time.'}
              </Text>
            ) : (
              <>
                <View style={styles.queueStats}>
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{next.queueAhead ?? 0}</Text>
                    <Text style={styles.statLabel}>ahead of you</Text>
                  </View>
                  <View style={styles.statDiv} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{waitMin === 0 ? '0' : `~${waitMin}`}</Text>
                    <Text style={styles.statLabel}>min wait</Text>
                  </View>
                </View>
                <Text style={styles.queueNote}>
                  {next.status === 'checked_in'
                    ? 'Your place updates by itself. (Demo: moves every 15 seconds.)'
                    : 'This is an estimate based on the booked slots before yours. Check in when you arrive.'}
                </Text>
              </>
            )}
          </View>

          <View style={styles.btnRow}>
            {next.status === 'upcoming' && !next.pending && <Btn label="Check in" icon="location-outline" onPress={() => doCheckIn(next)} style={styles.flex} />}
            {next.status === 'checked_in' && <Btn label="Refresh" icon="refresh" variant="secondary" onPress={() => { advanceQueue(next.id); toast('Queue updated'); }} style={styles.flex} />}
            <Btn label="Call" icon="call-outline" variant="secondary" onPress={callClinic} style={next.status === 'upcoming' && !next.pending ? undefined : styles.flex} />
          </View>
          {next.status === 'upcoming' && (
            <View style={styles.btnRow}>
              <Btn label="Reschedule" icon="swap-horizontal" variant="ghost" small onPress={() => router.push({ pathname: '/visits/book', params: { petId: pet.id, reschedule: next.id } })} style={styles.flex} />
              <Btn label="Cancel" icon="close-circle-outline" variant="ghost" small onPress={() => doCancel(next)} style={styles.flex} />
            </View>
          )}
        </Card>
      ) : (
        <Card tone="sand">
          <EmptyState emoji="📅" title={`No visit booked for ${pet.name}`} text="Book a visit in a few taps. You will get a token and your place in the queue." action={{ label: 'Book a visit', onPress: () => router.push({ pathname: '/visits/book', params: { petId: pet.id } }) }} />
        </Card>
      )}

      {next && (
        <>
          <ChecklistCard petId={pet.id} />
          <Card>
            <SectionTitle title="Tell the vet before you arrive" />
            <Text style={styles.sub}>Short notes now save time in the room. Saved as “Reported by you · not verified”.</Text>
            <View style={styles.prepRow}>
              <Btn label={petNotes ? `Quick note (${petNotes})` : 'Quick note'} icon="create-outline" variant="secondary" small onPress={() => setNoteOpen(true)} />
              <Btn label={answered ? '4 quick questions · answered ✓' : '4 quick questions'} icon="help-circle-outline" variant="secondary" small onPress={() => setCheckupOpen(true)} />
            </View>
          </Card>
        </>
      )}

      {passed.length > 0 && (
        <>
          <SectionTitle title="Date passed" />
          {passed.map((v) => (
            <Card key={v.id} style={styles.passedCard}>
              <View style={styles.passedTop}>
                <IconTile emoji="📅" />
                <View style={styles.flex}>
                  <Text style={styles.reason}>{v.reason}</Text>
                  <Text style={styles.when}>{fmtWeekday(fromISO(v.dateISO))} · {v.time}</Text>
                  <View style={styles.passedTag}><Pill tone="amber" label={v.pending ? 'Not confirmed by the clinic' : 'Not closed by the clinic'} /></View>
                </View>
              </View>
              <View style={styles.btnRow}>
                <Btn label="Reschedule" icon="swap-horizontal" variant="secondary" small onPress={() => router.push({ pathname: '/visits/book', params: { petId: pet.id, reschedule: v.id } })} style={styles.flex} />
                <Btn label="Cancel" icon="close-circle-outline" variant="ghost" small onPress={() => doCancel(v)} style={styles.flex} />
              </View>
            </Card>
          ))}
        </>
      )}

      {upcoming.length > 0 && (
        <>
          <SectionTitle title="Also coming up" />
          {upcoming.map((v) => (
            <Card key={v.id} style={styles.listCard}>
              <IconTile emoji="📅" />
              <View style={styles.flex}>
                <Text style={styles.reason}>{v.reason}</Text>
                <Text style={styles.when}>{fmtWeekday(fromISO(v.dateISO))} · {v.time}</Text>
              </View>
              <Btn label="Cancel" small variant="ghost" onPress={() => doCancel(v)} />
            </Card>
          ))}
        </>
      )}

      <SectionTitle title={past.length > 1 ? `Visit history (${past.length})` : 'Visit summaries'} />
      {past.length === 0 ? (
        <Card tone="sand">
          <EmptyState emoji="📝" title="No past visits yet" text="After a visit, a plain-language summary will appear here." />
        </Card>
      ) : (
        past.map((v, i) => (
          <Card key={v.id} delay={i * 60} style={styles.sumCard}>
            {/* The summary opens the visit; the PDF button sits outside it (a button inside a button is invalid). */}
            <Pressable onPress={() => router.push(`/visits/${v.id}`)} style={({ pressed }) => [styles.sumOpen, pressed && styles.pressedSoft]} accessibilityRole="button" accessibilityLabel={`Open visit ${numbers[v.id] ?? ''}: ${v.reason}`}>
            <View style={styles.sumTop}>
              <View style={styles.seq}>
                <Text style={styles.seqText}>#{numbers[v.id] ?? '-'}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.reason}>{v.reason}</Text>
                <Text style={styles.when}>Visit #{numbers[v.id] ?? '-'} · {fmtWeekday(fromISO(v.dateISO))}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.tanInk} />
            </View>
            <Text style={styles.headline} numberOfLines={2}>{v.summary?.headline}</Text>
            <View style={styles.pillRow}>
              <Pill tone="sage" label="✓ Verified by clinic" />
              <Pill label={v.examinedBy ? `Examined by ${v.examinedBy}` : 'Doctor not recorded'} icon="person-outline" />
              {!!v.summary?.medicines.length && <Pill label={`${v.summary.medicines.length} medicine${v.summary.medicines.length > 1 ? 's' : ''}`} icon="medkit-outline" />}
              {v.summary?.nextVisit && <Pill label={`Next: ${fmtShort(fromISO(v.summary.nextVisit.dateISO))}`} icon="calendar-outline" />}
            </View>
            {!!v.soap?.assessment.trim() && <Text style={styles.assess} numberOfLines={2}>Assessment: {v.soap.assessment}</Text>}
            </Pressable>
            <VisitPdfButton visit={v} visitNumber={numbers[v.id]} />
          </Card>
        ))
      )}

      {cancelled.length > 0 && <Text style={styles.cancelled}>{cancelled.length} cancelled visit{cancelled.length > 1 ? 's' : ''} not shown</Text>}

      <QuickNoteSheet visible={noteOpen} petId={pet.id} onClose={() => setNoteOpen(false)} />
      <CheckupSheet visible={checkupOpen} petId={pet.id} onClose={() => setCheckupOpen(false)} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    tokenCard: { padding: 20, gap: 16 },
    tokenTop: { flexDirection: 'row', alignItems: 'center' },
    tokenLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 1.4, color: colors.muted },
    token: { fontSize: 46, fontWeight: '900', color: colors.text, letterSpacing: 1, marginTop: 2 },
    petTag: { fontSize: 13.5, fontWeight: '800', color: colors.muted },
    whenRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    reason: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    when: { fontSize: 13.5, fontWeight: '600', color: colors.muted, marginTop: 2 },
    queueBox: { backgroundColor: colors.bgSoft, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.line },
    queueStats: { flexDirection: 'row', alignItems: 'center' },
    stat: { flex: 1, alignItems: 'center' },
    statNum: { fontSize: 30, fontWeight: '900', color: colors.text },
    statLabel: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
    statDiv: { width: 1, height: 38, backgroundColor: colors.line },
    queueNote: { fontSize: 12.5, fontWeight: '600', color: colors.muted, marginTop: 10, textAlign: 'center', lineHeight: 18 },
    queueBig: { fontSize: 16, fontWeight: '800', color: colors.sageDark, textAlign: 'center', lineHeight: 23 },
    btnRow: { flexDirection: 'row', gap: 10 },
    sub: { fontSize: 13.5, fontWeight: '600', color: colors.muted, marginTop: 4, lineHeight: 19 },
    prepRow: { gap: 10, marginTop: 12 },
    listCard: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    passedCard: { gap: 14, borderWidth: 1, borderColor: colors.amberSoft },
    passedTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
    passedTag: { marginTop: 8 },
    sumCard: { gap: 12 },
    sumOpen: { gap: 12 },
    pressedSoft: { opacity: 0.75 },
    sumTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    headline: { fontSize: 14.5, fontWeight: '600', color: colors.text, lineHeight: 21 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    seq: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bgSoft, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
    seqText: { fontSize: 15, fontWeight: '900', color: colors.text },
    assess: { fontSize: 13.5, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    cancelled: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center' },
  });
