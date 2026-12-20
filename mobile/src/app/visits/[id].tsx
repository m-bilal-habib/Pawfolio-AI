import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { callClinic } from '../../components/PreVisit';
import { Btn, Card, EmptyState, IconTile, Pill, RoundButton, Screen, ScreenHeader } from '../../components/ui';
import { fmtFull, fmtWeekday, fromISO, relativeDay } from '../../dates';
import { useToast } from '../../feedback';
import { CLINIC, useData } from '../../store';
import { VisitPdfButton } from '../../components/VisitPdfButton';
import { visitNumbers } from '../../visitDetails';
import { Palette, useStyles, useTheme } from '../../theme';
import { NOTE_SECTIONS } from '../../report';

export default function VisitSummaryScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { visits, petById, documents, addSummaryToSchedule, summaryInSchedule, visits: allVisits, clinics } = useData();
  const [speaking, setSpeaking] = useState(false);
  const visit = visits.find((v) => v.id === id);

  useEffect(() => () => { Speech.stop(); }, []);

  if (!visit || !visit.summary) {
    return (
      <Screen header={<ScreenHeader title="Visit summary" back fallback="/visits" />}>
        <EmptyState emoji="🔎" title="Summary not available" text="This visit has no summary yet. Your clinic will add one after the visit." action={{ label: 'Back to visits', onPress: () => router.replace('/visits') }} />
      </Screen>
    );
  }
  const s = visit.summary;
  const pet = petById(visit.petId);
  const original = s.originalDocId ? documents.find((d) => d.id === s.originalDocId) : undefined;
  const inSchedule = summaryInSchedule(visit.id);
  const nextBooked = s.nextVisit
    ? allVisits.find((v) => v.petId === visit.petId && v.status !== 'cancelled' && v.status !== 'completed' && v.dateISO === s.nextVisit!.dateISO)
    : undefined;
  const visitNo = visitNumbers(allVisits.filter((v) => v.petId === visit.petId))[visit.id];
  const canSchedule = s.medicines.length > 0 || s.homeCare.some((h) => h.task);

  // The headline is the summary's first sentence; it is shown (and read) once, not again under "What happened".
  const details = s.whatHappened.filter((t) => t.trim() && t !== s.headline);
  const readText = [s.headline, ...details].join(' ');
  const toggleSpeak = () => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    Speech.speak(readText, { language: 'en', rate: 0.92, onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false) });
  };

  const share = async () => {
    const text = `${pet?.name} · ${visit.reason} (${fmtFull(fromISO(visit.dateISO))})\n${s.headline}\n\nWhat to do at home:\n${s.homeCare.map((h) => `• ${h.text}`).join('\n')}`;
    try {
      await Share.share({ message: text });
    } catch {
      toast('Could not open sharing');
    }
  };

  const addToSchedule = () => {
    const n = addSummaryToSchedule(visit.id);
    toast(n > 0 ? `Added ${n} item${n > 1 ? 's' : ''} to your schedule ✓` : 'Already in your schedule', { label: 'View', onPress: () => router.push('/schedule') });
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title="Summary"
          subtitle={`${pet?.emoji} ${pet?.name} · ${fmtWeekday(fromISO(visit.dateISO))}`}
          back
          fallback="/visits"
          right={
            <RoundButton icon="share-outline" label="Share summary" onPress={share} />
          }
        />
      }
    >
      {/* headline */}
      <Card tone="accent" delay={0} style={{ gap: 12 }}>
        <View style={styles.row}>
          <IconTile emoji="📋" size={46} tint="#D4A77E" />
          <View style={styles.flex}>
            <Text style={styles.reason}>{visit.reason}</Text>
            <Text style={styles.small}>{visitNo ? `Visit #${visitNo} · ` : ''}{visit.examinedBy ? clinics.find((c) => c.id === visit.clinicId)?.name ?? CLINIC.name : s.vet} · {visit.time}</Text>
          </View>
        </View>
        <Text style={styles.headline}>{s.headline}</Text>
        <View style={styles.pills}>
          {s.signedOff ? <Pill tone="sage" label="✓ Verified by clinic" /> : <Pill tone="terracotta" label="Waiting for vet sign-off" />}
          {!!visit.examinedBy && <Pill label={`Examined by ${visit.examinedBy}`} icon="person-outline" />}
        </View>
        <VisitPdfButton visit={visit} visitNumber={visitNo} />
      </Card>

      {/* the clinic's own notes */}
      {visit.soap && (
        <Card delay={60} style={{ gap: 10 }}>
          <Text style={styles.sectionBold}>Clinical notes</Text>
          {NOTE_SECTIONS.filter(({ key }) => visit.soap![key].trim()).map(({ key, label }) => (
            <View key={key}>
              <Text style={styles.soapLabel}>{label}</Text>
              <Text style={styles.body}>{visit.soap![key]}</Text>
            </View>
          ))}
        </Card>
      )}

      {/* what happened */}
      <Card delay={80} style={{ gap: 12 }}>
        <View style={styles.titleRow}>
          <Text style={styles.sectionBold}>{details.length ? 'What happened' : 'Listen to this summary'}</Text>
          <Btn label={speaking ? 'Stop' : 'Listen'} icon={speaking ? 'stop-circle-outline' : 'volume-high-outline'} small variant="secondary" onPress={toggleSpeak} />
        </View>
        {details.map((t, i) => (
          <View key={i} style={styles.bulletRow}>
            <View style={styles.dot} />
            <Text style={styles.body}>{t}</Text>
          </View>
        ))}
      </Card>

      {/* medicines */}
      {s.medicines.length > 0 && (
        <Card delay={140} style={{ gap: 12 }}>
          <Text style={styles.sectionBold}>Medicines from your vet</Text>
          {s.medicines.map((m) => (
            <View key={m.id} style={styles.medBox}>
              <Text style={styles.medName}>💊 {m.name}</Text>
              {/* Only the parts the clinic filled in: no dangling "·" or an empty "For". */}
              {!![m.dose, m.frequency].filter(Boolean).length && <Text style={styles.body}>{[m.dose, m.frequency].filter(Boolean).join(' · ')}</Text>}
              {!!(m.duration || m.times.length) && <Text style={styles.small}>{[m.duration ? `For ${m.duration}` : '', m.times.join(' & ')].filter(Boolean).join(' · ')}</Text>}
            </View>
          ))}
        </Card>
      )}

      {/* at home */}
      <Card delay={200} style={{ gap: 12 }}>
        <Text style={styles.sectionBold}>What to do at home</Text>
        {s.homeCare.map((h) => (
          <View key={h.id} style={styles.bulletRow}>
            <Ionicons name="home-outline" size={18} color={colors.tanInk} style={{ marginTop: 2 }} />
            <View style={styles.flex}>
              <Text style={styles.body}>{h.text}</Text>
              {h.task && <Text style={styles.small}>⏰ Suggested: {h.task.title} · {h.task.time}</Text>}
            </View>
          </View>
        ))}
        {canSchedule && (
          inSchedule ? (
            <View style={styles.inSched}>
              <Ionicons name="checkmark-circle" size={20} color={colors.sageDark} />
              <Text style={[styles.body, styles.flex, { color: colors.sageDark, fontWeight: '800' }]}>In your schedule</Text>
              <Btn label="Open" small variant="ghost" onPress={() => router.push('/schedule')} />
            </View>
          ) : (
            <Btn label="Add to my schedule" icon="calendar-outline" onPress={addToSchedule} />
          )
        )}
      </Card>

      {/* warning signs */}
      {s.warningSigns.length > 0 && (
        <Card tone="terracotta" delay={260} style={{ gap: 10 }}>
          <Text style={[styles.sectionBold, { color: colors.terracottaDark }]}>⚠️ Call the clinic if you notice</Text>
          <Text style={[styles.small, { color: colors.terracottaDark }]}>These signs were listed by {s.vet}.</Text>
          {s.warningSigns.map((w) => (
            <View key={w} style={styles.bulletRow}>
              <View style={[styles.dot, { backgroundColor: colors.terracottaDark }]} />
              <Text style={[styles.body, { color: colors.terracottaDark }]}>{w}</Text>
            </View>
          ))}
          <Btn label={`Call ${CLINIC.name}`} icon="call" variant="danger" onPress={callClinic} />
        </Card>
      )}

      {/* next visit */}
      {s.nextVisit && (
        <Card delay={320} style={{ gap: 12 }}>
          <Text style={styles.sectionBold}>Next visit</Text>
          <View style={styles.row}>
            <IconTile emoji="📅" />
            <View style={styles.flex}>
              <Text style={styles.reason}>{s.nextVisit.reason}</Text>
              <Text style={styles.small}>{fmtWeekday(fromISO(s.nextVisit.dateISO))} · {s.nextVisit.time} ({relativeDay(fromISO(s.nextVisit.dateISO))})</Text>
            </View>
          </View>
          {nextBooked ? (
            <View style={styles.inSched}>
              <Ionicons name="checkmark-circle" size={20} color={colors.sageDark} />
              <Text style={[styles.body, styles.flex, { color: colors.sageDark, fontWeight: '800' }]}>Booked · token {nextBooked.token}</Text>
              <Btn label="Reschedule" small variant="ghost" onPress={() => router.push({ pathname: '/visits/book', params: { petId: visit.petId, reschedule: nextBooked.id } })} />
            </View>
          ) : (
            <Btn label="Book this visit" icon="calendar" onPress={() => router.push({ pathname: '/visits/book', params: { petId: visit.petId } })} />
          )}
        </Card>
      )}

      {/* original */}
      {original && (
        <Card onPress={() => router.push({ pathname: '/timeline', params: { doc: original.id } })} style={styles.row}>
          <IconTile emoji="📄" />
          <View style={styles.flex}>
            <Text style={styles.reason}>View original document</Text>
            <Text style={styles.small}>{original.title}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.tanInk} />
        </Card>
      )}

      <Text style={styles.disclaimer}>
        Written by your vet's team in plain words. Pawfolio does not add medical advice. If you have questions, call or message the clinic.
      </Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    reason: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    small: { fontSize: 13.5, fontWeight: '600', color: colors.muted, lineHeight: 19, marginTop: 2 },
    headline: { fontSize: 18, fontWeight: '800', color: colors.text, lineHeight: 26 },
    sectionBold: { fontSize: 18, fontWeight: '800', color: colors.text },
    body: { fontSize: 15.5, fontWeight: '600', color: colors.text, lineHeight: 23 },
    bulletRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.caramel, marginTop: 9 },
    medBox: { backgroundColor: colors.bgSoft, borderRadius: 16, padding: 14, gap: 3, borderWidth: 1, borderColor: colors.line },
    medName: { fontSize: 17, fontWeight: '800', color: colors.text },
    inSched: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.sageSoft, borderRadius: 14, paddingVertical: 8, paddingLeft: 12, paddingRight: 6 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    soapLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
    disclaimer: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 18, paddingHorizontal: 12 },
  });
